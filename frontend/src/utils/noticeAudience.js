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

export function isGlobalDepartment(dept) {
  const raw = String(dept || '').trim().toLowerCase();
  return !raw || raw === 'all' || raw === 'all departments' || raw === 'all dept';
}

export function doesDepartmentMatch(user, noticeDept) {
  if (isGlobalDepartment(noticeDept)) return true;

  const targetClean = normalizeDeptToken(noticeDept);
  const targetCanon = resolveCanonicalDepartment(noticeDept);

  const candidates = [
    user?.department,
    ...(user?.role === 'Student' ? [user?.course, user?.courseAdmitted] : [])
  ].filter(Boolean);

  if (candidates.length === 0) return false;

  return candidates.some((candidate) => {
    const candClean = normalizeDeptToken(candidate);
    if (!candClean) return false;
    if (candClean === targetClean) return true;

    const candCanon = resolveCanonicalDepartment(candidate);
    if (candCanon && targetCanon) {
      return candCanon === targetCanon;
    }

    if (targetClean.length >= 4 && candClean.length >= 4) {
      return candClean.includes(targetClean) || targetClean.includes(candClean);
    }

    return false;
  });
}

/**
 * Helper to determine if a notice is visible to a given user based on targetAudience and department.
 *
 * Rules:
 * - Admin / Super Admin / Principal: can see all notices for administrative oversight.
 * - Author of the notice: can always see their own notice.
 * - Department check: if notice.department is specific (not 'All' / 'All Departments'),
 *   only users belonging to that department see it.
 * - Audience check:
 *   - 'All' / 'Everyone': visible to everyone (Students, Staff, HOD, Accountant, Admin).
 *   - 'Students': visible ONLY to Students (and Admins/Author).
 *   - 'HODs': visible ONLY to HODs (and Admins/Author).
 *   - 'Staff': visible to Staff, HODs, Accountant/Office (NOT Students).
 *   - 'Administration': visible to Admin, Accountant/Office, and HODs (NOT regular teaching Staff, NOT Students).
 *   - 'Accountant': visible ONLY to Accountant / Office Staff (and Admins/Author).
 */
export function isNoticeVisible(notice, user) {
  if (!notice) return false;
  if (!user) return true; // fallback if user context is missing

  const role = (user.role || '').trim();
  const designation = (user.designation || '').trim().toLowerCase();
  const department = (user.department || '').trim().toLowerCase();
  const userStaffId = String(user.staffId || user.id || user._id || '').trim().toLowerCase();
  const userName = String(user.name || user.fullName || '').trim().toLowerCase();

  // Super Admin / Admin / Principal can view all notices
  const isSuperAdmin = role === 'Super Admin' || role === 'SuperAdmin' || user.isSuperAdmin === true;
  const isAdmin = isSuperAdmin || role === 'Admin' || designation.includes('principal');
  if (isAdmin) return true;

  // Author can always see their own notice
  if (userStaffId && notice.postedByStaffId && String(notice.postedByStaffId).trim().toLowerCase() === userStaffId) return true;
  if (userName && (
    String(notice.postedBy || '').trim().toLowerCase().includes(userName) ||
    String(notice.author || '').trim().toLowerCase().includes(userName)
  )) return true;

  // If notice is assigned to a specific person:
  // ONLY that assigned person (and Admins/Author checked above) can view it.
  // Other staff or anyone else MUST NOT be able to view it.
  const assignedStaffId = String(notice.assignedToStaffId || notice.assignedTo?.staffId || notice.assignedTo?._id || '').trim().toLowerCase();
  const assignedStaffName = String(notice.assignedToStaffName || notice.assignedTo?.name || '').trim().toLowerCase();
  const isAssignedToSpecificPerson = Boolean(assignedStaffId || assignedStaffName);

  if (isAssignedToSpecificPerson) {
    const isAssignedUser = (
      (assignedStaffId && (
        userStaffId === assignedStaffId ||
        String(user.staffId || '').trim().toLowerCase() === assignedStaffId ||
        String(user.id || '').trim().toLowerCase() === assignedStaffId ||
        String(user._id || '').trim().toLowerCase() === assignedStaffId
      )) ||
      (assignedStaffName && (
        userName === assignedStaffName ||
        userName.includes(assignedStaffName) ||
        assignedStaffName.includes(userName)
      ))
    );
    return Boolean(isAssignedUser);
  }

  // Enforce department-wise targeting when notice specifies a department
  const noticeDept = notice.department || notice.targetDept || 'All';
  if (!doesDepartmentMatch(user, noticeDept)) {
    return false;
  }

  const rawAudience = (notice.targetAudience || 'All').trim().toLowerCase();

  const isStudent = role === 'Student';
  const isHod = Boolean(user.isHod || role === 'HOD' || designation.includes('hod') || designation.includes('head of department'));
  const isAccountantOrOffice =
    role === 'Accountant' ||
    role === 'Office Staff' ||
    designation === 'accountant' ||
    designation === 'office staff' ||
    department.includes('account') ||
    department.includes('office');

  // Notice targeted specifically to Accountant / Finance / Accounts
  if (
    rawAudience === 'accountant' ||
    rawAudience === 'accountants' ||
    rawAudience.includes('accountant') ||
    rawAudience.includes('accounts') ||
    rawAudience === 'finance'
  ) {
    // ONLY Accountant / Office staff can view it. Regular staff and students MUST NOT see it!
    return Boolean(isAccountantOrOffice);
  }

  // "All" or "Everyone" is visible to everyone (within the target department)
  if (
    rawAudience === 'all' ||
    rawAudience === 'everyone' ||
    rawAudience.includes('everyone') ||
    rawAudience === 'all staff & students'
  ) {
    return true;
  }

  if (isStudent) {
    return rawAudience === 'students' || rawAudience === 'all students';
  }

  // Notice targeted to HODs: ONLY HODs (and Admins) can see it!
  // Accountant, regular Staff, and Students MUST NOT see it!
  if (rawAudience === 'hods' || rawAudience === 'hod') {
    return isHod;
  }

  // Notice targeted to Students: Staff/Accountant should NOT see it
  if (rawAudience === 'students' || rawAudience === 'all students') {
    return false;
  }

  // Notice targeted to Administration:
  if (rawAudience === 'administration' || rawAudience === 'office') {
    return isAccountantOrOffice || isHod;
  }

  // Notice targeted to Staff / Faculty:
  if (
    rawAudience === 'staff' ||
    rawAudience === 'faculty' ||
    rawAudience === 'all faculty & staff'
  ) {
    return !isStudent; // All staff roles including HOD and Accountant
  }

  return false;
}

