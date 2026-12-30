import React, { useState, useMemo } from 'react';
import { API_BASE, BACKEND_URL } from '../apiConfig';
import { createPortal } from 'react-dom';
import {
  CheckSquare,
  Search,
  Calendar as CalendarIcon,
  Clock,
  Users,
  UserCheck,
  AlertTriangle,
  FileSpreadsheet,
  Download,
  Printer,
  CheckCircle2,
  XCircle,
  Plus,
  Eye,
  Filter,
  RotateCcw,
  Send,
  X,
  Check,
  TrendingUp,
  TrendingDown,
  ChevronRight,
  ChevronLeft,
  Building2,
  GraduationCap,
  BookOpen,
  SlidersHorizontal,
  Mail,
  Phone,
  FileText,
  Sparkles,
  Layers,
  ArrowRight,
  CalendarCheck2,
  CalendarX2,
  UserX,
  ShieldCheck,
  Zap
} from 'lucide-react';
import ModalPortal from './ModalPortal';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const INITIAL_STUDENTS = [];
const INITIAL_STAFF_ATTENDANCE = [];
const INITIAL_LEAVE_REQUESTS = [];
const compareStudentNames = (a, b) =>
  String(a?.name || '').localeCompare(String(b?.name || ''), undefined, { sensitivity: 'base' });

function normalizeAttendanceSlot(value) {
  const rawSlot = String(value || '').trim();
  const time = rawSlot.match(/\b(\d{1,2}):(\d{2})\s*(AM|PM)\b/i);
  if (!time) return rawSlot.toLowerCase();
  return `${Number(time[1])}:${time[2]} ${time[3].toLowerCase()}`;
}

// Helper to get local date string YYYY-MM-DD
function getLocalDateString() {
  const d = new Date();
  const yr = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const dy = String(d.getDate()).padStart(2, '0');
  return `${yr}-${mo}-${dy}`;
}

// Robust department matching helper: accurately matches exact, canonical aliases, and prefixes without false positives
const checkDepartmentMatch = (studentDept, targetDept) => {
  if (!targetDept || targetDept === 'All Departments' || targetDept === 'All') return true;
  if (!studentDept) return false;

  const sRaw = String(studentDept).trim().toLowerCase();
  const tRaw = String(targetDept).trim().toLowerCase();
  if (sRaw === tRaw) return true;

  // Canonical mapping for standard college departments/abbreviations
  const canonicalMap = {
    computerscience: 'cs',
    cs: 'cs',
    bsccomputerscience: 'cs',
    bsccs: 'cs',
    msccomputerscience: 'cs',
    msccs: 'cs',
    criminologyandforensicscience: 'cfs',
    criminology: 'cfs',
    forensicscience: 'cfs',
    cfs: 'cfs',
    bsccriminologyandforensicscience: 'cfs',
    commerce: 'commerce',
    bcom: 'commerce',
    bcomca: 'commerce_ca',
    businessadministration: 'bba',
    bba: 'bba',
    bca: 'bca',
    mca: 'mca',
    mba: 'mba',
    english: 'english',
    tamil: 'tamil',
    mathematics: 'maths',
    maths: 'maths'
  };

  const toClean = (val) => String(val || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const sClean = toClean(studentDept);
  const tClean = toClean(targetDept);

  if (sClean === tClean) return true;

  const sCanon = canonicalMap[sClean];
  const tCanon = canonicalMap[tClean];
  if (sCanon && tCanon) {
    return sCanon === tCanon;
  }

  // CS specific check to prevent false positives with forensic science, economics, etc.
  const isCS = (cleanVal) => {
    return cleanVal === 'cs' || cleanVal.includes('computerscience') || cleanVal.includes('computerapplication');
  };
  const sIsCS = isCS(sClean);
  const tIsCS = isCS(tClean);
  if (sIsCS || tIsCS) {
    return sIsCS && tIsCS;
  }

  // General containment only if length is at least 4 chars and clearly non-conflicting
  if (sClean.length >= 4 && tClean.length >= 4) {
    if (sClean.includes(tClean) || tClean.includes(sClean)) return true;
  }

  return false;
};

export default function AttendanceManagement({ user }) {
  const isSuperAdmin = user?.role === 'Super Admin' || user?.role === 'SuperAdmin' || user?.isSuperAdmin || JSON.parse(sessionStorage.getItem('vcas_user') || '{}')?.role === 'Super Admin';
  const isAdminUser = isSuperAdmin || user?.role === 'Admin' || user?.designation === 'Principal';
  const isFinanceOrOffice = !isAdminUser && Boolean(
    user?.role === 'Accountant' ||
    user?.role === 'Office Staff' ||
    user?.designation === 'Accountant' ||
    user?.designation === 'Office Staff' ||
    user?.canViewFees === true ||
    (user?.department && (user?.department.toLowerCase().includes('account') || user?.department.toLowerCase().includes('office')))
  );
  // User requirement: Admin side attendance keep for the accountant and the office staff side also
  const onlyShowAbsentStudents = false;

  // Navigation Tabs: 'daily-log', 'roll-call', 'student-register', 'staff-attendance', 'leaves'
  const [activeTab, setActiveTab] = useState('daily-log');

  // Calendar State - Defaults to today's real date and current month/year
  const [selectedDate, setSelectedDate] = useState(getLocalDateString());
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth());
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  const [attendanceRangeStart, setAttendanceRangeStart] = useState(getLocalDateString());
  const [attendanceRangeEnd, setAttendanceRangeEnd] = useState(getLocalDateString());

  // Filter for Date-specific Attendance: 'ALL', 'Present', 'Absent', 'Late', 'OD', 'On Duty'
  const [dateStatusFilter, setDateStatusFilter] = useState('ALL');
  const effectiveStatusFilter = dateStatusFilter;

  React.useEffect(() => {
    if (onlyShowAbsentStudents && (activeTab === 'roll-call' || activeTab === 'staff-attendance')) {
      setActiveTab('daily-log');
    }
  }, [activeTab, onlyShowAbsentStudents]);

  // Students & Staff Data State - Live Backend Only
  const [students, setStudents] = useState([]);
  const [staffAttendance, setStaffAttendance] = useState([]);
  const [staffCategoryFilter, setStaffCategoryFilter] = useState('ALL'); // 'ALL' | 'Faculty' | 'Office Staff' | 'Accountant'
  const [staffSearchQuery, setStaffSearchQuery] = useState('');
  const [staffAttendanceFromDate, setStaffAttendanceFromDate] = useState('');
  const [staffAttendanceToDate, setStaffAttendanceToDate] = useState('');
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [dbSessions, setDbSessions] = useState([]);
  const dbSessionsRef = React.useRef([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [availableDepartments, setAvailableDepartments] = useState([]);
  const [subjectsCatalog, setSubjectsCatalog] = useState([]);
  const [classesCatalog, setClassesCatalog] = useState([]);
  const [rollCallOverrides, setRollCallOverrides] = useState({});

  // Fetch all real attendance sessions, students, staff, leaves, departments, subjects, and classes from backend
  const fetchAllAttendanceData = async () => {
    try {
      setIsSyncing(true);
      const [resSessions, resStudents, resStaff, resLeaves, resDepartments, resSubjects, resClasses] = await Promise.allSettled([
        fetch(`${API_BASE}/attendance`),
        fetch(`${API_BASE}/students?includeAttendance=false`),
        fetch(`${API_BASE}/staff`),
        fetch(`${API_BASE}/leave`),
        fetch(`${API_BASE}/departments`),
        fetch(`${API_BASE}/subjects`),
        fetch(`${API_BASE}/classes`)
      ]);

      // Parse all JSON payloads first so all state updates happen in a single React batch
      const [
        sessionsJson,
        studentsJson,
        staffJson,
        leavesJson,
        departmentsJson,
        subjectsJson,
        classesJson
      ] = await Promise.all([
        resSessions.status === 'fulfilled' && resSessions.value.ok ? resSessions.value.json().catch(() => null) : Promise.resolve(null),
        resStudents.status === 'fulfilled' && resStudents.value.ok ? resStudents.value.json().catch(() => null) : Promise.resolve(null),
        resStaff.status === 'fulfilled' && resStaff.value.ok ? resStaff.value.json().catch(() => null) : Promise.resolve(null),
        resLeaves.status === 'fulfilled' && resLeaves.value.ok ? resLeaves.value.json().catch(() => null) : Promise.resolve(null),
        resDepartments.status === 'fulfilled' && resDepartments.value.ok ? resDepartments.value.json().catch(() => null) : Promise.resolve(null),
        resSubjects.status === 'fulfilled' && resSubjects.value.ok ? resSubjects.value.json().catch(() => null) : Promise.resolve(null),
        resClasses.status === 'fulfilled' && resClasses.value.ok ? resClasses.value.json().catch(() => null) : Promise.resolve(null)
      ]);

      if (departmentsJson && departmentsJson.success && Array.isArray(departmentsJson.data)) {
        const deptMap = new Map();
        departmentsJson.data.forEach(dept => {
          const raw = String(dept?.name || '').trim();
          if (!raw) return;
          const key = raw.toLowerCase().replace(/\s+/g, ' ');
          if (!deptMap.has(key)) deptMap.set(key, raw);
        });
        const deptNames = Array.from(deptMap.values());
        setAvailableDepartments(deptNames);
        if (deptNames.length > 0) {
          setRollDept(prev => {
            if (prev === 'All Departments' || deptNames.includes(prev)) return prev;
            return 'All Departments';
          });
        }
      }

      if (subjectsJson) {
        const rawSubs = subjectsJson.subjects || subjectsJson.data || (Array.isArray(subjectsJson) ? subjectsJson : []);
        if (Array.isArray(rawSubs)) {
          setSubjectsCatalog(rawSubs);
        }
      }

      if (classesJson) {
        const rawCls = classesJson.classes || classesJson.data || (Array.isArray(classesJson) ? classesJson : []);
        if (Array.isArray(rawCls)) {
          setClassesCatalog(rawCls);
        }
      }

      let sessionsList = dbSessionsRef.current;
      if (sessionsJson && sessionsJson.success && Array.isArray(sessionsJson.sessions)) {
        sessionsList = sessionsJson.sessions;
        dbSessionsRef.current = sessionsList;
        setDbSessions(sessionsList);
      }

      if (studentsJson && studentsJson.success && Array.isArray(studentsJson.data)) {
        const mappedStudents = studentsJson.data.map(stu => {
          const roll = (stu.rollNo || stu.regNo || stu.studentId || stu.admissionNo || '').trim().toUpperCase();
          const reg = (stu.regNo || stu.admissionNo || stu.admNo || stu.studentId || stu.rollNo || '').trim().toUpperCase();
          let attended = 0;
          let total = 0;
          const subMap = {};

          sessionsList.forEach(sess => {
            if (Array.isArray(sess.records)) {
              const rec = sess.records.find(r => {
                const rRoll = (r.rollNo || '').trim().toUpperCase();
                return rRoll && (rRoll === roll || rRoll === reg);
              });
              if (rec) {
                total++;
                const status = String(rec.status || '').trim();
                const isPresent = status === 'Present' || status === 'Late' || status === 'On Duty' || status === 'OD';
                if (isPresent) attended++;
                const subCode = (sess.classCode || 'General').trim().toUpperCase();
                if (!subMap[subCode]) {
                  subMap[subCode] = { code: subCode, name: sess.className || subCode, total: 0, attended: 0 };
                }
                subMap[subCode].total++;
                if (isPresent) subMap[subCode].attended++;
              }
            }
          });

          const percent = total > 0
            ? parseFloat(((attended / total) * 100).toFixed(1))
            : (stu.attendance ? parseFloat(stu.attendance) : 0);

          const subjectWise = Object.values(subMap).map(s => ({
            ...s,
            percent: s.total > 0 ? parseFloat(((s.attended / s.total) * 100).toFixed(1)) : 0
          }));

          // Derive year number: prioritise the student's stored year string first
          let yearNum = 1;
          const semStr = (stu.sem || stu.semester || '').toLowerCase();
          const yrStr = (stu.year || '').toLowerCase();
          // Parse from explicit year field (e.g. "1st Year", "I Year", "2nd Year", "2", etc.)
          if (yrStr.includes('4') || yrStr.includes('iv') || yrStr.startsWith('fourth')) yearNum = 4;
          else if (yrStr.includes('3') || yrStr.includes('iii') || yrStr.startsWith('third')) yearNum = 3;
          else if (yrStr.includes('2') || yrStr.includes('ii') || yrStr.startsWith('second')) yearNum = 2;
          else if (yrStr.includes('1') || yrStr.includes('i ') || yrStr === 'i' || yrStr.startsWith('first')) yearNum = 1;
          // Fall back to semester if year string is ambiguous
          else if (semStr.includes('7') || semStr.includes('8')) yearNum = 4;
          else if (semStr.includes('5') || semStr.includes('6')) yearNum = 3;
          else if (semStr.includes('3') || semStr.includes('4')) yearNum = 2;

          return {
            id: stu._id || stu.id,
            rollNo: roll || stu.rollNo,
            regNo: reg || stu.regNo,
            name: stu.name || stu.fullName,
            department: stu.department || 'Computer Science',
            year: yearNum,
            sem: stu.sem || stu.semester || 'Sem 1',
            section: stu.section || 'A',
            totalClasses: total,
            attendedClasses: attended,
            attendancePercent: percent,
            parentName: stu.fatherName || stu.motherName || 'Parent',
            parentPhone: stu.fatherMobile || stu.phone || stu.mobile || 'N/A',
            parentEmail: stu.parentEmail || stu.email || 'parent@vcas.edu',
            status: 'Not Marked',
            periodsAttended: attended > 0 ? attended : 0,
            totalPeriodsToday: total > 0 ? total : 0,
            subjectWise: subjectWise
          };
        });
        setStudents(mappedStudents);
      }

      if (staffJson && staffJson.success && Array.isArray(staffJson.data)) {
        const staffList = staffJson.data.map((s, idx) => {
          const sid = (s.staffId || s.empId || `STF${idx + 1}`).toUpperCase();
          const cat = (s.role === 'Office Staff' || s.designation?.toLowerCase().includes('office') || s.department?.toLowerCase().includes('office'))
            ? 'Office Staff'
            : (s.role === 'Accountant' || s.designation?.toLowerCase().includes('account') || s.department?.toLowerCase().includes('account'))
              ? 'Accountant'
              : 'Faculty';
          const savedPunches = JSON.parse(localStorage.getItem('vcas_staff_punches') || '{}');
          const todayStr = new Date().toISOString().split('T')[0];
          const punch = savedPunches[`${sid}_${todayStr}`] || s.todayPunch || null;
          const hasPunched = Boolean(punch && punch.inTime);
          const attendanceDate = s.attendanceDate || s.date || s.lastPunchDate || todayStr;

          return {
            id: s._id || sid,
            empId: sid,
            name: s.name,
            department: s.department || '',
            designation: s.designation || cat,
            category: cat,
            date: attendanceDate,
            inTime: hasPunched ? punch.inTime : '--',
            outTime: hasPunched ? (punch.outTime || '--') : '--',
            status: s.status === 'Inactive' ? 'On Leave' : (hasPunched ? 'Present' : 'Not Punched In'),
            workHours: hasPunched ? (punch.workHours || 'Active') : '--',
            mode: hasPunched ? (punch.mode || 'Biometric Face ID') : '--'
          };
        });
        setStaffAttendance(staffList);
      }

      if (leavesJson && leavesJson.success && Array.isArray(leavesJson.data)) {
        setLeaveRequests(leavesJson.data.map(l => ({
          id: l._id || l.id,
          applicantName: l.applicantName || l.staffName || 'Staff Member',
          role: l.role || 'Faculty',
          department: l.department || 'General',
          type: l.leaveType || l.type || 'Casual Leave (CL)',
          from: l.fromDate || l.from,
          to: l.toDate || l.to,
          days: l.days || 1,
          reason: l.reason || 'Personal Work',
          status: l.status || 'Pending',
          appliedOn: l.appliedOn || (l.createdAt ? l.createdAt.split('T')[0] : '2026-09-01')
        })));
      }
    } catch (err) {
      console.error('Failed to sync all attendance data:', err);
    } finally {
      setIsSyncing(false);
    }
  };

  React.useEffect(() => {
    fetchAllAttendanceData();

    // Listen for live attendance updates dispatched from staff attendance or admin roll call
    const handleAttendanceUpdate = () => {
      fetchAllAttendanceData();
    };

    window.addEventListener('vcas_attendance_updated', handleAttendanceUpdate);
    window.addEventListener('storage', handleAttendanceUpdate);
    window.addEventListener('focus', handleAttendanceUpdate);

    // Continuous background poll every 10s so staff & admin attendance updates appear automatically
    const pollTimer = setInterval(() => {
      fetchAllAttendanceData();
    }, 10000);

    return () => {
      window.removeEventListener('vcas_attendance_updated', handleAttendanceUpdate);
      window.removeEventListener('storage', handleAttendanceUpdate);
      window.removeEventListener('focus', handleAttendanceUpdate);
      clearInterval(pollTimer);
    };
  }, []);

  const staffFacultyCount = staffAttendance.filter(s => s.category === 'Faculty').length;
  const staffOfficeCount = staffAttendance.filter(s => s.category === 'Office Staff').length;
  const staffAccountantCount = staffAttendance.filter(s => s.category === 'Accountant').length;
  const staffPresentCount = staffAttendance.filter(s => s.status === 'Present').length;

  // Real dynamic computation for Staff on Duty
  const totalStaffCount = staffAttendance.length;
  const staffOnLeaveCount = staffAttendance.filter(s => {
    if (s.status === 'Inactive' || s.status === 'On Leave') return true;
    const hasApprovedLeave = leaveRequests.some(l =>
      l.status === 'Approved' &&
      (l.applicantName === s.name || l.applicantName === s.empId) &&
      (!l.from || !l.to || (selectedDate >= l.from && selectedDate <= l.to))
    );
    return hasApprovedLeave;
  }).length;

  const staffOnDutyCount = staffPresentCount > 0
    ? staffPresentCount
    : Math.max(0, totalStaffCount - staffOnLeaveCount);

  const staffOnDutyPercentage = totalStaffCount > 0
    ? ((staffOnDutyCount / totalStaffCount) * 100).toFixed(1)
    : '0.0';

  const filteredStaffAttendance = useMemo(() => {
    return staffAttendance.filter(st => {
      if (staffCategoryFilter === 'Faculty' && st.category !== 'Faculty') return false;
      if (staffCategoryFilter === 'Office Staff' && st.category !== 'Office Staff') return false;
      if (staffCategoryFilter === 'Accountant' && st.category !== 'Accountant') return false;

      const staffDate = st.date || getLocalDateString();
      if (staffAttendanceFromDate && staffDate < staffAttendanceFromDate) return false;
      if (staffAttendanceToDate && staffDate > staffAttendanceToDate) return false;
      if (staffAttendanceFromDate && staffAttendanceToDate && staffAttendanceFromDate > staffAttendanceToDate) return false;

      if (staffSearchQuery.trim()) {
        const q = staffSearchQuery.toLowerCase().trim();
        const matchesName = (st.name || '').toLowerCase().includes(q);
        const matchesId = (st.empId || '').toLowerCase().includes(q);
        const matchesDept = (st.department || '').toLowerCase().includes(q);
        const matchesDesig = (st.designation || '').toLowerCase().includes(q);
        return matchesName || matchesId || matchesDept || matchesDesig;
      }
      return true;
    });
  }, [staffAttendance, staffCategoryFilter, staffSearchQuery, staffAttendanceFromDate, staffAttendanceToDate]);

  // Helper to resolve student status from saved staff sessions ONLY
  const normalizeAttendanceStatus = (value) => {
    const status = String(value || '').trim();
    if (!status) return status;
    const normalized = status.toLowerCase();
    if (normalized === 'present') return 'Present';
    if (normalized === 'absent') return 'Absent';
    if (normalized === 'late') return 'Late';
    if (normalized === 'od' || normalized === 'on duty') return 'On Duty';
    return status;
  };

  const resolveStudentAttendanceForDate = (student, dateStr, subjectCodeFilter = 'ALL') => {
    // 1. Sunday check
    const targetDate = (dateStr || '').split('T')[0].trim();
    const parts = targetDate.split('-');
    if (parts.length === 3) {
      const dObj = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      if (dObj.getDay() === 0) {
        return { status: 'Holiday (Sunday)', periods: 0, isPresent: false, isMarked: false };
      }
    }

    const sRoll = (student.rollNo || '').trim().toUpperCase();
    const sReg = (student.regNo || student.registerNumber || '').trim().toUpperCase();
    const sAdm = (student.admissionNo || '').trim().toUpperCase();
    const sName = (student.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const sId = (student.id || student._id || '').toString().trim();

    const matchesRecord = (r) => {
      const rRoll = (r.rollNo || '').trim().toUpperCase();
      const rReg = (r.regNo || r.registerNumber || '').trim().toUpperCase();
      const rAdm = (r.admissionNo || '').trim().toUpperCase();
      const rId = (r.studentId || r.id || r._id || '').toString().trim();
      const rName = (r.name || r.studentName || '').trim().toLowerCase().replace(/\s+/g, ' ');

      if (sId && rId && sId === rId) return true;
      if (rRoll && (rRoll === sRoll || rRoll === sReg || (sAdm && rRoll === sAdm))) return true;
      if (rReg && (rReg === sReg || rReg === sRoll || (sAdm && rReg === sAdm))) return true;
      if (rAdm && (rAdm === sAdm || rAdm === sRoll || rAdm === sReg)) return true;
      if (rName && sName && (rName === sName || rName.replace(/[^a-z0-9]/g, '') === sName.replace(/[^a-z0-9]/g, ''))) return true;
      return false;
    };

    const cleanSubFilter = (subjectCodeFilter && subjectCodeFilter !== 'ALL')
      ? String(subjectCodeFilter).trim().toUpperCase()
      : '';

    // 2. Match sessions submitted by staff or admin for this date (and subject if filtered)
    const matchingSessions = dbSessions.filter(s => {
      const sDate = (s.date || '').split('T')[0].trim();
      if (sDate !== targetDate) return false;
      if (cleanSubFilter) {
        const sessCode = String(s.classCode || '').trim().toUpperCase();
        if (sessCode !== cleanSubFilter) return false;
      }
      return Array.isArray(s.records) && s.records.some(matchesRecord);
    });

    if (matchingSessions.length > 0) {
      let foundRecord = null;
      let hasAbsent = false;
      let hasPresent = false;
      let hasLate = false;
      let hasOD = false;

      for (const sess of matchingSessions) {
        const rec = sess.records.find(matchesRecord);
        if (rec) {
          const st = normalizeAttendanceStatus(rec.status);
          if (st === 'Absent') {
            hasAbsent = true;
            foundRecord = rec;
          } else if (st === 'Present') {
            hasPresent = true;
            if (!foundRecord || normalizeAttendanceStatus(foundRecord.status) !== 'Absent') {
              foundRecord = rec;
            }
          } else if (st === 'Late') {
            hasLate = true;
            if (!foundRecord) foundRecord = rec;
          } else if (st === 'On Duty' || st === 'OD') {
            hasOD = true;
            if (!foundRecord) foundRecord = rec;
          }
        }
      }

      if (foundRecord) {
        // If student was marked Absent in ANY session on this date, reflect as Absent
        const status = hasAbsent ? 'Absent' : hasOD ? 'On Duty' : hasLate ? 'Late' : hasPresent ? 'Present' : normalizeAttendanceStatus(foundRecord.status);
        const isAbs = status === 'Absent';
        const isLt = status === 'Late';
        const isOnDuty = status === 'On Duty' || status === 'OD';
        return {
          status,
          periods: isAbs ? 0 : isLt || isOnDuty ? 5 : 6,
          isPresent: !isAbs,
          isMarked: true
        };
      }
    }

    // 3. If staff has not marked attendance for this date yet, reflect as Not Marked
    return {
      status: 'Not Marked',
      periods: 0,
      isPresent: false,
      isMarked: false
    };
  };

  // Roll Call Selection States
  const [rollDept, setRollDept] = useState('All Departments');
  const [rollYear, setRollYear] = useState('ALL');
  const [rollSem, setRollSem] = useState('ALL');
  const [rollSubjectFilter, setRollSubjectFilter] = useState('ALL');
  const [rollSubject, setRollSubject] = useState('');
  const [rollPeriod, setRollPeriod] = useState('9:30 AM');
  const [classTopic, setClassTopic] = useState('');

  const buildSessionCode = React.useCallback((dept = rollDept, year = rollYear, sem = rollSem) => {
    const base = (dept || 'CS').trim();
    const deptCode = base.replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() || 'CS';
    const sessionYear = year === 'ALL' ? '1' : (Number(year) || 1);
    const semLabel = sem === 'ALL' ? '1' : ((sem || '1').toString().replace(/[^0-9]/g, '') || '1');
    return `${deptCode}${sessionYear}${semLabel}`;
  }, [rollDept, rollYear, rollSem]);

  React.useEffect(() => {
    if (!rollSubject) {
      setRollSubject(buildSessionCode());
    }
  }, [buildSessionCode, rollSubject]);

  // Clear temporary unsaved roll-call toggles when the user changes date or subject filter
  React.useEffect(() => {
    setRollCallOverrides({});
  }, [selectedDate, rollSubjectFilter]);

  // Student Register Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDept, setFilterDept] = useState('All Departments');
  const [filterYear, setFilterYear] = useState('ALL');
  const [filterSem, setFilterSem] = useState('ALL');
  const [filterSubject, setFilterSubject] = useState('ALL');
  const [filterAttendanceRange, setFilterAttendanceRange] = useState('ALL');

  const normalizeYear = (val) => {
    if (val === null || val === undefined) return 0;
    const v = String(val).toLowerCase().trim();
    if (v.includes('3') || v.includes('iii') || v.startsWith('third')) return 3;
    if (v.includes('2') || v.includes('ii') || v.startsWith('second')) return 2;
    if (v.includes('1') || v.includes('i ') || v === 'i' || v.startsWith('first')) return 1;
    if (v.includes('4') || v.includes('iv') || v.startsWith('fourth')) return 4;
    const match = v.match(/\d+/);
    return match ? parseInt(match[0], 10) : 0;
  };

  const normalizeSemester = (val) => {
    if (val === null || val === undefined) return 0;
    const s = String(val).toLowerCase().trim();
    if (s.includes('6') || s === 'vi' || s.includes('6th') || s.includes('sem-6') || s.includes('semester 6')) return 6;
    if (s.includes('5') || s === 'v' || s.includes('5th') || s.includes('sem-5') || s.includes('semester 5')) return 5;
    if (s.includes('4') || s === 'iv' || s.includes('4th') || s.includes('sem-4') || s.includes('semester 4')) return 4;
    if (s.includes('3') || s === 'iii' || s.includes('3rd') || s.includes('sem-3') || s.includes('semester 3')) return 3;
    if (s.includes('2') || s === 'ii' || s.includes('2nd') || s.includes('sem-2') || s.includes('semester 2')) return 2;
    if (s.includes('1') || s === 'i' || s.includes('1st') || s.includes('sem-1') || s.includes('semester 1')) return 1;
    const match = s.match(/\d+/);
    return match ? parseInt(match[0], 10) : 0;
  };

  // Unified Subject Catalog for Admin Attendance Filter Dropdowns
  const allSubjectsList = useMemo(() => {
    const map = new Map();
    const upsertSubject = (codeRaw, nameRaw, deptRaw, yearRaw, semRaw, enrolledStudents = []) => {
      const code = String(codeRaw || '').trim().toUpperCase();
      if (!code || code === 'CS101') return;
      const existing = map.get(code);
      const yr = normalizeYear(yearRaw);
      const sem = normalizeSemester(semRaw);
      if (!existing) {
        map.set(code, {
          code,
          name: String(nameRaw || code).trim(),
          department: String(deptRaw || '').trim(),
          year: yr,
          semester: sem,
          enrolledRolls: new Set(
            (Array.isArray(enrolledStudents) ? enrolledStudents : [])
              .map(st => String(st?.rollNo || st?.regNo || '').trim().toUpperCase())
              .filter(Boolean)
          )
        });
      } else {
        if ((!existing.name || existing.name === existing.code) && nameRaw) existing.name = String(nameRaw).trim();
        if (!existing.department && deptRaw) existing.department = String(deptRaw).trim();
        if (!existing.year && yr) existing.year = yr;
        if (!existing.semester && sem) existing.semester = sem;
        if (Array.isArray(enrolledStudents)) {
          enrolledStudents.forEach(st => {
            const r = String(st?.rollNo || st?.regNo || '').trim().toUpperCase();
            if (r) existing.enrolledRolls.add(r);
          });
        }
      }
    };

    classesCatalog.forEach(c => upsertSubject(c.code || c.classCode, c.name || c.className, c.dept || c.department, c.year, c.semester || c.sem, c.students || c.enrolledStudents));
    subjectsCatalog.forEach(s => upsertSubject(s.code || s.subjectCode, s.name || s.subjectName || s.title, s.department || s.dept, s.year, s.sem || s.semester));
    dbSessions.forEach(sess => upsertSubject(sess.classCode, sess.className, sess.department, sess.year, sess.semester));

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [classesCatalog, subjectsCatalog, dbSessions]);

  // Subject options scoped to the active Department / Year / Semester filters in Daily Log & Shortage Monitor
  const filteredSubjectOptions = useMemo(() => {
    const selYearNum = normalizeYear(filterYear);
    const selSemNum = normalizeSemester(filterSem);
    return allSubjectsList.filter(sub => {
      if (filterDept && filterDept !== 'All Departments' && sub.department && !checkDepartmentMatch(sub.department, filterDept)) {
        return false;
      }
      if (selYearNum > 0 && sub.year > 0 && sub.year !== selYearNum) {
        return false;
      }
      if (selSemNum > 0 && sub.semester > 0 && sub.semester !== selSemNum) {
        return false;
      }
      return true;
    });
  }, [allSubjectsList, filterDept, filterYear, filterSem]);

  // Subject options scoped to the Roll Call selector filters
  const rollSubjectOptions = useMemo(() => {
    const selYearNum = normalizeYear(rollYear);
    const selSemNum = normalizeSemester(rollSem);
    return allSubjectsList.filter(sub => {
      if (rollDept && rollDept !== 'All Departments' && sub.department && !checkDepartmentMatch(sub.department, rollDept)) {
        return false;
      }
      if (selYearNum > 0 && sub.year > 0 && sub.year !== selYearNum) {
        return false;
      }
      if (selSemNum > 0 && sub.semester > 0 && sub.semester !== selSemNum) {
        return false;
      }
      return true;
    });
  }, [allSubjectsList, rollDept, rollYear, rollSem]);

  // Reset subject filter to ALL if changing dept/year/sem removes the currently selected subject
  React.useEffect(() => {
    if (filterSubject !== 'ALL' && !filteredSubjectOptions.some(s => s.code === filterSubject)) {
      setFilterSubject('ALL');
    }
  }, [filteredSubjectOptions, filterSubject]);

  React.useEffect(() => {
    if (rollSubjectFilter !== 'ALL' && !rollSubjectOptions.some(s => s.code === rollSubjectFilter)) {
      setRollSubjectFilter('ALL');
    }
  }, [rollSubjectOptions, rollSubjectFilter]);

  // Helper to check if a student belongs to a selected subject code
  const matchesSelectedSubject = React.useCallback((student, subjectCode) => {
    if (!subjectCode || subjectCode === 'ALL') return true;
    const codeUpper = String(subjectCode).trim().toUpperCase();
    const sRoll = (student.rollNo || '').trim().toUpperCase();
    const sReg = (student.regNo || student.registerNumber || '').trim().toUpperCase();

    // 1. Student already has attendance recorded under this subject code
    const hasRecordInSession = dbSessions.some(sess =>
      String(sess.classCode || '').trim().toUpperCase() === codeUpper &&
      Array.isArray(sess.records) &&
      sess.records.some(r => {
        const rRoll = String(r.rollNo || '').trim().toUpperCase();
        return rRoll && (rRoll === sRoll || rRoll === sReg);
      })
    );
    if (hasRecordInSession) return true;

    const subMeta = allSubjectsList.find(sub => sub.code === codeUpper);
    if (!subMeta) return true;

    // 2. Class roster explicitly lists this student
    if (subMeta.enrolledRolls && subMeta.enrolledRolls.size > 0) {
      return (sRoll && subMeta.enrolledRolls.has(sRoll)) || (sReg && subMeta.enrolledRolls.has(sReg));
    }

    // 3. Otherwise match by the subject's department and year/semester
    if (subMeta.department && !checkDepartmentMatch(student.department, subMeta.department)) {
      return false;
    }
    const stuYearNum = normalizeYear(student.year) || Math.ceil(normalizeSemester(student.sem || student.semester) / 2) || 0;
    if (subMeta.year > 0 && stuYearNum > 0 && subMeta.year !== stuYearNum) {
      return false;
    }
    const stuSemNum = normalizeSemester(student.sem || student.semester);
    if (subMeta.semester > 0 && stuSemNum > 0 && subMeta.semester !== stuSemNum) {
      return false;
    }
    return true;
  }, [allSubjectsList, dbSessions]);

  // Modals state
  const [viewingStudentProfile, setViewingStudentProfile] = useState(null);
  const [warningModalStudent, setWarningModalStudent] = useState(null);
  const [isApplyLeaveOpen, setIsApplyLeaveOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // Lock background scroll when any modal is open
  React.useEffect(() => {
    const isAnyModalOpen = Boolean(viewingStudentProfile || warningModalStudent || isApplyLeaveOpen);
    const scrollContainer = document.getElementById('main-content-scroll-container');
    if (isAnyModalOpen) {
      document.body.style.overflow = 'hidden';
      if (scrollContainer) scrollContainer.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
      if (scrollContainer) scrollContainer.style.overflow = 'auto';
    }
    return () => {
      document.body.style.overflow = 'unset';
      if (scrollContainer) scrollContainer.style.overflow = 'auto';
    };
  }, [viewingStudentProfile, warningModalStudent, isApplyLeaveOpen]);

  // Leave Form state
  const [leaveForm, setLeaveForm] = useState({
    applicantName: '',
    role: 'Student',
    department: 'Computer Science',
    type: 'Casual Leave (CL)',
    from: new Date().toISOString().split('T')[0],
    to: new Date().toISOString().split('T')[0],
    reason: ''
  });

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // -------------------------------------------------------------
  // Calendar Grid Calculations
  // -------------------------------------------------------------
  const calendarDays = useMemo(() => {
    const totalDays = new Date(currentYear, currentMonth + 1, 0).getDate();
    const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay(); // 0 = Sun, 1 = Mon...
    const realToday = getLocalDateString();

    const daysArray = [];

    // Empty cells before first day
    for (let i = 0; i < firstDayIndex; i++) {
      daysArray.push({ day: null });
    }

    // Days of the month
    for (let d = 1; d <= totalDays; d++) {
      const formattedMonth = String(currentMonth + 1).padStart(2, '0');
      const formattedDay = String(d).padStart(2, '0');
      const dateString = `${currentYear}-${formattedMonth}-${formattedDay}`;

      const dayOfWeek = new Date(currentYear, currentMonth, d).getDay();
      const isSunday = dayOfWeek === 0;

      // Attendance is marked ONLY if staff recorded attendance session in dbSessions
      const hasAttendanceMarked = dbSessions.some(s => s.date === dateString);

      daysArray.push({
        day: d,
        dateString,
        isSunday,
        isToday: dateString === realToday,
        isSelected: dateString === selectedDate,
        hasAttendanceMarked
      });
    }

    return daysArray;
  }, [currentYear, currentMonth, selectedDate, dbSessions]);

  // Calendar Month Navigation
  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(prev => prev - 1);
    } else {
      setCurrentMonth(prev => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(prev => prev + 1);
    } else {
      setCurrentMonth(prev => prev + 1);
    }
  };

  // Select Date Handler from Calendar
  const handleSelectCalendarDate = (dateStr) => {
    if (!dateStr) return;
    setSelectedDate(dateStr);
    showToast(`Showing attendance for ${formatReadableDate(dateStr)}`);
  };

  // Human Readable Formatted Date
  const formatReadableDate = (dateStr) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  // -------------------------------------------------------------
  // Filtered Daily Attendees List for the Selected Date
  // -------------------------------------------------------------
  const dailyDateAttendees = useMemo(() => {
    return students.map(student => {
      const dayInfo = resolveStudentAttendanceForDate(student, selectedDate, filterSubject);
      return {
        ...student,
        dayStatus: dayInfo.status,
        dayPeriods: dayInfo.periods,
        isPresentOnDate: dayInfo.isPresent,
        isMarkedOnDate: dayInfo.isMarked
      };
    }).filter(s => {
      // Apply department search & status filters
      const q = (searchQuery || '').toLowerCase().trim();
      const matchesSearch = !q || (
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.rollNo || '').toLowerCase().includes(q) ||
        String(s.regNo || s.registerNumber || '').toLowerCase().includes(q) ||
        String(s.department || '').toLowerCase().includes(q)
      );

      // Department match
      const matchesDept = checkDepartmentMatch(s.department, filterDept);

      // Year match (1st, 2nd, 3rd Year)
      const selYearNum = normalizeYear(filterYear);
      const stuYearNum = normalizeYear(s.year) || Math.ceil(normalizeSemester(s.sem || s.semester) / 2) || 0;
      const matchesYear = selYearNum === 0 || stuYearNum === selYearNum;

      // Semester match (1 to 6)
      const selSemNum = normalizeSemester(filterSem);
      const stuSemNum = normalizeSemester(s.sem || s.semester);
      const matchesSem = selSemNum === 0 || stuSemNum === selSemNum;

      // Subject match
      const matchesSubject = matchesSelectedSubject(s, filterSubject);

      let matchesStatus = true;
      if (effectiveStatusFilter === 'Present') {
        matchesStatus = s.dayStatus === 'Present';
      } else if (effectiveStatusFilter === 'Absent') {
        matchesStatus = s.dayStatus === 'Absent';
      } else if (effectiveStatusFilter === 'Late') {
        matchesStatus = s.dayStatus === 'Late';
      } else if (effectiveStatusFilter === 'OD' || effectiveStatusFilter === 'On Duty') {
        matchesStatus = s.dayStatus === 'On Duty' || s.dayStatus === 'OD';
      } else if (effectiveStatusFilter === 'Not Marked' || effectiveStatusFilter === 'Not Came') {
        matchesStatus = s.dayStatus === 'Not Marked' || s.dayStatus === 'Not Came';
      } else {
        // Daily Absentees List ('ALL'): Exclude students who are marked Present so that as staff & admins mark attendance, absentees are displayed
        matchesStatus = s.dayStatus !== 'Present';
      }

      return matchesSearch && matchesDept && matchesYear && matchesSem && matchesSubject && matchesStatus;
    }).sort(compareStudentNames);
  }, [students, selectedDate, searchQuery, filterDept, filterYear, filterSem, filterSubject, effectiveStatusFilter, dbSessions, matchesSelectedSubject]);

  // Daily Date Tally Summary
  const dateTally = useMemo(() => {
    const scopedStudents = filterSubject !== 'ALL'
      ? students.filter(s => matchesSelectedSubject(s, filterSubject))
      : students;
    const all = scopedStudents.map(s => resolveStudentAttendanceForDate(s, selectedDate, filterSubject));
    const total = all.length;
    const marked = all.filter(a => a.isMarked);
    const present = all.filter(a => normalizeAttendanceStatus(a.status) === 'Present').length;
    const absent = all.filter(a => normalizeAttendanceStatus(a.status) === 'Absent').length;
    const late = all.filter(a => normalizeAttendanceStatus(a.status) === 'Late').length;
    const od = all.filter(a => normalizeAttendanceStatus(a.status) === 'On Duty').length;
    const notMarked = all.filter(a => normalizeAttendanceStatus(a.status) === 'Not Marked' || normalizeAttendanceStatus(a.status) === 'Not Came').length;
    const percent = marked.length > 0
      ? Math.round(((present + late + od) / marked.length) * 100)
      : 0;
    return {
      total,
      present,
      absent,
      late,
      od,
      notMarked,
      percent,
      isMarked: marked.length > 0
    };
  }, [students, selectedDate, dbSessions, filterSubject, matchesSelectedSubject]);

  // -------------------------------------------------------------
  // Handlers for Roll Call & Actions (status derived directly from dbSessions + manual overrides)
  // -------------------------------------------------------------
  const getStudentOverrideKey = (s) => String(s?.id || s?._id || s?.rollNo || s?.regNo || '');

  const rollCallStudents = useMemo(() => {
    const activeCode = rollSubjectFilter !== 'ALL'
      ? rollSubjectFilter.trim().toUpperCase()
      : (rollSubject || buildSessionCode()).split(' ')[0].trim().toUpperCase();

    const existing = dbSessions.find(s =>
      (s.date || '').split('T')[0].trim() === selectedDate &&
      String(s.classCode || '').trim().toUpperCase() === activeCode &&
      normalizeAttendanceSlot(s.slot) === normalizeAttendanceSlot(rollPeriod)
    );

    const statusMap = {};
    if (existing && Array.isArray(existing.records)) {
      existing.records.forEach(r => {
        if (r.rollNo) statusMap[r.rollNo.trim().toUpperCase()] = normalizeAttendanceStatus(r.status);
      });
    }

    return students
      .filter(s => {
        const matchDept = checkDepartmentMatch(s.department, rollDept);
        const selYearNum = normalizeYear(rollYear);
        const stuYearNum = normalizeYear(s.year) || Math.ceil(normalizeSemester(s.sem || s.semester) / 2) || 0;
        const matchYear = selYearNum === 0 || stuYearNum === selYearNum;

        const selSemNum = normalizeSemester(rollSem);
        const stuSemNum = normalizeSemester(s.sem || s.semester);
        const matchSem = selSemNum === 0 || stuSemNum === selSemNum;

        const matchSub = matchesSelectedSubject(s, rollSubjectFilter);

        return matchDept && matchYear && matchSem && matchSub;
      })
      .map(s => {
        const overrideKey = getStudentOverrideKey(s);
        if (overrideKey && rollCallOverrides[overrideKey]) {
          return { ...s, status: rollCallOverrides[overrideKey] };
        }

        const rollUpper = s.rollNo?.trim().toUpperCase();
        const regUpper = s.regNo?.trim().toUpperCase();
        const saved = (rollUpper && statusMap[rollUpper]) || (regUpper && statusMap[regUpper]);

        if (rollSubjectFilter !== 'ALL') {
          if (saved) return { ...s, status: saved };
          const subAttendance = resolveStudentAttendanceForDate(s, selectedDate, rollSubjectFilter);
          return { ...s, status: subAttendance.isMarked ? subAttendance.status : 'Not Marked' };
        }

        const dailyAttendance = resolveStudentAttendanceForDate(s, selectedDate);
        const staffMarkedStatus = dailyAttendance.isMarked ? dailyAttendance.status : 'Not Marked';
        return { ...s, status: saved || staffMarkedStatus };
      })
      .sort(compareStudentNames);
  }, [students, rollDept, rollYear, rollSem, rollSubjectFilter, rollSubject, buildSessionCode, dbSessions, selectedDate, rollCallOverrides, matchesSelectedSubject]);

  const rollTally = useMemo(() => {
    const total = rollCallStudents.length;
    const present = rollCallStudents.filter(s => normalizeAttendanceStatus(s.status) === 'Present').length;
    const absent = rollCallStudents.filter(s => normalizeAttendanceStatus(s.status) === 'Absent').length;
    const late = rollCallStudents.filter(s => normalizeAttendanceStatus(s.status) === 'Late').length;
    const od = rollCallStudents.filter(s => normalizeAttendanceStatus(s.status) === 'On Duty').length;
    const percent = total > 0 ? ((present + late + od) / total * 100).toFixed(1) : '0.0';
    return { total, present, absent, late, od, percent };
  }, [rollCallStudents]);

  const filteredRegisterStudents = useMemo(() => {
    const q = (searchQuery || '').toLowerCase().trim();
    const cleanFilterSub = filterSubject !== 'ALL' ? filterSubject.trim().toUpperCase() : '';
    return students
      .map(s => {
        if (!cleanFilterSub) return { ...s, displayPercent: s.attendancePercent };
        const subEntry = (s.subjectWise || []).find(sub => String(sub.code || '').trim().toUpperCase() === cleanFilterSub);
        return {
          ...s,
          displayPercent: subEntry ? subEntry.percent : s.attendancePercent,
          hasSubjectRecord: Boolean(subEntry)
        };
      })
      .filter(s => {
        if (cleanFilterSub && !matchesSelectedSubject(s, filterSubject) && !s.hasSubjectRecord) {
          return false;
        }
        // ONLY students with attendance less than 75% alone must be visible
        const att = Number(s.displayPercent ?? s.attendancePercent ?? 0);
        if (att >= 75) return false;

        const matchesSearch = !q || (
          String(s.name || '').toLowerCase().includes(q) ||
          String(s.rollNo || '').toLowerCase().includes(q) ||
          String(s.regNo || s.registerNumber || '').toLowerCase().includes(q) ||
          String(s.department || '').toLowerCase().includes(q)
        );

        const matchesDept = checkDepartmentMatch(s.department, filterDept);

        const selYearNum = normalizeYear(filterYear);
        const stuYearNum = normalizeYear(s.year) || Math.ceil(normalizeSemester(s.sem || s.semester) / 2) || 0;
        const matchesYear = selYearNum === 0 || stuYearNum === selYearNum;

        const selSemNum = normalizeSemester(filterSem);
        const stuSemNum = normalizeSemester(s.sem || s.semester);
        const matchesSem = selSemNum === 0 || stuSemNum === selSemNum;

        return matchesSearch && matchesDept && matchesYear && matchesSem;
      });
  }, [students, searchQuery, filterDept, filterYear, filterSem, filterSubject, matchesSelectedSubject]);

  const shortageCount = useMemo(() => {
    return students.filter(s => s.attendancePercent < 75).length;
  }, [students]);

  const handleToggleRollStatus = (id, newStatus) => {
    const targetStudent = rollCallStudents.find(s => s.id === id || getStudentOverrideKey(s) === String(id));
    const key = targetStudent ? getStudentOverrideKey(targetStudent) : String(id);
    if (!key) return;
    setRollCallOverrides(prev => ({ ...prev, [key]: newStatus }));
  };

  const handleMarkAll = (status) => {
    setRollCallOverrides(prev => {
      const next = { ...prev };
      rollCallStudents.forEach(s => {
        const key = getStudentOverrideKey(s);
        if (key) next[key] = status;
      });
      return next;
    });
    showToast(`Marked all students as ${status} for this session.`);
  };

  const handleSubmitRollCall = async () => {
    try {
      if (!rollDept || rollDept === 'All Departments') {
        alert('Please select a specific Department before saving session roll call attendance.');
        return;
      }
      if (rollCallStudents.length === 0) {
        showToast('No students to mark in this selection.');
        return;
      }
      if (rollCallStudents.some(student => !student.status || student.status === 'Not Marked')) {
        showToast('Mark an attendance status for every student before saving.');
        return;
      }
      const selectedSubMeta = rollSubjectFilter !== 'ALL'
        ? allSubjectsList.find(sub => sub.code === rollSubjectFilter.trim().toUpperCase())
        : null;
      const code = selectedSubMeta
        ? selectedSubMeta.code
        : (((rollSubject || buildSessionCode()).split(' ')[0].trim().toUpperCase()) || buildSessionCode());
      const records = rollCallStudents.map(s => ({
        rollNo: s.rollNo || s.regNo || '',
        name: s.name,
        status: s.status
      }));

      const payload = {
        staffId: 'ADMIN',
        staffName: 'Academic Administrator',
        classCode: code,
        className: selectedSubMeta ? selectedSubMeta.name : (rollSubject || `${rollDept || 'Department'} - Year ${rollYear} (${rollSem})`),
        department: rollDept && rollDept !== 'All Departments' ? rollDept : 'General',
        date: selectedDate,
        slot: rollPeriod,
        records
      };

      const res = await fetch(`${API_BASE}/attendance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (res.ok && data.success && data.session) {
        setRollCallOverrides({});
        showToast(`Attendance for ${payload.className} (${payload.date}) saved successfully!`);
        fetchAllAttendanceData();
        try {
          window.dispatchEvent(new CustomEvent('vcas_attendance_updated', { detail: { date: payload.date } }));
          localStorage.setItem('vcas_attendance_last_sync', Date.now().toString());
          window.dispatchEvent(new Event('storage'));
        } catch (_) { }
      } else {
        alert(data.message || 'Failed to save attendance session.');
      }
    } catch (err) {
      console.error('Error saving roll call:', err);
      alert('Network error saving attendance: ' + err.message);
    }
  };

  const handleUpdateLeaveStatus = (id, newStatus) => {
    setLeaveRequests(prev => prev.map(r => r.id === id ? { ...r, status: newStatus } : r));
    showToast(`Leave request ${newStatus.toLowerCase()} successfully.`);
  };

  const handleSaveLeave = (e) => {
    e.preventDefault();
    if (!leaveForm.applicantName.trim() || !leaveForm.reason.trim()) {
      alert('Please enter Applicant Name and Reason');
      return;
    }
    const fromDate = new Date(leaveForm.from);
    const toDate = new Date(leaveForm.to);
    const diffDays = Math.max(1, Math.ceil((toDate - fromDate) / (1000 * 60 * 60 * 24)) + 1);

    const newReq = {
      id: Date.now(),
      ...leaveForm,
      days: diffDays,
      status: 'Pending',
      appliedOn: new Date().toISOString().split('T')[0]
    };
    setLeaveRequests(prev => [newReq, ...prev]);
    setIsApplyLeaveOpen(false);
    showToast('Leave application submitted.');
  };

  const handleExportAttendanceCSV = () => {
    const formatToDateInput = (date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    const normalizeRange = (startVal, endVal) => {
      const start = new Date(`${startVal}T00:00:00`);
      const end = new Date(`${endVal}T00:00:00`);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [selectedDate];

      const range = [];
      const safeStart = new Date(start.getTime());
      const safeEnd = new Date(end.getTime());
      const [startDate, endDate] = safeStart <= safeEnd ? [safeStart, safeEnd] : [safeEnd, safeStart];

      for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
        range.push(formatToDateInput(d));
      }
      return range;
    };

    const rangeDates = normalizeRange(attendanceRangeStart || selectedDate, attendanceRangeEnd || selectedDate);
    const headers = ['Date', 'Roll No', 'Register No', 'Student Name', 'Department', 'Day Status', 'Overall Attendance %'];

    const rows = [];
    const scopedStudents = filterSubject !== 'ALL'
      ? students.filter(s => matchesSelectedSubject(s, filterSubject))
      : students;
    rangeDates.forEach(dateStr => {
      scopedStudents.forEach(student => {
        const dayInfo = resolveStudentAttendanceForDate(student, dateStr, filterSubject);
        if (dayInfo.status === 'Holiday (Sunday)' || !dayInfo.isMarked) return;
        const subEntry = filterSubject !== 'ALL'
          ? (student.subjectWise || []).find(sub => String(sub.code || '').trim().toUpperCase() === filterSubject.trim().toUpperCase())
          : null;
        const pct = subEntry ? subEntry.percent : (student.attendancePercent ?? 0);
        rows.push([
          `"${dateStr}"`,
          `"${student.rollNo || ''}"`,
          `"${student.regNo || student.registerNumber || ''}"`,
          `"${student.name || ''}"`,
          `"${student.department || ''}"`,
          `"${dayInfo.status || 'Not Marked'}"`,
          `${pct}%`
        ]);
      });
    });

    const fileName = rangeDates.length > 1
      ? `Attendance_${rangeDates[0]}_to_${rangeDates[rangeDates.length - 1]}.csv`
      : `Attendance_${rangeDates[0]}.csv`;

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Attendance report exported as CSV!');
  };

  const handleSendWarning = () => {
    if (warningModalStudent) {
      showToast(`Warning SMS & Email sent to ${warningModalStudent.parentName} (${warningModalStudent.parentPhone}) for ${warningModalStudent.name}.`);
      setWarningModalStudent(null);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto w-full font-sans animate-fadeIn">

      {/* TOAST NOTIFICATION */}
      {toastMessage && typeof document !== 'undefined' && createPortal(
        <div className="fixed top-6 right-6 z-[99999] bg-slate-900 text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 border border-slate-700 animate-fadeIn pointer-events-auto">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
          <button onClick={() => setToastMessage(null)} className="text-slate-400 hover:text-white ml-2 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>,
        document.body
      )}

      {/* 1. TOP HEADER & QUICK ACTIONS */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-700 font-extrabold text-[10px] rounded-full uppercase tracking-wider">
              Academic Attendance Tracker
            </span>
            <span className="text-slate-400 text-xs">•</span>
            <span className="text-xs text-slate-500 font-semibold">Real-time Calendar & Roll Call</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-3">
            <span>Attendance Management</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Select any date from the interactive calendar to view attendees, roll call, and biometric logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isSuperAdmin && (
            <>
              <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-2.5 py-2 shadow-xs">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">From</label>
                <input
                  type="date"
                  value={attendanceRangeStart}
                  onChange={(e) => setAttendanceRangeStart(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                />
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">To</label>
                <input
                  type="date"
                  value={attendanceRangeEnd}
                  onChange={(e) => setAttendanceRangeEnd(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                />
              </div>
              <button
                onClick={handleExportAttendanceCSV}
                title="Download CSV Attendance Sheet"
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl transition-all border border-slate-200 shadow-xs"
              >
                <Download className="w-4 h-4 text-slate-600" />
                <span>Export Report</span>
              </button>
            </>
          )}

          <button
            onClick={() => {
              fetchAllAttendanceData();
              showToast('Attendance data refreshed live from database!');
            }}
            title="Refresh Attendance from Staff & Admin updates"
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs rounded-xl transition-all border border-blue-200 shadow-xs cursor-pointer"
          >
            <RotateCcw className={`w-4 h-4 text-blue-600 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Refreshing...' : 'Refresh Attendance'}</span>
          </button>
        </div>
      </div>

      {/* 2. STATS SUMMARY CARDS (Admins only) */}
      {!isFinanceOrOffice && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-4">
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Date Attendance</span>
              <p className="text-2xl font-black text-emerald-600">{dateTally.percent}%</p>
              <p className="text-[11px] text-slate-500 font-semibold mt-1">{dateTally.present} Present ({selectedDate})</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shrink-0">
              <CheckSquare className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Staff on Duty</span>
              <p className="text-2xl font-black text-blue-600">
                {totalStaffCount > 0 ? `${staffOnDutyPercentage}%` : '0.0%'}
              </p>
              <p className="text-[11px] text-blue-600 font-bold mt-1">
                {staffOnDutyCount} / {totalStaffCount} {staffFacultyCount === totalStaffCount ? 'Faculty' : 'Staff'}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Shortage (&lt;75%)</span>
              <p className="text-2xl font-black text-rose-600">{shortageCount} Students</p>
              <p className="text-[11px] text-rose-600 font-bold mt-1">Condonation Risk</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Pending Leaves</span>
              <p className="text-2xl font-black text-amber-600">
                {leaveRequests.filter(l => l.status === 'Pending').length} Requests
              </p>
              <p className="text-[11px] text-slate-500 font-medium mt-1">Awaiting Approval</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold shrink-0">
              <Clock className="w-5 h-5" />
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Selected Date</span>
              <p className="text-xl font-black text-indigo-600 truncate">{selectedDate.split('-').slice(1).join('/')}</p>
              <p className="text-[11px] text-slate-500 font-medium mt-1">{formatReadableDate(selectedDate)}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold shrink-0">
              <CalendarIcon className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      {/* 3. MAIN TWO-COLUMN LAYOUT (LEFT: SIDE CALENDAR FILTER, RIGHT: ATTENDANCE CONTENT) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* ========================================================================= */}
        {/* LEFT COLUMN: INTERACTIVE SIDE CALENDAR WIDGET & DATE FILTERS              */}
        {/* ========================================================================= */}
        <aside className="lg:col-span-4 xl:col-span-4 space-y-5">

          {/* Calendar Box */}
          <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-4 sticky top-20">

            {/* Calendar Header with Prev/Next Month */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                  <CalendarIcon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900 leading-tight">
                    {MONTH_NAMES[currentMonth]} {currentYear}
                  </h3>
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Attendance Calendar</span>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={handlePrevMonth}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-all"
                  title="Previous Month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={handleNextMonth}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-all"
                  title="Next Month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Calendar Day Header Names */}
            <div className="grid grid-cols-7 text-center text-[10px] font-extrabold text-slate-400 uppercase tracking-wider py-1 border-b border-slate-100/60">
              <span className="text-rose-500">Su</span>
              <span>Mo</span>
              <span>Tu</span>
              <span>We</span>
              <span>Th</span>
              <span>Fr</span>
              <span>Sa</span>
            </div>

            {/* Calendar Days 7x5 Grid */}
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold">
              {calendarDays.map((cell, idx) => {
                if (!cell.day) {
                  return <div key={`empty-${idx}`} className="h-9"></div>;
                }

                const isSelected = cell.isSelected;
                const isSunday = cell.isSunday;
                const isToday = cell.isToday;

                return (
                  <button
                    key={cell.dateString}
                    onClick={() => handleSelectCalendarDate(cell.dateString)}
                    className={`h-9 w-full rounded-xl flex flex-col items-center justify-center relative transition-all cursor-pointer ${isSelected
                      ? 'bg-blue-600 text-white font-extrabold shadow-md shadow-blue-500/30 scale-105 z-10'
                      : isToday
                        ? 'bg-blue-50 text-blue-700 font-bold border border-blue-200'
                        : isSunday
                          ? 'text-rose-400 hover:bg-rose-50'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                  >
                    <span className="text-xs leading-none">{cell.day}</span>

                    {/* Status Dot */}
                    {!isSelected && (
                      <span className={`w-1 h-1 rounded-full mt-0.5 ${cell.hasAttendanceMarked ? 'bg-emerald-500 ring-1 ring-emerald-300' : isSunday ? 'bg-rose-300' : isToday ? 'bg-blue-500' : 'bg-transparent'
                        }`}></span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Quick Date Shortcuts */}
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <span>Quick Date Filter</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  onClick={() => handleSelectCalendarDate(getLocalDateString())}
                  className={`py-1.5 px-2.5 rounded-xl font-bold transition-all text-left flex items-center justify-between border ${selectedDate === getLocalDateString()
                    ? 'bg-blue-50 text-blue-700 border-blue-200 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-100 hover:bg-slate-100'
                    }`}
                >
                  <span>📌 Today</span>
                </button>
                <button
                  onClick={() => handleSelectCalendarDate('2026-08-28')}
                  className={`py-1.5 px-2.5 rounded-xl font-bold transition-all text-left flex items-center justify-between border ${selectedDate === '2026-08-28'
                    ? 'bg-blue-50 text-blue-700 border-blue-200 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-100 hover:bg-slate-100'
                    }`}
                >
                  <span>📅 Friday (28 Aug)</span>
                </button>
              </div>
            </div>

            {/* Selected Date Summary & "Who Came" Filter Pills */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Selected Date Tally</span>
                  <p className="font-extrabold text-xs text-slate-900">{formatReadableDate(selectedDate)}</p>
                </div>
                <span className="text-xs font-black text-emerald-600 bg-white px-2.5 py-1 rounded-lg border border-slate-200 shadow-xs">
                  {dateTally.isMarked ? `${dateTally.percent}% Attendance` : 'Not Marked Yet'}
                </span>
              </div>

              {/* Status Filter Buttons (Who all came / Present, Absent, etc.) */}
              <div className="space-y-1.5 pt-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Filter by Attendance Status:</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => {
                      setDateStatusFilter('ALL');
                      setActiveTab('daily-log');
                    }}
                    className={`py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between border ${dateStatusFilter === 'ALL'
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                  >
                    <span>All Absentees</span>
                    <span className="text-[10px] font-black">{Math.max(0, dateTally.total - dateTally.present)}</span>
                  </button>

                  <button
                    onClick={() => {
                      setDateStatusFilter('Present');
                      setActiveTab('daily-log');
                    }}
                    className={`py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between border ${dateStatusFilter === 'Present'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                      }`}
                  >
                    <span>✓ Present (Came)</span>
                    <span className="text-[10px] font-black">{dateTally.present}</span>
                  </button>

                  <button
                    onClick={() => {
                      setDateStatusFilter('Absent');
                      setActiveTab('daily-log');
                    }}
                    className={`py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between border ${dateStatusFilter === 'Absent'
                      ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                      : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                      }`}
                  >
                    <span>✕ Absent</span>
                    <span className="text-[10px] font-black">{dateTally.absent}</span>
                  </button>

                  <button
                    onClick={() => {
                      setDateStatusFilter('Late');
                      setActiveTab('daily-log');
                    }}
                    className={`py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between border ${dateStatusFilter === 'Late'
                      ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                      : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                      }`}
                  >
                    <span>⏰ Late</span>
                    <span className="text-[10px] font-black">{dateTally.late}</span>
                  </button>

                  <button
                    onClick={() => {
                      setDateStatusFilter('OD');
                      setActiveTab('daily-log');
                    }}
                    className={`py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between border ${dateStatusFilter === 'OD' || dateStatusFilter === 'On Duty'
                      ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                      : 'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100'
                      }`}
                  >
                    <span>🛡️ OD</span>
                    <span className="text-[10px] font-black">{dateTally.od}</span>
                  </button>
                </div>
              </div>

            </div>

          </div>

        </aside>

        {/* ========================================================================= */}
        {/* RIGHT COLUMN: ATTENDANCE RECORDS & TABS                                   */}
        {/* ========================================================================= */}
        <main className="lg:col-span-8 xl:col-span-8 space-y-5">

          {/* Active Date Banner */}
          <div className="bg-gradient-to-r from-blue-900 to-indigo-900 text-white rounded-3xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 bg-blue-500/30 text-blue-200 font-bold text-[10px] rounded-md uppercase">
                  📅 Selected Date View
                </span>
                <span className="text-xs text-blue-200">•</span>
                <span className="text-xs text-blue-200 font-medium">{dateTally.total} Students Recorded</span>
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold">
                {formatReadableDate(selectedDate)}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Viewing {effectiveStatusFilter === 'ALL' ? 'absent students list' : `${effectiveStatusFilter} students`} for this date{filterSubject !== 'ALL' ? ` • Subject: ${allSubjectsList.find(s => s.code === filterSubject)?.name || filterSubject}` : ''}.
              </p>
            </div>

            <div className="flex items-center gap-3 bg-white/10 p-2.5 rounded-2xl border border-white/10 shrink-0">
              <div className="text-right">
                <span className="text-[10px] text-blue-200 font-bold uppercase block">Day Attendance</span>
                <span className="text-xl font-black text-emerald-400">{dateTally.isMarked ? `${dateTally.percent}%` : 'Not Marked'}</span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center font-extrabold text-sm border border-emerald-400/30">
                {dateTally.isMarked ? `${dateTally.present}P` : '0P'}
              </div>
            </div>
          </div>

          {/* Navigation Tabs for Right Column */}
          <div className="flex items-center border-b border-slate-200 text-xs sm:text-sm overflow-x-auto gap-1">
            <button
              onClick={() => setActiveTab('daily-log')}
              className={`flex items-center gap-2 px-4 py-2.5 font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'daily-log'
                ? 'border-blue-600 text-blue-600 bg-blue-50/50 rounded-t-xl'
                : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-t-xl'
                }`}
            >
              <CalendarCheck2 className="w-4 h-4" />
              <span>Daily Absentees List ({dailyDateAttendees.length})</span>
            </button>

            {!onlyShowAbsentStudents && (
              <button
                onClick={() => setActiveTab('roll-call')}
                className={`flex items-center gap-2 px-4 py-2.5 font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'roll-call'
                  ? 'border-blue-600 text-blue-600 bg-blue-50/50 rounded-t-xl'
                  : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-t-xl'
                  }`}
              >
                <CheckSquare className="w-4 h-4" />
                <span>Mark Roll Call</span>
              </button>
            )}

            <button
              onClick={() => setActiveTab('student-register')}
              className={`flex items-center gap-2 px-4 py-2.5 font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'student-register'
                ? 'border-blue-600 text-blue-600 bg-blue-50/50 rounded-t-xl'
                : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-t-xl'
                }`}
            >
              <Users className="w-4 h-4" />
              <span>Shortage Monitor (&lt;75%)</span>
            </button>

            <button
              onClick={() => setActiveTab('staff-attendance')}
              className={`flex items-center gap-2 px-4 py-2.5 font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'staff-attendance'
                ? 'border-blue-600 text-blue-600 bg-blue-50/50 rounded-t-xl'
                : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-t-xl'
                }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>Staff Attendance (Faculty & Office)</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700 font-extrabold">
                {staffAttendance.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('leaves')}
              className={`flex items-center gap-2 px-4 py-2.5 font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'leaves'
                ? 'border-blue-600 text-blue-600 bg-blue-50/50 rounded-t-xl'
                : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-t-xl'
                }`}
            >
              <Clock className="w-4 h-4" />
              <span>Leaves & OD</span>
            </button>
          </div>

          {/* ========================================================================= */}
          {/* TAB 1: DAILY ABSENTEES LIST (STUDENTS ABSENT / NOT PRESENT ON SELECTED DATE) */}
          {/* ========================================================================= */}
          {activeTab === 'daily-log' && (
            <div className="space-y-4">

              {/* Filter Row */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="relative flex-1 w-full">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search absentees by student name, roll no, or register number..."
                    className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none transition-all"
                  />
                  {searchQuery && (
                    <button onClick={() => setSearchQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <select
                    value={filterDept}
                    onChange={(e) => setFilterDept(e.target.value)}
                    className="w-full sm:w-44 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    <option value="All Departments">All Departments</option>
                    {availableDepartments.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>

                  <select
                    value={filterYear}
                    onChange={(e) => {
                      const yr = e.target.value;
                      setFilterYear(yr);
                      if (filterSem !== 'ALL') {
                        const num = normalizeSemester(filterSem);
                        if (yr === '1st Year' && (num < 1 || num > 2)) setFilterSem('ALL');
                        else if (yr === '2nd Year' && (num < 3 || num > 4)) setFilterSem('ALL');
                        else if (yr === '3rd Year' && (num < 5 || num > 6)) setFilterSem('ALL');
                      }
                    }}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">All Years</option>
                    <option value="1st Year">1st Year</option>
                    <option value="2nd Year">2nd Year</option>
                    <option value="3rd Year">3rd Year</option>
                  </select>

                  <select
                    value={filterSem}
                    onChange={(e) => setFilterSem(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">All Semesters</option>
                    {(() => {
                      const sems = filterYear === '1st Year' ? ['1st Sem', '2nd Sem'] :
                        filterYear === '2nd Year' ? ['3rd Sem', '4th Sem'] :
                          filterYear === '3rd Year' ? ['5th Sem', '6th Sem'] :
                            ['1st Sem', '2nd Sem', '3rd Sem', '4th Sem', '5th Sem', '6th Sem'];
                      return sems.map(s => <option key={s} value={s}>{s}</option>);
                    })()}
                  </select>

                  <select
                    value={filterSubject}
                    onChange={(e) => setFilterSubject(e.target.value)}
                    className="w-full sm:w-48 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">All Subjects</option>
                    {filteredSubjectOptions.map(sub => (
                      <option key={sub.code} value={sub.code}>
                        {sub.code} — {sub.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Attendance Table on Selected Date */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[700px]">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        <th className="py-3.5 px-4">S.NO</th>
                        <th className="py-3.5 px-5">STUDENT NAME & ROLL NO</th>
                        <th className="py-3.5 px-4">DEPARTMENT</th>
                        <th className="py-3.5 px-4">PERIODS</th>
                        <th className="py-3.5 px-4">STATUS ON {selectedDate.split('-').slice(1).join('/')}</th>
                        <th className="py-3.5 px-5 text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                      {dailyDateAttendees.length > 0 ? (
                        dailyDateAttendees.map((s, idx) => (
                          <tr
                            key={s.id}
                            onClick={() => setViewingStudentProfile(s)}
                            className="hover:bg-blue-50/30 transition-colors group cursor-pointer"
                          >
                            <td className="py-3.5 px-4 font-semibold text-slate-500">{idx + 1}</td>
                            <td className="py-3.5 px-5">
                              <div className="flex items-center gap-3">
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${s.dayStatus === 'Present'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : s.dayStatus === 'Absent'
                                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                                  }`}>
                                  {s.name.charAt(0)}
                                </div>
                                <div>
                                  <p className="font-bold text-slate-900 leading-tight group-hover:text-blue-600 transition-colors">
                                    {s.name}
                                  </p>
                                  <span className="font-mono text-[11px] text-blue-600 font-semibold">{s.rollNo}</span>
                                </div>
                              </div>
                            </td>

                            <td className="py-3.5 px-4 font-semibold text-slate-700 text-xs">
                              {s.department} (Yr {s.year})
                            </td>

                            <td className="py-3.5 px-4 text-xs font-semibold text-slate-600">
                              {s.dayPeriods} / {s.totalPeriodsToday || 6} Hrs
                            </td>

                            <td className="py-3.5 px-4">
                              <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold border ${s.dayStatus === 'Present'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : s.dayStatus === 'Absent'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : s.dayStatus === 'Late'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : s.dayStatus === 'On Duty' || s.dayStatus === 'OD'
                                      ? 'bg-violet-50 text-violet-700 border-violet-200'
                                      : 'bg-purple-50 text-purple-700 border-purple-200'
                                }`}>
                                {s.dayStatus === 'Present' && '✓ Present'}
                                {(s.dayStatus === 'Not Marked' || s.dayStatus === 'Not Came') && '⏳ Not Came'}
                                {s.dayStatus === 'Absent' && '✕ Absent'}
                                {s.dayStatus === 'Late' && '⏰ Late'}
                                {(s.dayStatus === 'On Duty' || s.dayStatus === 'OD') && '🛡️ OD'}
                                {s.dayStatus.includes('Holiday') && s.dayStatus}
                              </span>
                            </td>

                            <td className="py-3.5 px-5 text-right" onClick={(e) => e.stopPropagation()}>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setViewingStudentProfile(s);
                                }}
                                title="View Attendance Profile"
                                className="p-1.5 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all text-slate-400"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-slate-400">
                            <div className="max-w-xs mx-auto space-y-1.5">
                              <UserX className="w-7 h-7 mx-auto text-slate-300" />
                              <p className="text-xs font-bold text-slate-700">No students matched this date filter</p>
                              <p className="text-[11px] text-slate-400">Try changing status filter or search query</p>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 2: CLASS ROLL CALL (SESSION RECORDING)                                */}
          {/* ========================================================================= */}
          {activeTab === 'roll-call' && (
            <div className="space-y-5">
              {/* Class Session Selector Card */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Department</label>
                    <select
                      value={rollDept}
                      onChange={(e) => setRollDept(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                    >
                      <option value="All Departments">All Departments</option>
                      {availableDepartments.length === 0 ? (
                        <option value="">No departments added yet</option>
                      ) : (
                        availableDepartments.map(d => (
                          <option key={d} value={d}>{d}</option>
                        ))
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Year of Study</label>
                    <select
                      value={rollYear}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRollYear(val);
                        if (rollSem !== 'ALL') {
                          const num = normalizeSemester(rollSem);
                          if (val === '1' && (num < 1 || num > 2)) setRollSem('ALL');
                          else if (val === '2' && (num < 3 || num > 4)) setRollSem('ALL');
                          else if (val === '3' && (num < 5 || num > 6)) setRollSem('ALL');
                        }
                      }}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                    >
                      <option value="ALL">All Years</option>
                      <option value="1">1st Year</option>
                      <option value="2">2nd Year</option>
                      <option value="3">3rd Year</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Semester</label>
                    <select
                      value={rollSem}
                      onChange={(e) => setRollSem(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                    >
                      <option value="ALL">All Semesters</option>
                      {(() => {
                        const sems = rollYear === '1' ? ['Sem 1', 'Sem 2'] :
                          rollYear === '2' ? ['Sem 3', 'Sem 4'] :
                            rollYear === '3' ? ['Sem 5', 'Sem 6'] :
                              rollYear === '4' ? ['Sem 7', 'Sem 8'] :
                                ['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Sem 5', 'Sem 6'];
                        return sems.map(s => <option key={s} value={s}>{s}</option>);
                      })()}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Subject</label>
                    <select
                      value={rollSubjectFilter}
                      onChange={(e) => setRollSubjectFilter(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                    >
                      <option value="ALL">All Subjects (General)</option>
                      {rollSubjectOptions.map(sub => (
                        <option key={sub.code} value={sub.code}>
                          {sub.code} — {sub.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Period Hour</label>
                    <select
                      value={rollPeriod}
                      onChange={(e) => setRollPeriod(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                    >
                      <option value="9:30 AM">Period 1 (09:30 AM - 10:30 AM)</option>
                      <option value="10:30 AM">Period 2 (10:30 AM - 11:20 AM)</option>
                      <option value="11:20 AM">Break (11:20 AM - 11:30 AM)</option>
                      <option value="11:30 AM">Period 3 (11:30 AM - 12:20 PM)</option>
                      <option value="12:20 PM">Period 4 (12:20 PM - 01:00 PM)</option>
                      <option value="1:00 PM">Lunch (01:00 PM - 01:30 PM)</option>
                      <option value="1:30 PM">Period 5 (01:30 PM - 02:15 PM)</option>
                      <option value="2:15 PM">Period 6 (02:15 PM - 03:00 PM)</option>
                    </select>
                  </div>
                </div>


              </div>

              {/* Tally Bar & Bulk Actions */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-xs flex-wrap">
                  <span className="font-extrabold text-slate-900">Total: {rollTally.total}</span>
                  <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-md">Present: {rollTally.present}</span>
                  <span className="text-rose-700 font-bold bg-rose-50 px-2 py-0.5 rounded-md">Absent: {rollTally.absent}</span>
                  <span className="text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded-md">Late: {rollTally.late}</span>
                  <span className="text-violet-700 font-bold bg-violet-50 px-2 py-0.5 rounded-md">OD: {rollTally.od}</span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => handleMarkAll('Present')}
                    className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs rounded-lg transition-all border border-emerald-200"
                  >
                    ✓ All Present
                  </button>
                  <button
                    onClick={() => handleMarkAll('Absent')}
                    className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-lg transition-all border border-rose-200"
                  >
                    ✕ All Absent
                  </button>
                  <button
                    onClick={() => handleMarkAll('Late')}
                    className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 font-bold text-xs rounded-lg transition-all border border-amber-200"
                  >
                    ⏰ All Late
                  </button>
                  <button
                    onClick={() => handleMarkAll('On Duty')}
                    className="px-2.5 py-1 bg-violet-50 hover:bg-violet-100 text-violet-700 font-bold text-xs rounded-lg transition-all border border-violet-200"
                  >
                    🛡️ All OD
                  </button>
                </div>
              </div>

              {/* Student Roll Call Table */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[650px]">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        <th className="py-3 px-4">S.NO</th>
                        <th className="py-3 px-5">ROLL & STUDENT NAME</th>
                        <th className="py-3 px-4">OVERALL %</th>
                        <th className="py-3 px-5 text-center">SESSION STATUS (TOGGLE)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {rollCallStudents.map((s, idx) => (
                        <tr key={s._id || s.id || s.rollNo || idx} className="hover:bg-slate-50/50">
                          <td className="py-3 px-4 font-semibold text-slate-500">{idx + 1}</td>
                          <td className="py-3 px-5">
                            <span className="font-bold text-slate-900 mr-2">{s.name}</span>
                            <span className="font-mono text-[11px] text-blue-600">{s.rollNo}</span>
                          </td>
                          <td className="py-3 px-4 font-black text-xs">
                            <span className={s.attendancePercent >= 85 ? 'text-emerald-600' : 'text-rose-600'}>
                              {s.attendancePercent}%
                            </span>
                          </td>
                          <td className="py-3 px-5 text-center">
                            <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl gap-1 border border-slate-200/80">
                              <button
                                onClick={() => handleToggleRollStatus(getStudentOverrideKey(s), 'Present')}
                                className={`px-2.5 py-0.5 rounded-lg text-xs font-bold transition-all ${normalizeAttendanceStatus(s.status) === 'Present' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600'
                                  }`}
                              >
                                Present
                              </button>
                              <button
                                onClick={() => handleToggleRollStatus(getStudentOverrideKey(s), 'Absent')}
                                className={`px-2.5 py-0.5 rounded-lg text-xs font-bold transition-all ${normalizeAttendanceStatus(s.status) === 'Absent' ? 'bg-rose-600 text-white shadow-xs' : 'text-slate-600'
                                  }`}
                              >
                                Absent
                              </button>
                              <button
                                onClick={() => handleToggleRollStatus(getStudentOverrideKey(s), 'Late')}
                                className={`px-2.5 py-0.5 rounded-lg text-xs font-bold transition-all ${normalizeAttendanceStatus(s.status) === 'Late' ? 'bg-amber-500 text-white shadow-xs' : 'text-slate-600'
                                  }`}
                              >
                                Late
                              </button>
                              <button
                                onClick={() => handleToggleRollStatus(getStudentOverrideKey(s), 'On Duty')}
                                className={`px-2.5 py-0.5 rounded-lg text-xs font-bold transition-all ${normalizeAttendanceStatus(s.status) === 'On Duty' ? 'bg-violet-600 text-white shadow-xs' : 'text-slate-600'
                                  }`}
                              >
                                OD
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex justify-end border-t border-slate-100 p-4">
                  <button
                    onClick={handleSubmitRollCall}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl shadow-xs transition-all flex items-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    <span>Save Roll Call</span>
                  </button>
                </div>
              </div>

            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 3: SHORTAGE MONITOR (<75% CONDONATION RISK)                           */}
          {/* ========================================================================= */}
          {activeTab === 'student-register' && (
            <div className="space-y-4">
              <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center font-bold shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-sm text-rose-900">Attendance Shortage Monitor (&lt;75%)</h4>
                    <p className="text-xs text-rose-700 mt-0.5">Students below 75% attendance require condonation or parent intimation</p>
                  </div>
                </div>
                <span className="text-xs font-black text-rose-700 bg-white px-3 py-1.5 rounded-xl border border-rose-200 shadow-xs">
                  {filteredRegisterStudents.length} Critical Students
                </span>
              </div>

              {/* Filter Bar for Shortage Monitor */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="relative flex-1 w-full">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search shortage list by name, roll no, or department..."
                    className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none transition-all"
                  />
                  {searchQuery && (
                    <button onClick={() => setSearchQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <select
                    value={filterDept}
                    onChange={(e) => setFilterDept(e.target.value)}
                    className="w-full sm:w-44 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    <option value="All Departments">All Departments</option>
                    {availableDepartments.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>

                  <select
                    value={filterYear}
                    onChange={(e) => {
                      const yr = e.target.value;
                      setFilterYear(yr);
                      if (filterSem !== 'ALL') {
                        const num = normalizeSemester(filterSem);
                        if (yr === '1st Year' && (num < 1 || num > 2)) setFilterSem('ALL');
                        else if (yr === '2nd Year' && (num < 3 || num > 4)) setFilterSem('ALL');
                        else if (yr === '3rd Year' && (num < 5 || num > 6)) setFilterSem('ALL');
                      }
                    }}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">All Years</option>
                    <option value="1st Year">1st Year</option>
                    <option value="2nd Year">2nd Year</option>
                    <option value="3rd Year">3rd Year</option>
                  </select>

                  <select
                    value={filterSem}
                    onChange={(e) => setFilterSem(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">All Semesters</option>
                    {(() => {
                      const sems = filterYear === '1st Year' ? ['1st Sem', '2nd Sem'] :
                        filterYear === '2nd Year' ? ['3rd Sem', '4th Sem'] :
                          filterYear === '3rd Year' ? ['5th Sem', '6th Sem'] :
                            ['1st Sem', '2nd Sem', '3rd Sem', '4th Sem', '5th Sem', '6th Sem'];
                      return sems.map(s => <option key={s} value={s}>{s}</option>);
                    })()}
                  </select>

                  <select
                    value={filterSubject}
                    onChange={(e) => setFilterSubject(e.target.value)}
                    className="w-full sm:w-48 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">All Subjects</option>
                    {filteredSubjectOptions.map(sub => (
                      <option key={sub.code} value={sub.code}>
                        {sub.code} — {sub.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                <table className="w-full text-left border-collapse min-w-[700px]">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      <th className="py-3.5 px-5">STUDENT</th>
                      <th className="py-3.5 px-4">DEPT & YEAR</th>
                      <th className="py-3.5 px-4">ATTENDANCE %</th>
                      <th className="py-3.5 px-4">PARENT CONTACT</th>
                      <th className="py-3.5 px-5 text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {filteredRegisterStudents.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400 font-semibold">
                          No students with attendance shortage (&lt;75%) found.
                        </td>
                      </tr>
                    ) : (
                      filteredRegisterStudents.map((s, idx) => (
                        <tr key={s._id || s.id || s.rollNo || idx} className="hover:bg-slate-50/50">
                          <td className="py-3.5 px-5">
                            <p className="font-bold text-slate-900">{s.name}</p>
                            <span className="font-mono text-[11px] text-blue-600">{s.rollNo}</span>
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-slate-700 text-xs">
                            {s.department} (Yr {s.year})
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="font-black text-xs text-rose-600 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                              {s.displayPercent ?? s.attendancePercent}%
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600">
                            {s.parentName} ({s.parentPhone})
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <button
                              onClick={() => setWarningModalStudent(s)}
                              className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-lg transition-all inline-flex items-center gap-1 border border-rose-200 cursor-pointer"
                              title="View Shortage Details (View Mode Alone)"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Notify Parent</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 4: STAFF ATTENDANCE (FACULTY, OFFICE STAFF, ACCOUNTANT)               */}
          {/* ========================================================================= */}
          {activeTab === 'staff-attendance' && (
            <div className="space-y-4">
              {/* Summary Stats Cards (Admins only) */}
              {!isFinanceOrOffice && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs">
                    <p className="text-[10px] uppercase font-bold text-slate-400">Total Staff</p>
                    <p className="text-xl font-extrabold text-slate-900 mt-0.5">{staffAttendance.length}</p>
                    <p className="text-[11px] text-slate-500 font-medium mt-0.5">Faculty + Office + Accounts</p>
                  </div>
                  <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs">
                    <p className="text-[10px] uppercase font-bold text-blue-600">Teaching Faculty</p>
                    <p className="text-xl font-extrabold text-blue-700 mt-0.5">{staffFacultyCount}</p>
                    <p className="text-[11px] text-slate-500 font-medium mt-0.5">Academic Departments</p>
                  </div>
                  <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs">
                    <p className="text-[10px] uppercase font-bold text-amber-600">Office Staff</p>
                    <p className="text-xl font-extrabold text-amber-700 mt-0.5">{staffOfficeCount}</p>
                    <p className="text-[11px] text-slate-500 font-medium mt-0.5">Administrative Office</p>
                  </div>
                  <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs">
                    <p className="text-[10px] uppercase font-bold text-emerald-600">Accountant / Finance</p>
                    <p className="text-xl font-extrabold text-emerald-700 mt-0.5">{staffAccountantCount}</p>
                    <p className="text-[11px] text-slate-500 font-medium mt-0.5">Accounts & Cash Office</p>
                  </div>
                </div>
              )}

              {/* Filters & Search Toolbar */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-xs flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setStaffCategoryFilter('ALL')}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${staffCategoryFilter === 'ALL'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                      }`}
                  >
                    All Staff ({staffAttendance.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffCategoryFilter('Faculty')}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${staffCategoryFilter === 'Faculty'
                      ? 'bg-white text-blue-600 shadow-xs'
                      : 'text-slate-600 hover:text-blue-600'
                      }`}
                  >
                    👨‍🏫 Faculty ({staffFacultyCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffCategoryFilter('Office Staff')}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${staffCategoryFilter === 'Office Staff'
                      ? 'bg-white text-amber-700 shadow-xs'
                      : 'text-slate-600 hover:text-amber-700'
                      }`}
                  >
                    📋 Office Staff ({staffOfficeCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffCategoryFilter('Accountant')}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${staffCategoryFilter === 'Accountant'
                      ? 'bg-white text-emerald-700 shadow-xs'
                      : 'text-slate-600 hover:text-emerald-700'
                      }`}
                  >
                    💰 Accountant ({staffAccountantCount})
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">From</label>
                    <input
                      type="date"
                      value={staffAttendanceFromDate}
                      onChange={(e) => setStaffAttendanceFromDate(e.target.value)}
                      className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                    />
                    <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">To</label>
                    <input
                      type="date"
                      value={staffAttendanceToDate}
                      min={staffAttendanceFromDate || undefined}
                      onChange={(e) => setStaffAttendanceToDate(e.target.value)}
                      className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                    />
                    {(staffAttendanceFromDate || staffAttendanceToDate) && (
                      <button
                        type="button"
                        onClick={() => {
                          setStaffAttendanceFromDate('');
                          setStaffAttendanceToDate('');
                        }}
                        className="text-[10px] font-bold text-slate-500 hover:text-slate-700 px-1.5"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <div className="relative w-full sm:w-72">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={staffSearchQuery}
                      onChange={(e) => setStaffSearchQuery(e.target.value)}
                      placeholder="Search name, ID, or department..."
                      className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-blue-500 transition-all"
                    />
                    {staffSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setStaffSearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Attendance Table */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                <table className="w-full text-left border-collapse min-w-[750px]">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      <th className="py-3.5 px-5">STAFF MEMBER</th>
                      <th className="py-3.5 px-4">ROLE / CATEGORY</th>
                      <th className="py-3.5 px-4">DEPARTMENT</th>
                      <th className="py-3.5 px-4">VERIFICATION MODE</th>
                      <th className="py-3.5 px-4">WORK HOURS</th>
                      <th className="py-3.5 px-5 text-right">STATUS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredStaffAttendance.length === 0 ? (
                      <tr>
                        <td colSpan="6" className="py-8 text-center text-slate-400">
                          No staff attendance records matching the current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredStaffAttendance.map((st, idx) => (
                        <tr key={st._id || st.id || st.empId || idx} className="hover:bg-slate-50/50">
                          <td className="py-3.5 px-5">
                            <p className="font-bold text-slate-900">{st.name}</p>
                            <span className="text-[11px] text-slate-400 font-mono">{st.empId} • {st.designation}</span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-bold ${st.category === 'Office Staff'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : st.category === 'Accountant'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-blue-50 text-blue-700 border border-blue-200'
                              }`}>
                              {st.category === 'Office Staff' ? '📋 Office Staff' : st.category === 'Accountant' ? '💰 Accountant' : '👨‍🏫 Teaching Faculty'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-slate-700 text-xs">{st.department}</td>
                          <td className="py-3.5 px-4 font-semibold text-slate-700 text-xs">
                            {st.mode || 'Biometric Face ID'}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-blue-600">{st.workHours}</td>
                          <td className="py-3.5 px-5 text-right">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold ${st.status === 'Present'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : st.status === 'Late'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : st.status === 'Not Punched In' ? 'bg-slate-100 text-slate-500 border border-slate-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}>
                              {st.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 5: LEAVES & OD                                                        */}
          {/* ========================================================================= */}
          {activeTab === 'leaves' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {leaveRequests.map(req => (
                  <div key={req.id} className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-0.5 bg-blue-50 text-blue-700 font-bold text-xs rounded-lg border border-blue-100">
                        {req.type}
                      </span>
                      <span className={`px-2 py-0.5 rounded-lg text-xs font-bold ${req.status === 'Approved' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}>
                        {req.status}
                      </span>
                    </div>

                    <div>
                      <h4 className="font-extrabold text-sm text-slate-900">{req.applicantName}</h4>
                      <p className="text-xs text-slate-500">{req.role} • {req.department}</p>
                      <p className="text-xs text-slate-700 mt-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        <strong>Reason:</strong> {req.reason}
                      </p>
                    </div>

                    {req.status === 'Pending' && (
                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                        <button
                          onClick={() => handleUpdateLeaveStatus(req.id, 'Approved')}
                          className="flex-1 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          onClick={() => handleUpdateLeaveStatus(req.id, 'Rejected')}
                          className="flex-1 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-xl border border-rose-200 transition-all flex items-center justify-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

        </main>
      </div>

      {/* ========================================================================= */}
      {/* MODAL: VIEW STUDENT ATTENDANCE PROFILE                                    */}
      {/* ========================================================================= */}
      {viewingStudentProfile && (
        <ModalPortal isOpen={Boolean(viewingStudentProfile)} onClose={() => setViewingStudentProfile(null)}>
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-2xl w-full border border-slate-200 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto my-auto" onClick={(e) => e.stopPropagation()}>

            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center font-bold">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 leading-tight">
                    {viewingStudentProfile.name}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Roll: <strong className="text-slate-800">{viewingStudentProfile.rollNo}</strong> • {viewingStudentProfile.department}
                  </p>
                </div>
              </div>
              <button onClick={() => setViewingStudentProfile(null)} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-all">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-900 text-white p-4 rounded-2xl flex items-center justify-between shadow-xs">
              <div>
                <span className="text-[10px] text-slate-300 font-bold uppercase tracking-wider block">Semester Overall Attendance</span>
                <p className="text-2xl font-black text-emerald-400">{viewingStudentProfile.attendancePercent}%</p>
                <p className="text-xs text-slate-300 mt-0.5">{viewingStudentProfile.attendedClasses} / {viewingStudentProfile.totalClasses} Lectures Attended</p>
              </div>

              <span className={`px-3 py-1.5 text-xs font-bold rounded-xl ${viewingStudentProfile.attendancePercent < 75 ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                }`}>
                {viewingStudentProfile.attendancePercent < 75 ? '⚠️ Shortage Risk' : '✓ Eligible for Exams'}
              </span>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Subject-wise Attendance Breakdown</h4>
              <div className="space-y-2">
                {viewingStudentProfile.subjectWise?.map((sub, idx) => (
                  <div key={idx} className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs flex items-center justify-between">
                    <div>
                      <span className="font-bold text-purple-600 mr-2">{sub.code}:</span>
                      <span className="font-bold text-slate-900">{sub.name}</span>
                    </div>
                    <span className={`font-black text-xs ${sub.percent >= 85 ? 'text-emerald-600' : sub.percent >= 75 ? 'text-amber-600' : 'text-rose-600'
                      }`}>
                      {sub.percent}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs space-y-0.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Guardian / Parent Contact</span>
              <p className="font-bold text-slate-800">{viewingStudentProfile.parentName} • 📞 {viewingStudentProfile.parentPhone}</p>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                onClick={() => setViewingStudentProfile(null)}
                className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-all"
              >
                Close Profile
              </button>
            </div>

          </div>
        </ModalPortal>
      )}

      {/* ========================================================================= */}
      {/* MODAL: VIEW SHORTAGE NOTICE DETAILS                                       */}
      {/* ========================================================================= */}
      {warningModalStudent && (
        <ModalPortal isOpen={Boolean(warningModalStudent)} onClose={() => setWarningModalStudent(null)}>
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full border border-slate-200 shadow-2xl space-y-5 my-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center font-bold">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 leading-tight">
                    Shortage Notice Details
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Parent contact & official shortage record (View Mode)
                  </p>
                </div>
              </div>
              <button onClick={() => setWarningModalStudent(null)} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-all">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 text-xs space-y-3 text-slate-800">
              <div className="grid grid-cols-2 gap-3 pb-2 border-b border-slate-200/60">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Student</span>
                  <p className="font-extrabold text-slate-900 text-sm">{warningModalStudent.name}</p>
                  <p className="text-[11px] font-mono font-semibold text-blue-600">{warningModalStudent.rollNo || warningModalStudent.regNo}</p>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Department & Year</span>
                  <p className="font-bold text-slate-800">{warningModalStudent.department}</p>
                  <p className="text-[11px] text-slate-500">Year {warningModalStudent.year} (Sem {warningModalStudent.sem || warningModalStudent.semester || '—'})</p>
                </div>
              </div>

              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-rose-900">Current Attendance</span>
                  <span className="text-base font-black text-rose-600">{warningModalStudent.attendancePercent}%</span>
                </div>
                <p className="text-[11px] text-rose-700 mt-1">
                  ⚠️ Attendance is below mandatory 75% requirement (Condonation Risk).
                </p>
              </div>

              <div className="pt-1">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Parent / Guardian Contact</span>
                <p className="font-extrabold text-slate-900">{warningModalStudent.parentName || 'Parent / Guardian'}</p>
                <div className="mt-1 space-y-1 text-slate-600 text-xs font-medium">
                  <p>📞 Phone: <span className="font-bold text-slate-800">{warningModalStudent.parentPhone || 'Not Provided'}</span></p>
                  {warningModalStudent.parentEmail && (
                    <p>✉️ Email: <span className="font-bold text-slate-800">{warningModalStudent.parentEmail}</span></p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setWarningModalStudent(null)}
                className="px-6 py-2.5 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs transition-all shadow-xs"
              >
                Close
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

    </div>
  );
}
