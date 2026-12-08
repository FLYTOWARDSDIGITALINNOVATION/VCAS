const Department = require('../models/Department');
const Staff = require('../models/Staff');
const Student = require('../models/Student');
const Subject = require('../models/Subject');

const normalizeDeptToken = (value = '') =>
  String(value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

const resolveCanonicalDepartment = (value = '') => {
  const clean = normalizeDeptToken(value);
  if (!clean) return '';
  if (clean.includes('criminology') || clean.includes('forensic') || clean === 'cfs' || clean === 'cafs' || clean === 'bsccfs' || clean === 'bsccafs') return 'criminology';
  if (clean.includes('artificialintelligence') || clean === 'ai' || clean === 'bscai') return 'ai';
  if (clean.includes('computerscience') || clean === 'cs' || clean === 'bsccs') return 'cs';
  if (clean.includes('commerce') || clean === 'bcom' || clean === 'mcom' || clean === 'c') return 'commerce';
  if (clean.includes('management') || clean.includes('businessadministration') || clean === 'bba' || clean === 'mba' || clean === 'm') return 'management';
  if (clean.includes('microbiology') || clean === 'bm' || clean === 'bscmicrobiology' || clean === 'bscmb') return 'microbiology';
  if (clean.includes('physicaleducation') || clean === 'be' || clean === 'bscpe' || clean === 'bpe' || clean === 'bped') return 'physicaleducation';
  if (clean === 'english' || clean.includes('baenglish')) return 'english';
  if (clean === 'tamil' || clean.includes('batamil')) return 'tamil';
  if (clean.includes('math')) return 'mathematics';
  if (clean === 'physics' || clean.includes('bscphysics')) return 'physics';
  if (clean === 'chemistry' || clean.includes('bscchemistry')) return 'chemistry';
  return '';
};

const matchesDepartment = (recordDeptValue, dept) => {
  const recClean = normalizeDeptToken(recordDeptValue);
  if (!recClean) return false;

  const deptNameClean = normalizeDeptToken(dept?.name);
  const deptCodeClean = normalizeDeptToken(dept?.code);

  const recCanon = resolveCanonicalDepartment(recordDeptValue);
  const deptCanon = resolveCanonicalDepartment(dept?.name) || resolveCanonicalDepartment(dept?.code);

  if (recCanon && deptCanon) {
    return recCanon === deptCanon;
  }

  if (recClean === deptNameClean || (deptCodeClean && recClean === deptCodeClean)) {
    return true;
  }

  if (deptNameClean.length >= 4 && recClean.length >= 4) {
    return recClean.includes(deptNameClean) || deptNameClean.includes(recClean);
  }

  return false;
};

const enrichDepartments = async (deptDocs = []) => {
  if (!Array.isArray(deptDocs) || deptDocs.length === 0) return [];

  const [staffList, studentList, subjectList] = await Promise.all([
    Staff.find({}, 'name email phone department role designation status').lean().catch(() => []),
    Student.find({}, 'department course courseAdmitted').lean().catch(() => []),
    Subject.find({}, 'code name department').lean().catch(() => [])
  ]);

  return deptDocs.map(doc => {
    const dept = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };

    const matchedStaff = staffList.filter(s => matchesDepartment(s.department, dept));
    const matchedStudents = studentList.filter(st =>
      matchesDepartment(st.department, dept) ||
      ((!st.department || st.department === 'General') &&
        (matchesDepartment(st.course, dept) || matchesDepartment(st.courseAdmitted, dept)))
    );
    const matchedSubjects = subjectList.filter(sub => matchesDepartment(sub.department, dept));

    const directCourses = Array.isArray(dept.coursesList) ? dept.coursesList : [];
    const directCodes = new Set(
      directCourses.map(c => String(c.code || '').trim().toUpperCase()).filter(Boolean)
    );
    const extraSubjectCount = matchedSubjects.filter(sub => {
      const code = String(sub.code || '').trim().toUpperCase();
      return !code || !directCodes.has(code);
    }).length;
    const totalSubjects = directCourses.length + extraSubjectCount;

    const liveHod = matchedStaff.find(s =>
      !/test/i.test(s.name || '') &&
      (/hod/i.test(s.role || '') || /\bhod\b|head of (the )?department/i.test(s.designation || ''))
    );

    return {
      ...dept,
      hod: (liveHod && liveHod.name) ? liveHod.name : (dept.hod || ''),
      hodEmail: (liveHod && liveHod.email) ? liveHod.email : (dept.hodEmail || ''),
      hodPhone: (liveHod && liveHod.phone) ? liveHod.phone : (dept.hodPhone || ''),
      facultyCount: matchedStaff.length > 0 ? matchedStaff.length : (Number(dept.facultyCount) || 0),
      studentCount: matchedStudents.length > 0 ? matchedStudents.length : (Number(dept.studentCount) || 0),
      courseCount: totalSubjects > 0 ? totalSubjects : (Number(dept.courseCount) || 0)
    };
  });
};

// @desc    Get all departments
// @route   GET /api/departments
exports.getAllDepartments = async (req, res) => {
  try {
    const { search } = req.query;
    const filter = {};

    if (search) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [
        { name: regex },
        { code: regex },
        { hod: regex }
      ];
    }

    const rawDepartments = await Department.find(filter).sort({ name: 1 });
    const departments = await enrichDepartments(rawDepartments);

    res.status(200).json({
      success: true,
      count: departments.length,
      data: departments
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single department by ID or Code
// @route   GET /api/departments/:id
exports.getDepartmentById = async (req, res) => {
  try {
    const { id } = req.params;
    let dept = null;

    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      dept = await Department.findById(id);
    }
    if (!dept) {
      dept = await Department.findOne({ code: id.toUpperCase().trim() });
    }

    if (!dept) {
      return res.status(404).json({ success: false, message: 'Department not found.' });
    }

    const [enriched] = await enrichDepartments([dept]);

    res.status(200).json({
      success: true,
      data: enriched
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create new department
// @route   POST /api/departments
exports.createDepartment = async (req, res) => {
  try {
    const {
      name,
      code,
      hod,
      hodEmail,
      hodPhone,
      totalYears,
      totalSemesters,
      facultyCount,
      studentCount,
      courseCount,
      establishedYear,
      description,
      labs,
      yearBreakdown,
      coursesList
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Department Name is required.'
      });
    }

    let cleanCode = (code || '').trim().toUpperCase();
    if (!cleanCode) {
      const words = name.trim().split(/\s+/).filter(Boolean);
      let candidate = words.length > 1 
        ? words.map(w => w[0]).join('').toUpperCase().slice(0, 5) 
        : name.trim().slice(0, 4).toUpperCase();
      let attempt = candidate;
      let counter = 1;
      while (await Department.findOne({ code: attempt })) {
        attempt = `${candidate}${counter++}`;
      }
      cleanCode = attempt;
    } else {
      const existing = await Department.findOne({ code: cleanCode });
      if (existing) {
        return res.status(400).json({
          success: false,
          message: `Department with code "${cleanCode}" already exists.`
        });
      }
    }

    const years = Number(totalYears) || 3;
    const sems = Number(totalSemesters) || (years * 2);

    const newDept = new Department({
      name: name.trim(),
      code: cleanCode,
      hod: (hod || '').trim(),
      hodEmail: (hodEmail || '').trim().toLowerCase(),
      hodPhone: (hodPhone || '').trim(),
      totalYears: years,
      totalSemesters: sems,
      facultyCount: Number(facultyCount) || 0,
      studentCount: Number(studentCount) || 0,
      courseCount: Array.isArray(coursesList) ? coursesList.length : (Number(courseCount) || 0),
      establishedYear: establishedYear || new Date().getFullYear().toString(),
      description: (description || '').trim(),
      labs: Array.isArray(labs) ? labs : [],
      yearBreakdown: Array.isArray(yearBreakdown) ? yearBreakdown : [],
      coursesList: Array.isArray(coursesList) ? coursesList : []
    });

    const saved = await newDept.save();

    res.status(201).json({
      success: true,
      message: `Department "${saved.name}" (${saved.code}) created successfully.`,
      data: saved
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update department
// @route   PUT /api/departments/:id
exports.updateDepartment = async (req, res) => {
  try {
    const { id } = req.params;
    let dept = null;

    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      dept = await Department.findById(id);
    }
    if (!dept) {
      dept = await Department.findOne({ code: id.toUpperCase().trim() });
    }

    if (!dept) {
      return res.status(404).json({ success: false, message: 'Department not found.' });
    }

    const updates = req.body;
    const allowedFields = [
      'name', 'code', 'hod', 'hodEmail', 'hodPhone', 'totalYears',
      'totalSemesters', 'facultyCount', 'studentCount', 'courseCount',
      'establishedYear', 'description', 'labs', 'yearBreakdown', 'coursesList'
    ];

    allowedFields.forEach(field => {
      if (updates[field] !== undefined) {
        if (field === 'code') {
          dept[field] = updates[field].trim().toUpperCase();
        } else if (typeof updates[field] === 'string') {
          dept[field] = updates[field].trim();
        } else {
          dept[field] = updates[field];
        }
      }
    });

    if (Array.isArray(dept.coursesList)) {
      dept.courseCount = dept.coursesList.length;
    }

    const updated = await dept.save();

    res.status(200).json({
      success: true,
      message: `Department "${updated.name}" updated successfully.`,
      data: updated
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete department
// @route   DELETE /api/departments/:id
exports.deleteDepartment = async (req, res) => {
  try {
    const { id } = req.params;
    let deleted = null;

    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      deleted = await Department.findByIdAndDelete(id);
    }
    if (!deleted) {
      deleted = await Department.findOneAndDelete({ code: id.toUpperCase().trim() });
    }

    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Department not found.' });
    }

    res.status(200).json({
      success: true,
      message: `Department "${deleted.name}" (${deleted.code}) deleted successfully.`
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
