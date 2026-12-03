const Staff = require('../models/Staff');

// Helper to compute initials
function getInitials(name) {
  if (!name) return 'ST';
  const clean = name.replace(/^(Dr\.|Prof\.|Mr\.|Mrs\.|Ms\.)\s*/i, '').trim();
  const parts = clean.split(' ').filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return clean.substring(0, 2).toUpperCase();
}

// @desc   Get all staff members
// @route  GET /api/staff
exports.getAllStaff = async (req, res) => {
  try {
    const { search, department, role } = req.query;
    const filter = {};
    if (department && department !== 'All' && department !== 'All Departments') {
      filter.department = department;
    }
    if (role && role !== 'All') {
      filter.role = role;
    }
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [
        { name: regex },
        { staffId: regex },
        { email: regex },
        { designation: regex },
        { department: regex },
        { phone: regex }
      ];
    }
    const staffMembers = await Staff.find(filter).select('-password').sort({ createdAt: -1 });
    res.status(200).json({
      success: true,
      count: staffMembers.length,
      data: staffMembers
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc   Get single staff by ID (mongo _id or staffId)
// @route  GET /api/staff/:id
exports.getStaffById = async (req, res) => {
  try {
    const { id } = req.params;
    let staff = null;

    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      staff = await Staff.findById(id).select('-password');
    }
    if (!staff) {
      staff = await Staff.findOne({ staffId: id }).select('-password');
    }

    if (!staff) {
      return res.status(404).json({ success: false, message: 'Staff member not found.' });
    }

    res.status(200).json({ success: true, data: staff });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc   Create new staff member
// @route  POST /api/staff
exports.createStaff = async (req, res) => {
  try {
    const {
      empId,
      staffId,
      name,
      email,
      phone,
      department,
      designation,
      role,
      employmentType,
      status,
      joiningDate,
      qualification,
      experience,
      bloodGroup,
      dob,
      address,
      emergencyContact,
      avatarBg,
      password,
      classTeacherOf,
      profileImage,
      netSetExamStatus,
      netSetExamCertificate,
      netSetCertificateName
    } = req.body;

    let finalStaffId = (empId || staffId || '').trim().toUpperCase();

    if (!name || !email || !department) {
      return res.status(400).json({
        success: false,
        message: 'Name, Email, and Department are required.'
      });
    }

    if (!finalStaffId) {
      let unique = false;
      while (!unique) {
        const candidate = `EMP${Math.floor(1000 + Math.random() * 9000)}`;
        const exists = await Staff.findOne({ staffId: candidate });
        if (!exists) {
          finalStaffId = candidate;
          unique = true;
        }
      }
    } else {
      const existingId = await Staff.findOne({ staffId: finalStaffId });
      if (existingId) {
        return res.status(400).json({
          success: false,
          message: `Staff member with ID "${finalStaffId}" already exists.`
        });
      }
    }

    const existingEmail = await Staff.findOne({ email: email.toLowerCase().trim() });
    if (existingEmail) {
      return res.status(400).json({
        success: false,
        message: `Staff member with email "${email}" already exists.`
      });
    }

    const finalRole = (role && role !== 'Staff') 
      ? role 
      : (designation === 'Accountant' || (department && department.toLowerCase().includes('account'))
          ? 'Accountant'
          : (designation === 'Office Staff' || (department && department.toLowerCase().includes('office'))
              ? 'Office Staff'
              : (role || 'Staff')));

    const isFinanceOrOffice = finalRole === 'Accountant' || finalRole === 'Office Staff';

    const newStaff = new Staff({
      staffId: finalStaffId,
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password: password || 'vcas@2026',
      phone: phone ? phone.trim() : '',
      department: department.trim(),
      designation: designation || (finalRole === 'Accountant' ? 'Accountant' : finalRole === 'Office Staff' ? 'Office Staff' : 'Assistant Professor'),
      role: finalRole,
      isProfileCompleted: isFinanceOrOffice ? true : false,
      employmentType: employmentType || 'Permanent / Full-Time',
      status: status || 'Active',
      joiningDate: joiningDate || new Date().toISOString().split('T')[0],
      qualification: qualification || '',
      experience: experience || '',
      bloodGroup: bloodGroup || 'O+',
      dob: dob || '',
      address: address || '',
      emergencyContact: emergencyContact || '',
      avatarBg: avatarBg || 'bg-purple-600',
      avatarText: getInitials(name),
      profileImage: profileImage || '',
      netSetExamStatus: netSetExamStatus || 'Not Applicable',
      netSetExamCertificate: netSetExamCertificate || '',
      netSetCertificateName: netSetCertificateName || '',
      aadhaar: req.body.aadhaar ? req.body.aadhaar.trim() : '',
      pan: req.body.pan ? req.body.pan.trim().toUpperCase() : '',
      bankAccountNo: req.body.bankAccountNo ? req.body.bankAccountNo.trim() : '',
      bankName: req.body.bankName ? req.body.bankName.trim() : '',
      ifscCode: req.body.ifscCode ? req.body.ifscCode.trim().toUpperCase() : '',
      bankBranch: req.body.bankBranch ? req.body.bankBranch.trim() : '',
      classTeacherOf: classTeacherOf || '',
      postAppliedFor: req.body.postAppliedFor || '',
      age: req.body.age || '',
      gender: req.body.gender || 'Male',
      maritalStatus: req.body.maritalStatus || 'Single',
      fatherOrSpouseName: req.body.fatherOrSpouseName || '',
      nationality: req.body.nationality || 'Indian',
      religion: req.body.religion || 'Hindu',
      community: req.body.community || 'BC',
      caste: req.body.caste || '',
      permanentAddress: req.body.permanentAddress || '',
      communicationAddress: req.body.communicationAddress || '',
      whatsapp: req.body.whatsapp || '',
      academicQualifications: Array.isArray(req.body.academicQualifications) ? req.body.academicQualifications : [],
      experienceDetails: Array.isArray(req.body.experienceDetails) ? req.body.experienceDetails : [],
      publications: req.body.publications || {},
      programmes: req.body.programmes || {},
      projectFunds: Array.isArray(req.body.projectFunds) ? req.body.projectFunds : [],
      otherInformation: req.body.otherInformation || '',
      references: Array.isArray(req.body.references) ? req.body.references : [],
      payExpected: req.body.payExpected || '',
      payLastObtained: req.body.payLastObtained || '',
      lastPayCertificate: req.body.lastPayCertificate || '',
      place: req.body.place || 'Tenkasi',
      applicationDate: req.body.applicationDate || '',
      educationalCertificatesDoc: req.body.educationalCertificatesDoc || '',
      experienceCertificatesDoc: req.body.experienceCertificatesDoc || '',
      classes: []
    });

    const savedStaff = await newStaff.save();
    const staffData = savedStaff.toObject();
    delete staffData.password;

    res.status(201).json({
      success: true,
      message: `Staff member "${savedStaff.name}" created successfully.`,
      data: staffData
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc   Update staff member
// @route  PUT /api/staff/:id
exports.updateStaff = async (req, res) => {
  try {
    const { id } = req.params;
    let staff = null;

    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      staff = await Staff.findById(id);
    }
    if (!staff) {
      staff = await Staff.findOne({ staffId: id });
    }

    if (!staff) {
      return res.status(404).json({ success: false, message: 'Staff member not found.' });
    }

    if (req.body.email !== undefined) {
      if (typeof req.body.email !== 'string' || !req.body.email.trim()) {
        return res.status(400).json({ success: false, message: 'A valid email address is required.' });
      }

      const email = req.body.email.trim().toLowerCase();
      const existingEmail = await Staff.findOne({ email, _id: { $ne: staff._id } });
      if (existingEmail) {
        return res.status(409).json({ success: false, message: `A staff member with email "${email}" already exists.` });
      }
      staff.email = email;
    }

    const allowedUpdates = [
      'name', 'phone', 'department', 'designation', 'role', 'employmentType',
      'status', 'joiningDate', 'qualification', 'experience', 'bloodGroup',
      'dob', 'address', 'emergencyContact', 'avatarBg', 'classTeacherOf', 'password', 'profileImage',
      'twoFactorEnabled',
      'netSetExamStatus', 'netSetExamCertificate', 'netSetCertificateName',
      'aadhaar', 'pan', 'bankAccountNo', 'bankName', 'ifscCode', 'bankBranch',
      'postAppliedFor', 'age', 'gender', 'maritalStatus', 'fatherOrSpouseName',
      'nationality', 'religion', 'community', 'caste', 'permanentAddress', 'communicationAddress', 'whatsapp',
      'academicQualifications', 'experienceDetails', 'publications', 'programmes', 'projectFunds',
      'otherInformation', 'references', 'payExpected', 'payLastObtained', 'lastPayCertificate',
      'place', 'applicationDate', 'educationalCertificatesDoc', 'experienceCertificatesDoc', 'isProfileCompleted'
    ];

    allowedUpdates.forEach(field => {
      if (req.body[field] !== undefined) {
        staff[field] = req.body[field];
      }
    });

    if (req.body.name) {
      staff.avatarText = getInitials(req.body.name);
    }

    const updated = await staff.save();
    const staffData = updated.toObject();
    delete staffData.password;

    res.status(200).json({
      success: true,
      message: `Staff member "${updated.name}" updated successfully.`,
      data: staffData
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc   Delete staff member
// @route  DELETE /api/staff/:id
exports.deleteStaff = async (req, res) => {
  try {
    const { id } = req.params;
    let deleted = null;

    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      deleted = await Staff.findByIdAndDelete(id);
    }
    if (!deleted) {
      deleted = await Staff.findOneAndDelete({ staffId: id });
    }

    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Staff member not found.' });
    }

    res.status(200).json({
      success: true,
      message: `Staff member "${deleted.name}" deleted successfully.`
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc   Get staff credentials (Super Admin exclusive)
// @route  GET /api/staff/:id/credentials
exports.getStaffCredentials = async (req, res) => {
  try {
    const { id } = req.params;
    let staff = null;

    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      staff = await Staff.findById(id);
    }
    if (!staff) {
      staff = await Staff.findOne({ staffId: id });
    }

    if (!staff) {
      return res.status(404).json({ success: false, message: 'Staff member not found.' });
    }

    const isDefaultPassword = await staff.matchPassword('vcas@2026');

    res.status(200).json({
      success: true,
      credentials: {
        staffId: staff.staffId,
        name: staff.name,
        email: staff.email,
        department: staff.department,
        designation: staff.designation,
        phone: staff.phone || '',
        employmentType: staff.employmentType || 'Permanent / Full-Time',
        status: staff.status || 'Active',
        isDefaultPassword,
        defaultPassword: isDefaultPassword ? 'vcas@2026' : null,
        isProfileCompleted: Boolean(staff.isProfileCompleted),
        joiningDate: staff.joiningDate || ''
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
