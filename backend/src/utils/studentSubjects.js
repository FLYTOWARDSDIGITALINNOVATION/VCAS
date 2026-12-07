const Student = require('../models/Student');
const Class = require('../models/Class');
const Staff = require('../models/Staff');
const Attendance = require('../models/Attendance');
const InternalMarks = require('../models/InternalMarks');

const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const normalizeCode = (val) => String(val || '').toUpperCase().replace(/\s+/g, '').trim();
const normalizeText = (val) => String(val || '').trim().toLowerCase();

/**
 * Resolve the list of subjects a student is attending from:
 * 1. Enrolled Class rosters (Class.students)
 * 2. Legacy Staff embedded classes (Staff.classes)
 * 3. Attendance sessions recorded for the student
 * 4. InternalMarks sheets containing the student
 */
async function getStudentAttendingSubjects(identifier) {
  const idClean = String(identifier || '').trim();
  if (!idClean) {
    return { student: null, subjects: [], subjectCodes: new Set(), subjectNames: new Set() };
  }

  const idRegex = new RegExp(`^${escapeRegex(idClean)}$`, 'i');
  const student = await Student.findOne({
    $or: [
      { rollNo: idRegex },
      { regNo: idRegex },
      { studentId: idRegex },
      { admNo: idRegex }
    ]
  }).lean();

  const rawIds = [
    idClean,
    student?.rollNo,
    student?.regNo,
    student?.studentId,
    student?.admNo
  ]
    .map((v) => String(v || '').trim())
    .filter(Boolean);

  const upperIds = new Set(rawIds.map((v) => v.toUpperCase()));
  const idRegexes = Array.from(upperIds).map((v) => new RegExp(`^${escapeRegex(v)}$`, 'i'));

  const subjectMap = new Map();

  const addSubject = ({ code, name, department, staffId, staffName }) => {
    const cleanCode = normalizeCode(code);
    const cleanName = String(name || '').trim();
    const key = cleanCode || normalizeText(cleanName);
    if (!key) return;
    const existing = subjectMap.get(key) || {};
    subjectMap.set(key, {
      subjectCode: cleanCode || existing.subjectCode || '',
      subjectName: cleanName || existing.subjectName || cleanCode,
      department: department || existing.department || student?.department || '',
      staffId: staffId || existing.staffId || '',
      staffName: staffName || existing.staffName || ''
    });
  };

  if (idRegexes.length > 0) {
    // 1. Class rosters
    const enrolledClasses = await Class.find({
      $or: [
        { 'students.rollNo': { $in: idRegexes } },
        { 'students.studentId': { $in: idRegexes } },
        { 'students.regNo': { $in: idRegexes } }
      ]
    })
      .select('code name dept staffId staffName')
      .lean();

    enrolledClasses.forEach((cls) => {
      addSubject({
        code: cls.code,
        name: cls.name,
        department: cls.dept,
        staffId: cls.staffId,
        staffName: cls.staffName
      });
    });

    // 2. Staff embedded classes fallback
    const staffRecords = await Staff.find({
      $or: [
        { 'classes.students.rollNo': { $in: idRegexes } },
        { 'classes.enrolledStudents.rollNo': { $in: idRegexes } },
        { 'classes.enrolledStudents.regNo': { $in: idRegexes } }
      ]
    })
      .select('staffId name department classes')
      .lean();

    staffRecords.forEach((st) => {
      (st.classes || []).forEach((cls) => {
        const roster = cls.enrolledStudents || cls.students || [];
        const matched = roster.some((r) =>
          [r.rollNo, r.studentId, r.regNo].some((idVal) => upperIds.has(String(idVal || '').toUpperCase().trim()))
        );
        if (matched) {
          addSubject({
            code: cls.code || cls.classCode,
            name: cls.name || cls.className,
            department: cls.dept || st.department,
            staffId: cls.staffId || st.staffId,
            staffName: cls.staffName || st.name
          });
        }
      });
    });

    // 3. Attendance sessions for this student
    const attendanceSessions = await Attendance.find({
      'records.rollNo': { $in: idRegexes }
    })
      .select('classCode className department staffId staffName')
      .lean();

    attendanceSessions.forEach((att) => {
      addSubject({
        code: att.classCode,
        name: att.className,
        department: att.department,
        staffId: att.staffId,
        staffName: att.staffName
      });
    });

    // 4. InternalMarks sheets for this student
    const marksheets = await InternalMarks.find({
      'students.rollNo': { $in: idRegexes }
    })
      .select('subjectCode subjectName department staffId staffName')
      .lean();

    marksheets.forEach((ms) => {
      addSubject({
        code: ms.subjectCode,
        name: ms.subjectName,
        department: ms.department,
        staffId: ms.staffId,
        staffName: ms.staffName
      });
    });
  }

  const subjects = Array.from(subjectMap.values()).sort((a, b) =>
    (a.subjectCode || a.subjectName).localeCompare(b.subjectCode || b.subjectName)
  );
  const subjectCodes = new Set(subjects.map((s) => normalizeCode(s.subjectCode)).filter(Boolean));
  const subjectNames = new Set(subjects.map((s) => normalizeText(s.subjectName)).filter(Boolean));

  return { student, subjects, subjectCodes, subjectNames };
}

module.exports = {
  getStudentAttendingSubjects,
  normalizeCode,
  normalizeText
};
