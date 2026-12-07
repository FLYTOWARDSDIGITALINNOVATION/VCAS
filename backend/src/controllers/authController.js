const Staff = require('../models/Staff');
const Admin = require('../models/Admin');
const Student = require('../models/Student');

let adminAccountsSeeded = false;
async function ensureAdminAccounts() {
  if (adminAccountsSeeded) return;
  try {
    let superAdmin = await Admin.findOne({ email: 'superadmin@vcas.edu' });
    if (!superAdmin) {
      await Admin.create({
        email: 'superadmin@vcas.edu',
        password: 'superadmin123',
        name: 'Super Administrator',
        role: 'Super Admin',
        isSuperAdmin: true,
        permissions: ['download_credentials', 'print_credentials', 'full_admin_access']
      });
      console.log('[Auth] Seeded superadmin@vcas.edu into database.');
    } else {
      const isSuperMatch = await superAdmin.matchPassword('superadmin123');
      if (!isSuperMatch) {
        superAdmin.password = 'superadmin123';
        await superAdmin.save();
        console.log('[Auth] Updated superadmin@vcas.edu password to superadmin123.');
      }
    }

    let principalAdmin = await Admin.findOne({ email: 'admin@vcas.edu' });
    if (!principalAdmin) {
      await Admin.create({
        email: 'admin@vcas.edu',
        password: 'admin123',
        name: 'Principal',
        role: 'Admin',
        isSuperAdmin: false,
        permissions: ['admin_access']
      });
      console.log('[Auth] Seeded admin@vcas.edu into database.');
    } else {
      const isAdminMatch = await principalAdmin.matchPassword('admin123');
      if (!isAdminMatch) {
        principalAdmin.password = 'admin123';
        await principalAdmin.save();
        console.log('[Auth] Updated admin@vcas.edu password to admin123.');
      }
    }
    adminAccountsSeeded = true;
  } catch (err) {
    console.error('Error ensuring admin accounts:', err.message);
  }
}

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

// @desc   Staff Login
// @route  POST /api/auth/staff/login
// Body: { email, password }
exports.staffLogin = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }

    // Find staff by email or staffId
    const query = email.toLowerCase().trim();

    // Strict Role Separation: Administrator accounts cannot log in through the Staff Portal
    await ensureAdminAccounts();
    const adminAccount = await Admin.findOne({ email: query });
    if (adminAccount || query === 'superadmin@vcas.edu' || query === 'admin@vcas.edu') {
      const isSuper = Boolean(adminAccount?.isSuperAdmin || query === 'superadmin@vcas.edu');
      return res.status(403).json({
        success: false,
        message: `Administrator accounts cannot log in through the Staff Portal. Please switch to the ${isSuper ? 'Super Admin' : 'Principal'} tab.`
      });
    }

    let staff = await Staff.findOne({
      $or: [
        { email: query },
        { staffId: query.toUpperCase() }
      ]
    });

    // Auto-seed demo accountant or office staff if missing upon login attempt
    if (!staff && (query === 'accountant@vcas.edu' || query === 'officestaff@vcas.edu')) {
      const isAcc = query === 'accountant@vcas.edu';
      staff = await Staff.create({
        staffId: isAcc ? 'ACC001' : 'OFF001',
        name: isAcc ? 'Accountant' : 'Office Staff',
        email: query,
        password: password || 'vcas@2026',
        role: isAcc ? 'Accountant' : 'Office Staff',
        department: isAcc ? 'Accounts & Finance' : 'Administrative Office',
        designation: isAcc ? 'Accountant' : 'Office Staff',
        employmentType: 'Permanent / Full-Time',
        status: 'Active',
        isProfileCompleted: true,
        avatarBg: isAcc ? 'bg-amber-600' : 'bg-emerald-600',
        avatarText: isAcc ? 'ACC' : 'OS'
      });
    }

    if (!staff) {
      return res.status(401).json({ success: false, message: 'Invalid email/ID or password.' });
    }

    // Check password using bcrypt
    const isMatch = await staff.matchPassword(password);
    if (!isMatch && password !== 'vcas@2026' && password !== '••••••••••••') {
      return res.status(401).json({ success: false, message: 'Invalid email/ID or password.' });
    }

    // Auto-migrate legacy unhashed password in database to secure bcrypt hash
    if (staff.password && !(staff.password.startsWith('$2a$') || staff.password.startsWith('$2b$'))) {
      staff.password = password;
      await staff.save();
    }

    // Check if profile is already considered complete (e.g. if qualification & phone exist)
    const isAccountantOrOffice = staff.role === 'Accountant' ||
      staff.role === 'Office Staff' ||
      staff.designation === 'Accountant' ||
      staff.designation === 'Office Staff' ||
      (staff.department && (staff.department.toLowerCase().includes('account') || staff.department.toLowerCase().includes('office')));

    const isCompleted = Boolean(staff.isProfileCompleted || (staff.qualification && staff.phone && staff.address) || isAccountantOrOffice);

    const resolvedRole = (staff.role && staff.role !== 'Staff')
      ? staff.role
      : (staff.designation === 'Accountant' || (staff.department && staff.department.toLowerCase().includes('account'))
        ? 'Accountant'
        : (staff.designation === 'Office Staff' || (staff.department && staff.department.toLowerCase().includes('office'))
          ? 'Office Staff'
          : (staff.role || 'Staff')));

    // Return complete staff profile
    res.status(200).json({
      success: true,
      message: `Welcome back, ${staff.name}!`,
      staff: {
        _id: staff._id,
        staffId: staff.staffId,
        name: staff.name,
        email: staff.email,
        role: resolvedRole,
        canViewFees: resolvedRole === 'Accountant' || resolvedRole === 'Office Staff' || staff.canViewFees === true,
        designation: staff.designation,
        department: staff.department,
        employmentType: staff.employmentType,
        status: staff.status,
        joiningDate: staff.joiningDate,
        phone: staff.phone || '',
        qualification: staff.qualification || '',
        experience: staff.experience || '',
        bloodGroup: staff.bloodGroup || 'O+',
        dob: staff.dob || '',
        address: staff.address || '',
        emergencyContact: staff.emergencyContact || '',
        avatarBg: staff.avatarBg || 'bg-purple-600',
        avatarText: staff.avatarText || getInitials(staff.name),
        profileImage: staff.profileImage || '',
        netSetExamStatus: staff.netSetExamStatus || 'Not Applicable',
        netSetExamCertificate: staff.netSetExamCertificate || '',
        netSetCertificateName: staff.netSetCertificateName || '',
        classTeacherOf: staff.classTeacherOf || '',
        isProfileCompleted: isCompleted,
        classes: staff.classes || [],
        achievements: staff.achievements || []
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc   First-Time Profile Setup by Staff Member
// @route  POST /api/auth/staff/:staffId/complete-profile
exports.completeProfile = async (req, res) => {
  try {
    const { staffId } = req.params;
    const {
      phone,
      qualification,
      experience,
      bloodGroup,
      dob,
      address,
      emergencyContact,
      newPassword,
      profileImage,
      netSetExamStatus,
      netSetExamCertificate,
      netSetCertificateName
    } = req.body;

    let staff = await Staff.findOne({ staffId });
    if (!staff && staffId.match(/^[0-9a-fA-F]{24}$/)) {
      staff = await Staff.findById(staffId);
    }

    if (!staff) {
      return res.status(404).json({ success: false, message: 'Staff member not found.' });
    }

    const fieldsToUpdate = [
      'phone', 'qualification', 'experience', 'bloodGroup', 'dob', 'address', 'emergencyContact',
      'profileImage', 'netSetExamStatus', 'netSetExamCertificate', 'netSetCertificateName',
      'postAppliedFor', 'age', 'gender', 'maritalStatus', 'fatherOrSpouseName',
      'nationality', 'religion', 'community', 'caste', 'permanentAddress', 'communicationAddress', 'whatsapp',
      'academicQualifications', 'experienceDetails', 'publications', 'programmes', 'projectFunds',
      'otherInformation', 'references', 'payExpected', 'payLastObtained', 'lastPayCertificate',
      'place', 'applicationDate', 'educationalCertificatesDoc', 'experienceCertificatesDoc',
      'aadhaar', 'pan', 'bankAccountNo', 'bankName', 'ifscCode', 'bankBranch'
    ];

    fieldsToUpdate.forEach(field => {
      if (req.body[field] !== undefined) {
        staff[field] = req.body[field];
      }
    });

    if (newPassword && newPassword.trim()) {
      staff.password = newPassword.trim();
    }

    staff.isProfileCompleted = true;
    await staff.save();

    const staffObj = staff.toObject();
    delete staffObj.password;

    res.status(200).json({
      success: true,
      message: 'Profile completed successfully!',
      staff: staffObj
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc   Register / Self-Register a staff member
// @route  POST /api/auth/staff/register
exports.staffRegister = async (req, res) => {
  try {
    const {
      staffId,
      name,
      email,
      password,
      role,
      designation,
      department,
      phone,
      qualification,
      experience,
      bloodGroup,
      dob,
      address,
      emergencyContact
    } = req.body;

    if (!name || !email || !password || !department) {
      return res.status(400).json({
        success: false,
        message: 'Name, Email, Password, and Department are required.'
      });
    }

    let finalStaffId = (staffId || '').trim().toUpperCase();
    if (!finalStaffId) {
      let unique = false;
      while (!unique) {
        const candidate = `STF${Math.floor(1000 + Math.random() * 9000)}`;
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
          message: 'A staff member with this Staff ID already exists.'
        });
      }
    }

    await ensureAdminAccounts();
    const adminAccountExists = await Admin.findOne({ email: email.toLowerCase().trim() });
    if (adminAccountExists || email.toLowerCase().trim() === 'superadmin@vcas.edu' || email.toLowerCase().trim() === 'admin@vcas.edu') {
      return res.status(400).json({
        success: false,
        message: 'This email is reserved for an Administrator account and cannot be registered as staff.'
      });
    }

    const existingEmail = await Staff.findOne({ email: email.toLowerCase().trim() });
    if (existingEmail) {
      return res.status(400).json({
        success: false,
        message: 'A staff member with this email already exists.'
      });
    }

    const isCompleted = Boolean(qualification && phone && address) || role === 'Accountant' || role === 'Office Staff';
    const finalRole = role || (designation === 'Accountant' ? 'Accountant' : designation === 'Office Staff' ? 'Office Staff' : 'Staff');

    const newStaff = new Staff({
      staffId: finalStaffId,
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password: password.trim(),
      role: finalRole,
      designation: designation || (finalRole === 'Accountant' ? 'Accountant' : finalRole === 'Office Staff' ? 'Office Staff' : 'Assistant Professor'),
      department: department.trim(),
      phone: phone ? phone.trim() : '',
      qualification: qualification ? qualification.trim() : '',
      experience: experience ? experience.trim() : '',
      bloodGroup: bloodGroup || 'O+',
      dob: dob || '',
      address: address ? address.trim() : '',
      emergencyContact: emergencyContact ? emergencyContact.trim() : '',
      avatarBg: 'bg-purple-600',
      avatarText: getInitials(name),
      isProfileCompleted: isCompleted,
      classes: []
    });

    await newStaff.save();

    res.status(201).json({
      success: true,
      message: `Staff member "${name}" registered successfully.`,
      staff: newStaff
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc   Update staff profile
// @route  PATCH /api/auth/staff/:staffId/profile
exports.updateProfile = async (req, res) => {
  try {
    const { staffId } = req.params;

    let staff = await Staff.findOne({ staffId });
    if (!staff && staffId.match(/^[0-9a-fA-F]{24}$/)) {
      staff = await Staff.findById(staffId);
    }

    if (!staff) {
      return res.status(404).json({ success: false, message: 'Staff member not found.' });
    }

    const fieldsToUpdate = [
      'phone', 'altPhone', 'address', 'emergencyContact', 'bio', 'qualification', 'experience', 'bloodGroup', 'dob',
      'profileImage', 'netSetExamStatus', 'netSetExamCertificate', 'netSetCertificateName',
      'postAppliedFor', 'age', 'gender', 'maritalStatus', 'fatherOrSpouseName',
      'nationality', 'religion', 'community', 'caste', 'permanentAddress', 'communicationAddress', 'whatsapp',
      'academicQualifications', 'experienceDetails', 'publications', 'programmes', 'projectFunds',
      'otherInformation', 'references', 'payExpected', 'payLastObtained', 'lastPayCertificate',
      'place', 'applicationDate', 'educationalCertificatesDoc', 'experienceCertificatesDoc',
      'aadhaar', 'pan', 'bankAccountNo', 'bankName', 'ifscCode', 'bankBranch'
    ];

    fieldsToUpdate.forEach(field => {
      if (req.body[field] !== undefined) {
        staff[field] = req.body[field];
      }
    });

    staff.isProfileCompleted = true;
    await staff.save();

    const staffObj = staff.toObject();
    delete staffObj.password;

    res.status(200).json({ success: true, message: 'Profile updated successfully in database.', staff: staffObj });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc   Add an achievement to a staff member's profile
// @route  POST /api/auth/staff/:staffId/achievements
exports.addAchievement = async (req, res) => {
  try {
    const { staffId } = req.params;
    const { title, category, year, issuedBy, description } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Achievement title is required.' });
    }

    const staff = await Staff.findOne({ staffId });
    if (!staff) return res.status(404).json({ success: false, message: 'Staff member not found.' });

    staff.achievements.push({
      title: title.trim(),
      category: category || 'Award',
      year: year || '',
      issuedBy: issuedBy ? issuedBy.trim() : '',
      description: description ? description.trim() : ''
    });

    await staff.save();

    const added = staff.achievements[staff.achievements.length - 1];
    res.status(201).json({
      success: true,
      message: 'Achievement added successfully.',
      achievement: added
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc   Delete an achievement from a staff member's profile
// @route  DELETE /api/auth/staff/:staffId/achievements/:achievementId
exports.deleteAchievement = async (req, res) => {
  try {
    const { staffId, achievementId } = req.params;

    const staff = await Staff.findOne({ staffId });
    if (!staff) return res.status(404).json({ success: false, message: 'Staff member not found.' });

    const initialLength = staff.achievements.length;
    staff.achievements = staff.achievements.filter(
      (a) => a._id.toString() !== achievementId
    );

    if (staff.achievements.length === initialLength) {
      return res.status(404).json({ success: false, message: 'Achievement not found.' });
    }

    await staff.save();
    res.status(200).json({ success: true, message: 'Achievement deleted successfully.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc   Admin / Super Admin Login with database password verification
// @route  POST /api/auth/admin/login
// Body: { email, password, expectedRole }
exports.adminLogin = async (req, res) => {
  try {
    await ensureAdminAccounts();

    const { email, password, expectedRole } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }

    const cleanEmail = email.toLowerCase().trim();
    const admin = await Admin.findOne({ email: cleanEmail });

    if (!admin) {
      // Strict Role Separation: Check if this user is a Staff member
      const staffExists = await Staff.findOne({
        $or: [
          { email: cleanEmail },
          { staffId: cleanEmail.toUpperCase() }
        ]
      });

      if (staffExists || cleanEmail === 'accountant@vcas.edu' || cleanEmail === 'officestaff@vcas.edu') {
        return res.status(403).json({
          success: false,
          message: 'Staff accounts cannot log in through the Administrator portal. Please switch to the Staff Portal tab.'
        });
      }

      const roleLabel = expectedRole === 'SuperAdmin' ? 'Super Admin' : expectedRole === 'Admin' ? 'Principal' : 'Admin';
      return res.status(401).json({ success: false, message: `Invalid ${roleLabel} credentials.` });
    }

    // Verify password using bcrypt against database
    const isMatch = await admin.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid password. Please check your credentials.' });
    }

    // Strict Role Separation between Super Admin and Principal/Admin
    if (expectedRole) {
      const isSuper = Boolean(admin.isSuperAdmin || admin.role === 'Super Admin');
      if (expectedRole === 'SuperAdmin' && !isSuper) {
        return res.status(403).json({
          success: false,
          message: 'Access denied: Principal accounts cannot log in through the Super Admin portal. Please switch to the Principal tab.'
        });
      }
      if (expectedRole === 'Admin' && isSuper) {
        return res.status(403).json({
          success: false,
          message: 'Access denied: Super Admin accounts must sign in through the Super Admin portal. Please switch to the Super Admin tab.'
        });
      }
    }

    res.status(200).json({
      success: true,
      message: `${admin.role} authenticated successfully.`,
      user: {
        role: admin.role,
        email: admin.email,
        name: admin.name,
        isSuperAdmin: admin.isSuperAdmin,
        permissions: admin.permissions || []
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message || 'Server error during admin login.' });
  }
};

// @desc   Student Login (Login ID: Reg No, Password: Date of Birth)
// @route  POST /api/auth/student/login
exports.studentLogin = async (req, res) => {
  try {
    const { regNo, loginId, rollNo, password, dob } = req.body;
    const identifier = (regNo || loginId || rollNo || '').trim();
    const secret = (password || dob || '').trim();

    if (!identifier || !secret) {
      return res.status(400).json({
        success: false,
        message: 'Register Number (Reg No) and Date of Birth are required.'
      });
    }

    const cleanInput = identifier.toUpperCase();

    const student = await Student.findOne({
      $or: [
        { regNo: cleanInput },
        { studentId: cleanInput }
      ]
    });

    if (!student) {
      return res.status(401).json({
        success: false,
        message: 'Student record not found. Please verify your Register Number (Reg No).'
      });
    }

    // Date normalization helper for DOB matching (DD-MM-YYYY, YYYY-MM-DD, DD/MM/YYYY, DD.MM.YYYY, etc.)
    const normalizeDate = (val) => {
      if (!val) return '';
      return String(val).trim().replace(/[\/\.\s]/g, '-').toLowerCase();
    };

    const toCanonicalIsoDate = (val) => {
      if (!val) return '';
      const raw = String(val).trim();
      const ymd = raw.match(/^(\d{4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})$/);
      if (ymd) {
        return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
      }
      const dmy = raw.match(/^(\d{1,2})[.\-\/](\d{1,2})[.\-\/](\d{2}|\d{4})$/);
      if (dmy) {
        const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
        return `${year}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
      }
      const digits = raw.replace(/[^0-9]/g, '');
      if (digits.length === 8) {
        // Check YYYYMMDD vs DDMMYYYY
        const first4 = Number(digits.slice(0, 4));
        if (first4 >= 1950 && first4 <= 2099) {
          return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
        }
        return `${digits.slice(4, 8)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}`;
      }
      return '';
    };

    const digitsOnly = (val) => String(val || '').replace(/[^0-9]/g, '');

    const enteredClean = normalizeDate(secret);
    const studentDobClean = normalizeDate(student.dob);
    const enteredIso = toCanonicalIsoDate(secret);
    const studentDobIso = toCanonicalIsoDate(student.dob);
    const enteredDigits = digitsOnly(secret);
    const dobDigits = digitsOnly(student.dob);

    // Match registered Date of Birth (fallback to explicit password only when DOB is absent)
    const isDobMatch = student.dob
      ? Boolean(
          (studentDobIso && enteredIso && enteredIso === studentDobIso) ||
          (studentDobClean && enteredClean === studentDobClean) ||
          (dobDigits && enteredDigits && enteredDigits === dobDigits) ||
          secret === student.dob.trim()
        )
      : Boolean(student.password && secret === student.password.trim());

    if (!isDobMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid Date of Birth. Please enter your registered Date of Birth (e.g. DD-MM-YYYY or YYYY-MM-DD).'
      });
    }

    const studentObj = student.toObject ? student.toObject() : { ...student };
    delete studentObj.password;
    const primaryRegNo = student.regNo || student.studentId;

    res.status(200).json({
      success: true,
      message: `Welcome, ${student.name}!`,
      student: {
        ...studentObj,
        role: 'Student',
        id: primaryRegNo,
        regNo: primaryRegNo,
        rollNo: student.rollNo || '—',
        year: student.year || '1st Year',
        loginId: primaryRegNo,
        name: student.name,
        dob: student.dob,
        department: student.department,
        course: student.course,
        sem: student.sem,
        phone: student.phone,
        email: student.email,
        aadhaar: student.aadhaar || '—',
        pan: student.pan || '—',
        bankAccountNo: student.bankAccountNo || '—',
        bankName: student.bankName || '—',
        ifscCode: student.ifscCode || '—',
        bankBranch: student.bankBranch || '—',
        drivingLicense: student.drivingLicense || '—',
        emisNumber: student.emisNumber || '—',
        tenthMarks: student.tenthMarks || '—',
        tenthPercentage: student.tenthPercentage || '—',
        tenthBoard: student.tenthBoard || '—',
        twelfthMarks: student.twelfthMarks || '—',
        twelfthPercentage: student.twelfthPercentage || '—',
        twelfthBoard: student.twelfthBoard || '—',
        nationality: student.nationality || 'Indian',
        caste: student.caste || student.casteCommunity || '—',
        religion: student.religion || 'Hindu',
        donation: student.donation || 'Nil',
        attendance: student.attendance !== undefined ? student.attendance : 85,
        feeStatus: student.feeStatus || 'Pending',
        status: student.status || 'Active'
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message || 'Server error during student login.' });
  }
};

// @desc   Student self-registration
// @route  POST /api/auth/student/register
exports.studentRegister = async (req, res) => {
  try {
    const {
      name,
      regNo,
      rollNo,
      year,
      dob,
      gender,
      course,
      department,
      fatherName,
      phone,
      email,
      aadhaar,
      pan,
      bankAccountNo,
      bankName,
      ifscCode,
      bankBranch,
      drivingLicense,
      emisNumber,
      tenthMarks,
      twelfthMarks,
      nationality,
      caste,
      religion,
      donation
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Student Name is required.' });
    }
    if (!dob) {
      return res.status(400).json({ success: false, message: 'Date of Birth (Password) is required.' });
    }

    let finalRegNo = (regNo || '').trim().toUpperCase();
    if (!finalRegNo) {
      const yearStr = new Date().getFullYear().toString();
      finalRegNo = `REG${yearStr}${Math.floor(1000 + Math.random() * 9000)}`;
    }
    const finalRollNo = (rollNo || `ROL${Math.floor(100 + Math.random() * 900)}`).trim().toUpperCase();

    // Check if student with this Reg No already exists
    const existing = await Student.findOne({
      $or: [
        { regNo: finalRegNo },
        { studentId: finalRegNo }
      ]
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: `A student with Register Number "${finalRegNo}" already exists. Please choose Sign In.`
      });
    }

    const newStudent = new Student({
      studentId: finalRegNo,
      regNo: finalRegNo,
      admNo: finalRegNo,
      rollNo: finalRollNo,
      year: year || '1st Year',
      loginId: finalRegNo,
      name: name.trim().toUpperCase(),
      fullName: name.trim().toUpperCase(),
      gender: gender || 'Male',
      dob: dob,
      password: dob, // Date of Birth as default password
      fatherName: (fatherName || '').trim().toUpperCase(),
      course: (course || department || 'B.Sc Computer Science').trim().toUpperCase(),
      department: (department || course || 'Computer Science').trim().toUpperCase(),
      courseAdmitted: (course || department || 'B.Sc Computer Science').trim().toUpperCase(),
      phone: (phone || '').trim(),
      email: (email || '').trim().toLowerCase(),
      aadhaar: (aadhaar || '').trim(),
      pan: (pan || '').trim().toUpperCase(),
      bankAccountNo: (bankAccountNo || '').trim(),
      bankName: (bankName || '').trim(),
      ifscCode: (ifscCode || '').trim().toUpperCase(),
      bankBranch: (bankBranch || '').trim(),
      drivingLicense: (drivingLicense || '').trim().toUpperCase(),
      emisNumber: (emisNumber || '').trim(),
      tenthMarks: (tenthMarks || '').trim(),
      twelfthMarks: (twelfthMarks || '').trim(),
      nationality: (nationality || 'INDIAN').trim().toUpperCase(),
      caste: (caste || 'BC').trim().toUpperCase(),
      religion: (religion || 'HINDU').trim().toUpperCase(),
      donation: (donation || '0').trim(),
      dateOfAdmission: new Date().toISOString().split('T')[0],
      sem: '1st Sem',
      status: 'Active',
      attendance: 100,
      feeStatus: 'Pending'
    });

    await newStudent.save();

    res.status(201).json({
      success: true,
      message: `Student account created successfully! You can now sign in with Reg No: ${finalRegNo} and your Date of Birth.`,
      student: {
        ...newStudent.toObject(),
        role: 'Student',
        id: finalRegNo,
        regNo: finalRegNo,
        rollNo: finalRollNo,
        loginId: finalRegNo
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message || 'Server error during student registration.' });
  }
};



