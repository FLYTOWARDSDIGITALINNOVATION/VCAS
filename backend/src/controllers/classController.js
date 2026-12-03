const Class = require('../models/Class');
const Staff = require('../models/Staff');
const Student = require('../models/Student');
const Subject = require('../models/Subject');
const Attendance = require('../models/Attendance');
const Assignment = require('../models/Assignment');
const CoursePlan = require('../models/CoursePlan');
const InternalMarks = require('../models/InternalMarks');
const QuestionPaper = require('../models/QuestionPaper');
const { Exam } = require('../models/Exam');
const HallTicket = require('../models/HallTicket');
const { autoGenerateExamAndHallTickets } = require('./courseSubjectController');
const { autoGenerateTimetableSchedule } = require('./timetableController');

// Helper to normalize roles and check if someone is an HOD
const looksLikeHodUser = (role, designation) => {
  const norm = (str) => String(str || '').toUpperCase().replace(/[^A-Z]/g, '');
  const r = norm(role);
  const d = norm(designation);
  return r.includes('HOD') || r.includes('HEADOFDEPARTMENT') || (r.includes('HEAD') && r.includes('DEPARTMENT')) || r.includes('HEADOFDEPT') || r.includes('DEPARTMENTHEAD') ||
         d.includes('HOD') || d.includes('HEADOFDEPARTMENT') || (d.includes('HEAD') && d.includes('DEPARTMENT')) || d.includes('HEADOFDEPT') || d.includes('DEPARTMENTHEAD');
};

// Helper to find a class by ID or Code (supports HOD / Admin department-wide access)
async function findClassByIdOrCode(identifier, staffId = null) {
  if (!identifier) return null;
  const cleanId = String(identifier).trim();
  const query = {};

  if (cleanId.match(/^[0-9a-fA-F]{24}$/)) {
    query._id = cleanId;
  } else {
    query.code = cleanId.toUpperCase();
  }

  const cls = await Class.findOne(query);
  if (!cls) return null;

  // If staffId is specified, check if staff is assigned OR is HOD of that department OR Admin
  if (staffId) {
    const cleanStaffId = String(staffId).trim();
    if (cls.staffId && cls.staffId.toUpperCase() === cleanStaffId.toUpperCase()) {
      return cls;
    }

    const staffDoc = await Staff.findOne({
      $or: [
        { staffId: cleanStaffId },
        { _id: cleanStaffId.match(/^[0-9a-fA-F]{24}$/) ? cleanStaffId : null }
      ].filter(Boolean)
    });

    if (staffDoc) {
      const isHod = staffDoc.role === 'HOD' || staffDoc.isHod === true || looksLikeHodUser(staffDoc.role, staffDoc.designation);
      const isAdmin = /admin|principal|md|superadmin/i.test(staffDoc.role || '') || /principal|md/i.test(staffDoc.designation || '');

      if (isAdmin) return cls;
      if (isHod) {
        const hodDept = (staffDoc.department || '').trim().toLowerCase();
        const clsDept = (cls.dept || '').trim().toLowerCase();
        if (!hodDept || !clsDept || hodDept === clsDept || clsDept.includes(hodDept) || hodDept.includes(clsDept)) {
          return cls;
        }
      }
    }
  }

  return cls;
}

// @desc    Get all classes (with optional filters)
// @route   GET /api/classes
exports.getAllClasses = async (req, res) => {
  try {
    const { dept, semester, year, staffId, section, search } = req.query;
    const filter = {};

    if (dept) filter.dept = dept;
    if (semester) {
      const s = Number(String(semester).replace(/\D/g, ''));
      if (s) filter.semester = s;
    }
    if (year) {
      const y = Number(String(year).replace(/\D/g, ''));
      if (y) filter.year = y;
    }
    if (staffId) filter.staffId = staffId.trim();
    if (section) filter.section = section.toUpperCase();

    if (search) {
      filter.$or = [
        { code: { $regex: search, $options: 'i' } },
        { name: { $regex: search, $options: 'i' } },
        { staffName: { $regex: search, $options: 'i' } }
      ];
    }

    const classes = await Class.find(filter).sort({ code: 1, createdAt: -1 });

    res.status(200).json({
      success: true,
      count: classes.length,
      classes
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all classes for a specific staff member (or HOD sees all dept classes)
// @route   GET /api/classes/staff/:staffId
exports.getStaffClasses = async (req, res) => {
  try {
    const { staffId } = req.params;
    let staff = await Staff.findOne({
      $or: [
        { staffId: staffId.trim() },
        { _id: staffId.match(/^[0-9a-fA-F]{24}$/) ? staffId : null }
      ].filter(Boolean)
    });

    const staffName = staff ? staff.name : '';
    const cleanStaffId = staff ? staff.staffId : staffId.trim();

    // Determine if this user is HOD or Admin
    const isHod = staff && (
      staff.role === 'HOD' ||
      staff.isHod === true ||
      looksLikeHodUser(staff.role, staff.designation)
    );
    const isAdmin = staff && /admin|principal|md|superadmin/i.test(staff.role || '');
    const staffDepartment = staff ? (staff.department || '').trim() : '';

    // 1. Auto-create Class entries for subjects assigned to this staff in Subject catalog
    const subjectQuery = [];
    if (cleanStaffId) subjectQuery.push({ faculty: cleanStaffId });
    if (staffName) subjectQuery.push({ faculty: new RegExp('^' + staffName.trim() + '$', 'i') });

    if (subjectQuery.length > 0) {
      const assignedSubjects = await Subject.find({ $or: subjectQuery });
      for (const subj of assignedSubjects) {
        const cleanCode = (subj.code || '').trim().toUpperCase();
        if (!cleanCode) continue;

        let cls = await Class.findOne({ code: cleanCode });
        const semNum = Number(String(subj.sem).replace(/\D/g, '')) || 1;
        const yearNum = Number(subj.year) || 1;

        if (!cls) {
          cls = await Class.create({
            code: cleanCode,
            name: subj.name,
            dept: subj.department || staffDepartment || 'General',
            semester: semNum,
            year: yearNum,
            section: 'A',
            credits: Number(subj.credits) || 3,
            staffId: cleanStaffId,
            staffName: staffName || cleanStaffId,
            theoryHours: Number(subj.theoryHours) || 3,
            labHours: Number(subj.labHours) || 0,
            isContinuousLab: true
          });
        } else if (cls.staffId !== cleanStaffId) {
          cls.staffId = cleanStaffId;
          cls.staffName = staffName || cls.staffName;
          await cls.save();
        }
      }
    }

    let classes = [];

    if (isAdmin) {
      // Admin sees all classes
      classes = await Class.find({}).sort({ dept: 1, code: 1 });
    } else if (isHod && staffDepartment) {
      // HOD sees ALL classes in their department (from all staff), plus their own classes
      const deptRegex = new RegExp(staffDepartment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const deptClasses = await Class.find({ dept: deptRegex }).sort({ code: 1 });

      // Also get own classes (may be in a different dept in edge cases)
      const ownClasses = await Class.find({
        $or: [
          { staffId: cleanStaffId },
          { staffName: new RegExp('^' + (staffName || '').trim() + '$', 'i') }
        ]
      }).sort({ code: 1 });

      // Merge: dept classes first, then own classes not already included
      const seen = new Set(deptClasses.map(c => String(c._id)));
      const merged = [...deptClasses];
      ownClasses.forEach(c => {
        if (!seen.has(String(c._id))) {
          seen.add(String(c._id));
          merged.push(c);
        }
      });
      classes = merged;
    } else {
      // Regular staff: only their own classes
      const classQueries = [{ staffId: cleanStaffId }];
      if (staffName) {
        classQueries.push({ staffName: new RegExp('^' + staffName.trim() + '$', 'i') });
      }
      classes = await Class.find({ $or: classQueries }).sort({ code: 1 });

      // Fallback: embedded classes in Staff model
      if (classes.length === 0 && staff && staff.classes && staff.classes.length > 0) {
        classes = staff.classes;
      }
    }

    res.status(200).json({
      success: true,
      staffId: cleanStaffId,
      staffName: staffName,
      department: staffDepartment,
      classTeacherOf: staff ? staff.classTeacherOf : '',
      isHod,
      isAdmin,
      classes
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single class by ID or Code
// @route   GET /api/classes/:idOrCode
// @route   GET /api/classes/code/:classCode
exports.getClassDetails = async (req, res) => {
  try {
    const identifier = req.params.classCode || req.params.idOrCode || req.params.id;
    const staffId = req.params.staffId || null;

    let targetClass = await findClassByIdOrCode(identifier, staffId);

    // Fallback check in Staff.classes if not found in Class collection
    if (!targetClass && staffId) {
      const staff = await Staff.findOne({ staffId });
      if (staff && staff.classes) {
        targetClass = staff.classes.find(c => c.code.toUpperCase() === identifier.toUpperCase());
      }
    }

    if (!targetClass) {
      return res.status(404).json({
        success: false,
        message: `Class "${identifier}" not found.`
      });
    }

    res.status(200).json({ success: true, class: targetClass });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Add / Create a new class
// @route   POST /api/classes
// @route   POST /api/classes/staff/:staffId
exports.addClass = async (req, res) => {
  try {
    const staffIdParam = req.params.staffId;
    const {
      code,
      name,
      dept,
      semester,
      year,
      section,
      credits,
      staffId,
      staffName,
      room,
      academicYear,
      students
    } = req.body;

    const finalCode = (code || '').trim().toUpperCase() || `SUB-${Date.now().toString(36).toUpperCase()}`;
    const finalStaffId = (staffId || staffIdParam || '').trim();

    if (!name || !semester || !year) {
      return res.status(400).json({
        success: false,
        message: 'name, semester, and year are required.'
      });
    }

    if (!finalStaffId) {
      return res.status(400).json({
        success: false,
        message: 'staffId is required to associate this class.'
      });
    }

    // Lookup staff to get department and name if missing
    let staff = await Staff.findOne({
      $or: [
        { staffId: finalStaffId },
        { name: new RegExp('^' + finalStaffId + '$', 'i') }
      ]
    });
    if (!staff && staffName) {
      staff = await Staff.findOne({ name: new RegExp('^' + staffName.trim() + '$', 'i') });
    }

    const resolvedStaffId = staff ? staff.staffId : finalStaffId;
    const finalStaffName = staffName || (staff ? staff.name : resolvedStaffId);
    const finalDept = dept || (staff ? staff.department : '');

    const finalTheoryHours = Number(req.body.theoryHours) >= 0 ? Number(req.body.theoryHours) : 3;
    const finalLabHours = Number(req.body.labHours) >= 0 ? Number(req.body.labHours) : 0;
    const finalIsContinuousLab = Boolean(req.body.isContinuousLab || finalLabHours > 0);
    const finalHoursStr = req.body.hours || (finalLabHours > 0 ? `${finalTheoryHours}h Theory + ${finalLabHours}h Lab` : `${finalTheoryHours} hrs/wk`);
    const classCategory = req.body.classCategory || 'regular';
    const partTimeSchedule = req.body.partTimeSchedule || '';
    const combinedDept = req.body.combinedDept || '';
    const combinedYear = req.body.combinedYear || '';

    // Check if class with this code already exists - if so, update (upsert)
    let newClass = await Class.findOne({ code: finalCode });
    if (newClass) {
      newClass.name = name.trim();
      newClass.dept = finalDept || newClass.dept;
      newClass.semester = Number(semester);
      newClass.year = Number(year);
      newClass.section = (section || 'A').trim().toUpperCase();
      newClass.credits = Number(credits) || newClass.credits || 3;
      newClass.theoryHours = finalTheoryHours;
      newClass.labHours = finalLabHours;
      newClass.isContinuousLab = finalIsContinuousLab;
      newClass.hours = finalHoursStr;
      newClass.staffId = resolvedStaffId;
      newClass.staffName = finalStaffName;
      newClass.room = (room || '').trim() || newClass.room;
      newClass.academicYear = (academicYear || newClass.academicYear || '2025-2026').trim();
      newClass.classCategory = classCategory;
      newClass.partTimeSchedule = partTimeSchedule;
      newClass.combinedDept = combinedDept;
      newClass.combinedYear = combinedYear;
      await newClass.save();
    } else {
      newClass = new Class({
        code: finalCode,
        name: name.trim(),
        dept: finalDept,
        semester: Number(semester),
        year: Number(year),
        section: (section || 'A').trim().toUpperCase(),
        credits: Number(credits) || 3,
        theoryHours: finalTheoryHours,
        labHours: finalLabHours,
        isContinuousLab: finalIsContinuousLab,
        hours: finalHoursStr,
        staffId: resolvedStaffId,
        staffName: finalStaffName,
        room: (room || '').trim(),
        academicYear: (academicYear || '2025-2026').trim(),
        classCategory,
        partTimeSchedule,
        combinedDept,
        combinedYear,
        students: Array.isArray(students) ? students : []
      });
      await newClass.save();
    }

    // Auto-generate weekly timetable schedule with continuous lab hours
    try {
      await autoGenerateTimetableSchedule({
        code: newClass.code,
        name: newClass.name,
        dept: newClass.dept,
        year: newClass.year,
        sem: `Sem ${newClass.semester}`,
        theoryHours: finalTheoryHours,
        labHours: finalLabHours,
        isContinuousLab: finalIsContinuousLab,
        staffId: finalStaffId,
        staffName: finalStaffName,
        room: newClass.room,
        classCategory,
        partTimeSchedule,
        combinedDept,
        combinedYear,
        academicYear: newClass.academicYear
      });
    } catch (ttErr) {
      console.error('Auto timetable generation failed for class:', ttErr.message);
    }

    // Optionally sync into staff.classes array for backwards-compatibility
    if (staff) {
      const alreadyInStaff = staff.classes.some(c => c.code.toUpperCase() === finalCode);
      if (!alreadyInStaff) {
        staff.classes.push({
          code: newClass.code,
          name: newClass.name,
          dept: newClass.dept,
          semester: newClass.semester,
          year: newClass.year,
          section: newClass.section,
          credits: newClass.credits,
          totalStudents: newClass.totalStudents,
          enrolledStudents: newClass.students
        });
        await staff.save();
      }
    }

    // Automatically sync class into Subject catalog so it is available across all modules
    try {
      let existingSubject = await Subject.findOne({ code: newClass.code });
      if (!existingSubject) {
        await Subject.create({
          code: newClass.code,
          name: newClass.name,
          department: newClass.dept || 'General',
          year: Number(newClass.year) || 1,
          sem: newClass.semester ? `Sem ${newClass.semester}` : 'Sem 1',
          credits: Number(newClass.credits) || 3,
          type: finalLabHours > 0 ? 'Practical / Lab' : 'Theory',
          faculty: finalStaffName || 'Unassigned',
          theoryHours: finalTheoryHours,
          labHours: finalLabHours,
          isContinuousLab: finalIsContinuousLab,
          hours: finalHoursStr,
          ltp: finalLabHours > 0 ? `${finalTheoryHours}-0-${finalLabHours}` : `${finalTheoryHours}-0-0`,
          prerequisite: 'None'
        });
      } else {
        existingSubject.name = newClass.name;
        if (newClass.dept) existingSubject.department = newClass.dept;
        if (newClass.year) existingSubject.year = Number(newClass.year);
        if (newClass.semester) existingSubject.sem = `Sem ${newClass.semester}`;
        if (finalStaffName) existingSubject.faculty = finalStaffName;
        await existingSubject.save();
      }
    } catch (syncErr) {
      console.error('Error syncing class to subject catalog:', syncErr.message);
    }

    res.status(201).json({
      success: true,
      message: `Class ${newClass.code} created successfully.`,
      class: newClass
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update a class
// @route   PUT /api/classes/:idOrCode
// @route   PUT /api/classes/staff/:staffId/:classCode
exports.updateClass = async (req, res) => {
  try {
    const identifier = req.params.classCode || req.params.idOrCode || req.params.id;
    const staffId = req.params.staffId || null;

    const targetClass = await findClassByIdOrCode(identifier, staffId);
    if (!targetClass) {
      return res.status(404).json({ success: false, message: `Class "${identifier}" not found.` });
    }

    const {
      code,
      name,
      dept,
      semester,
      year,
      section,
      credits,
      staffId: newStaffId,
      staffName,
      room,
      academicYear
    } = req.body;

    const previousCode = targetClass.code;
    if (code !== undefined && typeof code !== 'string') {
      return res.status(400).json({ success: false, message: 'Subject code must be a string.' });
    }
    const nextCode = code === undefined ? previousCode : code.trim().toUpperCase();
    if (!nextCode) {
      return res.status(400).json({ success: false, message: 'Subject code is required.' });
    }

    if (nextCode !== previousCode) {
      const [classConflict, subjectConflict, marksConflict] = await Promise.all([
        Class.findOne({ code: nextCode, _id: { $ne: targetClass._id } }),
        Subject.findOne({ code: nextCode }),
        InternalMarks.findOne({ subjectCode: nextCode })
      ]);
      if (classConflict || subjectConflict || marksConflict) {
        return res.status(409).json({
          success: false,
          message: `Subject code "${nextCode}" is already in use.`
        });
      }
      targetClass.code = nextCode;
    }

    if (name) targetClass.name = name.trim();
    if (dept) targetClass.dept = dept.trim();
    if (semester !== undefined) targetClass.semester = Number(semester);
    if (year !== undefined) targetClass.year = Number(year);
    if (section) targetClass.section = section.trim().toUpperCase();
    if (credits !== undefined) targetClass.credits = Number(credits);
    if (newStaffId) {
      targetClass.staffId = newStaffId.trim();
      if (staffName === undefined) {
        const assignedStaff = await Staff.findOne({ staffId: targetClass.staffId });
        if (assignedStaff?.name) targetClass.staffName = assignedStaff.name;
      }
    }
    if (staffName !== undefined) targetClass.staffName = staffName.trim();
    if (room !== undefined) targetClass.room = room.trim();
    if (academicYear !== undefined) targetClass.academicYear = academicYear.trim();

    await targetClass.save();

    // Sync updated subject code, name, department, and faculty to the catalog.
    const existingSubject = await Subject.findOne({ code: previousCode });
    if (existingSubject) {
      existingSubject.code = targetClass.code;
      if (name) existingSubject.name = targetClass.name;
      if (dept) existingSubject.department = targetClass.dept;
      if (year !== undefined) existingSubject.year = Number(targetClass.year);
      if (semester !== undefined) existingSubject.sem = `Sem ${targetClass.semester}`;
      if (targetClass.staffName) existingSubject.faculty = targetClass.staffName;
      await existingSubject.save();
    }

    if (nextCode !== previousCode) {
      await Promise.all([
        Attendance.updateMany({ classCode: previousCode }, { $set: { classCode: nextCode } }),
        Assignment.updateMany({ subjectCode: previousCode }, { $set: { subjectCode: nextCode } }),
        CoursePlan.updateMany({ subjectCode: previousCode }, { $set: { subjectCode: nextCode } }),
        InternalMarks.updateMany({ subjectCode: previousCode }, { $set: { subjectCode: nextCode } }),
        QuestionPaper.updateMany({ subjectCode: previousCode }, { $set: { subjectCode: nextCode } }),
        Exam.updateMany({ code: previousCode }, { $set: { code: nextCode } }),
        Staff.updateMany(
          { 'classes.code': previousCode },
          { $set: { 'classes.$[classEntry].code': nextCode } },
          { arrayFilters: [{ 'classEntry.code': previousCode }] }
        ),
        HallTicket.updateMany(
          { 'commonSubjects.code': previousCode },
          { $set: { 'commonSubjects.$[subject].code': nextCode } },
          { arrayFilters: [{ 'subject.code': previousCode }] }
        ),
        HallTicket.updateMany(
          { 'students.subjects.code': previousCode },
          { $set: { 'students.$[].subjects.$[subject].code': nextCode } },
          { arrayFilters: [{ 'subject.code': previousCode }] }
        )
      ]);
    }

    res.status(200).json({
      success: true,
      message: `Class ${targetClass.code} updated successfully.`,
      class: targetClass
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'That subject code is already in use.' });
    }
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete a class
// @route   DELETE /api/classes/:idOrCode
// @route   DELETE /api/classes/staff/:staffId/:classCode
exports.deleteClass = async (req, res) => {
  try {
    const identifier = req.params.classCode || req.params.idOrCode || req.params.id;
    const staffId = req.params.staffId || null;

    const targetClass = await findClassByIdOrCode(identifier, staffId);
    if (!targetClass) {
      return res.status(404).json({ success: false, message: `Class "${identifier}" not found.` });
    }

    await Class.findByIdAndDelete(targetClass._id);

    // Also remove from Staff.classes if present
    if (targetClass.staffId) {
      const staff = await Staff.findOne({ staffId: targetClass.staffId });
      if (staff && staff.classes) {
        staff.classes = staff.classes.filter(c => c.code.toUpperCase() !== targetClass.code.toUpperCase());
        await staff.save();
      }
    }

    res.status(200).json({
      success: true,
      message: `Class ${targetClass.code} deleted successfully.`
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Helper: Sync enrolled students from Class to InternalMarks collection
const syncClassStudentsToInternalMarks = async (targetClass) => {
  try {
    const InternalMarks = require('../models/InternalMarks');
    const escapeRegex = (str) => (str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const classCode = (targetClass?.code || '').trim();
    if (!classCode) return;

    let marksheet = await InternalMarks.findOne({
      subjectCode: new RegExp('^' + escapeRegex(classCode) + '$', 'i')
    });

    const enrolled = targetClass.students || targetClass.enrolledStudents || [];

    if (marksheet) {
      const msExisting = new Set((marksheet.students || []).map(s => String(s.rollNo || '').toUpperCase().trim()));
      let updated = false;
      enrolled.forEach(st => {
        const roll = String(st.rollNo || '').toUpperCase().trim();
        if (roll && !msExisting.has(roll)) {
          marksheet.students.push({
            rollNo: roll,
            name: st.name || roll,
            it1: null, it2: null, cia1: null, cia2: null,
            model: null, semester: null, seminar: null, project: null,
            assignment1: null, assignment2: null, assignment3: null, assignment4: null,
            assignment: null, attendance: null, grade: null, consolidated: null
          });
          msExisting.add(roll);
          updated = true;
        }
      });
      if (updated) {
        await marksheet.save();
      }
    } else if (enrolled.length > 0) {
      await InternalMarks.create({
        staffId: targetClass.staffId || 'EMP001',
        staffName: targetClass.staffName || '',
        subjectCode: classCode.toUpperCase(),
        subjectName: targetClass.name || classCode,
        department: targetClass.dept || 'General',
        semester: targetClass.semester || 1,
        students: enrolled.map(st => ({
          rollNo: String(st.rollNo || '').toUpperCase().trim(),
          name: st.name || st.rollNo,
          it1: null, it2: null, cia1: null, cia2: null,
          model: null, semester: null, seminar: null, project: null,
          assignment1: null, assignment2: null, assignment3: null, assignment4: null,
          assignment: null, attendance: null, grade: null, consolidated: null
        })),
        approvalStatus: 'Draft',
        currentApprovalStage: 'Staff',
        isLocked: false
      });
    }
  } catch (mErr) {
    console.error('Error syncing to InternalMarks:', mErr.message);
  }
};

// @desc    Enroll a student into a class
// @route   POST /api/classes/:idOrCode/students
// @route   POST /api/classes/staff/:staffId/:classCode/students
exports.enrollStudent = async (req, res) => {
  try {
    const identifier = req.params.classCode || req.params.idOrCode;
    const staffId = req.params.staffId || null;
    const { rollNo, name, phone, email } = req.body;

    if (!rollNo || !name) {
      return res.status(400).json({ success: false, message: 'rollNo and name are required.' });
    }

    const cleanRollNo = rollNo.trim().toUpperCase();
    const targetClass = await findClassByIdOrCode(identifier, staffId);

    if (!targetClass) {
      return res.status(404).json({ success: false, message: `Class "${identifier}" not found.` });
    }

    const exists = targetClass.students.some(s => s.rollNo.toUpperCase() === cleanRollNo);
    if (exists) {
      return res.status(400).json({
        success: false,
        message: `Student with Roll No ${cleanRollNo} is already enrolled in this class.`
      });
    }

    const newStudent = {
      rollNo: cleanRollNo,
      name: name.trim(),
      phone: (phone || '').trim(),
      email: (email || '').trim(),
      present: true
    };

    targetClass.students.push(newStudent);
    await targetClass.save();

    // Sync to staff embedded classes if exists
    if (targetClass.staffId) {
      const staff = await Staff.findOne({ staffId: targetClass.staffId });
      if (staff && staff.classes) {
        const staffCls = staff.classes.find(c => c.code.toUpperCase() === targetClass.code);
        if (staffCls) {
          const sExists = staffCls.enrolledStudents.some(s => s.rollNo.toUpperCase() === cleanRollNo);
          if (!sExists) {
            staffCls.enrolledStudents.push(newStudent);
            staffCls.totalStudents = staffCls.enrolledStudents.length;
            await staff.save();
          }
        }
      }
    }

    // Sync to main Student collection so the student appears on the Admin Students page as well
    try {
      let mainStudent = await Student.findOne({
        $or: [
          { rollNo: cleanRollNo },
          { studentId: cleanRollNo }
        ]
      });
      if (!mainStudent) {
        const count = await Student.countDocuments();
        const autoId = `STU${String(count + 1).padStart(3, '0')}`;
        const autoAdm = `ADM2024${String(count + 1).padStart(3, '0')}`;
        mainStudent = new Student({
          studentId: autoId,
          admNo: autoAdm,
          rollNo: cleanRollNo,
          name: name.trim(),
          department: targetClass.dept || 'General',
          course: targetClass.dept || targetClass.name,
          sem: targetClass.semester ? `${targetClass.semester}th Sem` : '1st Sem',
          phone: (phone || '').trim(),
          email: (email || '').trim(),
          attendance: 100,
          feeStatus: 'Pending',
          status: 'Active'
        });
        await mainStudent.save();
      }
    } catch (sErr) {
      console.error('Error syncing enrolled student to Student collection:', sErr.message);
    }

    // Sync enrolled student to InternalMarks
    await syncClassStudentsToInternalMarks(targetClass);

    res.status(201).json({
      success: true,
      message: `Student ${name} enrolled in ${targetClass.code}.`,
      student: newStudent,
      totalStudents: targetClass.students.length
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Remove a student from a class
// @route   DELETE /api/classes/:idOrCode/students/:rollNo
// @route   DELETE /api/classes/staff/:staffId/:classCode/students/:rollNo
exports.removeStudent = async (req, res) => {
  try {
    const identifier = req.params.classCode || req.params.idOrCode;
    const staffId = req.params.staffId || null;
    const { rollNo } = req.params;

    const cleanRollNo = rollNo.trim().toUpperCase();
    const targetClass = await findClassByIdOrCode(identifier, staffId);

    if (!targetClass) {
      return res.status(404).json({ success: false, message: `Class "${identifier}" not found.` });
    }

    const initialLen = targetClass.students.length;
    targetClass.students = targetClass.students.filter(s => s.rollNo.toUpperCase() !== cleanRollNo);

    if (targetClass.students.length === initialLen) {
      return res.status(404).json({
        success: false,
        message: `Student with Roll No "${cleanRollNo}" not found in class ${targetClass.code}.`
      });
    }

    await targetClass.save();

    // Sync to staff embedded classes
    if (targetClass.staffId) {
      const staff = await Staff.findOne({ staffId: targetClass.staffId });
      if (staff && staff.classes) {
        const staffCls = staff.classes.find(c => c.code.toUpperCase() === targetClass.code);
        if (staffCls) {
          staffCls.enrolledStudents = staffCls.enrolledStudents.filter(
            s => s.rollNo.toUpperCase() !== cleanRollNo
          );
          staffCls.totalStudents = staffCls.enrolledStudents.length;
          await staff.save();
        }
      }
    }

    res.status(200).json({
      success: true,
      message: `Student ${cleanRollNo} removed from ${targetClass.code}.`,
      totalStudents: targetClass.students.length
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Auto enroll all students matching class department & semester
// @route   POST /api/classes/staff/:staffId/:classCode/auto-enroll
exports.autoEnrollDeptStudents = async (req, res) => {
  try {
    const identifier = req.params.classCode || req.params.idOrCode;
    const staffId = req.params.staffId || null;

    const targetClass = await findClassByIdOrCode(identifier, staffId);
    if (!targetClass) {
      return res.status(404).json({ success: false, message: `Class "${identifier}" not found.` });
    }

    const deptPrefix = (targetClass.dept || '').trim().split(' ')[0] || '';
    const filter = {};
    if (deptPrefix) {
      filter.$or = [
        { department: { $regex: new RegExp(deptPrefix, 'i') } },
        { course: { $regex: new RegExp(deptPrefix, 'i') } }
      ];
    }

    const eligibleStudents = await Student.find(filter);
    let addedCount = 0;

    eligibleStudents.forEach(st => {
      const roll = (st.rollNo || st.studentId || st.regNo || '').trim().toUpperCase();
      if (roll && !targetClass.students.some(s => s.rollNo.toUpperCase() === roll)) {
        targetClass.students.push({
          rollNo: roll,
          name: st.name || 'Student',
          phone: st.phone || '',
          email: st.email || '',
          present: true
        });
        addedCount++;
      }
    });

    if (addedCount > 0) {
      await targetClass.save();
      // Sync to staff embedded
      if (targetClass.staffId) {
        const staff = await Staff.findOne({ staffId: targetClass.staffId });
        if (staff && staff.classes) {
          const staffCls = staff.classes.find(c => c.code.toUpperCase() === targetClass.code.toUpperCase());
          if (staffCls) {
            staffCls.enrolledStudents = targetClass.students;
            staffCls.totalStudents = targetClass.students.length;
            await staff.save();
          }
        }
      }
      // Sync enrolled students to InternalMarks
      await syncClassStudentsToInternalMarks(targetClass);
    }

    res.status(200).json({
      success: true,
      message: `Enrolled ${addedCount} student(s) into ${targetClass.code}. Total enrolled: ${targetClass.students.length}.`,
      totalStudents: targetClass.students.length,
      class: targetClass
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Bulk enroll selected students into a class and sync to InternalMarks
// @route   POST /api/classes/staff/:staffId/:classCode/bulk-enroll
exports.bulkEnrollStudents = async (req, res) => {
  try {
    const identifier = req.params.classCode || req.params.idOrCode;
    const staffId = req.params.staffId || null;
    const { students } = req.body;

    if (!Array.isArray(students) || students.length === 0) {
      return res.status(400).json({ success: false, message: 'Students array cannot be empty.' });
    }

    const targetClass = await findClassByIdOrCode(identifier, staffId);
    if (!targetClass) {
      return res.status(404).json({ success: false, message: `Class "${identifier}" not found.` });
    }

    const existingRolls = new Set(targetClass.students.map(s => s.rollNo.toUpperCase().trim()));
    const addedStudents = [];

    students.forEach(st => {
      const roll = String(st.rollNo || '').toUpperCase().trim();
      if (!roll || existingRolls.has(roll)) return;
      const newSt = {
        rollNo: roll,
        name: (st.name || st.fullName || roll).trim(),
        phone: (st.phone || '').trim(),
        email: (st.email || '').trim(),
        present: true
      };
      targetClass.students.push(newSt);
      existingRolls.add(roll);
      addedStudents.push(newSt);
    });

    await targetClass.save();

    // Sync to staff embedded classes if exists
    if (targetClass.staffId) {
      const staff = await Staff.findOne({ staffId: targetClass.staffId });
      if (staff && staff.classes) {
        const staffCls = staff.classes.find(c => c.code.toUpperCase() === targetClass.code.toUpperCase());
        if (staffCls) {
          staffCls.enrolledStudents = targetClass.students;
          staffCls.totalStudents = targetClass.students.length;
          await staff.save();
        }
      }
    }

    // Sync to InternalMarks collection for this subject
    await syncClassStudentsToInternalMarks(targetClass);

    res.status(200).json({
      success: true,
      message: `Successfully assigned and enrolled ${addedStudents.length} student(s) into ${targetClass.code}.`,
      addedCount: addedStudents.length,
      totalStudents: targetClass.students.length,
      class: targetClass
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

