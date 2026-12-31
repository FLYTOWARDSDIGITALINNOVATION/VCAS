const Student = require('../models/Student');
const Attendance = require('../models/Attendance');
const Setting = require('../models/Setting');
const xlsx = require('xlsx');
const ExcelJS = require('exceljs');
const AdmZip = require('adm-zip');
const mongoose = require('mongoose');
const {
  parseFeeWorkbookBuffer,
  matchFeeRowsToStudents
} = require('../utils/feeExcelParser');

const toPositiveNumber = (val) => {
  const num = Number(val);
  return Number.isFinite(num) && num > 0 ? num : 0;
};

const resolveFeeReceiptNo = async (requestedReceiptNo = '') => {
  const prefix = 'Vcas';
  const requested = String(requestedReceiptNo || '').trim();
  let settings = await Setting.findOne();
  if (!settings) settings = await Setting.create({ feeReceiptPrefix: prefix, lastFeeReceiptNumber: 831 });
  if (!Number.isFinite(Number(settings.lastFeeReceiptNumber))) {
    settings = await Setting.findOneAndUpdate(
      { _id: settings._id },
      { $set: { feeReceiptPrefix: settings.feeReceiptPrefix || prefix, lastFeeReceiptNumber: 831 } },
      { new: true }
    );
  }

  const settingsPrefix = String(settings.feeReceiptPrefix || prefix).trim() || prefix;
  const escapedPrefix = settingsPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const requestedMatch = requested.match(new RegExp(`^${escapedPrefix}(\\d+)$`, 'i'));
  if (requestedMatch) {
    const requestedNumber = Number(requestedMatch[1]);
    if (Number.isFinite(requestedNumber) && requestedNumber > Number(settings.lastFeeReceiptNumber || 0)) {
      settings = await Setting.findOneAndUpdate(
        { _id: settings._id },
        { $set: { feeReceiptPrefix: settingsPrefix, lastFeeReceiptNumber: requestedNumber } },
        { new: true }
      );
    }
    return `${settingsPrefix}${requestedMatch[1].replace(/^0+(?=\d)/, '')}`;
  }

  const updated = await Setting.findOneAndUpdate(
    { _id: settings._id },
    { $inc: { lastFeeReceiptNumber: 1 }, $set: { feeReceiptPrefix: settingsPrefix } },
    { new: true, runValidators: true }
  );
  const nextNumber = Math.max(Number(updated.lastFeeReceiptNumber) || 832, 832);
  return `${settingsPrefix}${nextNumber}`;
};

// Keep tuition (e.g. 27k / 28k) isolated from exam, transport, and misc fees so
// paying other fee heads never subtracts from the student's tuition balance.
const reconcileStudentFees = (studentObj) => {
  if (!studentObj || typeof studentObj !== 'object') return studentObj;
  const breakdown = studentObj.feeBreakdown;
  if (!breakdown || typeof breakdown !== 'object') return studentObj;

  const tPaid = toPositiveNumber(breakdown.tuition?.paid);
  const ePaid = toPositiveNumber(breakdown.exam?.paid);
  const trPaid = toPositiveNumber(breakdown.transport?.paid);
  const mPaid = toPositiveNumber(breakdown.misc?.paid);

  const eTotal = (ePaid > 0 || (Array.isArray(breakdown.exam?.items) && breakdown.exam.items.length > 0))
    ? Math.max(toPositiveNumber(breakdown.exam?.total), ePaid)
    : 0;
  const trRawTotal = toPositiveNumber(breakdown.transport?.total);
  const trAssigned = Boolean(breakdown.transport?.assigned) ||
    (Array.isArray(breakdown.transport?.items) && breakdown.transport.items.length > 0);
  const trTotal = (trPaid > 0 || trAssigned)
    ? Math.max(trRawTotal, trPaid)
    : 0;
  const mTotal = mPaid > 0 ? Math.max(toPositiveNumber(breakdown.misc?.total), mPaid) : 0;
  const otherTotal = eTotal + trTotal + mTotal;
  const sectionPaid = tPaid + ePaid + trPaid + mPaid;

  const rawTTot = toPositiveNumber(breakdown.tuition?.total);
  const storedTotal = toPositiveNumber(studentObj.totalFee);
  let tTotal = rawTTot;
  if (tTotal <= 0 && !studentObj.manualTotalEdit && otherTotal > 0 && (storedTotal === 27000 || storedTotal === 28000)) {
    tTotal = storedTotal;
  }
  tTotal = Math.max(tTotal, tPaid);

  const hasSectionData = sectionPaid > 0 || otherTotal > 0 || tTotal > 0 || Boolean(studentObj.manualTotalEdit);
  if (!hasSectionData) return studentObj;

  studentObj.feeBreakdown = {
    ...breakdown,
    tuition: {
      ...(breakdown.tuition || {}),
      total: tTotal,
      paid: tPaid,
      pending: Math.max(0, tTotal - tPaid)
    },
    exam: {
      ...(breakdown.exam || {}),
      total: eTotal,
      paid: ePaid,
      pending: Math.max(0, eTotal - ePaid)
    },
    transport: {
      ...(breakdown.transport || {}),
      total: trTotal,
      paid: trPaid,
      pending: Math.max(0, trTotal - trPaid),
      assigned: Boolean(breakdown.transport?.assigned || trTotal > 0 || trPaid > 0)
    },
    misc: {
      ...(breakdown.misc || {}),
      total: mTotal,
      paid: mPaid,
      pending: Math.max(0, mTotal - mPaid)
    }
  };

  if (sectionPaid > 0 || otherTotal > 0) {
    const combinedTotal = tTotal + otherTotal;
    const isStaleAnnualTotalOnly = Boolean(studentObj.manualTotalEdit) &&
      tTotal > 0 &&
      storedTotal === tTotal &&
      otherTotal > 0;
    const resolvedTotal = (!studentObj.manualTotalEdit || isStaleAnnualTotalOnly)
      ? Math.max(combinedTotal, sectionPaid)
      : Math.max(storedTotal, sectionPaid);
    studentObj.totalFee = resolvedTotal;
    studentObj.paidFee = sectionPaid;
    studentObj.pendingFee = Math.max(0, resolvedTotal - sectionPaid);
  }

  return studentObj;
};

// The paid status must always reflect money that was actually collected.
// A student with no recorded payment is Pending, a student with a payment
// that does not clear the assessed total is Partial, and only a fully paid
// record is Paid.
const resolveFeeStatus = (feeStatus, paidFee, totalFee, pendingFee) => {
  const paid = Number(paidFee) || 0;
  const total = Number(totalFee) || 0;
  const pendingNum = Number(pendingFee);
  const pending = total > 0
    ? Math.max(0, total - paid)
    : (Number.isFinite(pendingNum) ? pendingNum : 0);
  const current = String(feeStatus || '').trim();

  if (paid <= 0) {
    return (current === 'Paid' || current === 'Partial') ? 'Pending' : (current || 'Pending');
  }
  if (total > 0 && (paid >= total || pending <= 0)) return 'Paid';
  return current === 'Overdue' ? 'Overdue' : 'Partial';
};

// @desc   Get all students
// @route  GET /api/students
exports.getAllStudents = async (req, res) => {
  try {

    const { department, year, feeStatus, status, search } = req.query;
    const filter = {};

    if (department && department !== 'All Departments' && department !== 'All') {
      filter.department = new RegExp(`^${department.trim()}$`, 'i');
    }
    if (year && year !== 'All') {
      // Match all year formats: "1st Year", "I Year", "First Year", "1", "II Year", "2nd Year" etc.
      const s = String(year).toLowerCase().trim();
      let yearPattern = null;
      if (s.includes('1') || s.startsWith('first') || s === 'i' || s.startsWith('i ') || s === 'i year') {
        yearPattern = /^(1st|first|i\b|1\b)/i;
      } else if (s.includes('2') || s.startsWith('second') || s === 'ii' || s.startsWith('ii ') || s === 'ii year') {
        yearPattern = /^(2nd|second|ii\b|2\b)/i;
      } else if (s.includes('3') || s.startsWith('third') || s === 'iii' || s.startsWith('iii ') || s === 'iii year') {
        yearPattern = /^(3rd|third|iii\b|3\b)/i;
      } else if (s.includes('4') || s.startsWith('fourth') || s === 'iv' || s.startsWith('iv ') || s === 'iv year') {
        yearPattern = /^(4th|fourth|iv\b|4\b)/i;
      }
      if (yearPattern) {
        filter.year = yearPattern;
      }
    }
    if (feeStatus && feeStatus !== 'All Statuses') {
      filter.feeStatus = feeStatus;
    }
    if (status && status !== 'All Status') {
      filter.status = status;
    }
    if (search) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [
        { name: regex },
        { regNo: regex },
        { studentId: regex },
        { admNo: regex },
        { rollNo: regex },
        { emisNumber: regex },
        { aadhaar: regex },
        { pan: regex },
        { phone: regex },
        { email: regex },
        { course: regex }
      ];
    }

    // Sort in ascending creation order so the uploaded Excel sequence (Row 1 to Row 331) is preserved
    // Attendance management loads sessions separately and computes each student's
    // attendance from that response. Skip a duplicate full attendance scan here.
    if (req.query.includeAttendance === 'false') {
      const students = await Student.find(filter)
        .select('rollNo regNo studentId admissionNo admNo name fullName photo department year sem semester section attendance totalClasses attendedClasses fatherName motherName fatherMobile phone mobile parentEmail email createdAt')
        .sort({ createdAt: 1, _id: 1 })
        .lean();
      return res.status(200).json({ success: true, count: students.length, data: students });
    }

    const students = await Student.find(filter).sort({ createdAt: 1, _id: 1 });

    // Calculate real-time session attendance
    let enrichedStudents = students;
    try {
      const sessions = await Attendance.find().lean();
      const attMap = new Map();
      sessions.forEach(sess => {
        if (Array.isArray(sess.records)) {
          sess.records.forEach(r => {
            const roll = (r.rollNo || '').trim().toUpperCase();
            if (!roll) return;
            if (!attMap.has(roll)) attMap.set(roll, { total: 0, attended: 0 });
            const st = attMap.get(roll);
            st.total++;
            const normalizedStatus = String(r.status || '').trim().toLowerCase();
            if (normalizedStatus === 'present' || normalizedStatus === 'late' || normalizedStatus === 'on duty' || normalizedStatus === 'od') {
              st.attended++;
            }
          });
        }
      });

      enrichedStudents = students.map(s => {
        const obj = s.toObject ? s.toObject() : { ...s };
        reconcileStudentFees(obj);
        obj.feeStatus = resolveFeeStatus(obj.feeStatus, obj.paidFee, obj.totalFee, obj.pendingFee);
        const roll = (obj.rollNo || '').trim().toUpperCase();
        if (attMap.has(roll)) {
          const { total, attended } = attMap.get(roll);
          if (total > 0) {
            obj.attendance = parseFloat(((attended / total) * 100).toFixed(1));
            obj.attendedClasses = attended;
            obj.totalClasses = total;
          }
        }
        return obj;
      });
    } catch (attErr) {
      console.error('Error enriching student attendance:', attErr.message);
    }

    res.status(200).json({
      success: true,
      count: enrichedStudents.length,
      data: enrichedStudents
    });
  } catch (error) {
    console.error('[Students API] Failed to load students:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc   Get single student by ID (MongoDB _id, studentId, or admNo)
// @route  GET /api/students/:id
exports.getStudentById = async (req, res) => {
  try {
    const { id } = req.params;
    let student = null;

    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      student = await Student.findById(id);
    }
    if (!student) {
      student = await Student.findOne({
        $or: [
          { studentId: id.toUpperCase() },
          { admNo: id.toUpperCase() }
        ]
      });
    }

    if (!student) {
      return res.status(404).json({ success: false, message: 'Student record not found.' });
    }

    const obj = student.toObject ? student.toObject() : { ...student };
    reconcileStudentFees(obj);
    obj.feeStatus = resolveFeeStatus(obj.feeStatus, obj.paidFee, obj.totalFee, obj.pendingFee);
    const roll = (obj.rollNo || '').trim().toUpperCase();
    try {
      const sessions = await Attendance.find().lean();
      let total = 0;
      let attended = 0;
      sessions.forEach(sess => {
        if (Array.isArray(sess.records)) {
          const rec = sess.records.find(r => (r.rollNo || '').trim().toUpperCase() === roll);
          if (rec) {
            total++;
            const normalizedStatus = String(rec.status || '').trim().toLowerCase();
            if (normalizedStatus === 'present' || normalizedStatus === 'late' || normalizedStatus === 'on duty' || normalizedStatus === 'od') {
              attended++;
            }
          }
        }
      });
      if (total > 0) {
        obj.attendance = parseFloat(((attended / total) * 100).toFixed(1));
        obj.attendedClasses = attended;
        obj.totalClasses = total;
      }
    } catch (attErr) {
      console.error('Error enriching student profile attendance:', attErr.message);
    }

    res.status(200).json({
      success: true,
      data: obj
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc   Create new student
// @route  POST /api/students
exports.createStudent = async (req, res) => {
  try {
    const body = req.body;

    const studentName = body.name || body.fullName;
    const studentCourseAdmitted = (body.courseAdmitted || body.course || '').trim();
    const studentDept = (body.department || studentCourseAdmitted || 'General').trim();
    const studentCourse = (body.course || studentCourseAdmitted || 'Undergraduate').trim();

    if (!studentName || !studentName.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Student Name is required.'
      });
    }

    // Determine Student ID and Register Number (Instead of ID, place it as Reg No)
    let finalRegNo = (body.regNo || body.registerNo || body.studentId || body.id || '').trim();
    if (!finalRegNo || finalRegNo.toLowerCase().includes('auto-generated')) {
      const count = await Student.countDocuments();
      let nextNum = count + 1;
      let candidate = `REG2026${String(nextNum).padStart(3, '0')}`;
      while (await Student.findOne({ $or: [{ regNo: candidate }, { studentId: candidate }] })) {
        nextNum++;
        candidate = `REG2026${String(nextNum).padStart(3, '0')}`;
      }
      finalRegNo = candidate;
    } else {
      finalRegNo = finalRegNo.toUpperCase();
    }

    let finalStudentId = (body.studentId || finalRegNo).trim().toUpperCase();

    const existingStudentId = await Student.findOne({ studentId: finalStudentId }).select('_id name regNo').lean();
    if (existingStudentId) {
      return res.status(409).json({
        success: false,
        message: `Student ID "${finalStudentId}" is already registered. Please enter a different Register Number.`
      });
    }

    const existingRegNo = await Student.findOne({ regNo: finalRegNo }).select('_id name studentId').lean();
    if (existingRegNo) {
      return res.status(409).json({
        success: false,
        message: `Register Number "${finalRegNo}" is already registered. Please enter a different Register Number.`
      });
    }

    // Determine Admission Number
    let finalAdmNo = (body.admNo || body.admissionNo || '').trim();
    if (!finalAdmNo) {
      const count = await Student.countDocuments();
      let nextNum = count + 1;
      let candidate = `ADM2026${String(nextNum).padStart(3, '0')}`;
      while (await Student.findOne({ admNo: candidate })) {
        nextNum++;
        candidate = `ADM2026${String(nextNum).padStart(3, '0')}`;
      }
      finalAdmNo = candidate;
    } else {
      finalAdmNo = finalAdmNo.toUpperCase();
      const existing = await Student.findOne({ admNo: finalAdmNo });
      if (existing) {
        return res.status(400).json({
          success: false,
          message: `Student with Admission No "${finalAdmNo}" already exists.`
        });
      }
    }

    const studentDob = (body.dob || '').trim();
    // Set Student Date of Birth as Password
    const studentPassword = studentDob ? studentDob : (body.password || `${finalRegNo.toLowerCase()}@2026`);

    const newStudent = new Student({
      ...body,
      studentId: finalStudentId,
      regNo: finalRegNo,
      admNo: finalAdmNo || finalRegNo,
      rollNo: (body.rollNo || '').trim().toUpperCase(),
      umisNumber: (body.umisNumber || body.umis || '').trim().toUpperCase(),
      year: body.year || '1st Year',
      batch: (body.batch || body.academicYear || '2025-2026').replace('–', '-').trim(),
      isLateralEntry: body.isLateralEntry || false,
      detainedYears: body.detainedYears || 0,
      loginId: (body.loginId || finalRegNo).trim().toUpperCase(),
      name: studentName.trim(),
      sem: body.sem || body.semester || '1st Sem',
      department: studentDept,
      course: studentCourse,
      courseAdmitted: studentCourseAdmitted,
      dateOfAdmission: (body.dateOfAdmission || body.admissionDate || '').trim(),
      nationalityReligion: (body.nationalityReligion || `${body.nationality || 'INDIAN'} & ${body.religion || 'HINDU'}`).trim(),
      casteCommunity: (body.casteCommunity || body.caste || '').trim(),
      phone: (body.phone || body.mobile || '').trim(),
      email: (body.email || '').toLowerCase().trim(),
      attendance: Number(body.attendance) >= 0 ? Number(body.attendance) : 100,
      feeStatus: resolveFeeStatus(body.feeStatus, body.paidFee, body.totalFee, body.pendingFee),
      totalFee: Number(body.totalFee) || 0,
      paidFee: Number(body.paidFee) || 0,
      pendingFee: Number(body.pendingFee) || 0,
      feeBreakdown: body.feeBreakdown || {
        tuition: { total: 0, paid: 0, pending: 0 },
        exam: { total: 0, paid: 0, pending: 0 },
        transport: { total: 0, paid: 0, pending: 0 }
      },
      lastPaymentDate: body.lastPaymentDate || '',
      paymentMode: body.paymentMode || '',
      referenceNo: body.referenceNo || '',
      status: body.status || 'Active',
      gender: body.gender || 'Male',
      dob: studentDob,
      bloodGroup: body.bloodGroup || 'O+',
      password: studentPassword
    });

    const saved = await newStudent.save();

    res.status(201).json({
      success: true,
      message: `Student "${saved.name}" registered successfully with Reg No "${saved.regNo}".`,
      data: saved
    });
  } catch (error) {
    if (error?.code === 11000) {
      const duplicateField = Object.keys(error.keyPattern || error.keyValue || {})[0] || 'student ID';
      const duplicateValue = error.keyValue?.[duplicateField];
      return res.status(409).json({
        success: false,
        message: duplicateValue
          ? `${duplicateField} "${duplicateValue}" is already registered. Please use a different value.`
          : 'This student identifier is already registered. Please use a different Register Number.'
      });
    }
    res.status(500).json({ success: false, message: error.message });
  }
};

// Helper to locate a student by MongoDB _id or any student identifier
const findStudentByIdentifier = async (id) => {
  if (id && String(id).match(/^[0-9a-fA-F]{24}$/)) {
    const byId = await Student.findById(id);
    if (byId) return byId;
  }
  const trimmedId = String(id || '').trim();
  if (!trimmedId) return null;
  const escaped = trimmedId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return Student.findOne({
    $or: [
      { regNo: trimmedId },
      { regNo: trimmedId.toUpperCase() },
      { studentId: trimmedId },
      { studentId: trimmedId.toUpperCase() },
      { admNo: trimmedId },
      { admNo: trimmedId.toUpperCase() },
      { rollNo: trimmedId },
      { rollNo: trimmedId.toUpperCase() },
      { name: trimmedId },
      { name: new RegExp(`^${escaped}$`, 'i') }
    ]
  });
};

// Normalize and upsert a section line item cleanly on the server
const normalizeSectionItemsServer = (items) => {
  if (!Array.isArray(items)) return [];
  return items
    .filter(Boolean)
    .map(item => {
      const assessed = toPositiveNumber(item.amount ?? item.total);
      const paid = toPositiveNumber(item.paid);
      const amount = assessed > 0 ? assessed : paid;
      const status = paid > 0 && paid >= amount ? 'Paid' : (paid > 0 ? 'Partial' : 'Pending');
      return {
        ...item,
        feeType: String(item.feeType || item.name || 'Fee Component').trim() || 'Fee Component',
        amount,
        paid,
        balance: Math.max(0, amount - paid),
        status
      };
    });
};

const upsertSectionItemServer = (items, payment = {}) => {
  const list = normalizeSectionItemsServer(items);
  const feeType = String(payment.feeType || 'Fee Component').trim() || 'Fee Component';
  const incomingTotal = toPositiveNumber(payment.total ?? payment.amount);
  const incomingPaid = toPositiveNumber(payment.paid);
  const date = payment.date || '';
  const dueDate = payment.dueDate || '';
  const paidAt = payment.paidAt || '';
  const receiptNo = payment.receiptNo || '';

  const index = list.findIndex(
    item => String(item.feeType || '').trim().toLowerCase() === feeType.toLowerCase()
  );

  if (index >= 0) {
    const prev = list[index];
    const nextPaid = toPositiveNumber(prev.paid) + incomingPaid;
    const assessed = Math.max(toPositiveNumber(prev.amount), incomingTotal);
    const nextAmount = assessed > 0 ? assessed : nextPaid;
    const status = nextPaid > 0 && nextPaid >= nextAmount ? 'Paid' : (nextPaid > 0 ? 'Partial' : 'Pending');
    list[index] = {
      ...prev,
      feeType,
      amount: nextAmount,
      paid: nextPaid,
      balance: Math.max(0, nextAmount - nextPaid),
      status,
      date: date || prev.date || '',
      dueDate: dueDate || prev.dueDate || '',
      paidAt: paidAt || prev.paidAt || '',
      receiptNo: receiptNo || prev.receiptNo || ''
    };
    return list;
  }

  const amount = incomingTotal > 0 ? incomingTotal : incomingPaid;
  const status = incomingPaid > 0 && incomingPaid >= amount ? 'Paid' : (incomingPaid > 0 ? 'Partial' : 'Pending');
  list.push({
    feeType,
    amount,
    paid: incomingPaid,
    balance: Math.max(0, amount - incomingPaid),
    status,
    date,
    dueDate,
    paidAt,
    receiptNo
  });
  return list;
};

// @desc   Update student
// @route  PUT /api/students/:id
exports.updateStudent = async (req, res) => {
  try {
    const { id } = req.params;
    const student = await findStudentByIdentifier(id);

    if (!student) {
      return res.status(404).json({ success: false, message: 'Student record not found.' });
    }

    const updates = req.body || {};

    // Apply all portfolio and statutory fields from updates
    Object.keys(updates).forEach(key => {
      if (key !== '_id' && key !== '__v') {
        student.set(key, updates[key]);
      }
    });

    // Name
    if (updates.name || updates.fullName) {
      student.name = (updates.name || updates.fullName).trim();
    }

    // Reg No / Student ID
    if (updates.regNo) {
      student.regNo = updates.regNo.trim().toUpperCase();
      student.studentId = student.regNo;
    } else if (updates.studentId || updates.id) {
      const newId = (updates.studentId || updates.id).trim().toUpperCase();
      if (!newId.match(/^[0-9a-fA-F]{24}$/)) {
        student.studentId = newId;
        if (!student.regNo) student.regNo = newId;
      }
    }

    // Admission No
    const newAdmNo = updates.admNo || updates.admissionNo;
    if (newAdmNo) {
      student.admNo = newAdmNo.trim().toUpperCase();
    }

    // Roll No
    if (updates.rollNo !== undefined) {
      student.rollNo = (updates.rollNo || '').trim().toUpperCase();
    }

    // Year
    if (updates.year !== undefined) {
      student.year = updates.year.trim();
    }

    // Login ID
    if (updates.loginId !== undefined) {
      student.loginId = updates.loginId.trim();
    }

    // Student Information Fields
    if (updates.aadhaar !== undefined) student.aadhaar = updates.aadhaar.trim();
    if (updates.pan !== undefined) student.pan = updates.pan.trim().toUpperCase();
    if (updates.bankAccountNo !== undefined) student.bankAccountNo = updates.bankAccountNo.trim();
    if (updates.bankName !== undefined) student.bankName = updates.bankName.trim();
    if (updates.ifscCode !== undefined) student.ifscCode = updates.ifscCode.trim().toUpperCase();
    if (updates.bankBranch !== undefined) student.bankBranch = updates.bankBranch.trim();
    if (updates.drivingLicense !== undefined) student.drivingLicense = updates.drivingLicense.trim().toUpperCase();
    if (updates.emisNumber !== undefined) student.emisNumber = updates.emisNumber.trim();
    if (updates.tenthMarks !== undefined) student.tenthMarks = updates.tenthMarks.trim();
    if (updates.tenthPercentage !== undefined) student.tenthPercentage = updates.tenthPercentage.trim();
    if (updates.tenthBoard !== undefined) student.tenthBoard = updates.tenthBoard.trim();
    if (updates.twelfthMarks !== undefined) student.twelfthMarks = updates.twelfthMarks.trim();
    if (updates.twelfthPercentage !== undefined) student.twelfthPercentage = updates.twelfthPercentage.trim();
    if (updates.twelfthBoard !== undefined) student.twelfthBoard = updates.twelfthBoard.trim();
    if (updates.nationality !== undefined) student.nationality = updates.nationality.trim();
    if (updates.caste !== undefined) student.caste = updates.caste.trim();
    if (updates.religion !== undefined) student.religion = updates.religion.trim();
    if (updates.donation !== undefined) student.donation = updates.donation.trim();

    // Department, Course & 1-8 Fields
    if (updates.department) student.department = updates.department.trim();
    if (updates.course) student.course = updates.course.trim();
    if (updates.courseAdmitted !== undefined) {
      student.courseAdmitted = updates.courseAdmitted.trim();
      if (!student.course || student.course === 'Undergraduate') student.course = updates.courseAdmitted.trim();
      if (!student.department || student.department === 'General') student.department = updates.courseAdmitted.trim();
    }
    if (updates.dateOfAdmission !== undefined) student.dateOfAdmission = updates.dateOfAdmission.trim();
    if (updates.nationalityReligion !== undefined) student.nationalityReligion = updates.nationalityReligion.trim();
    if (updates.casteCommunity !== undefined) student.casteCommunity = updates.casteCommunity.trim();

    // Semester
    if (updates.sem || updates.semester) {
      student.sem = updates.sem || updates.semester;
    }

    // Phone / Mobile
    if (updates.phone !== undefined || updates.mobile !== undefined) {
      student.phone = (updates.phone !== undefined ? updates.phone : updates.mobile).trim();
    }

    // Email
    if (updates.email !== undefined) {
      student.email = (updates.email || '').trim().toLowerCase();
    }

    // Attendance
    if (updates.attendance !== undefined && updates.attendance !== null && updates.attendance !== '') {
      student.attendance = Math.min(100, Math.max(0, Number(updates.attendance)));
    }

    // Fee summary & breakdown
    if (updates.totalFee !== undefined) student.totalFee = Number(updates.totalFee) || 0;
    if (updates.paidFee !== undefined) student.paidFee = Number(updates.paidFee) || 0;
    if (updates.pendingFee !== undefined) student.pendingFee = Number(updates.pendingFee) || 0;
    if (updates.feeBreakdown !== undefined) {
      student.feeBreakdown = updates.feeBreakdown;
      student.markModified('feeBreakdown');
    }
    if (updates.totalFee !== undefined || updates.paidFee !== undefined || updates.pendingFee !== undefined || updates.feeBreakdown !== undefined) {
      const reconciled = reconcileStudentFees({
        totalFee: student.totalFee,
        paidFee: student.paidFee,
        pendingFee: student.pendingFee,
        manualTotalEdit: student.manualTotalEdit,
        feeBreakdown: student.feeBreakdown
      });
      student.totalFee = Number(reconciled.totalFee) || 0;
      student.paidFee = Number(reconciled.paidFee) || 0;
      student.pendingFee = Number(reconciled.pendingFee) || 0;
      if (reconciled.feeBreakdown) {
        student.feeBreakdown = reconciled.feeBreakdown;
        student.markModified('feeBreakdown');
      }
    }
    if (updates.allMiscItems !== undefined) {
      student.allMiscItems = updates.allMiscItems;
      student.markModified('allMiscItems');
    }
    if (updates.lastPaymentDate !== undefined) student.lastPaymentDate = updates.lastPaymentDate || '';
    if (updates.paymentHistory !== undefined) {
      student.paymentHistory = Array.isArray(updates.paymentHistory) ? updates.paymentHistory : [];
      student.markModified('paymentHistory');
    }
    if (updates.dueDate !== undefined) student.dueDate = updates.dueDate || '';
    if (updates.paymentMode !== undefined) student.paymentMode = updates.paymentMode || '';
    if (updates.referenceNo !== undefined) student.referenceNo = updates.referenceNo || '';
    if (updates.receiptNo !== undefined) student.receiptNo = updates.receiptNo || '';
    if (updates.feeType !== undefined) student.feeType = updates.feeType || '';
    if (updates.baseAmount !== undefined) student.baseAmount = Number(updates.baseAmount) || 0;
    if (updates.uniformFee !== undefined) student.uniformFee = Number(updates.uniformFee) || 0;
    if (updates.bookFee !== undefined) student.bookFee = Number(updates.bookFee) || 0;
    if (updates.fine !== undefined) student.fine = Number(updates.fine) || 0;

    // Statuses
    if (updates.feeStatus) student.feeStatus = updates.feeStatus;
    // Derive the paid status from the amounts that were actually recorded so a
    // client cannot mark a student Paid without a payment.
    student.feeStatus = resolveFeeStatus(
      student.feeStatus,
      student.paidFee,
      student.totalFee,
      updates.pendingFee !== undefined ? student.pendingFee : undefined
    );
    if (updates.status) student.status = updates.status;

    // Personal & Parent details
    if (updates.gender) student.gender = updates.gender;
    if (updates.dob) {
      student.dob = updates.dob;
      // Also update default password if not custom-set
      if (!updates.password && (!student.password || student.password.includes('@2026'))) {
        student.password = updates.dob;
      }
    }
    if (updates.password) student.password = updates.password;

    if (updates.bloodGroup) student.bloodGroup = updates.bloodGroup;
    if (updates.address) student.address = updates.address;
    if (updates.city) student.city = updates.city;
    if (updates.state) student.state = updates.state;
    if (updates.pinCode) student.pinCode = updates.pinCode;
    if (updates.country) student.country = updates.country;
    if (updates.batch) {
      student.batch = String(updates.batch).replace('–', '-').trim();
    }
    if (updates.academicYear) student.academicYear = updates.academicYear;
    if (updates.isLateralEntry != null) student.isLateralEntry = Boolean(updates.isLateralEntry);
    if (updates.detainedYears != null) student.detainedYears = Number(updates.detainedYears);
    if (updates.section) student.section = updates.section;
    if (updates.cgpa) student.cgpa = updates.cgpa;
    if (updates.rank) student.rank = updates.rank;
    if (updates.fatherName) student.fatherName = updates.fatherName;
    if (updates.motherName) student.motherName = updates.motherName;
    if (updates.fatherMobile) student.fatherMobile = updates.fatherMobile;
    if (updates.motherMobile) student.motherMobile = updates.motherMobile;
    if (updates.parentOccupation) student.parentOccupation = updates.parentOccupation;
    if (updates.emergencyContact) student.emergencyContact = updates.emergencyContact;

    const updateFields = {};
    const modified = student.modifiedPaths();
    const hasTopLevelBreakdown = modified.includes('feeBreakdown');
    modified.forEach(path => {
      if (path === '_id' || path === '__v') return;
      if (hasTopLevelBreakdown && path.startsWith('feeBreakdown.')) return;
      updateFields[path] = student.get(path);
    });

    const updated = Object.keys(updateFields).length > 0
      ? await Student.findOneAndUpdate(
        { _id: student._id },
        { $set: updateFields },
        { new: true, runValidators: true }
      )
      : student;

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Student record not found.' });
    }

    res.status(200).json({
      success: true,
      message: `Student "${updated.name}" updated successfully.`,
      data: updated
    });
  } catch (error) {
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern || {})[0] || 'field';
      return res.status(400).json({
        success: false,
        message: `A student with this ${field === 'studentId' ? 'Student ID' : field === 'admNo' ? 'Admission No.' : field === 'regNo' ? 'Reg No' : field} already exists.`
      });
    }
    res.status(500).json({ success: false, message: error.message || 'Server error while updating student.' });
  }
};

// @desc   Atomically record a fee payment onto the latest student record in MongoDB
// @route  POST /api/students/:id/fee-payment
exports.recordFeePayment = async (req, res) => {
  try {
    const { id } = req.params;
    const student = await findStudentByIdentifier(id);

    if (!student) {
      return res.status(404).json({ success: false, message: 'Student record not found.' });
    }

    const body = req.body || {};
    const rawFeeType = String(body.feeType || 'Tuition Fees').trim() || 'Tuition Fees';
    const rawKey = String(body.feeKey || '').trim().toLowerCase();
    const feeKey = ['tuition', 'exam', 'transport', 'misc'].includes(rawKey)
      ? rawKey
      : (rawFeeType.toLowerCase().includes('exam')
        ? 'exam'
        : rawFeeType.toLowerCase().includes('transport')
          ? 'transport'
          : rawFeeType.toLowerCase().includes('misc')
            ? 'misc'
            : 'tuition');

    const assessedAmount = toPositiveNumber(body.assessedAmount ?? body.totalAmount);
    const paidAmount = toPositiveNumber(body.paidAmount);
    const payDate = String(body.payDate || body.paymentDate || new Date().toISOString().split('T')[0]).trim();
    const paidAt = String(body.paidAt || new Date().toISOString()).trim();
    const dueDate = String(body.dueDate || '').trim();
    const receiptNo = await resolveFeeReceiptNo(body.receiptNo);
    const referenceNo = String(body.referenceNo || '').trim();
    const paymentMode = String(body.paymentMode || student.paymentMode || 'Online / UPI').trim();
    const fixedAnnualFee = toPositiveNumber(body.fixedAnnualFee);

    const sectionDefaultLabel = feeKey === 'exam'
      ? 'Exam Fees'
      : feeKey === 'transport'
        ? 'Transport Fees'
        : feeKey === 'misc'
          ? 'Miscellaneous Fees'
          : 'Tuition Fees';
    const componentName = String(body.componentName || sectionDefaultLabel).trim() || sectionDefaultLabel;

    const existingObj = student.toObject ? student.toObject() : { ...student };
    reconcileStudentFees(existingObj);
    const prevBreakdown = existingObj.feeBreakdown || {};

    const nextBreakdown = {
      tuition: { total: 0, paid: 0, pending: 0, ...(prevBreakdown.tuition || {}) },
      exam: { total: 0, paid: 0, pending: 0, ...(prevBreakdown.exam || {}) },
      transport: { total: 0, paid: 0, pending: 0, ...(prevBreakdown.transport || {}) },
      misc: { total: 0, paid: 0, pending: 0, name: 'Miscellaneous Fees', ...(prevBreakdown.misc || {}) }
    };

    let nextAllMiscItems = Array.isArray(existingObj.allMiscItems) && existingObj.allMiscItems.length > 0
      ? [...existingObj.allMiscItems]
      : (Array.isArray(prevBreakdown.misc?.items) ? [...prevBreakdown.misc.items] : []);

    if (feeKey === 'misc') {
      const prevMiscItems = normalizeSectionItemsServer(nextAllMiscItems);
      const prevItemsPaid = prevMiscItems.reduce((s, it) => s + toPositiveNumber(it.paid), 0);
      const prevMiscPaid = toPositiveNumber(prevBreakdown.misc?.paid);
      if (prevMiscPaid > prevItemsPaid) {
        const diffPaid = prevMiscPaid - prevItemsPaid;
        const prevName = prevBreakdown.misc?.name || 'Other Miscellaneous Fees';
        prevMiscItems.push({
          feeType: prevName.toLowerCase() !== componentName.toLowerCase() ? prevName : 'Other Miscellaneous Fees',
          amount: diffPaid,
          paid: diffPaid,
          balance: 0,
          status: 'Paid'
        });
      }
      nextAllMiscItems = upsertSectionItemServer(prevMiscItems, {
        feeType: componentName,
        total: assessedAmount || paidAmount,
        paid: paidAmount,
        date: payDate,
        dueDate,
        paidAt,
        receiptNo
      });
      const miscItemTotal = nextAllMiscItems.reduce((s, it) => s + toPositiveNumber(it.amount ?? it.total ?? it.paid), 0);
      const miscItemPaid = nextAllMiscItems.reduce((s, it) => s + toPositiveNumber(it.paid), 0);
      const resolvedMiscTotal = Math.max(miscItemTotal, miscItemPaid);
      nextBreakdown.misc = {
        ...nextBreakdown.misc,
        total: resolvedMiscTotal,
        paid: miscItemPaid,
        pending: Math.max(0, resolvedMiscTotal - miscItemPaid),
        name: componentName,
        items: nextAllMiscItems,
        lastPaymentDate: payDate
      };
    } else {
      const prevSection = nextBreakdown[feeKey] || {};
      const prevTotal = toPositiveNumber(prevSection.total);
      const prevPaid = toPositiveNumber(prevSection.paid);

      let seeded;
      if (feeKey === 'tuition') {
        seeded = normalizeSectionItemsServer(prevSection.items).filter(item => {
          const name = String(item?.feeType || item?.name || '').trim();
          const paid = toPositiveNumber(item?.paid);
          const currentAmount = toPositiveNumber(item?.amount ?? item?.total);
          const isAnnualPlaceholder = paid <= 0 &&
            fixedAnnualFee > 0 &&
            currentAmount >= fixedAnnualFee &&
            /^(tuition|tuition fees?|course fees?|annual fees?)$/i.test(name);
          return !isAnnualPlaceholder;
        });
        const itemizedPaid = seeded.reduce((sum, item) => sum + toPositiveNumber(item.paid), 0);
        const unitemizedPaid = Math.max(0, prevPaid - itemizedPaid);
        if (unitemizedPaid > 0) {
          seeded = upsertSectionItemServer(seeded, {
            feeType: 'Previously recorded tuition payments',
            total: unitemizedPaid,
            paid: unitemizedPaid
          });
        }
      } else {
        seeded = normalizeSectionItemsServer(prevSection.items);
        if (seeded.length === 0 && (prevTotal > 0 || prevPaid > 0)) {
          const openingTotal = Math.max(prevTotal, prevPaid);
          seeded = [{
            feeType: String(prevSection.name || sectionDefaultLabel).trim() || sectionDefaultLabel,
            amount: openingTotal,
            paid: prevPaid,
            balance: Math.max(0, openingTotal - prevPaid),
            status: prevPaid > 0 && prevPaid >= openingTotal ? 'Paid' : (prevPaid > 0 ? 'Partial' : 'Pending')
          }];
        }
      }

      const updatedItems = upsertSectionItemServer(seeded, {
        feeType: componentName,
        total: assessedAmount,
        paid: paidAmount,
        date: payDate,
        dueDate: dueDate || prevSection.dueDate || (feeKey === 'tuition' ? existingObj.dueDate || '' : ''),
        paidAt,
        receiptNo
      });

      const itemsTotal = updatedItems.reduce((s, it) => s + toPositiveNumber(it.amount), 0);
      const itemsPaid = updatedItems.reduce((s, it) => s + toPositiveNumber(it.paid), 0);
      const nextPaid = Math.max(prevPaid + paidAmount, itemsPaid);
      const nextTotal = feeKey === 'tuition'
        ? Math.max(prevTotal, fixedAnnualFee, assessedAmount, itemsTotal, nextPaid)
        : Math.max(prevTotal, assessedAmount, itemsTotal, nextPaid);

      nextBreakdown[feeKey] = {
        ...prevSection,
        total: nextTotal,
        paid: nextPaid,
        pending: Math.max(0, nextTotal - nextPaid),
        name: feeKey === 'tuition' ? 'Tuition Fees' : componentName,
        items: updatedItems,
        lastPaymentDate: payDate,
        ...(feeKey === 'tuition' && body.tuitionScholarshipId && body.tuitionScholarshipId !== 'none'
          ? {
              scholarshipApplied: true,
              scholarshipId: String(body.tuitionScholarshipId),
              scholarshipLabel: String(body.tuitionScholarshipLabel || ''),
              scholarshipPercent: body.tuitionScholarshipPercent ?? null
            }
          : {}),
        ...(dueDate ? { dueDate } : {})
      };
    }

    const reconciled = reconcileStudentFees({
      totalFee: existingObj.totalFee,
      paidFee: existingObj.paidFee,
      pendingFee: existingObj.pendingFee,
      manualTotalEdit: false,
      feeBreakdown: nextBreakdown
    });

    const nextHistory = Array.isArray(existingObj.paymentHistory) ? [...existingObj.paymentHistory] : [];
    if (paidAmount > 0) {
      nextHistory.push({
        amount: paidAmount,
        date: payDate,
        paidAt,
        feeKey,
        feeType: componentName || rawFeeType,
        paymentMode,
        receiptNo,
        referenceNo
      });
    }

    const finalTotalFee = toPositiveNumber(reconciled.totalFee);
    const finalPaidFee = toPositiveNumber(reconciled.paidFee);
    const finalPendingFee = Math.max(0, finalTotalFee - finalPaidFee);
    const finalFeeStatus = resolveFeeStatus('', finalPaidFee, finalTotalFee, finalPendingFee);

    const updateFields = {
      feeBreakdown: reconciled.feeBreakdown,
      allMiscItems: nextAllMiscItems,
      paymentHistory: nextHistory,
      totalFee: finalTotalFee,
      paidFee: finalPaidFee,
      pendingFee: finalPendingFee,
      manualTotalEdit: false,
      feeStatus: finalFeeStatus,
      feeType: rawFeeType,
      lastPaymentDate: payDate,
      paymentMode
    };

    if (receiptNo) updateFields.receiptNo = receiptNo;
    if (referenceNo) updateFields.referenceNo = referenceNo;
    if (dueDate) updateFields.dueDate = dueDate;
    if (body.department) updateFields.department = String(body.department).trim();
    if (body.course) updateFields.course = String(body.course).trim();
    if (body.year) updateFields.year = String(body.year).trim();
    if (body.sem) updateFields.sem = String(body.sem).trim();
    if (body.batch) updateFields.batch = String(body.batch).replace('–', '-').trim();
    if (body.academicYear) updateFields.academicYear = String(body.academicYear).trim();
    if (feeKey === 'tuition') {
      if (body.baseAmount !== undefined) updateFields.baseAmount = Number(body.baseAmount) || 0;
      if (body.uniformFee !== undefined) updateFields.uniformFee = Number(body.uniformFee) || 0;
      if (body.bookFee !== undefined) updateFields.bookFee = Number(body.bookFee) || 0;
      if (body.fine !== undefined) updateFields.fine = Number(body.fine) || 0;
    }
    if (feeKey === 'transport') {
      if (body.routeStop !== undefined) updateFields.routeStop = String(body.routeStop || '');
      if (body.vehicleNo !== undefined) updateFields.vehicleNo = String(body.vehicleNo || '');
      if (body.driverName !== undefined) updateFields.driverName = String(body.driverName || '');
      if (body.dailyPetrol !== undefined) updateFields.dailyPetrol = String(body.dailyPetrol || '');
      if (body.mileage !== undefined) updateFields.mileage = String(body.mileage || '');
    }

    const updated = await Student.findOneAndUpdate(
      { _id: student._id },
      { $set: updateFields },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Student record not found.' });
    }

    const responseObj = updated.toObject ? updated.toObject() : { ...updated };
    reconcileStudentFees(responseObj);
    responseObj.feeStatus = resolveFeeStatus(responseObj.feeStatus, responseObj.paidFee, responseObj.totalFee, responseObj.pendingFee);

    return res.status(200).json({
      success: true,
      message: `Fee payment recorded for "${responseObj.name}".`,
      data: responseObj,
      receiptNo
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || 'Server error while recording fee payment.' });
  }
};

// @desc   Delete student
// @route  DELETE /api/students/:id
exports.deleteStudent = async (req, res) => {
  try {
    const { id } = req.params;
    let deleted = null;

    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      deleted = await Student.findByIdAndDelete(id);
    }
    if (!deleted) {
      deleted = await Student.findOneAndDelete({
        $or: [
          { regNo: id.toUpperCase() },
          { studentId: id.toUpperCase() },
          { admNo: id.toUpperCase() }
        ]
      });
    }

    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Student record not found.' });
    }

    res.status(200).json({
      success: true,
      message: `Student "${deleted.name}" (${deleted.regNo || deleted.studentId}) deleted successfully.`
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc   Bulk delete students
// @route  POST /api/students/bulk-delete
// @route  DELETE /api/students/bulk
exports.bulkDeleteStudents = async (req, res) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'No student IDs provided for deletion.' });
    }

    const objectIds = [];
    const stringKeys = [];

    ids.forEach(id => {
      if (!id) return;
      const strId = String(id).trim();
      if (strId.match(/^[0-9a-fA-F]{24}$/)) {
        try {
          objectIds.push(new mongoose.Types.ObjectId(strId));
        } catch (_) { }
      }
      stringKeys.push(strId);
      stringKeys.push(strId.toUpperCase());
    });

    const conditions = [];
    if (objectIds.length > 0) {
      conditions.push({ _id: { $in: objectIds } });
    }
    if (stringKeys.length > 0) {
      conditions.push({ regNo: { $in: stringKeys } });
      conditions.push({ studentId: { $in: stringKeys } });
      conditions.push({ admNo: { $in: stringKeys } });
      conditions.push({ rollNo: { $in: stringKeys } });
    }

    if (conditions.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid student identifiers provided.' });
    }

    const deleteResult = await Student.deleteMany({ $or: conditions });

    res.status(200).json({
      success: true,
      message: `Successfully deleted ${deleteResult.deletedCount || 0} student(s).`,
      deletedCount: deleteResult.deletedCount || 0
    });
  } catch (error) {
    console.error('Error in bulkDeleteStudents:', error);
    res.status(500).json({ success: false, message: error.message || 'Error deleting students in bulk.' });
  }
};

// @desc   Get student credentials (Super Admin Exclusive)
// @route  GET /api/students/:id/credentials
exports.getStudentCredentials = async (req, res) => {
  try {
    const { id } = req.params;
    let student = null;

    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      student = await Student.findById(id);
    }
    if (!student) {
      student = await Student.findOne({
        $or: [
          { regNo: id.toUpperCase() },
          { studentId: id.toUpperCase() },
          { admNo: id.toUpperCase() }
        ]
      });
    }

    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    const regNo = student.regNo || student.studentId;
    const loginId = regNo;
    const password = student.dob || `${regNo.toLowerCase()}@2026`;

    res.status(200).json({
      success: true,
      credentials: {
        regNo: regNo,
        studentId: regNo,
        rollNo: student.rollNo || '—',
        year: student.year || '1st Year',
        loginId: loginId,
        admNo: student.admNo,
        name: student.name,
        department: student.department,
        course: student.course,
        sem: student.sem,
        dob: student.dob,
        phone: student.phone,
        email: student.email,
        loginUsername: loginId,
        alternateLogin: student.rollNo || student.admNo,
        defaultPasscode: password,
        attendance: student.attendance,
        feeStatus: student.feeStatus,
        status: student.status,
        aadhaar: student.aadhaar || '—',
        pan: student.pan || '—',
        bankAccountNo: student.bankAccountNo || '—',
        bankName: student.bankName || '—',
        ifscCode: student.ifscCode || '—',
        bankBranch: student.bankBranch || '—',
        drivingLicense: student.drivingLicense || '—',
        emisNumber: student.emisNumber || '—',
        tenthMarks: student.tenthMarks || '—',
        twelfthMarks: student.twelfthMarks || '—',
        nationality: student.nationality || 'Indian',
        caste: student.caste || '—',
        religion: student.religion || 'Hindu',
        donation: student.donation || 'Nil'
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Helper: Format Excel dates properly (handles serial numbers, strings, and Date objects)
function formatExcelDate(val) {
  if (!val) return '';
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof val === 'number') {
    try {
      const date = new Date(Math.round((val - 25569) * 86400 * 1000));
      if (!isNaN(date.getTime())) {
        const y = date.getUTCFullYear();
        const m = String(date.getUTCMonth() + 1).padStart(2, '0');
        const d = String(date.getUTCDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
      }
    } catch (_) { }
  }
  return String(val).trim();
}

// Helper: Normalize Excel / CSV row data with ultra-flexible column names
function normalizeStudentRow(rawRow) {
  if (!rawRow || typeof rawRow !== 'object') return null;
  const norm = {};
  for (const [key, val] of Object.entries(rawRow)) {
    if (val === undefined || val === null) continue;
    const cleanKey = key.toString().toLowerCase().replace(/[^a-z0-9]/g, '');
    norm[cleanKey] = val;
  }

  const getVal = (...keys) => {
    // 1. Exact match on cleaned key
    for (const k of keys) {
      const clean = k.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (norm[clean] !== undefined && norm[clean] !== null && String(norm[clean]).trim() !== '') {
        return norm[clean];
      }
    }
    // 2. Partial match ONLY if key has at least 4 characters to avoid false hits
    for (const k of keys) {
      const clean = k.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (clean.length < 4) continue;
      for (const [actualKey, actualVal] of Object.entries(norm)) {
        if (actualKey.includes(clean) && actualVal !== undefined && actualVal !== null && String(actualVal).trim() !== '') {
          return actualVal;
        }
      }
    }
    return '';
  };

  // 1. Student Name: Explicitly avoid Department Name, HOD Name, College, University, Parent, Bank, etc.
  let name = String(getVal(
    'studentnameasoncertificate', 'studentname', 'nameofstudent', 'nameofthestudent',
    'candidatename', 'nameofcandidate', 'pupilname', 'fullname'
  )).trim();

  // If still empty, check if any column header has "name" in it, strictly excluding non-student columns
  if (!name) {
    for (const [k, v] of Object.entries(rawRow)) {
      if (v === undefined || v === null || String(v).trim() === '') continue;
      const ck = k.toString().toLowerCase().replace(/[^a-z0-9]/g, '');
      if (
        ck.includes('name') &&
        !ck.includes('department') &&
        !ck.includes('dept') &&
        !ck.includes('hod') &&
        !ck.includes('university') &&
        !ck.includes('institute') &&
        !ck.includes('college') &&
        !ck.includes('school') &&
        !ck.includes('father') &&
        !ck.includes('mother') &&
        !ck.includes('parent') &&
        !ck.includes('guardian') &&
        !ck.includes('spouse') &&
        !ck.includes('bank')
      ) {
        name = String(v).trim();
        break;
      }
    }
  }

  // Skip title banners, institutional headers, or empty rows
  if (!name || name.toLowerCase().includes('college') || name.toLowerCase().includes('university') || name.toLowerCase().includes('department of') || name.toUpperCase() === 'HIGHER EDUCATION DEPARTMENT') {
    return null;
  }

  // 2. Department & Course mapping:
  // In DCE / government reports, 'Department Name' is often 'HIGHER EDUCATION DEPARTMENT'.
  // The actual college department is in 'Branch / Specialization' or 'Course'.
  let rawBranch = String(getVal('branchspecialization', 'specialization', 'branch', 'major', 'discipline')).trim();
  let course = String(getVal('course', 'degree', 'programme') || 'Undergraduate').trim();
  let courseAdmitted = String(getVal('courseadmitted', 'admittedcourse') || course).trim();

  let department = 'General';
  const branchUpper = (rawBranch || '').toUpperCase();
  if (branchUpper.includes('COMPUTER SCIENCE')) {
    department = 'Computer Science';
  } else if (branchUpper.includes('ARTIFICIAL INTELLIGENCE')) {
    department = 'Artificial Intelligence';
  } else if (branchUpper.includes('COMMERCE')) {
    department = 'Commerce';
  } else if (branchUpper.includes('BUSINESS ADMINISTRATION') || branchUpper.includes('MANAGEMENT')) {
    department = 'Management';
  } else if (branchUpper.includes('CRIMINOLOGY')) {
    department = 'Criminology and Forensic Science';
  } else if (rawBranch) {
    department = rawBranch;
  } else {
    // If no branch, check course
    const courseUpper = course.toUpperCase();
    if (courseUpper.includes('COMMERCE') || courseUpper === 'B.COM') department = 'Commerce';
    else if (courseUpper.includes('B.B.A') || courseUpper.includes('BUSINESS')) department = 'Management';
    else if (courseUpper.includes('B.SC')) department = 'Computer Science';
    else {
      const explicitDept = String(getVal('department', 'dept')).trim();
      if (explicitDept && !explicitDept.toUpperCase().includes('HIGHER EDUCATION')) {
        department = explicitDept;
      }
    }
  }

  // 3. Identification: EMIS ID, UMIS ID, Reg No, Roll No, Adm No
  const emisNumber = String(getVal('studentemisid', 'emisid', 'emisnumber', 'emis')).trim();
  const umisNumber = String(getVal('referenceumisid', 'umisid', 'umisnumber', 'umis')).trim();
  const regRollRaw = String(getVal('registrationrollnumber', 'registrationnumber', 'registerno', 'regno', 'rollno', 'rollnumber')).trim();

  let regNo = '';
  let rollNo = '';
  if (regRollRaw.length >= 12 && /^\d+$/.test(regRollRaw)) {
    // 17-digit or long numeric registration number (e.g. Manonmaniam Sundaranar University register no)
    regNo = regRollRaw;
  } else if (regRollRaw.startsWith('VC') && regRollRaw.length >= 6) {
    rollNo = regRollRaw;
  } else if (regRollRaw) {
    rollNo = regRollRaw;
  }

  // If regNo is still empty, use Student EMIS ID
  if (!regNo && emisNumber) {
    regNo = emisNumber;
  }

  // Date of Admission vs Admission Number
  const rawDoa = getVal('dateofadmission', 'admissiondate', 'doa', 'doadm');
  const dateOfAdmission = formatExcelDate(rawDoa);
  let admNo = String(getVal('counsellingadmissionnumber', 'admissionnumber', 'admissionno', 'admno')).trim().toUpperCase();
  if (admNo.includes('/') || (admNo.includes('-') && admNo.length === 10)) {
    admNo = '';
  }

  // 4. Academic Year — stored EXACTLY as the "Academic Year" column in the Excel sheet.
  const academicYear = String(getVal('academicyear', 'session') || '2025-2026').replace('–', '-').trim();

  // 5. Year of study & Semester — read from "Year of study" column in the Excel sheet.
  //   "Year of study"  → numeric: 1, 2, 3 …   stored as label e.g. "1st Year"
  //   "Academic Year"  → e.g. "2024-2025"      stored as-is
  //   batch            = academicYear (exact "Academic Year" value — no dynamic derivation)

  const rawYearOfStudy = String(getVal('yearofstudy', 'yearofcoursecompleted', 'classyear', 'year') || '1').trim();
  const yearNumRaw = parseInt(rawYearOfStudy, 10);
  const yearNum = isNaN(yearNumRaw) ? 1 : yearNumRaw;

  // Year label — e.g. 1 → "1st Year", 2 → "2nd Year"
  const yearSuffixes = ['st', 'nd', 'rd'];
  const yearSuffix = yearNum <= 3 ? (yearSuffixes[yearNum - 1] || 'th') : 'th';
  const year = `${yearNum}${yearSuffix} Year`;

  // Semester — odd semester (start of academic year)
  const semNum = (yearNum - 1) * 2 + 1;
  const semSuffix = semNum === 1 ? 'st' : semNum === 2 ? 'nd' : semNum === 3 ? 'rd' : 'th';
  const sem = `${semNum}${semSuffix} Sem`;

  // Batch = exact "Academic Year" from the Excel sheet (e.g. "2024-2025")
  const batch = academicYear;

  // 6. Section: ONLY match exact 'section' or 'sec', NEVER 'fathersoccupation'
  let section = String(norm['section'] || norm['sec'] || 'A').trim();
  if (section.length > 3 || section.toLowerCase().includes('wage') || section.toLowerCase().includes('employ')) {
    section = 'A';
  }

  // 7. Personal & Demographic info
  const rawGender = String(getVal('gender', 'sex') || '').trim();
  let gender = 'Male';
  if (rawGender) {
    if (rawGender.toLowerCase().startsWith('f') || rawGender.toLowerCase() === 'w') {
      gender = 'Female';
    } else {
      gender = 'Male';
    }
  }

  const dobRaw = getVal('studentdateofbirth', 'dob', 'dateofbirth', 'birthdate', 'birth', 'd.o.b', 'date_of_birth', 'borndate');
  const dob = formatExcelDate(dobRaw);
  const bloodGroup = String(getVal('bloodgroup', 'blood', 'bg') || 'O+').trim();
  const phone = String(getVal('mobilenumber', 'phone', 'mobile', 'mobileno', 'phonenumber', 'contact', 'contactno', 'cell', 'studentmobile', 'parentphone', 'fathermobile', 'tel', 'whatsapp')).trim();
  const email = String(getVal('emailid', 'email', 'mail')).trim().toLowerCase();

  const fatherName = String(getVal('fathername', 'fathersname', 'father')).trim();
  const motherName = String(getVal('mothersname', 'mothername', 'mother')).trim();
  const fatherOccupation = String(getVal('fathersoccupationsector', 'fatheroccupation', 'parentoccupation')).trim();
  const motherOccupation = String(getVal('mothersoccupationsector', 'motheroccupation')).trim();
  const fatherMobile = String(getVal('parentspouseguardianmobilenumber', 'fathermobile', 'fatherphone', 'parentphone', 'parentmobile', 'parentsphone')).trim();
  const motherMobile = String(getVal('mothermobile', 'motherphone')).trim();
  const parentEmail = String(getVal('parentemail')).trim();
  const annualIncome = String(getVal('annualfamilyincomeinrs', 'annualincome', 'income')).trim();

  const address = String(getVal('permanentaddress', 'communicationaddress', 'address', 'commaddress', 'street')).trim();
  const city = String(getVal('city', 'permanentaddressdistrict', 'districtname', 'town', 'native')).trim();
  const state = String(getVal('state') || 'Tamil Nadu').trim();
  const pinCode = String(getVal('pincode', 'pin', 'postalcode', 'zip')).trim();
  const caste = String(getVal('caste')).trim();
  const community = String(getVal('community', 'castecommunity') || 'BC').trim();
  const religion = String(getVal('religion') || 'Hindu').trim();
  const nationality = String(getVal('nationality') || 'Indian').trim();
  const tenthMarks = String(getVal('tenthmarks', '10thmarks', 'sslcmarks', '10th')).trim();
  const tenthPercentage = String(getVal('tenthpercentage', '10thpercentage', '10thpercent')).trim();
  const twelfthMarks = String(getVal('twelfthmarks', '12thmarks', 'hscmarks', '12th')).trim();
  const twelfthPercentage = String(getVal('twelfthpercentage', '12thpercentage', '12thpercent')).trim();
  const cgpa = String(getVal('cgpa', 'gpa') || '').trim();
  const rawAtt = getVal('attendance', 'attendancepercent');
  const attendance = rawAtt !== '' && !isNaN(Number(rawAtt)) ? Number(rawAtt) : 85;
  const rawFeeStatus = String(getVal('feestatus', 'feesstatus') || 'Pending').trim().toLowerCase();
  let feeStatus = 'Pending';
  if (rawFeeStatus.includes('paid') || rawFeeStatus === 'cleared' || rawFeeStatus === 'yes' || rawFeeStatus === 'done') {
    feeStatus = 'Paid';
  } else if (rawFeeStatus.includes('partial')) {
    feeStatus = 'Partial';
  } else if (rawFeeStatus.includes('overdue')) {
    feeStatus = 'Overdue';
  }

  // Sanitize student status
  const currentStatus = String(getVal('studentcurrentstatus', 'studentstatus', 'enrollmentstatus', 'academicstatus', 'status') || '').toLowerCase();
  let status = 'Active';
  if (currentStatus.includes('discontinue') || currentStatus.includes('inactive') || currentStatus.includes('dropped')) {
    status = 'Inactive';
  } else if (currentStatus.includes('absent') || currentStatus.includes('suspend')) {
    status = 'Suspended';
  } else {
    status = 'Active';
  }

  const cleanTextNo = (val) => {
    if (!val || typeof val !== 'string') return '';
    const s = val.trim();
    if (s.startsWith('data:image/') || s.startsWith('http://') || s.startsWith('https://') || s.startsWith('DATA:IMAGE/')) return '';
    return s;
  };

  const aadhaar = cleanTextNo(String(getVal('aadhaarnumber', 'aadhaarno', 'aadharno', 'aadhaar', 'aadhar', 'uid'))).replace(/\s+/g, '');
  const pan = cleanTextNo(String(getVal('panno', 'pan'))).toUpperCase();
  const incomeCertNo = cleanTextNo(String(getVal('incomecertno', 'incomecert', 'incomecertificate', 'incomeno', 'annualincomecert')));
  const drivingLicense = cleanTextNo(String(getVal('drivinglicenseno', 'drivinglicenceno', 'dlno', 'drivinglicense', 'drivinglicence', 'license', 'licence'))).toUpperCase();
  const bankAccountNo = cleanTextNo(String(getVal('accountnumber', 'bankaccountno', 'accountno')));
  const ifscCode = cleanTextNo(String(getVal('ifsccode', 'ifsc'))).toUpperCase();
  const bankName = cleanTextNo(String(getVal('bankname', 'bank')));
  const bankBranch = cleanTextNo(String(getVal('bankbranch', 'branchname')));

  const isImageValue = (v) => {
    if (!v || typeof v !== 'string') return false;
    const s = v.trim();
    return s.startsWith('data:image/') || s.startsWith('http://') || s.startsWith('https://') || s.startsWith('/uploads/') || s.startsWith('blob:');
  };

  const getDocImage = (key, ...aliases) => {
    if (isImageValue(rawRow[key])) return rawRow[key].trim();
    for (const a of aliases) {
      if (isImageValue(rawRow[a])) return rawRow[a].trim();
    }
    for (const a of [key, ...aliases]) {
      const v = getVal(a);
      if (isImageValue(v)) return String(v).trim();
    }
    return '';
  };

  // Document Images (Base64 data URIs or image URLs only)
  const photo = getDocImage('photo', 'studentphoto', 'photoimage', 'passportphoto', 'image', 'profilephoto');
  const docAadhaar = getDocImage('docAadhaar', 'aadhaarcardimage', 'aadhaarimage', 'aadhardocument', 'aadhaardoc', 'aadharimage');
  const docPan = getDocImage('docPan', 'pancardimage', 'panimage', 'pandocument', 'pandoc');
  const docIncomeCert = getDocImage('docIncomeCert', 'incomecertificateimage', 'incomecertimage', 'incomecertificatedoc', 'incomecertdoc');
  const docDrivingLicense = getDocImage('docDrivingLicense', 'drivinglicenceimage', 'drivinglicenseimage', 'drivinglicencedoc', 'drivinglicensedoc', 'dlimage', 'dldoc');
  const doc10th = getDocImage('doc10th', '10thmarksheetimage', '10thmarksheet', '10thimage', '10thdoc', 'sslcimage', 'sslcdoc');
  const doc12th = getDocImage('doc12th', '12thmarksheetimage', '12thmarksheet', '12thimage', '12thdoc', 'hscimage', 'hscdoc');

  return {
    name,
    regNo,
    rollNo,
    admNo,
    emisNumber,
    umisNumber,
    department,
    course,
    courseAdmitted,
    dateOfAdmission: dateOfAdmission || '',
    sem,
    year,
    batch,
    academicYear,
    section,
    gender,
    dob,
    bloodGroup,
    phone,
    email,
    fatherName,
    motherName,
    fatherOccupation,
    motherOccupation,
    fatherMobile,
    motherMobile,
    parentOccupation: fatherOccupation,
    parentEmail,
    annualIncome,
    address,
    city,
    state,
    pinCode,
    caste,
    community,
    casteCommunity: community,
    religion,
    nationality,
    nationalityReligion: `${nationality} & ${religion}`,
    tenthMarks,
    tenthPercentage,
    twelfthMarks,
    twelfthPercentage,
    cgpa,
    attendance,
    feeStatus,
    status,
    aadhaar,
    pan,
    bankAccountNo,
    ifscCode,
    bankName,
    bankBranch,
    incomeCertNo,
    drivingLicense,
    photo,
    docAadhaar,
    docPan,
    docIncomeCert,
    docDrivingLicense,
    doc10th,
    doc12th
  };
}

// Helper: Smart Excel sheet parser that finds the header row automatically
function extractRowsFromWorksheet(worksheet) {
  const rawMatrix = xlsx.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
  if (!rawMatrix || rawMatrix.length === 0) return [];

  let headerRowIndex = 0;
  for (let r = 0; r < Math.min(rawMatrix.length, 12); r++) {
    const row = rawMatrix[r];
    if (Array.isArray(row)) {
      const rowStr = row.map(c => String(c).toLowerCase().replace(/[^a-z0-9]/g, '')).join(' ');
      if (
        (rowStr.includes('name') && (rowStr.includes('reg') || rowStr.includes('roll') || rowStr.includes('adm') || rowStr.includes('dept') || rowStr.includes('gender') || rowStr.includes('photo') || rowStr.includes('aadhaar'))) ||
        (rowStr.includes('student') && (rowStr.includes('roll') || rowStr.includes('reg') || rowStr.includes('name')))
      ) {
        headerRowIndex = r;
        break;
      }
    }
  }

  const rows = xlsx.utils.sheet_to_json(worksheet, {
    range: headerRowIndex,
    defval: ''
  });

  return rows;
}

// Helper: Extract student rows along with embedded drawings, cell images, and media
async function extractStudentsWithImages(workbookBuffer) {
  const workbook = xlsx.read(workbookBuffer, { type: 'buffer', cellDates: true });
  if (!workbook.SheetNames || workbook.SheetNames.length === 0) return [];

  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];

  const rawMatrix = xlsx.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
  if (!rawMatrix || rawMatrix.length === 0) return [];

  let headerRowIndex = 0;
  for (let r = 0; r < Math.min(rawMatrix.length, 12); r++) {
    const row = rawMatrix[r];
    if (Array.isArray(row)) {
      const rowStr = row.map(c => String(c).toLowerCase().replace(/[^a-z0-9]/g, '')).join(' ');
      if (
        (rowStr.includes('name') && (rowStr.includes('reg') || rowStr.includes('roll') || rowStr.includes('adm') || rowStr.includes('dept') || rowStr.includes('gender') || rowStr.includes('photo') || rowStr.includes('aadhaar'))) ||
        (rowStr.includes('student') && (rowStr.includes('roll') || rowStr.includes('reg') || rowStr.includes('name')))
      ) {
        headerRowIndex = r;
        break;
      }
    }
  }

  const headerColumns = Array.isArray(rawMatrix[headerRowIndex])
    ? rawMatrix[headerRowIndex].map(c => String(c || '').trim())
    : [];

  const rows = xlsx.utils.sheet_to_json(worksheet, {
    range: headerRowIndex,
    defval: ''
  });

  if (!rows || rows.length === 0) return [];

  // Extract embedded images by row and column
  const imagesByRowCol = {};
  const setImg = (r, c, dataUri) => {
    if (!imagesByRowCol[r]) imagesByRowCol[r] = {};
    imagesByRowCol[r][c] = dataUri;
  };

  // 1. Primary: AdmZip parser for media, drawing XML & cell images
  try {
    const zip = new AdmZip(workbookBuffer);
    const zipEntries = zip.getEntries();

    const mediaMap = {};
    for (const entry of zipEntries) {
      if (entry.entryName.startsWith('xl/media/')) {
        const fileName = entry.entryName.split('/').pop();
        const ext = fileName.split('.').pop().toLowerCase();
        const mime = ext === 'png' ? 'image/png' : (ext === 'jpg' || ext === 'jpeg') ? 'image/jpeg' : (ext === 'webp' ? 'image/webp' : 'application/octet-stream');
        const base64Data = entry.getData().toString('base64');
        mediaMap[fileName] = `data:${mime};base64,${base64Data}`;
      }
    }

    if (Object.keys(mediaMap).length > 0) {
      const drawingRels = {};
      for (const entry of zipEntries) {
        if (entry.entryName.startsWith('xl/drawings/_rels/')) {
          const text = entry.getData().toString('utf8');
          const relTagRegex = /<Relationship\b([^>]+)\/?>/g;
          let rMatch;
          while ((rMatch = relTagRegex.exec(text)) !== null) {
            const attrs = rMatch[1];
            const idM = attrs.match(/Id="([^"]+)"/);
            const targetM = attrs.match(/Target="([^"]+)"/);
            if (idM && targetM) {
              const id = idM[1];
              const fileName = targetM[1].split('/').pop();
              drawingRels[id] = fileName;
            }
          }
        }
      }

      for (const entry of zipEntries) {
        if (entry.entryName.startsWith('xl/drawings/') && entry.entryName.endsWith('.xml') && !entry.entryName.includes('/_rels/')) {
          const xml = entry.getData().toString('utf8');
          const anchorRegex = /<(?:xdr:)?(?:oneCellAnchor|twoCellAnchor)[^>]*>([\s\S]*?)<\/(?:xdr:)?(?:oneCellAnchor|twoCellAnchor)>/g;
          let aMatch;
          while ((aMatch = anchorRegex.exec(xml)) !== null) {
            const block = aMatch[1];
            const colMatch = block.match(/<(?:xdr:)?col>(\d+)<\/(?:xdr:)?col>/);
            const rowMatch = block.match(/<(?:xdr:)?row>(\d+)<\/(?:xdr:)?row>/);
            const blipMatch = block.match(/(?:<a:blip|<blip)[^>]+(?:r:embed|embed)="([^"]+)"/);

            if (colMatch && rowMatch && blipMatch) {
              const col = parseInt(colMatch[1], 10);
              const row = parseInt(rowMatch[1], 10);
              const rId = blipMatch[1];
              const fileName = drawingRels[rId];
              if (fileName && mediaMap[fileName] && (!imagesByRowCol[row] || !imagesByRowCol[row][col])) {
                setImg(row, col, mediaMap[fileName]);
              }
            }
          }
        }
      }
    }
  } catch (zipErr) {
    console.warn('AdmZip parser error:', zipErr.message);
  }

  // 2. Secondary: ExcelJS parser for drawings & anchored images (safe fallback)
  try {
    const ejWb = new ExcelJS.Workbook();
    await ejWb.xlsx.load(workbookBuffer);
    const ejWs = ejWb.worksheets[0];
    if (ejWs && typeof ejWs.getImages === 'function') {
      const ejImages = ejWs.getImages();
      for (const img of ejImages) {
        try {
          const imgObj = ejWb.getImage(img.imageId);
          if (imgObj && imgObj.buffer) {
            const ext = (imgObj.extension || 'png').toLowerCase();
            const mime = ext === 'png' ? 'image/png' : (ext === 'jpg' || ext === 'jpeg') ? 'image/jpeg' : (ext === 'webp' ? 'image/webp' : 'application/octet-stream');
            const dataUri = `data:${mime};base64,${imgObj.buffer.toString('base64')}`;

            const r = (img.range?.tl?.nativeRow !== undefined) ? img.range.tl.nativeRow : (img.range?.tl?.row !== undefined ? Math.floor(img.range.tl.row) : -1);
            const c = (img.range?.tl?.nativeCol !== undefined) ? img.range.tl.nativeCol : (img.range?.tl?.col !== undefined ? Math.floor(img.range.tl.col) : -1);

            if (r >= 0 && c >= 0 && (!imagesByRowCol[r] || !imagesByRowCol[r][c])) {
              setImg(r, c, dataUri);
            }
          }
        } catch (e) {
          // ignore single image read error
        }
      }
    }
  } catch (ejErr) {
    // ExcelJS error caught safely
  }

  // Map column index to student document field name
  const colDocFieldMap = {};

  // Pass 1: Prioritize explicit image columns
  headerColumns.forEach((colName, cIdx) => {
    if (!colName) return;
    const clean = colName.toLowerCase().replace(/[^a-z0-9]/g, '');

    if (clean.includes('photo') || clean.includes('avatar') || clean.includes('passport') || clean.includes('profilepic') || clean.includes('profilephoto')) {
      colDocFieldMap[cIdx] = 'photo';
    } else if ((clean.includes('aadhaar') || clean.includes('aadhar')) && clean.includes('image')) {
      colDocFieldMap[cIdx] = 'docAadhaar';
    } else if (clean.includes('pan') && clean.includes('image')) {
      colDocFieldMap[cIdx] = 'docPan';
    } else if (clean.includes('income') && clean.includes('image')) {
      colDocFieldMap[cIdx] = 'docIncomeCert';
    } else if ((clean.includes('driving') || clean.includes('licence') || clean.includes('license') || clean.includes('dl')) && clean.includes('image')) {
      colDocFieldMap[cIdx] = 'docDrivingLicense';
    } else if ((clean.includes('10th') || clean.includes('sslc') || clean.includes('tenth') || clean.includes('xstd')) && clean.includes('image')) {
      colDocFieldMap[cIdx] = 'doc10th';
    } else if ((clean.includes('12th') || clean.includes('hsc') || clean.includes('twelfth') || clean.includes('xiistd') || clean.includes('plus2')) && clean.includes('image')) {
      colDocFieldMap[cIdx] = 'doc12th';
    }
  });

  // Pass 2: Fallback for sheets without explicit 'image' in the header title
  const mappedFields = new Set(Object.values(colDocFieldMap));
  headerColumns.forEach((colName, cIdx) => {
    if (!colName || colDocFieldMap[cIdx]) return;
    const clean = colName.toLowerCase().replace(/[^a-z0-9]/g, '');

    if (!mappedFields.has('docAadhaar') && (clean.includes('aadhaar') || clean.includes('aadhar')) && !clean.includes('no') && !clean.includes('num')) {
      colDocFieldMap[cIdx] = 'docAadhaar';
      mappedFields.add('docAadhaar');
    } else if (!mappedFields.has('docPan') && clean.includes('pan') && !clean.includes('no') && !clean.includes('num')) {
      colDocFieldMap[cIdx] = 'docPan';
      mappedFields.add('docPan');
    } else if (!mappedFields.has('docIncomeCert') && clean.includes('income') && !clean.includes('no') && !clean.includes('num')) {
      colDocFieldMap[cIdx] = 'docIncomeCert';
      mappedFields.add('docIncomeCert');
    } else if (!mappedFields.has('docDrivingLicense') && (clean.includes('driving') || clean.includes('licence') || clean.includes('license') || clean.includes('dl')) && !clean.includes('no') && !clean.includes('num')) {
      colDocFieldMap[cIdx] = 'docDrivingLicense';
      mappedFields.add('docDrivingLicense');
    } else if (!mappedFields.has('doc10th') && (clean.includes('10th') || clean.includes('sslc') || clean.includes('tenth')) && (clean.includes('sheet') || clean.includes('upload') || clean.includes('doc'))) {
      colDocFieldMap[cIdx] = 'doc10th';
      mappedFields.add('doc10th');
    } else if (!mappedFields.has('doc12th') && (clean.includes('12th') || clean.includes('hsc') || clean.includes('twelfth')) && (clean.includes('sheet') || clean.includes('upload') || clean.includes('doc'))) {
      colDocFieldMap[cIdx] = 'doc12th';
      mappedFields.add('doc12th');
    }
  });

  // Prepare ordered list per column for fallback row-sequence matching
  const colOrderedList = {};
  for (const [rStr, cols] of Object.entries(imagesByRowCol)) {
    const r = parseInt(rStr, 10);
    if (r <= headerRowIndex) continue;
    for (const [cStr, dataUri] of Object.entries(cols)) {
      const c = parseInt(cStr, 10);
      if (!colOrderedList[c]) colOrderedList[c] = [];
      colOrderedList[c].push({ row: r, dataUri });
    }
  }
  for (const c of Object.keys(colOrderedList)) {
    colOrderedList[c].sort((a, b) => a.row - b.row);
  }

  // Attach images to student rows
  const enrichedRows = rows.map((rowObj, rowIdx) => {
    const sheetRow = headerRowIndex + 1 + rowIdx;
    const enriched = { ...rowObj };

    const directImages = imagesByRowCol[sheetRow] || imagesByRowCol[sheetRow + 1] || imagesByRowCol[sheetRow - 1];

    for (const [cStr, docField] of Object.entries(colDocFieldMap)) {
      const colIdx = parseInt(cStr, 10);
      let imgData = directImages ? directImages[colIdx] : null;

      if (!imgData && colOrderedList[colIdx] && colOrderedList[colIdx][rowIdx]) {
        imgData = colOrderedList[colIdx][rowIdx].dataUri;
      }

      if (imgData) {
        enriched[docField] = imgData;
        const colHeader = headerColumns[colIdx];
        if (colHeader) {
          enriched[colHeader] = imgData;
        }
      }
    }

    return enriched;
  });

  return enrichedRows;
}

// Helper: Process array of student rows (from Excel or JSON)
async function processStudentsBatch(rawRows) {
  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  const errors = [];
  const processedRecords = [];

  // Preload existing students once for lightning-fast in-memory matching
  const existingDocs = await Student.find({}, 'regNo studentId admNo emisNumber umisNumber aadhaar rollNo department name batch password').lean();

  const regMap = new Map();
  const emisMap = new Map();
  const umisMap = new Map();
  const aadhaarMap = new Map();
  const rollMap = new Map();
  const usedAdmNos = new Set();
  const usedRegNos = new Set();

  existingDocs.forEach(s => {
    if (s.regNo) {
      const up = s.regNo.toUpperCase();
      regMap.set(up, s._id);
      usedRegNos.add(up);
    }
    if (s.studentId) {
      const up = s.studentId.toUpperCase();
      regMap.set(up, s._id);
      usedRegNos.add(up);
    }
    if (s.emisNumber) {
      emisMap.set(String(s.emisNumber).trim(), s._id);
    }
    if (s.umisNumber) {
      umisMap.set(String(s.umisNumber).trim(), s._id);
    }
    if (s.aadhaar && s.aadhaar.length === 12) {
      aadhaarMap.set(s.aadhaar, s._id);
    }
    if (s.rollNo && s.department && s.rollNo.length >= 8 && !/^VC\d{4}$/i.test(s.rollNo)) {
      rollMap.set(`${s.rollNo.toUpperCase()}__${s.department.toUpperCase()}`, s._id);
    }
    if (s.admNo) {
      usedAdmNos.add(s.admNo.toUpperCase());
    }
  });

  let admCounter = existingDocs.length + 1;
  let regCounter = existingDocs.length + 1;

  for (let i = 0; i < rawRows.length; i++) {
    const row = rawRows[i];
    const rowNum = i + 1;

    try {
      const normalized = normalizeStudentRow(row);
      if (!normalized || !normalized.name) {
        skippedCount++;
        continue;
      }

      // Check existing student ONLY by guaranteed unique identifiers (NEVER by generic prefix roll numbers like VC2605)
      let existingId = null;
      if (normalized.regNo && !normalized.regNo.toLowerCase().includes('auto') && !normalized.regNo.toLowerCase().includes('tba') && !normalized.regNo.includes('/')) {
        existingId = regMap.get(normalized.regNo.toUpperCase());
      }
      if (!existingId && normalized.emisNumber) {
        existingId = emisMap.get(normalized.emisNumber) || regMap.get(normalized.emisNumber.toUpperCase());
      }
      if (!existingId && normalized.umisNumber) {
        existingId = umisMap.get(normalized.umisNumber);
      }
      if (!existingId && normalized.aadhaar && normalized.aadhaar.length === 12 && /^\d+$/.test(normalized.aadhaar)) {
        existingId = aadhaarMap.get(normalized.aadhaar);
      }
      const isGenericRoll = !normalized.rollNo || normalized.rollNo.length < 8 || /^VC\d{4}$/i.test(normalized.rollNo);
      if (!existingId && !isGenericRoll && normalized.department && normalized.department !== 'General') {
        existingId = rollMap.get(`${normalized.rollNo.toUpperCase()}__${normalized.department.toUpperCase()}`);
      }

      if (existingId) {
        const updateFields = {};
        for (const [k, v] of Object.entries(normalized)) {
          if (v !== '' && v !== undefined && v !== null) {
            updateFields[k] = v;
          }
        }
        if (normalized.dob) {
          updateFields.password = normalized.dob;
        }
        await Student.updateOne({ _id: existingId }, { $set: updateFields });
        updatedCount++;
        processedRecords.push({
          row: rowNum,
          name: normalized.name,
          regNo: normalized.regNo,
          action: 'updated'
        });
        continue;
      }

      // Determine regNo
      let finalRegNo = normalized.regNo;
      if (!finalRegNo || finalRegNo.toLowerCase().includes('auto')) {
        let candidate = `REG2026${String(regCounter).padStart(3, '0')}`;
        while (usedRegNos.has(candidate.toUpperCase())) {
          regCounter++;
          candidate = `REG2026${String(regCounter).padStart(3, '0')}`;
        }
        finalRegNo = candidate;
        usedRegNos.add(candidate.toUpperCase());
      }

      // Determine admNo
      let finalAdmNo = normalized.admNo;
      if (!finalAdmNo) {
        let candidate = `ADM${String(admCounter).padStart(4, '0')}`;
        while (usedAdmNos.has(candidate.toUpperCase())) {
          admCounter++;
          candidate = `ADM${String(admCounter).padStart(4, '0')}`;
        }
        finalAdmNo = candidate;
        usedAdmNos.add(candidate.toUpperCase());
      }

      const finalStudentId = finalRegNo;
      const finalPassword = normalized.dob ? normalized.dob : `${finalRegNo.toLowerCase()}@2026`;

      const newStudent = new Student({
        ...normalized,
        studentId: finalStudentId,
        regNo: finalRegNo,
        admNo: finalAdmNo,
        loginId: finalRegNo,
        password: finalPassword
      });

      const saved = await newStudent.save();

      // Update memory index so subsequent duplicate rows in the same sheet don't collide
      regMap.set(finalRegNo.toUpperCase(), saved._id);
      if (normalized.emisNumber) emisMap.set(normalized.emisNumber, saved._id);
      if (normalized.umisNumber) umisMap.set(normalized.umisNumber, saved._id);
      if (normalized.aadhaar) aadhaarMap.set(normalized.aadhaar, saved._id);

      createdCount++;
      processedRecords.push({
        row: rowNum,
        name: saved.name,
        regNo: saved.regNo,
        action: 'created'
      });
    } catch (rowErr) {
      console.error(`Error saving student row #${rowNum}:`, rowErr.message);
      errors.push({
        row: rowNum,
        error: rowErr.message || 'Failed to save student record'
      });
    }
  }

  return {
    totalRows: rawRows.length,
    createdCount,
    updatedCount,
    skippedCount,
    errorsCount: errors.length,
    errors,
    processedRecords
  };
}

// @desc   Bulk import students from JSON array
// @route  POST /api/students/bulk
exports.bulkImportStudents = async (req, res) => {
  try {
    const { students } = req.body;
    if (!Array.isArray(students) || students.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No student records provided. Please provide an array of students.'
      });
    }

    const result = await processStudentsBatch(students);
    res.status(200).json({
      success: true,
      message: `Processed ${result.totalRows} student rows (${result.createdCount} added, ${result.updatedCount} updated, ${result.errorsCount} errors).`,
      data: result
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc   Upload and parse Excel file for student bulk import
// @route  POST /api/students/upload-excel
exports.uploadExcelStudents = async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({
        success: false,
        message: 'Excel file is required. Please upload a .xlsx, .xls, or .csv file.'
      });
    }

    // Extract student rows WITH embedded images!
    const rawRows = await extractStudentsWithImages(req.file.buffer);

    if (!rawRows || rawRows.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No data rows found in the uploaded Excel file.'
      });
    }

    // Apply optional department/batch from req.body if supplied
    const finalRows = rawRows.map(r => {
      const obj = { ...r };
      if (req.body.department) {
        obj.department = req.body.department;
        obj.Department = req.body.department;
      }
      if (req.body.batch) {
        obj.batch = req.body.batch;
        obj.Batch = req.body.batch;
      }
      return obj;
    });

    const result = await processStudentsBatch(finalRows);
    res.status(200).json({
      success: true,
      message: `Excel processed: ${result.createdCount} students created, ${result.updatedCount} updated, ${result.errorsCount} errors.`,
      data: result
    });
  } catch (error) {
    console.error('Error in uploadExcelStudents:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── One-time Migration: backfill batchStartYear & courseDurationYears ────────

/**
 * POST /api/students/migrate-batch-fields
 * Backfills batchStartYear & courseDurationYears for all existing students
 * that don't yet have these fields set. Safe to run multiple times.
 */
exports.migrateBatchFields = async (req, res) => {
  try {
    const students = await Student.find(
      { $or: [{ batchStartYear: null }, { batchStartYear: { $exists: false } }] },
      'batch course courseDurationYears batchStartYear'
    ).lean();

    if (students.length === 0) {
      return res.json({ success: true, message: 'Nothing to migrate — all students already have batch fields.', updated: 0 });
    }

    const bulkOps = [];
    const skipped = [];

    for (const s of students) {
      const batch = (s.batch || '').replace('–', '-').trim();
      let startYear = null;
      let duration = 3;

      if (batch.includes('-')) {
        const parts = batch.split('-');
        const start = parseInt(parts[0], 10);
        const end = parseInt(parts[1], 10);
        if (!isNaN(start) && start >= 2000 && start <= 2100) startYear = start;
        if (!isNaN(start) && !isNaN(end) && end - start > 0 && end - start <= 6) duration = end - start;
      }

      if (!startYear) {
        skipped.push({ id: s._id, batch: s.batch });
        continue;
      }

      // Auto-detect PG/UG duration from course name
      if (s.course) {
        const c = s.course.toUpperCase();
        if (c.startsWith('M.') || c.includes('MBA') || c.includes('MCA') || c.includes(' PG')) {
          duration = 2;
        } else if (c.includes('B.E') || c.includes('B.TECH') || c.includes('B.ARCH')) {
          duration = 4;
        }
      }

      bulkOps.push({
        updateOne: {
          filter: { _id: s._id },
          update: { $set: { batchStartYear: startYear, courseDurationYears: duration } }
        }
      });
    }

    let modifiedCount = 0;
    if (bulkOps.length > 0) {
      const result = await Student.bulkWrite(bulkOps, { ordered: false });
      modifiedCount = result.modifiedCount;
    }

    res.json({
      success: true,
      message: `Migration complete: ${modifiedCount} students updated, ${skipped.length} skipped (unparseable batch).`,
      updated: modifiedCount,
      skipped: skipped.length,
      skippedList: skipped
    });
  } catch (err) {
    console.error('migrateBatchFields error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── One-time Migration: set batch = exact academicYear for all students ───────

/**
 * POST /api/students/fix-batch-from-academic-year
 * Sets batch = academicYear (exact "Academic Year" value from Excel) for ALL students.
 * Removes batchStartYear / courseDurationYears dynamic derivation.
 * Safe to run multiple times — skips already-correct records.
 */
exports.fixBatchFromAcademicYear = async (req, res) => {
  try {
    const students = await Student.find({}, 'name academicYear batch').lean();

    const ops = [];
    const changed = [];

    for (const s of students) {
      const acadYear = (s.academicYear || '').replace('–', '-').trim();
      if (!acadYear) continue;                  // skip if no academicYear stored
      if (s.batch === acadYear) continue;       // already correct

      changed.push({ name: s.name, oldBatch: s.batch, newBatch: acadYear });
      ops.push({
        updateOne: {
          filter: { _id: s._id },
          update: { $set: { batch: acadYear } }
        }
      });
    }

    let modifiedCount = 0;
    if (ops.length > 0) {
      const result = await Student.bulkWrite(ops, { ordered: false });
      modifiedCount = result.modifiedCount;
    }

    res.json({
      success: true,
      message: `Fix complete: ${modifiedCount} students updated (batch set to academicYear).`,
      updated: modifiedCount,
      changes: changed
    });
  } catch (err) {
    console.error('fixBatchFromAcademicYear error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── Batch-based Semester Info ────────────────────────────────────────────────

/**
 * GET /api/students/:id/semester-info
 * Returns dynamically calculated year/semester for a student.
 */
exports.getSemesterInfo = async (req, res) => {
  try {
    const id = req.params.id;
    let student = null;

    // Try MongoDB ObjectId first
    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      student = await Student.findById(id);
    }
    // Then try all identifier fields (same logic as getStudentById)
    if (!student) {
      student = await Student.findOne({
        $or: [
          { regNo: id.toUpperCase() },
          { studentId: id.toUpperCase() },
          { admNo: id.toUpperCase() },
          { rollNo: id.toUpperCase() },
          { emisNumber: id.toUpperCase() },
          { umisNumber: id.toUpperCase() }
        ]
      });
    }
    if (!student) return res.status(404).json({ success: false, message: `Student not found for id: "${id}"` });

    res.json({
      success: true,
      data: {
        name: student.name,
        batch: student.batch,
        academicYear: student.academicYear,
        year: student.year,
        sem: student.sem,
        status: student.status
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── Bulk Fee Import (Multi-sheet / Multi-file Excel & CSV) ──────────────────

function extractUploadedFiles(req) {
  const files = [];
  if (Array.isArray(req.files) && req.files.length > 0) {
    files.push(...req.files);
  } else if (req.file && req.file.buffer) {
    files.push(req.file);
  }
  return files.filter(f => f && f.buffer);
}

function buildStudentFeeUpdatePayload(parsed, existingStudent = null) {
  const existingBreakdown = existingStudent?.feeBreakdown || {};
  const existingExam = existingBreakdown.exam || { total: 0, paid: 0, pending: 0 };
  const existingMisc = existingBreakdown.misc || { total: 0, paid: 0, pending: 0, name: 'Miscellaneous Fees', items: [] };

  const examPaid = parsed.examPaid > 0 ? parsed.examPaid : toPositiveNumber(existingExam.paid);
  const examTotal = parsed.examTotal > 0 ? Math.max(parsed.examTotal, examPaid) : (examPaid > 0 ? Math.max(toPositiveNumber(existingExam.total), examPaid) : 0);

  const miscPaid = parsed.miscPaid > 0 ? parsed.miscPaid : toPositiveNumber(existingMisc.paid);
  const miscTotal = parsed.miscTotal > 0 ? Math.max(parsed.miscTotal, miscPaid) : (miscPaid > 0 ? Math.max(toPositiveNumber(existingMisc.total), miscPaid) : 0);

  const tuitionTotal = Math.max(0, Number(parsed.tuitionTotal) || 0);
  const tuitionPaid = Math.max(0, Number(parsed.tuitionPaid) || 0);
  const tuitionPending = Math.max(0, tuitionTotal - tuitionPaid);

  const transportTotal = Math.max(0, Number(parsed.transportTotal) || 0);
  const transportPaid = Math.max(0, Number(parsed.transportPaid) || 0);
  const transportPending = Math.max(0, transportTotal - transportPaid);
  const transportAssigned = Boolean(parsed.transportAssigned || transportTotal > 0 || transportPaid > 0);

  const feeBreakdown = {
    tuition: {
      total: tuitionTotal,
      paid: tuitionPaid,
      pending: tuitionPending
    },
    exam: {
      total: examTotal,
      paid: examPaid,
      pending: Math.max(0, examTotal - examPaid)
    },
    transport: {
      total: transportTotal,
      paid: transportPaid,
      pending: transportPending,
      assigned: transportAssigned
    },
    misc: {
      ...existingMisc,
      total: miscTotal,
      paid: miscPaid,
      pending: Math.max(0, miscTotal - miscPaid),
      name: existingMisc.name || 'Miscellaneous Fees',
      items: Array.isArray(existingStudent?.allMiscItems) && existingStudent.allMiscItems.length > 0
        ? existingStudent.allMiscItems
        : (Array.isArray(existingMisc.items) ? existingMisc.items : [])
    }
  };

  const totalFee = tuitionTotal + examTotal + transportTotal + miscTotal;
  const paidFee = tuitionPaid + examPaid + transportPaid + miscPaid;
  const pendingFee = Math.max(0, totalFee - paidFee);
  const feeStatus = resolveFeeStatus('', paidFee, totalFee, pendingFee);
  const hasScholarship = Number(parsed.scholarshipAmount || 0) > 0;
  const feeType = tuitionPaid > 0 || tuitionTotal > 0
    ? 'Tuition Fees'
    : (transportPaid > 0 || transportTotal > 0 ? 'Transport Fees' : 'Tuition Fees');

  const updateFields = {
    feeBreakdown,
    totalFee,
    paidFee,
    pendingFee,
    feeStatus,
    manualTotalEdit: hasScholarship || tuitionTotal === 0,
    feeType,
    baseAmount: tuitionTotal,
    originalTuitionFee: Number(parsed.originalTuitionFee) || tuitionTotal,
    scholarshipMarks: Number(parsed.scholarshipMarks) || 0,
    scholarshipOthers: Number(parsed.scholarshipOthers) || 0,
    scholarshipAmount: Number(parsed.scholarshipAmount) || 0,
    hscMarks: parsed.hscMarks || existingStudent?.hscMarks || '',
    receiptNo: parsed.receiptNo || existingStudent?.receiptNo || '',
    lastPaymentDate: parsed.lastPaymentDate || existingStudent?.lastPaymentDate || '',
    paymentMode: parsed.paymentMode || existingStudent?.paymentMode || (paidFee > 0 ? 'Cash' : ''),
    feeDetails: parsed.feeDetails || existingStudent?.feeDetails || null
  };

  if (parsed.hscMarks && !existingStudent?.twelfthMarks) {
    updateFields.twelfthMarks = String(parsed.hscMarks);
  }

  return updateFields;
}

async function applyFeeImportAssignments(assignments, { createMissing = true, existingStudents } = {}) {
  const bulkOps = [];
  const pendingCreates = [];
  let updatedCount = 0;
  let createdCount = 0;
  let skippedCount = 0;
  const errors = [];
  const results = new Array(assignments.length);

  const existingDocs = existingStudents || await Student.find({}, 'regNo studentId admNo').lean();
  const usedRegNos = new Set();
  const usedAdmNos = new Set();
  existingDocs.forEach(s => {
    if (s.regNo) usedRegNos.add(String(s.regNo).toUpperCase());
    if (s.studentId) usedRegNos.add(String(s.studentId).toUpperCase());
    if (s.admNo) usedAdmNos.add(String(s.admNo).toUpperCase());
  });
  let regCounter = existingDocs.length + 1;
  let admCounter = existingDocs.length + 1;

  for (let i = 0; i < assignments.length; i++) {
    const { parsed, student, matchType, score } = assignments[i];
    try {
      const updateFields = buildStudentFeeUpdatePayload(parsed, student);

      if (student && student._id) {
        bulkOps.push({
          updateOne: {
            filter: { _id: student._id },
            update: { $set: updateFields }
          }
        });
        updatedCount++;
        results[i] = {
          name: parsed.name,
          matchedName: student.name,
          rollNo: student.rollNo || student.regNo || '',
          department: student.department || parsed.department,
          year: student.year || parsed.year,
          matchType,
          score,
          action: 'updated',
          totalFee: updateFields.totalFee,
          paidFee: updateFields.paidFee,
          pendingFee: updateFields.pendingFee,
          feeStatus: updateFields.feeStatus
        };
      } else if (createMissing) {
        let finalRegNo = parsed.regNo || '';
        if (!finalRegNo) {
          let candidate = `FEE2026${String(regCounter).padStart(3, '0')}`;
          while (usedRegNos.has(candidate.toUpperCase())) {
            regCounter++;
            candidate = `FEE2026${String(regCounter).padStart(3, '0')}`;
          }
          finalRegNo = candidate;
        }
        usedRegNos.add(finalRegNo.toUpperCase());

        let finalAdmNo = `ADM${String(admCounter).padStart(4, '0')}`;
        while (usedAdmNos.has(finalAdmNo.toUpperCase())) {
          admCounter++;
          finalAdmNo = `ADM${String(admCounter).padStart(4, '0')}`;
        }
        usedAdmNos.add(finalAdmNo.toUpperCase());

        const newDoc = new Student({
          name: parsed.name,
          regNo: finalRegNo,
          studentId: finalRegNo,
          admNo: finalAdmNo,
          rollNo: parsed.rollNo || '',
          loginId: finalRegNo,
          password: `${finalRegNo.toLowerCase()}@2026`,
          department: parsed.department || 'General',
          course: parsed.course || 'UG',
          year: parsed.year || '1st Year',
          sem: parsed.sem || '1st Sem',
          batch: parsed.batch || '2026-2029',
          academicYear: parsed.academicYear || '2026-2027',
          status: 'Active',
          ...updateFields
        });
        pendingCreates.push({ doc: newDoc, parsed, updateFields, index: i });
      } else {
        skippedCount++;
        results[i] = {
          name: parsed.name,
          matchedName: '',
          rollNo: '',
          department: parsed.department,
          year: parsed.year,
          matchType: 'unmatched',
          score: 0,
          action: 'skipped',
          totalFee: updateFields.totalFee,
          paidFee: updateFields.paidFee,
          pendingFee: updateFields.pendingFee,
          feeStatus: updateFields.feeStatus
        };
      }
    } catch (err) {
      errors.push({ row: parsed.sourceRow || i + 1, name: parsed.name, error: err.message });
    }
  }

  const createBatchSize = 200;
  const markCreated = ({ doc, parsed, updateFields, index }) => {
    createdCount++;
    results[index] = {
      name: parsed.name,
      matchedName: doc.name,
      rollNo: doc.regNo,
      department: doc.department,
      year: doc.year,
      matchType: 'created',
      score: 0,
      action: 'created',
      totalFee: updateFields.totalFee,
      paidFee: updateFields.paidFee,
      pendingFee: updateFields.pendingFee,
      feeStatus: updateFields.feeStatus
    };
  };

  // Insert new records in chunks (one round trip per chunk) instead of saving
  // document by document; per-row saves get very slow against a remote DB.
  for (let start = 0; start < pendingCreates.length; start += createBatchSize) {
    const batch = pendingCreates.slice(start, start + createBatchSize);
    try {
      await Student.insertMany(batch.map(item => item.doc), { ordered: false });
      batch.forEach(markCreated);
    } catch (err) {
      const writeErrors = Array.isArray(err?.writeErrors) ? err.writeErrors : [];
      const failedIndexes = new Set();
      writeErrors.forEach(we => {
        const idx = typeof we?.index === 'number' ? we.index : we?.err?.index;
        if (typeof idx === 'number') failedIndexes.add(idx);
      });

      if (failedIndexes.size > 0 && failedIndexes.size < batch.length) {
        // ordered:false inserts the valid documents; report only the failures.
        batch.forEach((item, i) => {
          if (!failedIndexes.has(i)) {
            markCreated(item);
            return;
          }
          const we = writeErrors.find(w => (w.index ?? w.err?.index) === i);
          errors.push({
            row: item.parsed.sourceRow || item.index + 1,
            name: item.parsed.name,
            error: we?.err?.errmsg || we?.errmsg || we?.message || 'Insert failed'
          });
        });
      } else {
        // Unknown failure (e.g. connection drop): retry per document so valid
        // rows are still imported and each failure is reported individually.
        const batchErrors = await Promise.all(batch.map(async item => {
          try {
            await item.doc.save();
            markCreated(item);
            return null;
          } catch (saveErr) {
            return {
              row: item.parsed.sourceRow || item.index + 1,
              name: item.parsed.name,
              error: saveErr.message
            };
          }
        }));
        errors.push(...batchErrors.filter(Boolean));
      }
    }
  }

  if (bulkOps.length > 0) {
    await Student.bulkWrite(bulkOps, { ordered: false });
  }

  return {
    totalRows: assignments.length,
    updatedCount,
    createdCount,
    skippedCount,
    errorsCount: errors.length,
    errors,
    results: results.filter(Boolean)
  };
}

// @desc   Preview parsed Excel/CSV fee rows & DB matches without saving
// @route  POST /api/students/fees/preview-excel
exports.previewExcelFees = async (req, res) => {
  try {
    const files = extractUploadedFiles(req);
    if (files.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please upload at least one Excel (.xlsx, .xls) or CSV (.csv) file.'
      });
    }

    let parsedRows = [];
    for (const f of files) {
      const rows = parseFeeWorkbookBuffer(f.buffer, f.originalname || 'file.xlsx');
      parsedRows.push(...rows);
    }

    if (parsedRows.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No student fee rows could be detected in the uploaded file(s).'
      });
    }

    const dbStudents = await Student.find(
      {},
      'name regNo studentId rollNo admNo department course year sem batch academicYear feeBreakdown allMiscItems hscMarks twelfthMarks receiptNo lastPaymentDate paymentMode'
    ).lean();

    const assignments = matchFeeRowsToStudents(parsedRows, dbStudents);

    let matchedCount = 0;
    let unmatchedCount = 0;
    let totalTuitionPaid = 0;
    let totalTransportPaid = 0;
    let totalPending = 0;

    const previewRows = assignments.map((item, idx) => {
      const { parsed, student, matchType, score } = item;
      if (student) matchedCount++;
      else unmatchedCount++;

      totalTuitionPaid += parsed.tuitionPaid || 0;
      totalTransportPaid += parsed.transportPaid || 0;
      totalPending += (parsed.tuitionPending || 0) + (parsed.transportPending || 0);

      return {
        index: idx + 1,
        source: parsed.source,
        sourceRow: parsed.sourceRow,
        name: parsed.name,
        deptRaw: parsed.deptRaw,
        department: parsed.department,
        year: parsed.year,
        yearNum: parsed.yearNum,
        hscMarks: parsed.hscMarks,
        originalTuitionFee: parsed.originalTuitionFee,
        scholarshipMarks: parsed.scholarshipMarks,
        scholarshipOthers: parsed.scholarshipOthers,
        scholarshipAmount: parsed.scholarshipAmount,
        tuitionTotal: parsed.tuitionTotal,
        tuitionPaid: parsed.tuitionPaid,
        tuitionPending: parsed.tuitionPending,
        transportTotal: parsed.transportTotal,
        transportPaid: parsed.transportPaid,
        transportPending: parsed.transportPending,
        receiptNo: parsed.receiptNo,
        lastPaymentDate: parsed.lastPaymentDate,
        matchType,
        score,
        matchedStudent: student
          ? {
              _id: String(student._id),
              name: student.name,
              rollNo: student.rollNo || student.regNo || student.studentId || '',
              regNo: student.regNo || '',
              department: student.department || '',
              year: student.year || ''
            }
          : null
      };
    });

    res.status(200).json({
      success: true,
      data: {
        filesCount: files.length,
        totalRows: previewRows.length,
        matchedCount,
        unmatchedCount,
        importRows: assignments.map(({ parsed, student, matchType, score }) => ({
          parsed,
          studentId: student ? String(student._id) : null,
          matchType,
          score
        })),
        summary: {
          totalTuitionPaid,
          totalTransportPaid,
          totalPending
        },
        rows: previewRows
      }
    });
  } catch (err) {
    console.error('previewExcelFees error:', err);
    res.status(500).json({ success: false, message: err.message || 'Failed to parse fee files.' });
  }
};

// @desc   Import fee Excel/CSV files (single, multi-sheet, or folder of files) into MongoDB
// @route  POST /api/students/fees/upload-excel
exports.uploadExcelFees = async (req, res) => {
  try {
    const files = extractUploadedFiles(req);
    if (files.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please upload at least one Excel (.xlsx, .xls) or CSV (.csv) file.'
      });
    }

    let parsedRows = [];
    for (const f of files) {
      const rows = parseFeeWorkbookBuffer(f.buffer, f.originalname || 'file.xlsx');
      parsedRows.push(...rows);
    }

    if (parsedRows.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No student fee rows found in the uploaded file(s).'
      });
    }

    const createMissing = req.body?.createMissing === undefined
      ? true
      : String(req.body.createMissing).toLowerCase() !== 'false';

    const dbStudents = await Student.find(
      {},
      'name regNo studentId rollNo admNo department course year sem batch academicYear feeBreakdown allMiscItems hscMarks twelfthMarks receiptNo lastPaymentDate paymentMode'
    ).lean();

    const assignments = matchFeeRowsToStudents(parsedRows, dbStudents);
    const result = await applyFeeImportAssignments(assignments, {
      createMissing,
      existingStudents: dbStudents
    });

    res.status(200).json({
      success: true,
      message: `Fees imported: ${result.updatedCount} students updated, ${result.createdCount} new entries created, ${result.skippedCount} skipped, ${result.errorsCount} errors.`,
      data: result
    });
  } catch (err) {
    console.error('uploadExcelFees error:', err);
    res.status(500).json({ success: false, message: err.message || 'Failed to import fees.' });
  }
};

// @desc   Bulk import fee JSON rows
// @route  POST /api/students/fees/bulk
exports.bulkImportFees = async (req, res) => {
  try {
    const { rows, assignments: previewAssignments, createMissing = true } = req.body || {};
    const hasPreviewAssignments = Array.isArray(previewAssignments);
    if ((!hasPreviewAssignments && (!Array.isArray(rows) || rows.length === 0)) ||
        (hasPreviewAssignments && previewAssignments.length === 0)) {
      return res.status(400).json({ success: false, message: 'No fee rows provided.' });
    }

    const dbStudents = await Student.find(
      {},
      'name regNo studentId rollNo admNo department course year sem batch academicYear feeBreakdown allMiscItems hscMarks twelfthMarks receiptNo lastPaymentDate paymentMode'
    ).lean();

    let assignments;
    if (hasPreviewAssignments) {
      const studentsById = new Map(dbStudents.map(student => [String(student._id), student]));
      const invalidRow = previewAssignments.find(item =>
        !item?.parsed || typeof item.parsed.name !== 'string' || !item.parsed.name.trim()
      );
      if (invalidRow) {
        return res.status(400).json({ success: false, message: 'Invalid fee import preview data.' });
      }

      const missingStudent = previewAssignments.find(item =>
        item.studentId && !studentsById.has(String(item.studentId))
      );
      if (missingStudent) {
        return res.status(409).json({
          success: false,
          message: 'Student records changed after preview. Please select the file again before importing.'
        });
      }

      assignments = previewAssignments.map(item => ({
        parsed: item.parsed,
        student: item.studentId ? studentsById.get(String(item.studentId)) : null,
        matchType: item.matchType || 'unmatched',
        score: Number(item.score) || 0
      }));
    } else {
      assignments = matchFeeRowsToStudents(rows, dbStudents);
    }

    const result = await applyFeeImportAssignments(assignments, {
      createMissing: String(createMissing).toLowerCase() !== 'false',
      existingStudents: dbStudents
    });

    res.status(200).json({
      success: true,
      message: `Bulk fees imported: ${result.updatedCount} updated, ${result.createdCount} created.`,
      data: result
    });
  } catch (err) {
    console.error('bulkImportFees error:', err);
    res.status(500).json({ success: false, message: err.message || 'Failed to bulk import fees.' });
  }
};

