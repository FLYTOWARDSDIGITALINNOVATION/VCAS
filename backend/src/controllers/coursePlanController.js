const CoursePlan = require('../models/CoursePlan');
const { getStudentAttendingSubjects, normalizeCode, normalizeText } = require('../utils/studentSubjects');

// GET /api/course-plans/student/:identifier
exports.getPlansForStudent = async (req, res) => {
  try {
    const { identifier } = req.params;
    const { student, subjects, subjectCodes, subjectNames } = await getStudentAttendingSubjects(identifier);

    if (subjectCodes.size === 0 && subjectNames.size === 0) {
      return res.json({ success: true, count: 0, attendingSubjects: subjects, data: [] });
    }

    const studentDept = normalizeText(student?.department || student?.course || '');
    const allPlans = await CoursePlan.find({}).sort({ subjectName: 1, updatedAt: -1 }).lean();

    const matchedPlans = allPlans.filter((plan) => {
      const planCode = normalizeCode(plan.subjectCode);
      const planName = normalizeText(plan.subjectName);
      if (planCode && subjectCodes.has(planCode)) return true;
      if (planName && subjectNames.has(planName)) {
        const planDept = normalizeText(plan.department);
        return !studentDept || !planDept || planDept === studentDept || planDept.includes(studentDept) || studentDept.includes(planDept);
      }
      return false;
    });

    res.json({
      success: true,
      count: matchedPlans.length,
      attendingSubjects: subjects,
      data: matchedPlans
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/course-plans/:staffId
exports.getPlansByStaff = async (req, res) => {
  try {
    const { staffId } = req.params;
    const plans = await CoursePlan.find({ staffId }).sort({ updatedAt: -1 });
    res.json({ success: true, count: plans.length, data: plans });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/course-plans
exports.getAllPlans = async (req, res) => {
  try {
    const filter = {};
    const departmentQuery = String(req.query.department || '').trim();
    if (req.query.academicYear) filter.academicYear = req.query.academicYear;
    if (req.query.staffId) filter.staffId = req.query.staffId;
    let plans = await CoursePlan.find(filter).sort({ department: 1, subjectName: 1 }).lean();

    if (departmentQuery) {
      const requestedDepartment = normalizeText(departmentQuery);
      plans = plans.filter((plan) => {
        const planDepartment = normalizeText(plan.department);
        return planDepartment === requestedDepartment ||
          planDepartment.includes(requestedDepartment) ||
          requestedDepartment.includes(planDepartment);
      });
    }

    res.json({ success: true, count: plans.length, data: plans });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/course-plans/detail/:id
exports.getPlanById = async (req, res) => {
  try {
    const plan = await CoursePlan.findById(req.params.id);
    if (!plan) return res.status(404).json({ success: false, message: 'Course Plan not found' });
    res.json({ success: true, data: plan });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/course-plans
exports.createPlan = async (req, res) => {
  try {
    const {
      staffId,
      staffName,
      department,
      subjectName,
      subjectCode,
      academicYear,
      yearSemester,
      topics,
      status
    } = req.body;

    if (!staffId || !subjectName) {
      return res.status(400).json({ success: false, message: 'Staff ID and Subject Name are required' });
    }

    const sanitizedTopics = Array.isArray(topics)
      ? topics.map((t, idx) => ({
          sNo: Number(t.sNo) || (idx + 1),
          plannedDate: String(t.plannedDate || ''),
          plannedDates: Array.isArray(t.plannedDates)
            ? t.plannedDates.map(date => String(date || '').trim()).filter(Boolean)
            : (t.plannedDate ? [String(t.plannedDate)] : []),
          noOfHours: (t.noOfHours === '' || t.noOfHours === null || t.noOfHours === undefined) ? 0 : Math.max(0, Number(t.noOfHours) || 0),
          topic: String(t.topic || ''),
          executionDate: String(t.executionDate || ''),
          executionDates: Array.isArray(t.executionDates)
            ? t.executionDates.map(date => String(date || '').trim()).filter(Boolean)
            : (t.executionDate ? [String(t.executionDate)] : []),
          executionHours: (t.executionHours === '' || t.executionHours === null || t.executionHours === undefined) ? 0 : Math.max(0, Number(t.executionHours) || 0),
          deviation: String(t.deviation || ''),
          sign: t.sign || t.status || 'Pending',
          status: t.status || t.sign || 'Pending'
        }))
      : [];

    const newPlan = await CoursePlan.create({
      staffId,
      staffName: staffName || '',
      department: department || '',
      subjectName: subjectName.trim(),
      subjectCode: (subjectCode || '').trim(),
      academicYear: academicYear || '2026-2027',
      yearSemester: yearSemester || 'I / I',
      status: status || 'In Progress',
      topics: sanitizedTopics
    });

    res.status(201).json({ success: true, data: newPlan, message: 'Course Plan created successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// PUT /api/course-plans/:id
exports.updatePlan = async (req, res) => {
  try {
    const updateData = { ...req.body };
    if (Array.isArray(updateData.topics)) {
      updateData.topics = updateData.topics.map((t, idx) => ({
        sNo: Number(t.sNo) || (idx + 1),
        plannedDate: String(t.plannedDate || ''),
        plannedDates: Array.isArray(t.plannedDates)
          ? t.plannedDates.map(date => String(date || '').trim()).filter(Boolean)
          : (t.plannedDate ? [String(t.plannedDate)] : []),
        noOfHours: (t.noOfHours === '' || t.noOfHours === null || t.noOfHours === undefined) ? 0 : Math.max(0, Number(t.noOfHours) || 0),
        topic: String(t.topic || ''),
        executionDate: String(t.executionDate || ''),
        executionDates: Array.isArray(t.executionDates)
          ? t.executionDates.map(date => String(date || '').trim()).filter(Boolean)
          : (t.executionDate ? [String(t.executionDate)] : []),
        executionHours: (t.executionHours === '' || t.executionHours === null || t.executionHours === undefined) ? 0 : Math.max(0, Number(t.executionHours) || 0),
        deviation: String(t.deviation || ''),
        sign: t.sign || t.status || 'Pending',
        status: t.status || t.sign || 'Pending'
      }));
    }
    const updated = await CoursePlan.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ success: false, message: 'Course Plan not found' });
    res.json({ success: true, data: updated, message: 'Course Plan updated successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// DELETE /api/course-plans/:id
exports.deletePlan = async (req, res) => {
  try {
    const deleted = await CoursePlan.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ success: false, message: 'Course Plan not found' });
    res.json({ success: true, message: 'Course Plan deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
