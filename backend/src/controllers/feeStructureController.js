const FeeStructure = require('../models/FeeStructure');
const Department = require('../models/Department');

const SEMESTER_FEE_KEYS = ['sem1Fee', 'sem2Fee', 'sem3Fee', 'sem4Fee', 'sem5Fee', 'sem6Fee'];

const resolveCanonicalDeptKey = (value = '') => {
  const clean = String(value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!clean) return '';
  if (clean.includes('criminology') || clean.includes('forensic') || clean === 'cfs' || clean === 'cafs' || clean === 'bsccfs' || clean === 'bsccafs') return 'cfs';
  if (clean.includes('artificialintelligence') || clean === 'ai' || clean === 'bscai') return 'ai';
  if (clean.includes('computerscience') || clean === 'cs' || clean === 'bsccs') return 'cs';
  if (clean.includes('commerce') || clean === 'bcom' || clean === 'c' || clean === 'mcom') return 'bcom';
  if (clean.includes('management') || clean.includes('businessadministration') || clean === 'bba' || clean === 'mba' || clean === 'm') return 'bba';
  if (clean.includes('microbiology') || clean === 'bm' || clean === 'bscmicrobiology' || clean === 'bscmb') return 'bm';
  if (clean.includes('physicaleducation') || clean === 'be' || clean === 'bscpe' || clean === 'bpe' || clean === 'bped') return 'be';
  return clean;
};

const normalizeCluster = (source = {}, fallback = {}) => {
  const base = typeof source.toObject === 'function' ? source.toObject() : { ...source };
  const legacyEnrollmentFee = base.enrollmentFee;
  delete base.enrollmentFee;
  const enroll1Fee = Number(base.enroll1Fee ?? legacyEnrollmentFee ?? fallback.enroll1Fee ?? 0) || 0;
  const enroll2Fee = Number(base.enroll2Fee ?? fallback.enroll2Fee ?? 0) || 0;
  const registrationFee = Number(base.registrationFee ?? fallback.registrationFee ?? 7000) || 0;
  const sem1Fee = Number(base.sem1Fee ?? fallback.sem1Fee ?? 10000) || 0;
  const sem2Fee = Number(base.sem2Fee ?? fallback.sem2Fee ?? 10000) || 0;
  const semFees = {
    sem1Fee,
    sem2Fee,
    sem3Fee: Number(base.sem3Fee ?? fallback.sem3Fee ?? sem1Fee) || 0,
    sem4Fee: Number(base.sem4Fee ?? fallback.sem4Fee ?? sem2Fee) || 0,
    sem5Fee: Number(base.sem5Fee ?? fallback.sem5Fee ?? sem1Fee) || 0,
    sem6Fee: Number(base.sem6Fee ?? fallback.sem6Fee ?? sem2Fee) || 0
  };
  const totalAnnualFee = enroll1Fee + enroll2Fee + registrationFee + semFees.sem1Fee + semFees.sem2Fee;
  const totalProgramFee = enroll1Fee + enroll2Fee + registrationFee + SEMESTER_FEE_KEYS.reduce((sum, key) => sum + semFees[key], 0);
  return {
    ...fallback,
    ...base,
    enroll1Fee,
    enroll2Fee,
    registrationFee,
    ...semFees,
    totalAnnualFee,
    totalProgramFee,
    badge: `₹${totalAnnualFee.toLocaleString('en-IN')} / Year`
  };
};

const DEFAULT_CLUSTERS = [
  {
    cluster: 'B.Com',
    departments: ['B.Com'],
    deptNames: ['Bachelor of Commerce (B.Com)'],
    enroll1Fee: 0,
    enroll2Fee: 0,
    registrationFee: 7000,
    sem1Fee: 10000,
    sem2Fee: 10000,
    sem3Fee: 10000,
    sem4Fee: 10000,
    sem5Fee: 10000,
    sem6Fee: 10000,
    totalAnnualFee: 27000,
    totalProgramFee: 67000,
    color: 'from-blue-600 to-indigo-600',
    borderColor: 'border-blue-200',
    bgColor: 'bg-blue-50/50',
    badge: '₹27,000 / Year'
  },
  {
    cluster: 'BBA',
    departments: ['BBA'],
    deptNames: ['Bachelor of Business Administration (BBA)'],
    enroll1Fee: 0,
    enroll2Fee: 0,
    registrationFee: 7000,
    sem1Fee: 10000,
    sem2Fee: 10000,
    sem3Fee: 10000,
    sem4Fee: 10000,
    sem5Fee: 10000,
    sem6Fee: 10000,
    totalAnnualFee: 27000,
    totalProgramFee: 67000,
    color: 'from-blue-600 to-indigo-600',
    borderColor: 'border-blue-200',
    bgColor: 'bg-blue-50/50',
    badge: '₹27,000 / Year'
  },
  {
    cluster: 'CS',
    departments: ['CS'],
    deptNames: ['B.Sc Computer Science (CS)'],
    enroll1Fee: 0,
    enroll2Fee: 0,
    registrationFee: 8000,
    sem1Fee: 10000,
    sem2Fee: 10000,
    sem3Fee: 10000,
    sem4Fee: 10000,
    sem5Fee: 10000,
    sem6Fee: 10000,
    totalAnnualFee: 28000,
    totalProgramFee: 68000,
    color: 'from-purple-600 to-indigo-600',
    borderColor: 'border-purple-200',
    bgColor: 'bg-purple-50/50',
    badge: '₹28,000 / Year'
  },
  {
    cluster: 'AI',
    departments: ['AI'],
    deptNames: ['B.Sc Artificial Intelligence (AI)'],
    enroll1Fee: 0,
    enroll2Fee: 0,
    registrationFee: 8000,
    sem1Fee: 10000,
    sem2Fee: 10000,
    sem3Fee: 10000,
    sem4Fee: 10000,
    sem5Fee: 10000,
    sem6Fee: 10000,
    totalAnnualFee: 28000,
    totalProgramFee: 68000,
    color: 'from-purple-600 to-indigo-600',
    borderColor: 'border-purple-200',
    bgColor: 'bg-purple-50/50',
    badge: '₹28,000 / Year'
  },
  {
    cluster: 'CFS',
    departments: ['CFS'],
    deptNames: ['B.Sc Criminology & Forensic Science (CFS)'],
    enroll1Fee: 0,
    enroll2Fee: 0,
    registrationFee: 8000,
    sem1Fee: 10000,
    sem2Fee: 10000,
    sem3Fee: 10000,
    sem4Fee: 10000,
    sem5Fee: 10000,
    sem6Fee: 10000,
    totalAnnualFee: 28000,
    totalProgramFee: 68000,
    color: 'from-purple-600 to-indigo-600',
    borderColor: 'border-purple-200',
    bgColor: 'bg-purple-50/50',
    badge: '₹28,000 / Year'
  }
];

const DEFAULT_SCHOLARSHIP_TEMPLATES = [
  {
    id: 'marks_550',
    criteria: 'Marks > 550',
    detail: 'Outstanding Merit (Score > 550 / 600)',
    discountPercent: 100,
    sem1: 0,
    sem2: 0,
    sem1Display: '₹0 (Free)',
    sem2Display: '₹0 (Free)',
    savings: 20000,
    badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-300'
  },
  {
    id: 'marks_500',
    criteria: 'Marks > 500',
    detail: 'High Merit (Score > 500 / 600)',
    discountPercent: 75,
    sem1: 2500,
    sem2: 2500,
    sem1Display: '₹2,500',
    sem2Display: '₹2,500',
    savings: 15000,
    badgeColor: 'bg-blue-100 text-blue-800 border-blue-300'
  },
  {
    id: 'marks_450',
    criteria: 'Marks > 450',
    detail: 'First Class Merit (Score > 450 / 600)',
    discountPercent: 50,
    sem1: 5000,
    sem2: 5000,
    sem1Display: '₹5,000',
    sem2Display: '₹5,000',
    savings: 10000,
    badgeColor: 'bg-indigo-100 text-indigo-800 border-indigo-300'
  },
  {
    id: 'marks_400',
    criteria: 'Marks > 400',
    detail: 'Standard Merit (Score > 400 / 600)',
    discountPercent: 25,
    sem1: 7500,
    sem2: 7500,
    sem1Display: '₹7,500',
    sem2Display: '₹7,500',
    savings: 5000,
    badgeColor: 'bg-amber-100 text-amber-800 border-amber-300'
  },
  {
    id: 'single_parent',
    criteria: 'Single Parent',
    detail: 'Welfare Concession for single-parent students',
    discountPercent: 25,
    sem1: 7500,
    sem2: 7500,
    sem1Display: '₹7,500',
    sem2Display: '₹7,500',
    savings: 5000,
    badgeColor: 'bg-pink-100 text-pink-800 border-pink-300'
  },
  {
    id: 'disabled',
    criteria: 'Disabled',
    detail: 'Differently Abled Students Welfare Concession',
    discountPercent: 25,
    sem1: 7500,
    sem2: 7500,
    sem1Display: '₹7,500',
    sem2Display: '₹7,500',
    savings: 5000,
    badgeColor: 'bg-teal-100 text-teal-800 border-teal-300'
  },
  {
    id: 'special_scholar',
    criteria: 'Special Scholar',
    detail: 'Sports, Trust, or Special Management Quota',
    discountPercent: null,
    sem1: null,
    sem2: null,
    sem1Display: 'Discretionary (?)',
    sem2Display: 'Discretionary (?)',
    savings: 'Variable',
    badgeColor: 'bg-purple-100 text-purple-800 border-purple-300'
  }
];

const SCHOLARSHIP_SEMESTERS = [1, 2, 3, 4, 5, 6];
const DEPARTMENT_ID_PREFIX = /^(bcom|bba|cs|ai|cfs)_/i;

const formatScholarshipAmount = amount =>
  amount === null ? 'Discretionary' : `₹${Number(amount).toLocaleString('en-IN')}`;

const normalizeScholarships = scholarships => {
  const rows = Array.isArray(scholarships) ? scholarships : [];
  const uniqueRows = new Map();

  rows.forEach(row => {
    const scholarship = typeof row.toObject === 'function' ? row.toObject() : { ...row };
    const id = String(scholarship.id || '').trim();
    const normalizedId = id.replace(DEPARTMENT_ID_PREFIX, '');
    if (!uniqueRows.has(normalizedId)) uniqueRows.set(normalizedId, scholarship);
  });

  return Array.from(uniqueRows.entries()).map(([id, source]) => {
    const scholarship = {
      ...source,
      id: id || `custom_${Math.random().toString(36).slice(2, 10)}`,
      criteria: String(source.criteria || '').trim() || 'Custom Scholarship',
      detail: String(source.detail || '').trim()
    };
    if (source.discountPercent !== null && source.discountPercent !== undefined && source.discountPercent !== '') {
      scholarship.discountPercent = Math.min(100, Math.max(0, Number(source.discountPercent) || 0));
    } else {
      scholarship.discountPercent = null;
    }
    const needsSemesterExpansion = SCHOLARSHIP_SEMESTERS.slice(2).some(semester =>
      source[`sem${semester}`] == null && source.discountPercent != null
    );
    delete scholarship._id;
    delete scholarship.department;

    SCHOLARSHIP_SEMESTERS.forEach(semester => {
      if (semester > 2 && scholarship[`sem${semester}`] == null && scholarship.discountPercent != null) {
        const sourceSemester = semester % 2 === 1 ? 1 : 2;
        scholarship[`sem${semester}`] = scholarship[`sem${sourceSemester}`] ?? null;
      }

      if (scholarship[`sem${semester}`] !== null && scholarship[`sem${semester}`] !== undefined && scholarship[`sem${semester}`] !== '') {
        scholarship[`sem${semester}`] = Math.max(0, Number(scholarship[`sem${semester}`]) || 0);
      } else {
        scholarship[`sem${semester}`] = null;
      }

      const amount = scholarship[`sem${semester}`];
      scholarship[`sem${semester}Display`] = formatScholarshipAmount(amount);
    });

    if (needsSemesterExpansion && typeof scholarship.savings === 'number' && scholarship.discountPercent != null) {
      scholarship.savings *= 3;
    }

    return scholarship;
  });
};

const DEFAULT_SCHOLARSHIPS = normalizeScholarships(DEFAULT_SCHOLARSHIP_TEMPLATES);

const DEFAULT_MISC_FEES = [
  { feeType: 'Lab Fees', amount: 2500 },
  { feeType: 'Library Fees', amount: 1000 },
  { feeType: 'Sports & Culturals Fees', amount: 1500 },
  { feeType: 'Special Amenities Fees', amount: 1200 },
  { feeType: 'ID Card / Badge Fees', amount: 300 },
  { feeType: 'Uniform Fees', amount: 0 },
  { feeType: 'Book Fees', amount: 0 },
  { feeType: 'Registration / Admission Fees', amount: 2000 },
  { feeType: 'Certificate / Verification Fees', amount: 500 },
  { feeType: 'Seminar & Workshop Fees', amount: 800 },
  { feeType: 'Hostel Maintenance Fees', amount: 5000 },
  { feeType: 'Other / Custom Fees', amount: 1000 }
];

// Start empty: Super Admin adds only the components the college actually uses.
const DEFAULT_EXAM_FEES = [];
const DEFAULT_TRANSPORT_FEES = [];
const DEFAULT_TUITION_FEES = [];

const FEE_COMPONENT_FIELDS = {
  examFees: DEFAULT_EXAM_FEES,
  transportFees: DEFAULT_TRANSPORT_FEES,
  tuitionFees: DEFAULT_TUITION_FEES
};

const sanitizeFeeComponents = (list) => {
  if (!Array.isArray(list)) return null;
  const seen = new Set();
  return list
    .map(item => ({
      feeType: String(item?.feeType || '').trim(),
      amount: Math.max(0, Number(item?.amount) || 0)
    }))
    .filter(item => {
      if (!item.feeType) return false;
      const key = item.feeType.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
};

// @desc    Get current Fee Structure
// @route   GET /api/fee-structure
exports.getFeeStructure = async (req, res) => {
  try {
    let feeDoc = await FeeStructure.findOne().sort({ updatedAt: -1 });
    if (!feeDoc) {
      feeDoc = await FeeStructure.create({
        academicYear: '2025–2026',
        clusters: DEFAULT_CLUSTERS,
        scholarships: DEFAULT_SCHOLARSHIPS,
        miscellaneousFees: DEFAULT_MISC_FEES,
        examFees: DEFAULT_EXAM_FEES,
        transportFees: DEFAULT_TRANSPORT_FEES,
        tuitionFees: DEFAULT_TUITION_FEES,
        lastUpdatedBy: 'System Default',
        lastUpdatedRole: 'Super Admin',
        lastUpdatedAt: new Date()
      });
    }

    let modified = false;
    if (feeDoc && Array.isArray(feeDoc.clusters)) {
      const legacyClusters = feeDoc.clusters;
      const hasOneEntryPerDepartment = DEFAULT_CLUSTERS.every(defaultCluster =>
        legacyClusters.some(cluster =>
          cluster.departments?.length === 1 &&
          cluster.departments[0].toLowerCase() === defaultCluster.departments[0].toLowerCase()
        )
      );
      if (!hasOneEntryPerDepartment) {
        const knownCodes = new Set(DEFAULT_CLUSTERS.flatMap(cluster =>
          cluster.departments.map(department => department.toLowerCase())
        ));
        const splitClusters = DEFAULT_CLUSTERS.map(defaultCluster => {
          const department = defaultCluster.departments[0].toLowerCase();
          const source = legacyClusters.find(cluster =>
            (cluster.departments || []).some(value => value.toLowerCase() === department)
          );
          return normalizeCluster(source || defaultCluster, defaultCluster);
        });
        const extraClusters = legacyClusters
          .filter(cluster => !(cluster.departments || []).some(value => knownCodes.has(value.toLowerCase())))
          .map(cluster => normalizeCluster(cluster));
        feeDoc.clusters = [...splitClusters, ...extraClusters];
        modified = true;
      } else if (legacyClusters.some(c =>
        c.enroll1Fee === undefined || c.enroll1Fee === null ||
        c.enroll2Fee === undefined || c.enroll2Fee === null ||
        SEMESTER_FEE_KEYS.some(k => c[k] === undefined || c[k] === null) ||
        c.totalProgramFee === undefined || c.totalProgramFee === null
      )) {
        feeDoc.clusters = legacyClusters.map(c => normalizeCluster(c));
        modified = true;
      }

      // Sync any extra departments added in DepartmentManagement (e.g., BM, BE) so all departments have 6-semester fee schedules
      const allDepts = await Department.find({}, 'code name').lean().catch(() => []);
      if (Array.isArray(allDepts) && allDepts.length > 0) {
        const existingKeys = new Set(
          feeDoc.clusters.flatMap(c => [
            resolveCanonicalDeptKey(c.cluster),
            ...(c.departments || []).map(resolveCanonicalDeptKey),
            ...(c.deptNames || []).map(resolveCanonicalDeptKey)
          ]).filter(Boolean)
        );
        const missingDeptClusters = [];
        allDepts.forEach(dept => {
          const codeKey = resolveCanonicalDeptKey(dept.code);
          const nameKey = resolveCanonicalDeptKey(dept.name);
          if ((codeKey && existingKeys.has(codeKey)) || (nameKey && existingKeys.has(nameKey))) {
            return;
          }
          const code = (dept.code || dept.name || '').trim().toUpperCase();
          const name = (dept.name || code).trim();
          const isScience = /bsc|b\.sc|science|microbiology|physical|computer|ai|forensic/i.test(name);
          const regFee = isScience ? 8000 : 7000;
          missingDeptClusters.push(normalizeCluster({
            cluster: code || name,
            departments: [code || name],
            deptNames: [`${name}${code && code !== name ? ` (${code})` : ''}`],
            enroll1Fee: 0,
            enroll2Fee: 0,
            registrationFee: regFee,
            sem1Fee: 10000,
            sem2Fee: 10000,
            sem3Fee: 10000,
            sem4Fee: 10000,
            sem5Fee: 10000,
            sem6Fee: 10000,
            color: isScience ? 'from-purple-600 to-indigo-600' : 'from-blue-600 to-indigo-600',
            borderColor: isScience ? 'border-purple-200' : 'border-blue-200',
            bgColor: isScience ? 'bg-purple-50/50' : 'bg-blue-50/50'
          }));
          if (codeKey) existingKeys.add(codeKey);
          if (nameKey) existingKeys.add(nameKey);
        });
        if (missingDeptClusters.length > 0) {
          feeDoc.clusters = [...feeDoc.clusters, ...missingDeptClusters];
          modified = true;
        }
      }
    }

    if (feeDoc && Array.isArray(feeDoc.scholarships)) {
      const normalizedScholarships = normalizeScholarships(feeDoc.scholarships);
      if (
        normalizedScholarships.length !== feeDoc.scholarships.length ||
        feeDoc.scholarships.some(slab =>
          slab.department ||
          DEPARTMENT_ID_PREFIX.test(String(slab.id || '')) ||
          SCHOLARSHIP_SEMESTERS.some(semester => slab[`sem${semester}`] == null && slab.discountPercent != null)
        )
      ) {
        feeDoc.scholarships = normalizedScholarships;
        modified = true;
      }
    }

    if (!feeDoc.miscellaneousFees || feeDoc.miscellaneousFees.length === 0) {
      feeDoc.miscellaneousFees = DEFAULT_MISC_FEES;
      modified = true;
    }

    Object.keys(FEE_COMPONENT_FIELDS).forEach((field) => {
      if (!Array.isArray(feeDoc[field])) {
        feeDoc[field] = [];
        modified = true;
        return;
      }
      const seen = new Set();
      const deduped = feeDoc[field].filter((item) => {
        const key = String(item?.feeType || '').trim().toLowerCase();
        if (!key) return false;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      if (deduped.length !== feeDoc[field].length) {
        feeDoc[field] = deduped;
        modified = true;
      }
    });

    if (modified) {
      await feeDoc.save();
    }

    return res.status(200).json({
      success: true,
      data: feeDoc
    });
  } catch (err) {
    console.error('getFeeStructure error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve fee structure',
      error: err.message
    });
  }
};

// @desc    Update Fee Structure (Synchronized across Superadmin, Accountant & Office Staff)
// @route   PUT /api/fee-structure
exports.updateFeeStructure = async (req, res) => {
  try {
    const { clusters, scholarships, miscellaneousFees, academicYear, updatedBy, updatedRole } = req.body;

    // Shared fee structure should be visible and editable across admin + finance roles.
    let feeDoc = await FeeStructure.findOne().sort({ updatedAt: -1 });

    const updateData = {
      lastUpdatedBy: updatedBy || 'Authorized Administrator',
      lastUpdatedRole: updatedRole || 'Admin',
      lastUpdatedAt: new Date()
    };

    if (academicYear) updateData.academicYear = academicYear;
    if (Array.isArray(clusters)) {
      // Recompute badges and totals across all 6 semesters
      updateData.clusters = clusters.map(c => normalizeCluster(c));
    }
    if (Array.isArray(scholarships)) {
      updateData.scholarships = normalizeScholarships(scholarships);
    }
    if (Array.isArray(miscellaneousFees)) {
      updateData.miscellaneousFees = miscellaneousFees
        .map(m => ({
          feeType: String(m.feeType || '').trim(),
          amount: Math.max(0, Number(m.amount) || 0)
        }))
        .filter(m => m.feeType.length > 0);
    }

    Object.keys(FEE_COMPONENT_FIELDS).forEach(field => {
      const sanitized = sanitizeFeeComponents(req.body[field]);
      if (sanitized) updateData[field] = sanitized;
    });

    if (!feeDoc) {
      feeDoc = new FeeStructure({
        academicYear: academicYear || '2025–2026',
        clusters: updateData.clusters || DEFAULT_CLUSTERS,
        scholarships: updateData.scholarships || DEFAULT_SCHOLARSHIPS,
        miscellaneousFees: updateData.miscellaneousFees || DEFAULT_MISC_FEES,
        examFees: updateData.examFees || DEFAULT_EXAM_FEES,
        transportFees: updateData.transportFees || DEFAULT_TRANSPORT_FEES,
        tuitionFees: updateData.tuitionFees || DEFAULT_TUITION_FEES,
        ...updateData
      });
      await feeDoc.save();
    } else {
      Object.assign(feeDoc, updateData);
      await feeDoc.save();
    }

    return res.status(200).json({
      success: true,
      message: `Fee structure successfully updated by ${feeDoc.lastUpdatedRole} (${feeDoc.lastUpdatedBy})!`,
      data: feeDoc
    });
  } catch (err) {
    console.error('updateFeeStructure error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to update fee structure',
      error: err.message
    });
  }
};

// @desc    Get Miscellaneous Fees List
// @route   GET /api/fee-structure/miscellaneous-fees
exports.getMiscellaneousFees = async (req, res) => {
  try {
    let feeDoc = await FeeStructure.findOne().sort({ updatedAt: -1 });
    if (!feeDoc) {
      feeDoc = await FeeStructure.create({
        academicYear: '2025–2026',
        clusters: DEFAULT_CLUSTERS,
        scholarships: DEFAULT_SCHOLARSHIPS,
        miscellaneousFees: DEFAULT_MISC_FEES,
        examFees: DEFAULT_EXAM_FEES,
        transportFees: DEFAULT_TRANSPORT_FEES,
        tuitionFees: DEFAULT_TUITION_FEES,
        lastUpdatedBy: 'System Default',
        lastUpdatedRole: 'Super Admin',
        lastUpdatedAt: new Date()
      });
    } else if (!feeDoc.miscellaneousFees || feeDoc.miscellaneousFees.length === 0) {
      feeDoc.miscellaneousFees = DEFAULT_MISC_FEES;
      await feeDoc.save();
    }

    return res.status(200).json({
      success: true,
      data: feeDoc.miscellaneousFees
    });
  } catch (err) {
    console.error('getMiscellaneousFees error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve miscellaneous fees',
      error: err.message
    });
  }
};

// @desc    Update Miscellaneous Fees Structure (Super Admin exclusive)
// @route   PUT /api/fee-structure/miscellaneous-fees
exports.updateMiscellaneousFees = async (req, res) => {
  try {
    const { miscellaneousFees, updatedBy, updatedRole } = req.body;
    let feeDoc = await FeeStructure.findOne().sort({ updatedAt: -1 });
    if (!feeDoc) {
      feeDoc = new FeeStructure({
        academicYear: '2025–2026',
        clusters: DEFAULT_CLUSTERS,
        scholarships: DEFAULT_SCHOLARSHIPS,
        miscellaneousFees: DEFAULT_MISC_FEES
      });
    }

    if (Array.isArray(miscellaneousFees)) {
      feeDoc.miscellaneousFees = miscellaneousFees
        .map(m => ({
          feeType: String(m.feeType || '').trim(),
          amount: Math.max(0, Number(m.amount) || 0)
        }))
        .filter(m => m.feeType.length > 0);
    }
    feeDoc.lastUpdatedBy = updatedBy || 'Super Admin';
    feeDoc.lastUpdatedRole = updatedRole || 'Super Admin';
    feeDoc.lastUpdatedAt = new Date();
    await feeDoc.save();

    return res.status(200).json({
      success: true,
      message: 'Miscellaneous fees structure saved successfully',
      data: feeDoc.miscellaneousFees
    });
  } catch (err) {
    console.error('updateMiscellaneousFees error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to update miscellaneous fees',
      error: err.message
    });
  }
};

// @desc    Reset Fee Structure to official defaults
// @route   POST /api/fee-structure/reset
exports.resetFeeStructure = async (req, res) => {
  try {
    const { resetBy, resetRole } = req.body;
    let feeDoc = await FeeStructure.findOne().sort({ updatedAt: -1 });

    const defaultData = {
      academicYear: '2025–2026',
      clusters: DEFAULT_CLUSTERS,
      scholarships: DEFAULT_SCHOLARSHIPS,
      miscellaneousFees: DEFAULT_MISC_FEES,
      examFees: DEFAULT_EXAM_FEES,
      transportFees: DEFAULT_TRANSPORT_FEES,
      tuitionFees: DEFAULT_TUITION_FEES,
      lastUpdatedBy: resetBy || 'Super Admin',
      lastUpdatedRole: resetRole || 'Super Admin',
      lastUpdatedAt: new Date()
    };

    if (!feeDoc) {
      feeDoc = await FeeStructure.create(defaultData);
    } else {
      Object.assign(feeDoc, defaultData);
      await feeDoc.save();
    }

    return res.status(200).json({
      success: true,
      message: 'Fee structure reset to official standard default.',
      data: feeDoc
    });
  } catch (err) {
    console.error('resetFeeStructure error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to reset fee structure',
      error: err.message
    });
  }
};
