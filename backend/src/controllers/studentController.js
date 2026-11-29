const Student = require('../models/Student');
const Attendance = require('../models/Attendance');
const xlsx = require('xlsx');
const ExcelJS = require('exceljs');
const AdmZip = require('adm-zip');
const mongoose = require('mongoose');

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
        // Ensure students with 0 paid fee are not marked 'Paid'
        if ((Number(obj.paidFee) || 0) === 0 && obj.feeStatus === 'Paid') {
          obj.feeStatus = 'Pending';
        }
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
      feeStatus: body.feeStatus || 'Pending',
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
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc   Update student
// @route  PUT /api/students/:id
exports.updateStudent = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body || {};
    const feeUpdateFields = new Set([
      'name', 'rollNo', 'course', 'department', 'feeType', 'dueDate', 'feeStatus',
      'totalFee', 'paidFee', 'pendingFee', 'manualTotalEdit', 'manualPaidEdit',
      'feeBreakdown', 'allMiscItems', 'lastPaymentDate', 'lastPaymentAmount',
      'lastPaymentUpdatedAt', 'paymentMode', 'referenceNo', 'receiptNo',
      'baseAmount', 'uniformFee', 'bookFee', 'fine', 'feeRecordDeleted'
    ]);
    const isFeeUpdate = Object.keys(updates).length > 0 &&
      Object.keys(updates).every(key => feeUpdateFields.has(key));
    const studentProjection = isFeeUpdate
      ? '-photo -docAadhaar -docPan -docIncomeCert -docDrivingLicense -doc10th -doc12th'
      : null;
    let student = null;

    if (id && id.match(/^[0-9a-fA-F]{24}$/)) {
      const query = Student.findById(id);
      if (studentProjection) query.select(studentProjection);
      student = await query;
    }

    if (!student) {
      const trimmedId = (id || '').trim();
      const query = Student.findOne({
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
          { name: new RegExp(`^${trimmedId}$`, 'i') }
        ]
      });
      if (studentProjection) query.select(studentProjection);
      student = await query;
    }

    if (!student) {
      return res.status(404).json({ success: false, message: 'Student record not found.' });
    }

    // Fee collections are hidden after deletion and reappear when a new fee
    // breakdown is saved for this student.
    if (updates.feeRecordDeleted !== undefined) {
      student.feeRecordDeleted = Boolean(updates.feeRecordDeleted);
    } else if (updates.feeBreakdown !== undefined) {
      student.feeRecordDeleted = false;
    }

    // Apply all portfolio and statutory fields from updates
    Object.keys(updates).forEach(key => {
      if (key !== '_id' && key !== '__v' && key !== 'lastPaymentAmount' && key !== 'lastPaymentUpdatedAt') {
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
    const incomingPaymentUpdatedAt = Number(updates.lastPaymentUpdatedAt) || 0;
    const storedPaymentUpdatedAt = Number(student.lastPaymentUpdatedAt) || 0;
    if (incomingPaymentUpdatedAt >= storedPaymentUpdatedAt) {
      if (updates.lastPaymentAmount !== undefined) student.lastPaymentAmount = Number(updates.lastPaymentAmount) || 0;
      if (updates.lastPaymentUpdatedAt !== undefined) student.lastPaymentUpdatedAt = incomingPaymentUpdatedAt;
    }
    if (updates.pendingFee !== undefined) student.pendingFee = Number(updates.pendingFee) || 0;
    if (updates.feeBreakdown !== undefined) {
      student.feeBreakdown = updates.feeBreakdown;
      student.markModified('feeBreakdown');
    }
    if (updates.allMiscItems !== undefined) {
      student.allMiscItems = updates.allMiscItems;
      student.markModified('allMiscItems');
    }
    if (updates.lastPaymentDate !== undefined) student.lastPaymentDate = updates.lastPaymentDate || '';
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
    if ((Number(student.paidFee) || 0) === 0 && student.feeStatus === 'Paid') {
      student.feeStatus = 'Pending';
    }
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

    const updated = await student.save();

    const responseData = isFeeUpdate ? {
      _id: updated._id,
      feeRecordDeleted: updated.feeRecordDeleted,
      totalFee: updated.totalFee,
      paidFee: updated.paidFee,
      lastPaymentAmount: updated.lastPaymentAmount,
      lastPaymentUpdatedAt: updated.lastPaymentUpdatedAt,
      pendingFee: updated.pendingFee,
      dueDate: updated.dueDate,
      feeBreakdown: updated.feeBreakdown,
      allMiscItems: updated.allMiscItems
    } : updated;

    res.status(200).json({
      success: true,
      message: `Student "${updated.name}" updated successfully.`,
      data: responseData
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

