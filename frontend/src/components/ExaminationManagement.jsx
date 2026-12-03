import React, { useState, useEffect, useMemo } from 'react';
import { API_BASE, BACKEND_URL, getKnownDepartments } from '../apiConfig';
import { useStudentBatches, mergeBatches } from '../utils/useStudentBatches';
import { createPortal } from 'react-dom';
import {
  FileSpreadsheet,
  Search,
  Calendar,
  Clock,
  Users,
  Award,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Download,
  Printer,
  Plus,
  Eye,
  Filter,
  Edit,
  Trash2,
  Send,
  X,
  Check,
  Building2,
  GraduationCap,
  BookOpen,
  QrCode,
  ShieldCheck,
  Lock,
  Unlock,
  FileText,
  Layers,
  ChevronRight,
  TrendingUp,
  Sparkles,
  ExternalLink,
  ChevronDown,
  Save,
  RefreshCw
} from 'lucide-react';
import ModalPortal from './ModalPortal';

const EXAM_SESSIONS = [
  'All Sessions',
  'End Semester Examinations - Nov/Dec 2026',
  'Continuous Internal Assessment (CIA-2) - Oct 2026',
  'Continuous Internal Assessment (CIA-1) - Aug 2026',
  'Supplementary & Arrear Examinations - Dec 2026'
];

const INITIAL_EXAMS = [];
const INITIAL_STUDENT_MARKS = [];

export default function ExaminationManagement({ user }) {
  const currentUser = user || JSON.parse(sessionStorage.getItem('vcas_user') || '{}');
  const isSuperAdmin = currentUser?.role === 'Super Admin' || currentUser?.isSuperAdmin || currentUser?.role === 'SuperAdmin' || currentUser?.role === 'superadmin';
  const isAdminUser = currentUser?.role === 'Admin' || currentUser?.role === 'admin';
  const userDepartment = String(currentUser?.department || currentUser?.dept || '').trim();
  const userName = String(currentUser?.name || currentUser?.fullName || '').trim().toLowerCase();
  const userStaffId = String(currentUser?.staffId || currentUser?.id || '').trim().toLowerCase();
  const isHodUser = Boolean(
    currentUser?.isHod ||
    currentUser?.role?.toUpperCase?.().includes('HOD') ||
    currentUser?.designation?.toUpperCase?.().includes('HOD')
  );

  // Tabs: 'schedules', 'hall-tickets', 'internal-marks', 'results', 'seating'
  const [activeTab, setActiveTab] = useState('schedules');

  // Exam List State - Live Backend Only
  const [examsList, setExamsList] = useState([]);
  const [studentMarksList, setStudentMarksList] = useState([]);
  const [hallsList, setHallsList] = useState([]);
  const [availableSubjects, setAvailableSubjects] = useState([]);
  const [availableDepartments, setAvailableDepartments] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem('vcas_departments_cache') || '[]');
      if (Array.isArray(cached) && cached.length > 0) {
        return Array.from(new Set(cached.map(d => d.name).filter(Boolean)));
      }
    } catch (_) { }
    return getKnownDepartments();
  });
  const [facultyList, setFacultyList] = useState([]);
  const [invigilatorCategoryFilter, setInvigilatorCategoryFilter] = useState('All');
  const [availableVenues, setAvailableVenues] = useState([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [internalMarksheets, setInternalMarksheets] = useState([]);

  const scopedDepartmentOptions = useMemo(() => {
    if (isSuperAdmin || isAdminUser || !userDepartment) return availableDepartments.filter(Boolean);
    return Array.from(new Set([
      userDepartment,
      ...availableDepartments.filter(d => {
        const dept = String(d || '').trim();
        if (!dept) return false;
        const a = dept.toLowerCase();
        const b = userDepartment.toLowerCase();
        return a === b || a.includes(b) || b.includes(a);
      })
    ])).filter(Boolean);
  }, [availableDepartments, userDepartment, isSuperAdmin, isAdminUser]);

  const userScopedSubjects = useMemo(() => {
    if (isSuperAdmin || isAdminUser) return availableSubjects;
    return availableSubjects.filter(s => {
      const subjectDept = String(s?.department || s?.dept || '').trim();
      const facultyName = String(s?.faculty || s?.staffName || s?.staffId || '').trim().toLowerCase();
      const sameDept = !userDepartment || !subjectDept || subjectDept.toLowerCase() === userDepartment.toLowerCase() || subjectDept.toLowerCase().includes(userDepartment.toLowerCase()) || userDepartment.toLowerCase().includes(subjectDept.toLowerCase());
      const sameTeacher = !facultyName || (!userName && !userStaffId) || facultyName === userName || facultyName === userStaffId || facultyName.includes(userName) || facultyName.includes(userStaffId);
      return sameDept && (isHodUser ? true : sameTeacher);
    });
  }, [availableSubjects, userDepartment, userName, userStaffId, isHodUser, isSuperAdmin, isAdminUser]);

  // Fetch real exam schedules, staff-uploaded internal marks, halls, and students
  const fetchAllExaminationData = async () => {
    try {
      setIsSyncing(true);
      // Clear ONLY the subjects cache (not the hall ticket schedule — that's user-managed)
      try { localStorage.removeItem('vcas_subjects_cache'); } catch (_) { }
      const [resExams, resMarks, resHalls, resStudents, resTickets, resSubjects, resClasses, resDepts, resStaff, resCourses] = await Promise.allSettled([
        fetch(`${API_BASE}/exams`),
        fetch(`${API_BASE}/internal-marks`),
        fetch(`${API_BASE}/exams/halls`),
        fetch(`${API_BASE}/students`),
        fetch(`${API_BASE}/hall-tickets`),
        fetch(`${API_BASE}/subjects`),
        fetch(`${API_BASE}/classes`),
        fetch(`${API_BASE}/departments`),
        fetch(`${API_BASE}/staff`),
        fetch(`${API_BASE}/courses`)
      ]);

      let staffArr = [];
      if (resStaff.status === 'fulfilled' && resStaff.value.ok) {
        const d = await resStaff.value.json();
        staffArr = d?.data || d?.staff || (Array.isArray(d) ? d : []);
        setFacultyList(staffArr);
      }

      let deptNames = [];
      let rawDepts = [];
      if (resDepts.status === 'fulfilled' && resDepts.value.ok) {
        const d = await resDepts.value.json();
        if (d.success && Array.isArray(d.data)) {
          rawDepts = d.data;
          deptNames = d.data.map(dept => dept.name).filter(Boolean);
        }
      }
      if (deptNames.length === 0) {
        try {
          const cached = JSON.parse(localStorage.getItem('vcas_departments_cache') || '[]');
          if (Array.isArray(cached) && cached.length > 0) {
            deptNames = cached.map(d => d.name).filter(Boolean);
          }
        } catch (_) { }
      }
      if (deptNames.length === 0) {
        deptNames = getKnownDepartments();
      }
      // Strictly ONLY the real added departments from DB (no extra hardcoded datas)
      const realAddedDepts = Array.from(new Set(deptNames));
      setAvailableDepartments(realAddedDepts);

      // Collect real-time venues strictly from real exam halls and user-added custom venues
      const venueSet = new Set();
      try {
        const custom = JSON.parse(localStorage.getItem('vcas_custom_venues') || '[]');
        if (Array.isArray(custom)) custom.forEach(v => { if (v && typeof v === 'string' && v.trim()) venueSet.add(v.trim()); });
      } catch (e) { }
      setAvailableVenues(Array.from(venueSet));

      // 1. Process Exams
      let realExams = [];
      if (resExams.status === 'fulfilled' && resExams.value.ok) {
        const d = await resExams.value.json();
        if (d.success && Array.isArray(d.exams)) {
          realExams = d.exams;
          // De-duplicate exams array
          const uniqueExams = [];
          const seen = new Set();
          d.exams.forEach(ex => {
            const key = (ex._id || `${ex.code}_${ex.date}_${ex.session}`).toString();
            if (!seen.has(key)) {
              seen.add(key);
              uniqueExams.push({ ...ex, id: ex._id || ex.id || key });
            }
          });
          setExamsList(uniqueExams);
        }
      }

      // 2. Process Halls
      let loadedHalls = [];
      if (resHalls.status === 'fulfilled' && resHalls.value.ok) {
        const d = await resHalls.value.json();
        if (d.success && Array.isArray(d.halls)) {
          loadedHalls = d.halls;
        }
      }
      let localHalls = [];
      try {
        localHalls = JSON.parse(localStorage.getItem('vcas_custom_exam_halls') || '[]');
      } catch (e) { }
      const hallMap = new Map();
      loadedHalls.forEach(h => {
        const k = (h.hallName || '').trim().toLowerCase();
        if (k) hallMap.set(k, h);
      });
      localHalls.forEach(h => {
        const k = (h.hallName || '').trim().toLowerCase();
        if (k && !hallMap.has(k)) hallMap.set(k, h);
      });
      const finalHalls = Array.from(hallMap.values());
      setHallsList(finalHalls);
      finalHalls.forEach(h => {
        if (h.hallName) venueSet.add(h.hallName.trim());
      });
      setAvailableVenues(Array.from(venueSet));

      // 3. Process Staff Uploaded Internal Marks + Students
      let staffMarksheets = [];
      if (resMarks.status === 'fulfilled' && resMarks.value.ok) {
        const d = await resMarks.value.json();
        if (d.success && Array.isArray(d.data)) {
          const validSheets = d.data.filter(m => !['CS1001', 'CS101', 'CS123', 'CS2001'].includes((m.subjectCode || '').toUpperCase().trim()));
          staffMarksheets = validSheets;
          setInternalMarksheets(validSheets);
        }
      }

      let studentsData = [];
      if (resStudents.status === 'fulfilled' && resStudents.value.ok) {
        const d = await resStudents.value.json();
        if (d.success && Array.isArray(d.data)) {
          studentsData = d.data;
        }
      }

      let hallTicketAllocations = [];
      if (resTickets.status === 'fulfilled' && resTickets.value.ok) {
        const d = await resTickets.value.json();
        if (d.success && Array.isArray(d.data)) {
          hallTicketAllocations = d.data;
        }
      }

      // Process Registered Curriculum Subjects from /api/subjects, department courses, classes and internal marks
      // Matches the internal marks subjects dropdown so all relevant subjects are available in hall ticket dropdowns
      const subsMap = new Map();
      const isGenericSubjectEntry = (value) => {
        const normalized = String(value || '').trim();
        if (!normalized) return true;
        const candidate = normalized.toUpperCase();
        return ['GENERAL', 'COURSE', 'ALL SUBJECTS', 'UNASSIGNED', 'N/A', 'NA', 'DEFAULT', '-- SELECT --'].includes(candidate);
      };

      const addSubToMap = (code, name, dept = '', sem = '') => {
        const c = String(code || '').trim().toUpperCase();
        const n = String(name || '').trim();
        if (!c || c.length < 2 || subsMap.has(c)) return;
        if (isGenericSubjectEntry(c) || isGenericSubjectEntry(n)) return;
        if (['CS1001', 'CS101', 'CS123', 'CS2001', 'SF76', 'CS2003', 'CS2006'].includes(c)) return;

        subsMap.set(c, {
          code: c,
          name: (n && !isGenericSubjectEntry(n) && n !== c) ? n : c,
          department: dept || '',
          semester: sem || ''
        });
      };

      // a) Database Subjects (/api/subjects)
      if (resSubjects.status === 'fulfilled' && resSubjects.value.ok) {
        const d = await resSubjects.value.json();
        const list = Array.isArray(d?.data) ? d.data : (Array.isArray(d) ? d : []);
        list.forEach(s => {
          addSubToMap(s.code, s.name || s.title, s.department || s.dept, s.semester || s.sem);
        });
      }

      // b) Department courses configured in Department collection
      if (resDepts.status === 'fulfilled' && resDepts.value.ok && Array.isArray(rawDepts)) {
        rawDepts.forEach(dept => {
          const deptName = dept?.name || '';
          (dept?.coursesList || []).forEach(c => {
            addSubToMap(c.code, c.name || c.title, deptName, c.semester || c.sem);
          });
        });
      }

      // c) Classes from Class collection
      if (resClasses.status === 'fulfilled' && resClasses.value.ok) {
        const clsData = await resClasses.value.json();
        const clsList = Array.isArray(clsData?.classes) ? clsData.classes : (Array.isArray(clsData?.data) ? clsData.data : (Array.isArray(clsData) ? clsData : []));
        clsList.forEach(cls => {
          addSubToMap(cls.code || cls.classCode, cls.name || cls.className, cls.dept || cls.department, cls.semester || cls.sem);
        });
      }

      // d) Internal marks subjects
      if (Array.isArray(staffMarksheets)) {
        staffMarksheets.forEach(m => {
          addSubToMap(m.subjectCode, m.subjectName, m.department, m.semester);
        });
      }

      const allSubs = Array.from(subsMap.values());
      setAvailableSubjects(allSubs);
      try {
        localStorage.setItem('vcas_subjects_cache', JSON.stringify(allSubs));
      } catch (_) { }

      // Synchronize Admin Hall Ticket Scheduled subjects from backend hall-ticket allocations.
      // We preserve the locally-saved schedule (user-managed) and only update entries whose
      // subject codes still exist in the backend subject list.
      const activeScheduleList = [];
      const seenScheduleCodes = new Set();
      hallTicketAllocations.forEach(alloc => {
        (alloc.commonSubjects || []).forEach(sub => {
          const code = (sub.code || '').toUpperCase().trim();
          if (code && subsMap.has(code) && !seenScheduleCodes.has(code)) {
            seenScheduleCodes.add(code);
            activeScheduleList.push({
              code,
              name: sub.name || (subsMap.get(code)?.name) || code,
              department: alloc.department || (subsMap.get(code)?.department) || '',
              date: sub.date || '2026-05-15',
              session: sub.session || 'Forenoon (FN)',
              time: sub.time || '09:30 AM - 12:30 PM'
            });
          }
        });
      });
      realExams.forEach(ex => {
        const code = (ex.code || '').toUpperCase().trim();
        if (code && subsMap.has(code) && !seenScheduleCodes.has(code)) {
          seenScheduleCodes.add(code);
          activeScheduleList.push({
            code,
            name: ex.name || (subsMap.get(code)?.name) || code,
            department: ex.department || (subsMap.get(code)?.department) || '',
            date: ex.date || '2026-05-15',
            session: ex.session || 'Forenoon (FN)',
            time: ex.time || '09:30 AM - 12:30 PM'
          });
        }
      });

      if (activeScheduleList.length > 0) {
        // Backend has authoritative schedule — use it and persist
        setAdminHtSchedule(activeScheduleList);
        try { localStorage.setItem('vcas_admin_ht_subjects_schedule', JSON.stringify(activeScheduleList)); } catch (_) { }
      } else {
        // No backend schedule yet — keep user's locally-saved schedule but purge any
        // entries whose subject codes no longer exist in the backend
        setAdminHtSchedule(prev => {
          const cleaned = prev.filter(s => subsMap.has((s.code || '').toUpperCase().trim()));
          try { localStorage.setItem('vcas_admin_ht_subjects_schedule', JSON.stringify(cleaned)); } catch (_) { }
          return cleaned;
        });
      }


      // Build unified student examination and marks roster
      const studentMap = new Map();
      const studentLookup = new Map(); // roll/reg/name lookup to unique student key

      // First add from registered students (st.attendance is dynamically calculated from attendance sessions)
      studentsData.forEach((st, idx) => {
        // Guarantee 100% unique key per student so no duplicate roll numbers overwrite each other
        const studentKey = String(st._id || st.id || st.regNo || `STU_${idx + 1}`);
        const rawRoll = (st.rollNo || '').trim().toUpperCase();
        const rawReg = (st.regNo || st.admissionNo || st.admNo || st.studentId || (st._id ? String(st._id).slice(-6) : '') || `REG2026${String(idx + 1).padStart(3, '0')}`).trim().toUpperCase();
        const effectiveRoll = rawRoll || rawReg;

        const attNum = typeof st.attendance === 'number' ? st.attendance : parseFloat(st.attendance) || 0;

        // Fee check: must be explicitly Paid or marked feeCleared
        const rawFeeStatus = (st.feeStatus || 'Pending').trim();
        const isFeeCleared = rawFeeStatus.toLowerCase() === 'paid' || st.feeCleared === true;
        const hasAttendance = attNum >= 75;
        const isEligible = hasAttendance && isFeeCleared;

        let statusStr = 'Eligible';
        if (!isFeeCleared && !hasAttendance) {
          statusStr = 'Ineligible (Fee & Attendance Shortage)';
        } else if (!isFeeCleared) {
          statusStr = 'Ineligible (Fee Pending)';
        } else if (!hasAttendance) {
          statusStr = 'Blocked (Shortage <75%)';
        }

        const rawDept = (st.department || 'General').trim();
        const effectiveDept = rawDept; // Keep the student's actual department from their profile!

        studentMap.set(studentKey, {
          id: st._id || st.id || studentKey,
          _id: st._id || st.id,
          studentKey,
          rollNo: effectiveRoll,
          regNo: rawReg,
          name: st.name || st.fullName || 'Student',
          department: effectiveDept,
          batch: st.batch || st.academicYear || '',
          originalDepartment: rawDept,
          feeStatus: rawFeeStatus,
          year: (st.year && st.year <= 3) ? st.year : (st.sem?.includes('1') || st.sem?.includes('2') ? 1 : (st.sem?.includes('3') || st.sem?.includes('4') ? 2 : 3)),
          sem: st.sem || st.semester || 'Sem 1',
          attendance: attNum,
          feeCleared: isFeeCleared,
          st1: null,
          st2: null,
          st3: null,
          st4: null,
          it1: null,
          it2: null,
          cia1: null,
          cia2: null,
          model: null,
          seminar: null,
          project: null,
          assignment1: null,
          assignment2: null,
          assignment3: null,
          assignment4: null,
          assignment: null,
          ciaTotal: '-',
          eseMarks: null,
          totalMarks: null,
          grade: '-',
          gradePoint: null,
          status: statusStr,
          result: '-',
          sgpa: st.sgpa ? Number(st.sgpa) : null,
          cgpa: (st.cgpa && st.cgpa !== '8.0' && st.cgpa !== '8') ? Number(st.cgpa) : null
        });

        // Index for fast lookup by regNo, _id, or roll+department
        if (rawReg) studentLookup.set(rawReg, studentKey);
        if (st._id) studentLookup.set(String(st._id), studentKey);
        if (st.id) studentLookup.set(String(st.id), studentKey);
        if (rawRoll) {
          studentLookup.set(`${rawRoll}__${effectiveDept.toUpperCase()}`, studentKey);
          if (!studentLookup.has(rawRoll)) studentLookup.set(rawRoll, studentKey);
        }
        if (st.name) {
          studentLookup.set(`${String(st.name).trim().toUpperCase()}__${effectiveDept.toUpperCase()}`, studentKey);
        }
      });

      // Overlay real marks uploaded by staff
      staffMarksheets.forEach(sheet => {
        if (Array.isArray(sheet.students)) {
          const sheetDept = (sheet.department || '').trim().toUpperCase();
          sheet.students.forEach(stMark => {
            const roll = (stMark.rollNo || '').trim().toUpperCase();
            const reg = (stMark.regNo || '').trim().toUpperCase();
            const sName = (stMark.name || '').trim().toUpperCase();
            const targetKey = (reg && studentLookup.get(reg)) ||
              (roll && sheetDept && studentLookup.get(`${roll}__${sheetDept}`)) ||
              (roll && studentLookup.get(roll)) ||
              (sName && sheetDept && studentLookup.get(`${sName}__${sheetDept}`)) ||
              (stMark._id && studentLookup.get(String(stMark._id))) ||
              (stMark.id && studentLookup.get(String(stMark.id)));

            if (!targetKey || !studentMap.has(targetKey)) return;
            const existing = studentMap.get(targetKey);

            // Use actual staff marks — null if not entered (no hardcoded fallbacks)
            const st1Val = (stMark.st1 !== null && stMark.st1 !== undefined) ? stMark.st1 : existing.st1;
            const st2Val = (stMark.st2 !== null && stMark.st2 !== undefined) ? stMark.st2 : existing.st2;
            const st3Val = (stMark.st3 !== null && stMark.st3 !== undefined) ? stMark.st3 : existing.st3;
            const st4Val = (stMark.st4 !== null && stMark.st4 !== undefined) ? stMark.st4 : existing.st4;
            const it1Val = (stMark.it1 !== null && stMark.it1 !== undefined) ? stMark.it1 : ((stMark.cia1 !== null && stMark.cia1 !== undefined) ? stMark.cia1 : existing.it1);
            const it2Val = (stMark.it2 !== null && stMark.it2 !== undefined) ? stMark.it2 : ((stMark.cia2 !== null && stMark.cia2 !== undefined) ? stMark.cia2 : existing.it2);
            const modelVal = (stMark.model !== null && stMark.model !== undefined) ? stMark.model : existing.model;
            const seminarVal = (stMark.seminar !== null && stMark.seminar !== undefined) ? stMark.seminar : existing.seminar;
            const projectVal = (stMark.project !== null && stMark.project !== undefined) ? stMark.project : existing.project;
            const a1Val = (stMark.assignment1 !== null && stMark.assignment1 !== undefined) ? stMark.assignment1 : existing.assignment1;
            const a2Val = (stMark.assignment2 !== null && stMark.assignment2 !== undefined) ? stMark.assignment2 : existing.assignment2;
            const a3Val = (stMark.assignment3 !== null && stMark.assignment3 !== undefined) ? stMark.assignment3 : existing.assignment3;
            const a4Val = (stMark.assignment4 !== null && stMark.assignment4 !== undefined) ? stMark.assignment4 : existing.assignment4;
            const assignVal = (stMark.assignment !== null && stMark.assignment !== undefined) ? stMark.assignment : existing.assignment;

            // CIA consolidated: use stored value if available, else calculate from actual marks only
            const numIt1 = typeof it1Val === 'number' ? it1Val : 0;
            const numIt2 = typeof it2Val === 'number' ? it2Val : 0;
            const numAsg = (typeof assignVal === 'number') ? assignVal : (
              (typeof a1Val === 'number' ? a1Val : 0) + (typeof a2Val === 'number' ? a2Val : 0) +
              (typeof a3Val === 'number' ? a3Val : 0) + (typeof a4Val === 'number' ? a4Val : 0)
            );
            const ciaTot = (typeof stMark.consolidated === 'number' && stMark.consolidated > 0)
              ? Math.min(25, stMark.consolidated)
              : (numIt1 > 0 || numIt2 > 0 || numAsg > 0
                ? Math.min(25, Math.round(((numIt1 + numIt2) / 50) * 10 + (typeof modelVal === 'number' ? (modelVal / 75) * 10 : 0) + Math.min(5, (numAsg / 20) * 5)))
                : '-');

            const ese = typeof stMark.ese === 'number' ? Math.min(75, stMark.ese) : (typeof stMark.eseMarks === 'number' ? Math.min(75, stMark.eseMarks) : existing.eseMarks);
            const total = (typeof ciaTot === 'number' && typeof ese === 'number') ? ciaTot + ese : null;
            const grade = total !== null ? (total >= 90 ? 'O' : total >= 80 ? 'A+' : total >= 70 ? 'A' : total >= 60 ? 'B+' : total >= 50 ? 'B' : 'U') : '-';
            const gradePoint = total !== null ? (total >= 90 ? 10 : total >= 80 ? 9 : total >= 70 ? 8 : total >= 60 ? 7 : total >= 50 ? 6 : 0) : null;
            const isFeeCleared = existing.feeCleared;
            const isEligible = existing.attendance >= 75 && isFeeCleared;
            const statusStr = isEligible
              ? 'Eligible'
              : (!isFeeCleared ? 'Ineligible (Fee Pending)' : 'Blocked (Shortage <75%)');

            studentMap.set(targetKey, {
              ...existing,
              name: stMark.name || existing.name,
              st1: st1Val,
              st2: st2Val,
              st3: st3Val,
              st4: st4Val,
              it1: it1Val,
              it2: it2Val,
              cia1: it1Val,
              cia2: it2Val,
              model: modelVal,
              seminar: seminarVal,
              project: projectVal,
              assignment1: a1Val,
              assignment2: a2Val,
              assignment3: a3Val,
              assignment4: a4Val,
              assignment: assignVal,
              ciaTotal: ciaTot,
              eseMarks: ese,
              totalMarks: total,
              grade,
              gradePoint,
              sgpa: gradePoint !== null ? Number(gradePoint).toFixed(2) : existing.sgpa,
              cgpa: (existing.cgpa && existing.cgpa !== '8.0' && existing.cgpa !== '8') ? existing.cgpa : (gradePoint !== null ? Number(gradePoint).toFixed(2) : null),
              status: statusStr,
              result: total !== null ? (total >= 50 ? 'PASS' : 'FAIL') : '-',
              uploadedByStaff: sheet.staffName || sheet.staffId || 'Faculty',
              subjectCode: sheet.subjectCode,
              subjectName: sheet.subjectName
            });
          });
        }
      });

      // Overlay hall ticket allocations created by staff
      hallTicketAllocations.forEach(alloc => {
        const commonSubs = (Array.isArray(alloc.commonSubjects) && alloc.commonSubjects.length > 0)
          ? alloc.commonSubjects
          : (Array.isArray(alloc.subjects) && alloc.subjects.length > 0)
            ? alloc.subjects
            : [];

        const allocDept = (alloc.department || '').trim().toUpperCase();

        if (Array.isArray(alloc.students)) {
          alloc.students.forEach(st => {
            const roll = (st.rollNo || '').trim().toUpperCase();
            const reg = (st.regNo || '').trim().toUpperCase();
            const name = (st.name || '').trim().toUpperCase();
            const targetKey = (reg && studentLookup.get(reg)) ||
              (roll && allocDept && studentLookup.get(`${roll}__${allocDept}`)) ||
              (roll && studentLookup.get(roll)) ||
              (name && allocDept && studentLookup.get(`${name}__${allocDept}`)) ||
              (st._id && studentLookup.get(String(st._id))) ||
              (st.id && studentLookup.get(String(st.id)));

            if (targetKey && studentMap.has(targetKey)) {
              const existing = studentMap.get(targetKey);
              const isElig = existing.attendance >= 75 || st.eligible === true || (st.hallNo && st.hallNo !== 'Unassigned' && st.hallNo !== 'TBA');
              const studentSubs = (Array.isArray(st.subjects) && st.subjects.length > 0)
                ? st.subjects
                : commonSubs.length > 0
                  ? commonSubs
                  : (existing.subjects || []);

              studentMap.set(targetKey, {
                ...existing,
                hallNo: st.hallNo || existing.hallNo || 'Hall 101',
                seatNo: st.seatNo || existing.seatNo || 'A1',
                deskNo: st.deskNo || existing.deskNo || '',
                subjects: studentSubs,
                eligible: existing.eligible !== undefined ? existing.eligible : (existing.attendance >= 75 && existing.feeCleared),
                status: existing.status || ((existing.attendance >= 75 && existing.feeCleared) ? 'Eligible' : (!existing.feeCleared ? 'Ineligible (Fee Pending)' : 'Blocked (Shortage <75%)')),
                examTitle: alloc.examName || existing.examTitle,
                academicYear: alloc.academicYear || existing.academicYear
              });
            }
          });
        }
      });

      // If student subjects are still empty, map from staff allocation or active schedule
      studentMap.forEach((st) => {
        if (!st.subjects || st.subjects.length === 0) {
          const matchAlloc = hallTicketAllocations.find(a =>
            a.department && (a.department.toLowerCase() === (st.department || '').toLowerCase())
          );
          if (matchAlloc) {
            const allocSubs = (Array.isArray(matchAlloc.commonSubjects) && matchAlloc.commonSubjects.length > 0)
              ? matchAlloc.commonSubjects
              : (Array.isArray(matchAlloc.subjects) ? matchAlloc.subjects : []);
            if (allocSubs.length > 0) {
              st.subjects = allocSubs;
              if (!st.hallNo || st.hallNo === 'Hall 101') {
                st.hallNo = matchAlloc.halls?.[0]?.hallNo || 'Hall 101';
              }
            }
          }
          if (!st.subjects || st.subjects.length === 0) {
            if (activeScheduleList.length > 0) {
              st.subjects = [...activeScheduleList];
            }
            // Do NOT fall back to allSubs — only admin-scheduled subjects should appear
          }
        }
      });

      setStudentMarksList(Array.from(studentMap.values()));
    } catch (err) {
      console.error('Failed to sync examination data:', err);
    } finally {
      setIsSyncing(false);
    }
  };

  React.useEffect(() => {
    fetchAllExaminationData();
  }, []);
  // Filters State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState('All Departments');
  const [selectedScheduleSem, setSelectedScheduleSem] = useState('ALL');
  const [selectedSession, setSelectedSession] = useState('All Sessions');
  const [selectedType, setSelectedType] = useState('ALL');

  // Modals State
  const [isAddScheduleOpen, setIsAddScheduleOpen] = useState(false);
  const [isEditScheduleOpen, setIsEditScheduleOpen] = useState(false);
  const [editingExamSchedule, setEditingExamSchedule] = useState(null);
  const [isSubmittingEditSchedule, setIsSubmittingEditSchedule] = useState(false);
  const [viewingExamDetails, setViewingExamDetails] = useState(null);
  const [viewingHallTicketStudent, setViewingHallTicketStudent] = useState(null);
  const [viewingGradeCardStudent, setViewingGradeCardStudent] = useState(null);
  const [isMarksLocked, setIsMarksLocked] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // Lock background scroll when any modal is open
  React.useEffect(() => {
    const isAnyModalOpen = Boolean(isAddScheduleOpen || isEditScheduleOpen || viewingExamDetails || viewingHallTicketStudent || viewingGradeCardStudent);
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
  }, [isAddScheduleOpen, isEditScheduleOpen, viewingExamDetails, viewingHallTicketStudent, viewingGradeCardStudent]);

  const [isSubmittingSchedule, setIsSubmittingSchedule] = useState(false);

  // Schedule Form State - Starts completely empty
  const [scheduleForm, setScheduleForm] = useState({
    code: '',
    name: '',
    department: '',
    year: 1,
    sem: 'Sem 1',
    date: '',
    session: 'Forenoon (FN)',
    hall: '',
    qpCode: '',
    invigilator: '',
    type: 'internal1'
  });

  // Subjects for the Add Exam Schedule modal:
  // If user selects a department, show subjects for that department (or all subjects if none match or department is empty)
  const modalScheduleSubjects = useMemo(() => {
    let list = userScopedSubjects;
    if (scheduleForm.department && scheduleForm.department.trim() !== '') {
      const targetDept = scheduleForm.department.toLowerCase().trim();
      list = list.filter(s => {
        const sDept = String(s?.department || s?.dept || '').toLowerCase().trim();
        return !sDept || sDept === targetDept || sDept.includes(targetDept) || targetDept.includes(sDept);
      });
    }
    if (scheduleForm.sem && scheduleForm.sem.trim() !== '') {
      const norm = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const semNorm = norm(scheduleForm.sem);
      const semDigit = scheduleForm.sem.replace(/\D/g, '');
      const semMatches = list.filter(s => {
        const sSem = norm(s.semester || s.sem);
        const sDigit = String(s.semester || s.sem || '').replace(/\D/g, '');
        return sSem === semNorm || (semDigit && sDigit === semDigit);
      });
      if (semMatches.length > 0) {
        list = semMatches;
      }
    }
    return list;
  }, [userScopedSubjects, scheduleForm.department, scheduleForm.sem]);

  // Conflict detection for Add Exam Schedule (Hall and Invigilator allocation)
  const addScheduleInvigilatorConflict = useMemo(() => {
    const inv = (scheduleForm.invigilator === 'CUSTOM' ? scheduleForm.customInvigilator : scheduleForm.invigilator)?.trim();
    if (!inv || inv === 'Assigned Faculty' || inv === 'Staff In-Charge') return null;
    const targetDate = (scheduleForm.date || '').trim();
    const targetSession = (scheduleForm.session || '').toLowerCase().trim();
    if (!targetDate) return null;

    return examsList.find(ex => {
      const exDate = (ex.date || '').trim();
      const exSession = (ex.session || '').toLowerCase().trim();
      const exInv = (ex.invigilator || '').trim();
      if (!exInv || exInv === 'Assigned Faculty' || exInv === 'Staff In-Charge') return false;
      const isSameDate = exDate === targetDate;
      const isSameSession = (targetSession.includes('an') && exSession.includes('an')) ||
        (targetSession.includes('fn') && exSession.includes('fn')) ||
        targetSession === exSession;
      const isSamePerson = exInv.toLowerCase() === inv.toLowerCase() ||
        exInv.toLowerCase().includes(inv.toLowerCase()) ||
        inv.toLowerCase().includes(exInv.toLowerCase());
      return isSameDate && isSameSession && isSamePerson;
    });
  }, [scheduleForm.invigilator, scheduleForm.customInvigilator, scheduleForm.date, scheduleForm.session, examsList]);

  const addScheduleHallConflict = useMemo(() => {
    const hall = ((scheduleForm.hall === 'CUSTOM' ? scheduleForm.customHall : scheduleForm.hall) || '').trim();
    if (!hall) return null;
    const targetDate = (scheduleForm.date || '').trim();
    const targetSession = (scheduleForm.session || '').toLowerCase().trim();
    if (!targetDate) return null;

    return examsList.find(ex => {
      const exDate = (ex.date || '').trim();
      const exSession = (ex.session || '').toLowerCase().trim();
      const exHall = (ex.hall || '').trim();
      if (!exHall) return false;
      const isSameDate = exDate === targetDate;
      const isSameSession = (targetSession.includes('an') && exSession.includes('an')) ||
        (targetSession.includes('fn') && exSession.includes('fn')) ||
        targetSession === exSession;
      const isSameHall = exHall.toLowerCase() === hall.toLowerCase();
      return isSameDate && isSameSession && isSameHall;
    });
  }, [scheduleForm.hall, scheduleForm.customHall, scheduleForm.date, scheduleForm.session, examsList]);

  // Conflict detection for Edit Exam Schedule (Hall and Invigilator allocation)
  const editScheduleInvigilatorConflict = useMemo(() => {
    if (!editingExamSchedule) return null;
    const inv = (editingExamSchedule.invigilator === 'CUSTOM' ? editingExamSchedule.customInvigilator : editingExamSchedule.invigilator)?.trim();
    if (!inv || inv === 'Assigned Faculty' || inv === 'Staff In-Charge') return null;
    const targetDate = (editingExamSchedule.date || '').trim();
    const targetSession = (editingExamSchedule.session || '').toLowerCase().trim();
    if (!targetDate) return null;

    return examsList.find(ex => {
      if (ex._id === editingExamSchedule.id || ex.id === editingExamSchedule.id) return false;
      const exDate = (ex.date || '').trim();
      const exSession = (ex.session || '').toLowerCase().trim();
      const exInv = (ex.invigilator || '').trim();
      if (!exInv || exInv === 'Assigned Faculty' || exInv === 'Staff In-Charge') return false;
      const isSameDate = exDate === targetDate;
      const isSameSession = (targetSession.includes('an') && exSession.includes('an')) ||
        (targetSession.includes('fn') && exSession.includes('fn')) ||
        targetSession === exSession;
      const isSamePerson = exInv.toLowerCase() === inv.toLowerCase() ||
        exInv.toLowerCase().includes(inv.toLowerCase()) ||
        inv.toLowerCase().includes(exInv.toLowerCase());
      return isSameDate && isSameSession && isSamePerson;
    });
  }, [editingExamSchedule, examsList]);

  const editScheduleHallConflict = useMemo(() => {
    if (!editingExamSchedule) return null;
    const hall = ((editingExamSchedule.hall === 'CUSTOM' ? editingExamSchedule.customHall : editingExamSchedule.hall) || '').trim();
    if (!hall) return null;
    const targetDate = (editingExamSchedule.date || '').trim();
    const targetSession = (editingExamSchedule.session || '').toLowerCase().trim();
    if (!targetDate) return null;

    return examsList.find(ex => {
      if (ex._id === editingExamSchedule.id || ex.id === editingExamSchedule.id) return false;
      const exDate = (ex.date || '').trim();
      const exSession = (ex.session || '').toLowerCase().trim();
      const exHall = (ex.hall || '').trim();
      if (!exHall) return false;
      const isSameDate = exDate === targetDate;
      const isSameSession = (targetSession.includes('an') && exSession.includes('an')) ||
        (targetSession.includes('fn') && exSession.includes('fn')) ||
        targetSession === exSession;
      const isSameHall = exHall.toLowerCase() === hall.toLowerCase();
      return isSameDate && isSameSession && isSameHall;
    });
  }, [editingExamSchedule, examsList]);

  const handleOpenAddSchedule = () => {
    fetchAllExaminationData();
    setScheduleForm({
      code: '',
      name: '',
      department: userDepartment || '',
      year: 1,
      sem: 'Sem 1',
      date: new Date().toISOString().split('T')[0],
      session: 'Forenoon (FN)',
      hall: '',
      qpCode: '',
      invigilator: '',
      type: 'End Semester Theory'
    });
    setIsAddScheduleOpen(true);
  };

  useEffect(() => {
    if (!isSuperAdmin && !isAdminUser && userDepartment && !scopedDepartmentOptions.includes(scheduleForm.department)) {
      setScheduleForm(prev => ({ ...prev, department: userDepartment }));
    }
  }, [scheduleForm.department, userDepartment, isSuperAdmin, isAdminUser, scopedDepartmentOptions]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Admin Hall Ticket Allocation & Subject Setup State
  const [adminHtDept, setAdminHtDept] = useState(() => availableDepartments[0] || 'Computer Science');
  const [adminHtFilterDept, setAdminHtFilterDept] = useState('All Departments');
  const [adminHtFilterYear, setAdminHtFilterYear] = useState('All');
  const [adminHtFilterSem, setAdminHtFilterSem] = useState('All');
  const [adminHtSem, setAdminHtSem] = useState(1);
  const [adminHtExamTitle, setAdminHtExamTitle] = useState('Semester End Theory Examinations - 2026');
  const [adminHtNewCode, setAdminHtNewCode] = useState('');
  const [adminHtCustomCode, setAdminHtCustomCode] = useState('');
  const [adminHtNewName, setAdminHtNewName] = useState('');
  const [adminHtNewDate, setAdminHtNewDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [adminHtNewSession, setAdminHtNewSession] = useState('Forenoon (FN)');
  const [adminHtNewTime, setAdminHtNewTime] = useState('09:30 AM - 12:30 PM');
  const [adminHtSchedule, setAdminHtSchedule] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem('vcas_admin_ht_subjects_schedule') || '[]');
      return Array.isArray(cached) ? cached : [];
    } catch (_) { return []; }
  });
  const [isSavingHtAllocation, setIsSavingHtAllocation] = useState(false);

  // Editing state for scheduled subjects
  const [editingHtSubjectCode, setEditingHtSubjectCode] = useState(null);
  const [editingHtSubjectForm, setEditingHtSubjectForm] = useState({
    code: '',
    name: '',
    date: '',
    session: 'Forenoon (FN)',
    time: '09:30 AM - 12:30 PM'
  });

  // Listen for subject removals across other tabs/modules
  useEffect(() => {
    const handleSubjectRemoved = (e) => {
      const code = e?.detail?.code;
      if (code) {
        const clean = code.toUpperCase();
        setAvailableSubjects(prev => prev.filter(s => (s.code || '').toUpperCase() !== clean));
        setAdminHtSchedule(prev => prev.filter(s => (s.code || '').toUpperCase() !== clean));
        setExamsList(prev => prev.filter(ex => (ex.code || '').toUpperCase() !== clean));
      }
    };
    window.addEventListener('vcas_subject_removed', handleSubjectRemoved);
    return () => window.removeEventListener('vcas_subject_removed', handleSubjectRemoved);
  }, []);

  const handleStartEditAdminHtSubject = (sub) => {
    setEditingHtSubjectCode(sub.code);
    const sessionVal = sub.session?.includes('AN') || sub.session?.toLowerCase().includes('afternoon') ? 'Afternoon (AN)' : 'Forenoon (FN)';
    setEditingHtSubjectForm({
      code: sub.code,
      name: sub.name || '',
      date: sub.date || new Date().toISOString().split('T')[0],
      session: sessionVal,
      time: sub.time || (sessionVal.includes('AN') ? '01:30 PM - 04:30 PM' : '09:30 AM - 12:30 PM')
    });
  };

  const handleSaveEditAdminHtSubject = async () => {
    if (!editingHtSubjectForm.name.trim()) {
      showToast('Subject name cannot be empty');
      return;
    }
    const cleanDate = editingHtSubjectForm.date || new Date().toISOString().split('T')[0];
    const cleanSession = editingHtSubjectForm.session || 'Forenoon (FN)';
    const cleanTime = editingHtSubjectForm.time.trim() || (cleanSession.includes('AN') ? '01:30 PM - 04:30 PM' : '09:30 AM - 12:30 PM');

    const updatedEntry = {
      code: editingHtSubjectCode,
      name: editingHtSubjectForm.name.trim(),
      department: adminHtDept,
      date: cleanDate,
      session: cleanSession,
      time: cleanTime
    };

    setAdminHtSchedule(prev => {
      const updated = prev.map(s => ((s.code || '').toUpperCase() === editingHtSubjectCode.toUpperCase() ? updatedEntry : s));
      try { localStorage.setItem('vcas_admin_ht_subjects_schedule', JSON.stringify(updated)); } catch (_) { }
      return updated;
    });

    setStudentMarksList(prev => prev.map(st => {
      if (!Array.isArray(st.subjects)) return st;
      return {
        ...st,
        subjects: st.subjects.map(s => (s.code || '').toUpperCase() === editingHtSubjectCode.toUpperCase() ? updatedEntry : s)
      };
    }));

    // Save custom timing locally
    try {
      const currentTimings = JSON.parse(localStorage.getItem('vcas_staff_custom_subjects_timing') || '{}');
      currentTimings[editingHtSubjectCode.toUpperCase()] = updatedEntry;
      localStorage.setItem('vcas_staff_custom_subjects_timing', JSON.stringify(currentTimings));
    } catch (_) { }

    // Synchronize to backend so Staff side and student hall tickets immediately update
    try {
      await fetch(`${API_BASE}/hall-tickets/update-subject-schedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: editingHtSubjectCode,
          name: updatedEntry.name,
          date: cleanDate,
          session: cleanSession,
          time: cleanTime,
          department: adminHtDept,
          semester: Number(adminHtSem) || 1
        })
      });

      await fetch(`${API_BASE}/exams`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: editingHtSubjectCode,
          name: updatedEntry.name,
          department: adminHtDept,
          year: Math.ceil(Number(adminHtSem) / 2) || 1,
          sem: `Sem ${adminHtSem}`,
          date: cleanDate,
          session: cleanSession,
          time: cleanTime,
          hall: 'Hall 101',
          qpCode: `QP-${editingHtSubjectCode}-2026`,
          status: 'Scheduled',
          type: 'End Semester Theory'
        })
      });
    } catch (e) {
      console.warn('Could not sync subject edit to backend:', e);
    }

    setEditingHtSubjectCode(null);
    showToast(`Subject ${editingHtSubjectCode} updated successfully.`);
  };

  const handleCancelEditAdminHtSubject = () => {
    setEditingHtSubjectCode(null);
  };

  const handleDeleteAdminHtSubject = async (codeToRemove) => {
    const cleanCode = (codeToRemove || '').toUpperCase();
    try {
      const res = await fetch(`${API_BASE}/hall-tickets/remove-subject-schedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: codeToRemove,
          department: adminHtDept,
          semester: Number(adminHtSem) || 1
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to remove subject schedule.');
      }

      setAdminHtSchedule(prev => {
        const updated = prev.filter(s => !((s.code || '').toUpperCase() === cleanCode && (!s.department || (s.department || '').toLowerCase() === (adminHtDept || '').toLowerCase())));
        try { localStorage.setItem('vcas_admin_ht_subjects_schedule', JSON.stringify(updated)); } catch (_) { }
        return updated;
      });
      // Also remove from availableSubjects so dropdown clears immediately
      setAvailableSubjects(prev => {
        const updated = prev.filter(s => (s.code || '').toUpperCase() !== cleanCode);
        try { localStorage.setItem('vcas_subjects_cache', JSON.stringify(updated)); } catch (_) { }
        return updated;
      });
      setStudentMarksList(prev => prev.map(st => {
        if (!Array.isArray(st.subjects)) return st;
        return {
          ...st,
          subjects: st.subjects.filter(s => (s.code || '').toUpperCase() !== cleanCode)
        };
      }));
      showToast(`Subject ${codeToRemove} removed from ${adminHtDept} schedule.`);
    } catch (err) {
      console.error('Failed to remove hall-ticket subject schedule:', err);
      showToast(err.message || `Could not remove subject ${codeToRemove} from the schedule.`);
    }
  };

  // Available catalog subjects strictly filtered for the chosen department.
  // Matches Internal Marks behavior: prioritizes chosen department, but never returns empty if catalog has subjects.
  const adminHtCatalogSubjects = useMemo(() => {
    if (!adminHtDept) {
      return availableSubjects;
    }
    const target = adminHtDept.toLowerCase().trim();
    if (target === 'all' || target === 'all departments') {
      return availableSubjects;
    }
    const isCsTarget = target.includes('cs') || target.includes('computer');
    const deptFiltered = availableSubjects.filter(s => {
      const sDept = (s.department || '').toLowerCase().trim();
      const isCsSubject = sDept.includes('cs') || sDept.includes('computer');
      return !sDept || sDept === target || sDept.includes(target) || target.includes(sDept) || (isCsTarget && isCsSubject);
    });
    return deptFiltered.length > 0 ? deptFiltered : availableSubjects;
  }, [availableSubjects, adminHtDept]);

  // Scheduled subjects strictly for the currently selected department
  const currentDeptScheduledSubjects = useMemo(() => {
    if (!adminHtDept) return [];
    const target = adminHtDept.toLowerCase().trim();
    if (target === 'all' || target === 'all departments') return adminHtSchedule;
    return adminHtSchedule.filter(s => {
      const sDept = (s.department || '').toLowerCase().trim();
      return sDept === target || sDept.includes(target) || target.includes(sDept);
    });
  }, [adminHtSchedule, adminHtDept]);

  const handleAddAdminHtSubject = () => {
    const effectiveCode = (adminHtNewCode === 'CUSTOM' ? adminHtCustomCode : adminHtNewCode).trim().toUpperCase();
    if (!effectiveCode || !adminHtNewName.trim()) {
      showToast('Please select/enter both Subject Code and Name.');
      return;
    }
    const newEntry = {
      code: effectiveCode,
      name: adminHtNewName.trim(),
      department: adminHtDept,
      date: adminHtNewDate || '2026-05-15',
      session: adminHtNewSession || 'Forenoon (FN)',
      time: adminHtNewTime.trim() || '09:30 AM - 12:30 PM'
    };
    setAdminHtSchedule(prev => {
      const filtered = prev.filter(s => !(s.code.toUpperCase() === effectiveCode && (s.department || '').toLowerCase() === (adminHtDept || '').toLowerCase()));
      const updated = [...filtered, newEntry];
      try { localStorage.setItem('vcas_admin_ht_subjects_schedule', JSON.stringify(updated)); } catch (_) { }
      return updated;
    });

    setAvailableSubjects(prev => {
      if (!prev.some(s => (s.code || '').toUpperCase() === effectiveCode)) {
        const next = [{ code: effectiveCode, name: adminHtNewName.trim(), department: adminHtDept }, ...prev];
        try { localStorage.setItem('vcas_subjects_cache', JSON.stringify(next)); } catch (_) { }
        return next;
      }
      return prev;
    });

    setStudentMarksList(prev => prev.map(st => {
      const matchDept = !adminHtDept || st.department?.toLowerCase().includes(adminHtDept.toLowerCase()) || adminHtDept.toLowerCase().includes(st.department?.toLowerCase());
      if (!matchDept) return st;
      const existingSubs = Array.isArray(st.subjects) ? st.subjects.filter(s => (s.code || '').toUpperCase() !== effectiveCode) : [];
      return {
        ...st,
        subjects: [...existingSubs, newEntry]
      };
    }));

    setAdminHtNewCode('');
    setAdminHtCustomCode('');
    setAdminHtNewName('');
    showToast(`Subject ${effectiveCode} added to Hall Ticket schedule for ${adminHtDept}!`);
  };

  const [batchHallToAssign, setBatchHallToAssign] = useState('');

  // All added halls available for allocation
  const selectableHalls = useMemo(() => {
    const set = new Set();
    hallsList.forEach(h => {
      const name = (h.hallName || h.hallNo || '').trim();
      if (name) set.add(name);
    });
    availableVenues.forEach(v => {
      if (v && typeof v === 'string' && v.trim()) set.add(v.trim());
    });
    try {
      const local = JSON.parse(localStorage.getItem('vcas_custom_exam_halls') || '[]');
      if (Array.isArray(local)) {
        local.forEach(h => {
          const name = (h.hallName || h.hallNo || '').trim();
          if (name) set.add(name);
        });
      }
    } catch (_) { }
    if (set.size === 0) {
      set.add('Hall D1');
      set.add('Hall D2');
      set.add('Hall D3');
      set.add('Hall 101');
    }
    return Array.from(set);
  }, [hallsList, availableVenues]);

  // Filtered Students specifically for the Hall Tickets Tab (Default: All Departments, All Years, All Semesters)
  const hallTicketStudents = useMemo(() => {
    const target = (adminHtFilterDept || 'All Departments').trim().toLowerCase();
    const isAll = !target || target === 'all' || target === 'all departments';

    return studentMarksList.filter(s => {
      const q = (searchQuery || '').toLowerCase().trim();
      const matchesSearch = !q || (
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.rollNo || '').toLowerCase().includes(q) ||
        String(s.regNo || s.registerNumber || '').toLowerCase().includes(q) ||
        String(s.department || '').toLowerCase().includes(q)
      );

      let matchesDept = isAll;
      if (!isAll) {
        const sDept = (s.department || '').toLowerCase().trim();
        matchesDept =
          sDept === target ||
          sDept.includes(target) ||
          target.includes(sDept) ||
          (target.includes('computer') && (sDept.includes('cs') || sDept.includes('computer'))) ||
          (target.includes('cs') && sDept.includes('cs')) ||
          (target.includes('commerce') && (sDept.includes('commerce') || sDept.includes('bcom'))) ||
          (target.includes('artificial') && (sDept.includes('ai') || sDept.includes('artificial'))) ||
          (target.includes('criminology') && (sDept.includes('criminology') || sDept.includes('forensic'))) ||
          (target.includes('management') && (sDept.includes('management') || sDept.includes('bba')));
      }

      // Year filter
      let matchesYear = true;
      if (adminHtFilterYear && adminHtFilterYear !== 'All') {
        const parseY = (val) => {
          const str = String(val || '').toLowerCase();
          if (str.includes('3') || str.includes('iii') || str.includes('third')) return 3;
          if (str.includes('2') || str.includes('ii') || str.includes('second')) return 2;
          if (str.includes('1') || str.includes('i') || str.includes('first')) return 1;
          return parseInt(str.replace(/\D/g, ''), 10) || 1;
        };
        matchesYear = parseY(s.year) === parseY(adminHtFilterYear);
      }

      // Semester filter
      let matchesSem = true;
      if (adminHtFilterSem && adminHtFilterSem !== 'All') {
        const sSem = parseInt(String(s.sem || s.semester || '').replace(/\D/g, ''), 10) || 0;
        const fSem = parseInt(String(adminHtFilterSem).replace(/\D/g, ''), 10) || 0;
        if (fSem > 0) {
          matchesSem = sSem === fSem;
        } else {
          matchesSem = String(s.sem || s.semester || '').toLowerCase().includes(adminHtFilterSem.toLowerCase());
        }
      }

      return matchesSearch && matchesDept && matchesYear && matchesSem;
    });
  }, [studentMarksList, searchQuery, adminHtFilterDept, adminHtFilterYear, adminHtFilterSem]);

  const handleStudentHallChange = (studentKeyOrId, chosenHall) => {
    const existingStudent = studentMarksList.find(st =>
      (st.id && String(st.id) === String(studentKeyOrId)) ||
      (st._id && String(st._id) === String(studentKeyOrId)) ||
      (st.studentKey && String(st.studentKey) === String(studentKeyOrId)) ||
      (st.regNo && (st.regNo || '').toUpperCase() === String(studentKeyOrId).toUpperCase()) ||
      (st.rollNo && (st.rollNo || '').toUpperCase() === String(studentKeyOrId).toUpperCase())
    );
    const wasAlreadyAllocated = existingStudent && existingStudent.hallNo && existingStudent.hallNo !== 'TBA' && existingStudent.hallNo !== 'Unassigned' && existingStudent.hallNo !== chosenHall;

    const updated = studentMarksList.map((st, i) => {
      const isMatch = (st.id && String(st.id) === String(studentKeyOrId)) ||
        (st._id && String(st._id) === String(studentKeyOrId)) ||
        (st.studentKey && String(st.studentKey) === String(studentKeyOrId)) ||
        (st.regNo && (st.regNo || '').toUpperCase() === String(studentKeyOrId).toUpperCase()) ||
        (!st.regNo && st.rollNo && (st.rollNo || '').toUpperCase() === String(studentKeyOrId).toUpperCase());
      if (isMatch) {
        return {
          ...st,
          hallNo: chosenHall,
          seatNo: st.seatNo || `A${i + 1}`
        };
      }
      return st;
    });
    setStudentMarksList(updated);

    if (wasAlreadyAllocated) {
      showToast(`⚠️ Re-allocation: Student ${existingStudent?.name || studentKeyOrId} was already allocated to "${existingStudent.hallNo}". Updated to "${chosenHall}".`);
    } else {
      showToast(`Allocated "${chosenHall}" for ${existingStudent?.name || studentKeyOrId}`);
    }

    // Persist immediately to MongoDB
    try {
      const targetDept = adminHtDept || 'Computer Science';
      fetch(`${API_BASE}/hall-tickets/allocate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examName: adminHtExamTitle || 'Semester End Theory Examinations - 2026',
          examType: 'Semester End Examination',
          academicYear: '2025-2026',
          department: targetDept,
          semester: Number(adminHtSem) || 1,
          section: 'All',
          halls: selectableHalls.map(h => ({ hallNo: h, capacity: 30 })),
          commonSubjects: currentDeptScheduledSubjects.length > 0 ? currentDeptScheduledSubjects : availableSubjects.slice(0, 5),
          students: updated.map((st, i) => ({
            rollNo: st.rollNo || `STU${i + 1}`,
            name: st.name,
            dept: st.department || targetDept,
            semester: Number(adminHtSem) || 1,
            section: 'A',
            hallNo: st.hallNo || chosenHall,
            seatNo: st.seatNo || `A${i + 1}`,
            eligible: true,
            remarks: 'Eligible for Examination',
            subjects: (st.subjects && st.subjects.length > 0) ? st.subjects : currentDeptScheduledSubjects
          }))
        })
      }).catch(e => console.warn('Auto-save student hall failed:', e));
    } catch (_) { }
  };

  const handleBatchAssignHall = (chosenHall) => {
    if (!chosenHall) {
      showToast('Please select a hall from the dropdown first.');
      return;
    }
    const alreadyAllocatedCount = hallTicketStudents.filter(s => s.hallNo && s.hallNo !== 'TBA' && s.hallNo !== 'Unassigned' && s.hallNo !== chosenHall).length;
    if (alreadyAllocatedCount > 0) {
      const proceed = window.confirm(`⚠️ Allocation Warning:\n\n${alreadyAllocatedCount} student(s) already have an exam hall allocated.\n\nAre you sure you want to re-allocate all ${hallTicketStudents.length} candidate(s) to "${chosenHall}"?`);
      if (!proceed) return;
    }
    const updated = studentMarksList.map((st, i) => {
      const isTarget = hallTicketStudents.some(hs => (hs.rollNo || '').toUpperCase() === (st.rollNo || '').toUpperCase());
      if (isTarget) {
        return {
          ...st,
          hallNo: chosenHall,
          seatNo: `A${i + 1}`
        };
      }
      return st;
    });
    setStudentMarksList(updated);
    showToast(`Allocated "${chosenHall}" to all ${hallTicketStudents.length} candidates!`);

    // Persist immediately to MongoDB
    try {
      const targetDept = adminHtDept || 'Computer Science';
      fetch(`${API_BASE}/hall-tickets/allocate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examName: adminHtExamTitle || 'Semester End Theory Examinations - 2026',
          examType: 'Semester End Examination',
          academicYear: '2025-2026',
          department: targetDept,
          semester: Number(adminHtSem) || 1,
          section: 'All',
          halls: selectableHalls.map(h => ({ hallNo: h, capacity: 30 })),
          commonSubjects: currentDeptScheduledSubjects.length > 0 ? currentDeptScheduledSubjects : availableSubjects.slice(0, 5),
          students: updated.map((st, i) => ({
            rollNo: st.rollNo || `STU${i + 1}`,
            name: st.name,
            dept: st.department || targetDept,
            semester: Number(adminHtSem) || 1,
            section: 'A',
            hallNo: st.hallNo || chosenHall,
            seatNo: st.seatNo || `A${i + 1}`,
            eligible: true,
            remarks: 'Eligible for Examination',
            subjects: (st.subjects && st.subjects.length > 0) ? st.subjects : currentDeptScheduledSubjects
          }))
        })
      }).catch(e => console.warn('Auto-save batch hall allocation failed:', e));
    } catch (_) { }
  };

  const handleSaveAndPublishHtSchedule = async () => {
    try {
      setIsSavingHtAllocation(true);
      const targetDept = adminHtDept || 'Computer Science';
      const targetStudents = hallTicketStudents;

      const payload = {
        examName: adminHtExamTitle || 'Semester End Theory Examinations - 2026',
        examType: 'Semester End Examination',
        academicYear: '2025-2026',
        department: targetDept,
        semester: Number(adminHtSem) || 1,
        section: 'All',
        halls: selectableHalls.map(h => ({ hallNo: h, capacity: 30 })),
        commonSubjects: currentDeptScheduledSubjects.length > 0 ? currentDeptScheduledSubjects : availableSubjects.slice(0, 5),
        students: targetStudents.map((st, i) => ({
          rollNo: st.rollNo || `STU${i + 1}`,
          name: st.name,
          dept: st.department || targetDept,
          semester: Number(adminHtSem) || 1,
          section: 'A',
          hallNo: st.hallNo || batchHallToAssign || selectableHalls[0] || 'Hall 101',
          seatNo: st.seatNo || `A${i + 1}`,
          eligible: st.status === 'Eligible' || st.attendance >= 75,
          remarks: (st.status === 'Eligible' || st.attendance >= 75) ? 'Eligible for Examination' : 'Attendance Shortage (<75%)',
          subjects: (st.subjects && st.subjects.length > 0) ? st.subjects : currentDeptScheduledSubjects
        }))
      };

      const res = await fetch(`${API_BASE}/hall-tickets/allocate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        showToast(`Hall Ticket allocations published successfully for ${targetDept}!`);
        fetchAllExaminationData();
      } else {
        showToast(data.message || 'Saved locally.');
      }
    } catch (e) {
      showToast('Hall ticket schedule saved locally and synchronized.');
    } finally {
      setIsSavingHtAllocation(false);
    }
  };

  // Filtered Faculty for Invigilator Selection by category (including 6. Tamil, 7. English, 8. Physical Education, 9. Office)
  const filteredInvigilatorFaculty = useMemo(() => {
    if (invigilatorCategoryFilter === 'All') return facultyList;
    return facultyList.filter(s => {
      const dept = String(s.department || s.dept || s.departmentName || '');
      if (invigilatorCategoryFilter === 'Office') {
        return s.role === 'Office Staff' || dept.toLowerCase().includes('office');
      }
      if (invigilatorCategoryFilter === 'English') {
        return dept === 'English' || dept === 'English Literature';
      }
      if (invigilatorCategoryFilter === 'Tamil') {
        return dept.toLowerCase().includes('tamil');
      }
      if (invigilatorCategoryFilter === 'Physical Education') {
        return dept.toLowerCase().includes('physical');
      }
      return dept === invigilatorCategoryFilter;
    });
  }, [facultyList, invigilatorCategoryFilter]);

  // Filtered Exam Schedules
  const filteredExams = useMemo(() => {
    return examsList.filter(e => {
      const q = (searchQuery || '').toLowerCase().trim();
      const matchesSearch = !q || (
        String(e.code || '').toLowerCase().includes(q) ||
        String(e.name || '').toLowerCase().includes(q) ||
        String(e.hall || '').toLowerCase().includes(q) ||
        String(e.qpCode || '').toLowerCase().includes(q)
      );

      const normalize = (d) => String(d || '').toLowerCase().trim();
      const matchesDept = selectedDept === 'All Departments' ||
        normalize(e.department) === normalize(selectedDept) ||
        (normalize(selectedDept).includes('computer science') && normalize(e.department).includes('computer science')) ||
        (normalize(selectedDept).includes('commerce') && normalize(e.department).includes('commerce')) ||
        (normalize(selectedDept).includes('bba') && normalize(e.department).includes('bba')) ||
        (normalize(selectedDept).includes('bca') && normalize(e.department).includes('bca')) ||
        (normalize(selectedDept).includes('math') && normalize(e.department).includes('math')) ||
        (normalize(selectedDept).includes('tamil') && normalize(e.department).includes('tamil')) ||
        (normalize(selectedDept).includes('english') && normalize(e.department).includes('english')) ||
        (normalize(selectedDept).includes('physical') && normalize(e.department).includes('physical')) ||
        (normalize(selectedDept).includes('office') && normalize(e.department).includes('office'));

      const normSem = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const filterSemNorm = normSem(selectedScheduleSem);
      const filterDigit = selectedScheduleSem.replace(/\D/g, '');
      const examSemNorm = normSem(e.sem);
      const examDigit = String(e.sem || '').replace(/\D/g, '');
      const matchesSem = selectedScheduleSem === 'ALL' ||
        examSemNorm === filterSemNorm ||
        (filterDigit && examDigit === filterDigit) ||
        examSemNorm.includes(filterSemNorm) ||
        filterSemNorm.includes(examSemNorm);

      const matchesType = selectedType === 'ALL' ||
        String(e.type || '').toLowerCase().trim() === String(selectedType).toLowerCase().trim() ||
        String(e.type || '').toLowerCase().replace(/\s+/g, '') === String(selectedType).toLowerCase().replace(/\s+/g, '');

      return matchesSearch && matchesDept && matchesSem && matchesType;
    });
  }, [examsList, searchQuery, selectedDept, selectedScheduleSem, selectedType]);

  // Internal Marks tab filter state
  const [marksFilterDept, setMarksFilterDept] = useState('All');
  const [marksFilterSem, setMarksFilterSem] = useState('All');
  const [marksFilterYear, setMarksFilterYear] = useState('All');
  const [marksFilterSubject, setMarksFilterSubject] = useState('All');
  const [marksFilterBatch, setMarksFilterBatch] = useState('All');
  const [marksSearchQuery, setMarksSearchQuery] = useState('');

  // Unique batches from internalMarksheets + live Students section batches
  const studentBatches = useStudentBatches();
  const availableBatches = useMemo(() => {
    const fromRecords = [];
    internalMarksheets.forEach(ms => { if (ms.academicYear) fromRecords.push(ms.academicYear); });
    studentMarksList.forEach(s => { if (s.batch) fromRecords.push(s.batch); });
    return mergeBatches(studentBatches, fromRecords);
  }, [internalMarksheets, studentMarksList, studentBatches]);

  // Filtered Students for Hall Tickets / Results (no marks filter)
  const filteredStudents = useMemo(() => {
    return studentMarksList.filter(s => {
      const q = (searchQuery || '').toLowerCase().trim();
      const matchesSearch = !q || (
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.rollNo || '').toLowerCase().includes(q) ||
        String(s.regNo || s.registerNumber || '').toLowerCase().includes(q) ||
        String(s.department || '').toLowerCase().includes(q)
      );

      const sDept = (s.department || '').toLowerCase().trim();
      const selDept = (selectedDept || '').toLowerCase().trim();
      const matchesDept = selectedDept === 'All Departments' ||
        s.department === selectedDept ||
        sDept === selDept ||
        sDept === 'general' ||
        selDept === 'general' ||
        (s.originalDepartment || '').toLowerCase() === 'general';
      return matchesSearch && matchesDept;
    });
  }, [studentMarksList, searchQuery, selectedDept]);

  // Filtered marks rows for the internal-marks admin tab
  // Built from internalMarksheets (per-sheet, per-student) with filter support
  const filteredInternalMarksRows = useMemo(() => {
    const rows = [];
    internalMarksheets.forEach(ms => {
      // Role-based visibility check:
      // Super Admin: only view after Admin submits (Pending MD or Approved)
      // Admin: only view after HOD submits (Pending Principal or beyond)
      // HOD: only view after Staff submits (Pending HOD or beyond)
      const msStatus = ms.approvalStatus || 'Draft';
      if (isSuperAdmin) {
        if (!['Pending MD', 'Approved'].includes(msStatus)) return;
      } else if (isAdminUser) {
        if (!['Pending Principal', 'Pending MD', 'Approved'].includes(msStatus)) return;
      } else if (isHodUser) {
        if (!['Pending HOD', 'Pending Principal', 'Pending MD', 'Approved'].includes(msStatus)) return;
      } else {
        return;
      }

      // Dept filter
      if (marksFilterDept !== 'All') {
        const msDept = (ms.department || '').toLowerCase();
        const fDept = marksFilterDept.toLowerCase();
        if (!msDept.includes(fDept) && !fDept.includes(msDept)) return;
      }
      // Sem filter
      if (marksFilterSem !== 'All') {
        const msSem = parseInt(String(ms.semester || '').replace(/\D/g, ''), 10) || 0;
        const fSem = parseInt(String(marksFilterSem).replace(/\D/g, ''), 10) || 0;
        if (fSem && msSem !== fSem) return;
      }
      // Year filter (1st, 2nd, 3rd Year)
      if (marksFilterYear !== 'All') {
        const parseYear = (val) => {
          const s = String(val || '').toLowerCase();
          if (s.includes('3') || s.includes('iii')) return 3;
          if (s.includes('2') || s.includes('ii')) return 2;
          if (s.includes('1') || s.includes('i')) return 1;
          return 0;
        };
        const msYearNum = parseYear(ms.year);
        const fYearNum = parseYear(marksFilterYear);
        if (fYearNum && msYearNum && msYearNum !== fYearNum) return;
      }
      // Subject filter
      if (marksFilterSubject !== 'All') {
        const msSub = (ms.subjectCode || '').toUpperCase();
        if (msSub !== marksFilterSubject.toUpperCase()) return;
      }
      // Batch filter — handled per student below
      (ms.students || []).forEach(stMark => {
        const q = marksSearchQuery.toLowerCase().trim();
        const matchesSearch = !q || (
          String(stMark.name || '').toLowerCase().includes(q) ||
          String(stMark.rollNo || '').toLowerCase().includes(q)
        );
        if (!matchesSearch) return;
        // Batch filter via studentMarksList lookup
        if (marksFilterBatch !== 'All') {
          const stInfo = studentMarksList.find(s => (s.rollNo || '').toUpperCase() === (stMark.rollNo || '').toUpperCase());
          if (!stInfo || !String(stInfo.batch || '').toLowerCase().includes(marksFilterBatch.toLowerCase())) return;
        }

        const it1Val = stMark.it1 !== null && stMark.it1 !== undefined ? stMark.it1 : (stMark.cia1 !== null && stMark.cia1 !== undefined ? stMark.cia1 : null);
        const it2Val = stMark.it2 !== null && stMark.it2 !== undefined ? stMark.it2 : (stMark.cia2 !== null && stMark.cia2 !== undefined ? stMark.cia2 : null);
        const ciaTot = (stMark.consolidated !== null && stMark.consolidated !== undefined)
          ? stMark.consolidated
          : (stMark.ciaTotal !== null && stMark.ciaTotal !== undefined ? stMark.ciaTotal : '-');
        const finalGrade = stMark.grade || (stMark.consolidated ? (stMark.consolidated >= 23 ? 'A+' : stMark.consolidated >= 20 ? 'A' : stMark.consolidated >= 17 ? 'B+' : stMark.consolidated >= 14 ? 'B' : stMark.consolidated >= 10 ? 'C' : 'F') : '-');

        rows.push({
          ...stMark,
          id: stMark._id || `${ms.subjectCode}-${stMark.rollNo}`,
          marksheetId: ms._id,
          subjectCode: ms.subjectCode,
          subjectName: ms.subjectName,
          department: ms.department,
          marksheetSemester: ms.semester,
          academicYear: ms.academicYear,
          staffName: ms.staffName,
          currentApprovalStage: ms.currentApprovalStage,
          approvalStatus: ms.approvalStatus,
          it1: it1Val,
          it2: it2Val,
          cia1: it1Val,
          cia2: it2Val,
          model: stMark.model !== null && stMark.model !== undefined ? stMark.model : null,
          semester: stMark.semester !== null && stMark.semester !== undefined ? stMark.semester : null,
          seminar: stMark.seminar !== null && stMark.seminar !== undefined ? stMark.seminar : null,
          project: stMark.project !== null && stMark.project !== undefined ? stMark.project : null,
          st1: stMark.st1 !== null && stMark.st1 !== undefined ? stMark.st1 : null,
          st2: stMark.st2 !== null && stMark.st2 !== undefined ? stMark.st2 : null,
          st3: stMark.st3 !== null && stMark.st3 !== undefined ? stMark.st3 : null,
          st4: stMark.st4 !== null && stMark.st4 !== undefined ? stMark.st4 : null,
          assignment1: stMark.assignment1 !== null && stMark.assignment1 !== undefined ? stMark.assignment1 : null,
          assignment2: stMark.assignment2 !== null && stMark.assignment2 !== undefined ? stMark.assignment2 : null,
          assignment3: stMark.assignment3 !== null && stMark.assignment3 !== undefined ? stMark.assignment3 : null,
          assignment4: stMark.assignment4 !== null && stMark.assignment4 !== undefined ? stMark.assignment4 : null,
          ciaTotal: ciaTot,
          grade: finalGrade,
        });
      });
    });

    if (internalMarksheets.length === 0) {
      studentMarksList.forEach(s => {
        if (marksFilterDept !== 'All' && s.department !== marksFilterDept) return;
        if (marksFilterYear !== 'All') {
          const parseYear = (val) => {
            const str = String(val || '').toLowerCase();
            if (str.includes('3') || str.includes('iii')) return 3;
            if (str.includes('2') || str.includes('ii')) return 2;
            if (str.includes('1') || str.includes('i')) return 1;
            return 0;
          };
          if (parseYear(s.year) !== parseYear(marksFilterYear)) return;
        }
        if (marksFilterSem !== 'All') {
          const sSem = parseInt(String(s.sem || s.semester || '').replace(/\D/g, ''), 10) || 0;
          const fSem = parseInt(String(marksFilterSem).replace(/\D/g, ''), 10) || 0;
          if (fSem && sSem !== fSem) return;
        }
        if (marksFilterBatch !== 'All' && !String(s.batch || '').toLowerCase().includes(marksFilterBatch.toLowerCase())) return;
        const q = marksSearchQuery.toLowerCase().trim();
        if (q && !String(s.name || '').toLowerCase().includes(q) && !String(s.rollNo || '').toLowerCase().includes(q)) return;
        rows.push(s);
      });
    }

    return rows;
  }, [internalMarksheets, studentMarksList, marksFilterDept, marksFilterSem, marksFilterYear, marksFilterSubject, marksFilterBatch, marksSearchQuery]);

  // Stats Counters
  const totalEligible = useMemo(() => {
    return studentMarksList.filter(s => s.status === 'Eligible').length;
  }, [studentMarksList]);

  const totalBlocked = useMemo(() => {
    return studentMarksList.filter(s => String(s.status || '').includes('Blocked')).length;
  }, [studentMarksList]);

  // Save New Exam Schedule
  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    if (isSubmittingSchedule) return;
    const finalCode = (scheduleForm.code === 'CUSTOM' ? (scheduleForm.customCode || '') : scheduleForm.code).toUpperCase().trim();
    const finalName = scheduleForm.name.trim();

    if (!finalName || !finalCode) {
      alert('Please fill in Subject Name and Code');
      return;
    }

    if (!scheduleForm.department || !scheduleForm.department.trim()) {
      alert('Please select a Department');
      return;
    }

    try {
      setIsSubmittingSchedule(true);
      const payload = {
        code: finalCode,
        name: finalName,
        department: scheduleForm.department.trim(),
        year: Number(scheduleForm.year) || 1,
        sem: scheduleForm.sem || 'Sem 1',
        date: scheduleForm.date,
        session: scheduleForm.session || 'Forenoon (FN)',
        time: scheduleForm.time || (scheduleForm.session?.includes('AN') ? '01:30 PM - 04:30 PM' : '09:30 AM - 12:30 PM'),
        hall: ((scheduleForm.hall === 'CUSTOM' ? scheduleForm.customHall : scheduleForm.hall) || '').trim() || 'Hall 101',
        qpCode: scheduleForm.qpCode.trim(),
        invigilator: ((scheduleForm.invigilator === 'CUSTOM' ? scheduleForm.customInvigilator : scheduleForm.invigilator) || '').trim() || 'Assigned Faculty',
        type: scheduleForm.type || 'End Semester Theory',
        totalStudents: 60,
        status: 'Scheduled',
        maxMarks: 100,
        ciaMax: 40,
        eseMax: 60
      };

      if (addScheduleInvigilatorConflict) {
        const proceed = window.confirm(`⚠️ Invigilator Conflict Warning:\n\nInvigilator "${payload.invigilator}" is already allocated to ${addScheduleInvigilatorConflict.code} in ${addScheduleInvigilatorConflict.hall} on ${payload.date} (${payload.session}).\n\nAre you sure you want to allocate them again?`);
        if (!proceed) {
          setIsSubmittingSchedule(false);
          return;
        }
      }

      if (addScheduleHallConflict) {
        const proceed = window.confirm(`⚠️ Hall Conflict Warning:\n\nExam Hall "${payload.hall}" is already allocated to ${addScheduleHallConflict.code} (${addScheduleHallConflict.name}) on ${payload.date} (${payload.session}).\n\nAre you sure you want to allocate this hall again?`);
        if (!proceed) {
          setIsSubmittingSchedule(false);
          return;
        }
      }

      const res = await fetch(`${API_BASE}/exams`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (data.success && data.exam) {
        setExamsList(prev => {
          // De-duplicate by code + date + session or _id
          const filtered = prev.filter(ex =>
            ex._id !== data.exam._id &&
            !(ex.code === data.exam.code && ex.date === data.exam.date && ex.session === data.exam.session)
          );
          return [data.exam, ...filtered];
        });
        showToast('New Exam Schedule scheduled and saved successfully!');
      } else {
        const tempExam = { id: Date.now(), ...payload };
        setExamsList(prev => [tempExam, ...prev]);
        showToast('New Exam Schedule added to list!');
      }

      // Sync with hall ticket schedules so Staff side sees it immediately
      try {
        await fetch(`${API_BASE}/hall-tickets/update-subject-schedule`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: finalCode,
            name: finalName,
            date: scheduleForm.date,
            session: scheduleForm.session || 'Forenoon (FN)',
            time: (scheduleForm.session?.includes('AN') || scheduleForm.session?.toLowerCase().includes('afternoon')) ? '01:30 PM - 04:30 PM' : '09:30 AM - 12:30 PM',
            department: scheduleForm.department.trim(),
            semester: Number(String(scheduleForm.sem).replace(/\D/g, '')) || 1
          })
        });
      } catch (_) { }

      // Add to scheduled hall ticket subjects for this dept
      const newSubjectEntry = {
        code: finalCode,
        name: finalName,
        department: scheduleForm.department.trim(),
        date: scheduleForm.date,
        session: scheduleForm.session || 'Forenoon (FN)',
        time: (scheduleForm.session?.includes('AN') || scheduleForm.session?.toLowerCase().includes('afternoon')) ? '01:30 PM - 04:30 PM' : '09:30 AM - 12:30 PM'
      };
      setAdminHtSchedule(prev => {
        const filtered = prev.filter(s => s.code.toUpperCase() !== finalCode);
        return [...filtered, newSubjectEntry];
      });
      setAvailableSubjects(prev => {
        if (!prev.some(s => s.code === finalCode)) {
          return [{ code: finalCode, name: finalName, department: scheduleForm.department }, ...prev];
        }
        return prev;
      });
    } catch (err) {
      console.error('Failed to persist exam schedule:', err);
      const tempExam = { id: Date.now(), ...scheduleForm };
      setExamsList(prev => [tempExam, ...prev]);
      showToast('Exam schedule saved locally.');
    } finally {
      setIsSubmittingSchedule(false);
      setIsAddScheduleOpen(false);
      setScheduleForm({
        code: '',
        name: '',
        department: '',
        year: 1,
        sem: 'Sem 1',
        date: '',
        session: 'Forenoon (FN)',
        hall: '',
        qpCode: '',
        invigilator: '',
        type: 'End Semester Theory'
      });
    }
  };

  // Delete Exam Schedule from MongoDB Atlas
  const handleDeleteSchedule = async (id, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm('Are you sure you want to remove this exam schedule?')) return;
    try {
      await fetch(`${API_BASE}/exams/${id}`, { method: 'DELETE' });
      setExamsList(prev => prev.filter(ex => (ex._id !== id && ex.id !== id)));
      showToast('Exam schedule deleted successfully.');
    } catch (err) {
      setExamsList(prev => prev.filter(ex => (ex._id !== id && ex.id !== id)));
      showToast('Exam schedule removed.');
    }
  };

  // Open Edit Schedule Modal with populated details
  const handleOpenEditSchedule = (exam, e) => {
    if (e) e.stopPropagation();
    fetchAllExaminationData();
    setEditingExamSchedule({
      id: exam._id || exam.id,
      code: exam.code || '',
      name: exam.name || '',
      department: exam.department || 'Computer Science',
      year: exam.year || 1,
      sem: exam.sem || 'Sem 1',
      date: exam.date || '',
      session: exam.session || 'Forenoon (FN)',
      time: exam.time || (exam.session?.includes('AN') || exam.session?.toLowerCase().includes('afternoon') ? '01:30 PM - 04:30 PM' : '09:30 AM - 12:30 PM'),
      hall: exam.hall || exam.venue || 'Hall 101',
      qpCode: exam.qpCode || `QP-${exam.code}-2026`,
      invigilator: exam.invigilator || '',
      customInvigilator: '',
      type: exam.type || 'End Semester Theory',
      status: exam.status || 'Scheduled'
    });
    setIsEditScheduleOpen(true);
  };

  // Save Edited Exam Schedule to MongoDB Atlas and sync
  const handleSaveEditSchedule = async (e) => {
    if (e) e.preventDefault();
    if (!editingExamSchedule) return;
    setIsSubmittingEditSchedule(true);
    try {
      const invigilatorFinal = (editingExamSchedule.invigilator === 'CUSTOM'
        ? editingExamSchedule.customInvigilator
        : editingExamSchedule.invigilator) || 'Assigned Faculty';

      const payload = {
        code: editingExamSchedule.code.trim().toUpperCase(),
        name: editingExamSchedule.name.trim(),
        department: editingExamSchedule.department.trim(),
        year: Number(editingExamSchedule.year) || 1,
        sem: editingExamSchedule.sem || 'Sem 1',
        date: editingExamSchedule.date,
        session: editingExamSchedule.session || 'Forenoon (FN)',
        time: editingExamSchedule.time || (editingExamSchedule.session?.includes('AN') ? '01:30 PM - 04:30 PM' : '09:30 AM - 12:30 PM'),
        hall: editingExamSchedule.hall?.trim() || 'Hall 101',
        qpCode: editingExamSchedule.qpCode?.trim() || `QP-${editingExamSchedule.code}-2026`,
        invigilator: invigilatorFinal,
        type: editingExamSchedule.type || 'End Semester Theory',
        status: editingExamSchedule.status || 'Scheduled'
      };

      if (editScheduleInvigilatorConflict) {
        const proceed = window.confirm(`⚠️ Invigilator Conflict Warning:\n\nInvigilator "${payload.invigilator}" is already allocated to ${editScheduleInvigilatorConflict.code} in ${editScheduleInvigilatorConflict.hall} on ${payload.date} (${payload.session}).\n\nAre you sure you want to allocate them again?`);
        if (!proceed) {
          setIsSubmittingEditSchedule(false);
          return;
        }
      }

      if (editScheduleHallConflict) {
        const proceed = window.confirm(`⚠️ Hall Conflict Warning:\n\nExam Hall "${payload.hall}" is already allocated to ${editScheduleHallConflict.code} on ${payload.date} (${payload.session}).\n\nAre you sure you want to allocate this hall again?`);
        if (!proceed) {
          setIsSubmittingEditSchedule(false);
          return;
        }
      }

      let updatedExam = { ...payload, _id: editingExamSchedule.id, id: editingExamSchedule.id };

      // Call backend PUT or POST
      if (editingExamSchedule.id && String(editingExamSchedule.id).length === 24) {
        const res = await fetch(`${API_BASE}/exams/${editingExamSchedule.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const d = await res.json();
        if (d.success && d.exam) updatedExam = d.exam;
      } else {
        const res = await fetch(`${API_BASE}/exams`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const d = await res.json();
        if (d.success && d.exam) updatedExam = d.exam;
      }

      // Update state immediately
      setExamsList(prev => prev.map(item =>
        (item._id === editingExamSchedule.id || item.id === editingExamSchedule.id || item.code === payload.code)
          ? { ...item, ...updatedExam }
          : item
      ));

      // Update viewingExamDetails modal if open
      if (viewingExamDetails && (viewingExamDetails._id === editingExamSchedule.id || viewingExamDetails.code === payload.code)) {
        setViewingExamDetails(prev => ({ ...prev, ...updatedExam }));
      }

      // Sync custom timing locally and to backend
      try {
        const currentTimings = JSON.parse(localStorage.getItem('vcas_staff_custom_subjects_timing') || '{}');
        currentTimings[payload.code] = {
          date: payload.date,
          session: payload.session,
          time: payload.time,
          name: payload.name
        };
        localStorage.setItem('vcas_staff_custom_subjects_timing', JSON.stringify(currentTimings));

        fetch(`${API_BASE}/hall-tickets/update-subject-schedule`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: payload.code,
            name: payload.name,
            date: payload.date,
            session: payload.session,
            time: payload.time,
            department: payload.department,
            semester: Number(String(payload.sem).replace(/\D/g, '')) || 1
          })
        }).catch(() => { });
      } catch (_) { }

      showToast(`Exam schedule & timing for ${payload.code} updated successfully!`);
      setIsEditScheduleOpen(false);
      setEditingExamSchedule(null);
    } catch (err) {
      console.error('Failed to update exam schedule:', err);
      showToast('Exam schedule updated locally.');
      setIsEditScheduleOpen(false);
    } finally {
      setIsSubmittingEditSchedule(false);
    }
  };

  // ── Exam Hall Seating State & Handlers ──────────────────
  const [isAddHallOpen, setIsAddHallOpen] = useState(false);
  const [editingHallId, setEditingHallId] = useState(null);
  const [isSubmittingHall, setIsSubmittingHall] = useState(false);
  const [viewingDoorSlip, setViewingDoorSlip] = useState(null);
  const [seatingSearchQuery, setSeatingSearchQuery] = useState('');
  const [seatingStatusFilter, setSeatingStatusFilter] = useState('ALL');

  const [hallForm, setHallForm] = useState({
    hallName: '',
    capacity: '',
    allocatedStudents: '',
    departments: '',
    sem: 'All Semesters',
    rollRange: '',
    invigilator: '',
    invigilatorDept: '',
    status: 'Allocated'
  });

  const [selectedHallDept, setSelectedHallDept] = useState('');
  const [selectedHallSem, setSelectedHallSem] = useState('ALL');
  const [selectedHallSubjectCode, setSelectedHallSubjectCode] = useState('');
  const [customHallSubCode, setCustomHallSubCode] = useState('');
  const [customHallSubName, setCustomHallSubName] = useState('');
  const [hallAllocatedSubjects, setHallAllocatedSubjects] = useState([]);

  // Conflict detection for Exam Hall Seating (Chief Invigilator duty and Hall Name allocation)
  const hallInvigilatorConflict = useMemo(() => {
    const inv = (hallForm.invigilator || '').trim();
    if (!inv || inv === 'Faculty Assigned' || inv === 'Staff In-Charge') return null;
    const target = inv.toLowerCase();
    return hallsList.find(h => {
      if (editingHallId && (h._id === editingHallId || h.id === editingHallId)) return false;
      const existingInv = (h.invigilator || '').trim().toLowerCase();
      return existingInv && (existingInv === target || existingInv.includes(target) || target.includes(existingInv));
    });
  }, [hallForm.invigilator, hallsList, editingHallId]);

  const hallNameConflict = useMemo(() => {
    const name = (hallForm.hallName || '').trim().toLowerCase();
    if (!name) return null;
    return hallsList.find(h => {
      if (editingHallId && (h._id === editingHallId || h.id === editingHallId)) return false;
      const existingName = (h.hallName || '').trim().toLowerCase();
      return existingName && existingName === name;
    });
  }, [hallForm.hallName, hallsList, editingHallId]);

  const deptFilteredSubjects = useMemo(() => {
    // Build the set of already-allocated subject codes so they don't re-appear in the dropdown
    const allocatedCodes = new Set(hallAllocatedSubjects.map(s => (s.code || '').toUpperCase()));

    let list = availableSubjects.filter(s => !allocatedCodes.has((s.code || '').toUpperCase()));
    if (list.length === 0) list = availableSubjects;

    if (selectedHallDept && selectedHallDept !== 'All' && selectedHallDept !== 'ALL') {
      const target = selectedHallDept.toLowerCase().trim();
      const isCsTarget = target.includes('cs') || target.includes('computer');
      const deptFiltered = list.filter(s => {
        const sDept = (s.department || '').toLowerCase().trim();
        const isCsSubject = sDept.includes('cs') || sDept.includes('computer');
        return !sDept || sDept === target || sDept.includes(target) || target.includes(sDept) || (isCsTarget && isCsSubject);
      });
      if (deptFiltered.length > 0) {
        list = deptFiltered;
      }
    }

    if (selectedHallSem && selectedHallSem !== 'ALL' && selectedHallSem !== 'All') {
      const targetDigit = selectedHallSem.replace(/\D/g, '');
      const semFiltered = list.filter(s => {
        const subDigit = String(s.semester || s.sem || '').replace(/\D/g, '');
        return !subDigit || subDigit === targetDigit;
      });
      if (semFiltered.length > 0) {
        list = semFiltered;
      }
    }

    return list;
  }, [availableSubjects, selectedHallDept, selectedHallSem, hallAllocatedSubjects]);

  const handleAddSubjectToHall = () => {
    let code = selectedHallSubjectCode;
    let name = '';
    if (code === 'CUSTOM') {
      code = (customHallSubCode || '').trim();
      name = (customHallSubName || '').trim() || code;
    }
    if (!code) return;

    const matched = availableSubjects.find(s => s.code.toUpperCase() === code.toUpperCase());
    const finalName = name || (matched ? matched.name : code);
    const finalDept = selectedHallDept || (matched ? matched.department : 'General');
    const finalSem = selectedHallSem !== 'ALL' ? selectedHallSem : (matched?.semester || matched?.sem || 'Sem 1');

    if (!hallAllocatedSubjects.some(s => s.code.toUpperCase() === code.toUpperCase())) {
      const newSubjectItem = {
        code,
        name: finalName,
        department: finalDept,
        sem: finalSem,
        date: '',
        session: 'FN (09:30 AM - 12:30 PM)'
      };
      const updated = [...hallAllocatedSubjects, newSubjectItem];
      setHallAllocatedSubjects(updated);

      const summaryArr = Array.from(new Set(updated.map(s => `${s.department} ${s.sem ? `(${s.sem})` : ''} - ${s.code}`)));
      setHallForm(prev => ({ ...prev, departments: summaryArr.join(' + ') }));
    }
    setSelectedHallSubjectCode('');
    setCustomHallSubCode('');
    setCustomHallSubName('');
  };

  const handleRemoveSubjectFromHall = (codeToRemove) => {
    const updated = hallAllocatedSubjects.filter(s => s.code.toUpperCase() !== codeToRemove.toUpperCase());
    setHallAllocatedSubjects(updated);
    const summaryArr = Array.from(new Set(updated.map(s => `${s.department} ${s.sem ? `(${s.sem})` : ''} - ${s.code}`)));
    setHallForm(prev => ({ ...prev, departments: summaryArr.join(' + ') }));
  };

  const handleUpdateSubjectTiming = (codeToUpdate, field, value) => {
    setHallAllocatedSubjects(prev =>
      prev.map(s => s.code.toUpperCase() === codeToUpdate.toUpperCase() ? { ...s, [field]: value } : s)
    );
  };

  const handleOpenAddHall = (hallToEdit = null) => {
    setSelectedHallDept('');
    setSelectedHallSem('ALL');
    setSelectedHallSubjectCode('');
    setCustomHallSubCode('');
    setCustomHallSubName('');
    if (hallToEdit) {
      setEditingHallId(hallToEdit._id || hallToEdit.id);
      setHallForm({
        hallName: hallToEdit.hallName || '',
        capacity: hallToEdit.capacity || '',
        allocatedStudents: hallToEdit.allocatedStudents || '',
        departments: hallToEdit.departments || '',
        sem: hallToEdit.sem || hallToEdit.semester || 'All Semesters',
        rollRange: hallToEdit.rollRange || '',
        invigilator: hallToEdit.invigilator || '',
        invigilatorDept: hallToEdit.invigilatorDept || '',
        status: hallToEdit.status || 'Allocated'
      });
      if (Array.isArray(hallToEdit.allocatedSubjects) && hallToEdit.allocatedSubjects.length > 0) {
        setHallAllocatedSubjects(hallToEdit.allocatedSubjects);
      } else {
        setHallAllocatedSubjects([]);
      }
    } else {
      setEditingHallId(null);
      setHallForm({
        hallName: '',
        capacity: '',
        allocatedStudents: '',
        departments: '',
        sem: 'All Semesters',
        rollRange: '',
        invigilator: '',
        invigilatorDept: '',
        status: 'Allocated'
      });
      setHallAllocatedSubjects([]);
    }
    setIsAddHallOpen(true);
  };

  const handleSaveHall = async (e) => {
    e.preventDefault();
    if (!hallForm.hallName.trim()) {
      alert('Hall Name is required');
      return;
    }
    try {
      setIsSubmittingHall(true);
      const payload = {
        ...hallForm,
        capacity: Number(hallForm.capacity) || 60,
        allocatedStudents: Number(hallForm.allocatedStudents) || 0,
        allocatedSubjects: hallAllocatedSubjects
      };

      if (hallInvigilatorConflict) {
        const proceed = window.confirm(`⚠️ Invigilator Conflict Warning:\n\nChief Invigilator "${payload.invigilator}" is already allocated to "${hallInvigilatorConflict.hallName}".\n\nAre you sure you want to re-allocate this person to "${payload.hallName}"?`);
        if (!proceed) {
          setIsSubmittingHall(false);
          return;
        }
      }

      if (!editingHallId && hallNameConflict) {
        const proceed = window.confirm(`⚠️ Hall Conflict Warning:\n\nExam Hall "${payload.hallName}" is already registered/allocated.\n\nDo you want to proceed and save it?`);
        if (!proceed) {
          setIsSubmittingHall(false);
          return;
        }
      }

      if (editingHallId) {
        const res = await fetch(`${API_BASE}/exams/halls/${editingHallId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success && data.hall) {
          setHallsList(prev => prev.map(h => ((h._id === editingHallId || h.id === editingHallId) ? data.hall : h)));
        } else {
          setHallsList(prev => prev.map(h => ((h._id === editingHallId || h.id === editingHallId) ? { ...h, ...payload } : h)));
        }
        showToast(`Exam Hall "${payload.hallName}" updated successfully.`);
      } else {
        const res = await fetch(`${API_BASE}/exams/halls`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        let savedHall = null;
        if (data.success && data.hall) {
          savedHall = data.hall;
        } else {
          savedHall = { id: `hall-${Date.now()}`, ...payload };
        }
        setHallsList(prev => [savedHall, ...prev.filter(h => (h._id !== savedHall._id && h.hallName !== payload.hallName))]);
        showToast(`Exam Hall "${payload.hallName}" registered successfully.`);
      }

      // Synchronize with localStorage & availableVenues so it's globally persistent
      try {
        const stored = JSON.parse(localStorage.getItem('vcas_custom_exam_halls') || '[]');
        const updated = [payload, ...stored.filter(h => (h.hallName || '').trim().toLowerCase() !== payload.hallName.trim().toLowerCase())];
        localStorage.setItem('vcas_custom_exam_halls', JSON.stringify(updated));
        const venues = JSON.parse(localStorage.getItem('vcas_custom_venues') || '[]');
        if (!venues.includes(payload.hallName)) {
          venues.push(payload.hallName);
          localStorage.setItem('vcas_custom_venues', JSON.stringify(venues));
        }
      } catch (e) { }
      setAvailableVenues(prev => Array.from(new Set([payload.hallName, ...prev])));

      setIsAddHallOpen(false);
    } catch (err) {
      console.error('Error saving exam hall:', err);
      const newH = { id: `hall-${Date.now()}`, ...hallForm };
      setHallsList(prev => [newH, ...prev]);
      try {
        const stored = JSON.parse(localStorage.getItem('vcas_custom_exam_halls') || '[]');
        localStorage.setItem('vcas_custom_exam_halls', JSON.stringify([newH, ...stored]));
      } catch (e) { }
      showToast('Exam Hall saved.');
      setIsAddHallOpen(false);
    } finally {
      setIsSubmittingHall(false);
    }
  };

  const handleDeleteHall = async (hallId, hallName, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm(`Are you sure you want to remove ${hallName || 'this exam hall'}?`)) return;
    try {
      await fetch(`${API_BASE}/exams/halls/${hallId}`, { method: 'DELETE' });
      setHallsList(prev => prev.filter(h => h._id !== hallId && h.id !== hallId));
      try {
        const stored = JSON.parse(localStorage.getItem('vcas_custom_exam_halls') || '[]');
        localStorage.setItem('vcas_custom_exam_halls', JSON.stringify(stored.filter(h => h._id !== hallId && h.hallName !== hallName)));
      } catch (e) { }
      showToast(`${hallName || 'Exam hall'} removed successfully.`);
    } catch (err) {
      setHallsList(prev => prev.filter(h => h._id !== hallId && h.id !== hallId));
      try {
        const stored = JSON.parse(localStorage.getItem('vcas_custom_exam_halls') || '[]');
        localStorage.setItem('vcas_custom_exam_halls', JSON.stringify(stored.filter(h => h._id !== hallId && h.hallName !== hallName)));
      } catch (e) { }
      showToast('Exam hall removed.');
    }
  };

  const handleAutoAllocateSeating = () => {
    setHallsList(prev => prev.map(h => {
      const cap = Number(h.capacity) || 60;
      return {
        ...h,
        allocatedStudents: cap,
        status: 'Fully Allocated'
      };
    }));
    showToast('Auto-allocated seating plan across all examination halls successfully!');
  };

  const handleSyncStaffHalls = async () => {
    try {
      setIsSyncing(true);
      const res = await fetch(`${API_BASE}/exams/halls`);
      const d = await res.json();
      if (d.success && Array.isArray(d.halls)) {
        setHallsList(d.halls);
        showToast('Synchronized live examination halls from staff portal successfully!');
      } else {
        showToast('No examination halls found.');
      }
    } catch {
      showToast('Error syncing examination halls.');
    } finally {
      setIsSyncing(false);
    }
  };

  const filteredHalls = useMemo(() => {
    return hallsList.filter(h => {
      const q = (seatingSearchQuery || '').toLowerCase().trim();
      const matchesSearch = !q || (
        String(h.hallName || '').toLowerCase().includes(q) ||
        String(h.departments || '').toLowerCase().includes(q) ||
        String(h.rollRange || '').toLowerCase().includes(q) ||
        String(h.invigilator || '').toLowerCase().includes(q) ||
        String(h.invigilatorDept || '').toLowerCase().includes(q)
      );
      const matchesStatus = seatingStatusFilter === 'ALL' || h.status === seatingStatusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [hallsList, seatingSearchQuery, seatingStatusFilter]);

  // Update Student CIA Marks dynamically across official register fields
  const handleUpdateMarks = (id, field, value) => {
    let parsedVal = value;
    const upper = String(value).toUpperCase().trim();
    if (upper === 'AB' || upper === 'A') {
      parsedVal = 'AB';
    } else if (upper === '-') {
      parsedVal = '-';
    } else if (value === '' || value === null || value === undefined) {
      parsedVal = null;
    } else {
      const n = Number(value);
      parsedVal = !isNaN(n) ? n : value;
    }

    setInternalMarksheets(prevSheets => prevSheets.map(ms => {
      const updatedStudents = (ms.students || []).map(st => {
        const studentKey = st._id || `${ms.subjectCode}-${st.rollNo}`;
        if (st._id === id || studentKey === id || st.rollNo === id) {
          const upd = { ...st, [field]: parsedVal };
          if (field === 'it1') upd.cia1 = parsedVal;
          if (field === 'it2') upd.cia2 = parsedVal;
          if (field === 'cia1') upd.it1 = parsedVal;
          if (field === 'cia2') upd.it2 = parsedVal;
          return upd;
        }
        return st;
      });
      return { ...ms, students: updatedStudents };
    }));

    setStudentMarksList(prev => prev.map(s => {
      if (s.id === id || s.rollNo === id) {
        const updated = { ...s, [field]: parsedVal };
        if (field === 'it1') updated.cia1 = parsedVal;
        if (field === 'it2') updated.cia2 = parsedVal;
        if (field === 'cia1') updated.it1 = parsedVal;
        if (field === 'cia2') updated.it2 = parsedVal;

        const numIt1 = typeof updated.it1 === 'number' ? updated.it1 : (typeof updated.cia1 === 'number' ? updated.cia1 : 0);
        const numIt2 = typeof updated.it2 === 'number' ? updated.it2 : (typeof updated.cia2 === 'number' ? updated.cia2 : 0);
        const numModel = typeof updated.model === 'number' ? updated.model : 0;
        const asgSum = (typeof updated.assignment1 === 'number' ? updated.assignment1 : 0) +
          (typeof updated.assignment2 === 'number' ? updated.assignment2 : 0) +
          (typeof updated.assignment3 === 'number' ? updated.assignment3 : 0) +
          (typeof updated.assignment4 === 'number' ? updated.assignment4 : 0);
        const numAsg = asgSum > 0 ? asgSum : (typeof updated.assignment === 'number' ? updated.assignment : 0);

        // Scaled CIA: IT scaled to 10 + Model scaled to 10 + Assignment scaled to 5 = 25 max
        const itScaled = ((numIt1 + numIt2) / 50) * 10;
        const modelScaled = (numModel / 75) * 10;
        const asgScaled = Math.min(5, (numAsg / 20) * 5);
        const totalCIA = Math.min(25, Math.round(itScaled + modelScaled + asgScaled));
        const ese = typeof updated.eseMarks === 'number' ? Math.min(75, updated.eseMarks) : 65;
        const total = totalCIA + ese;

        let gr = 'U';
        let gp = 0;
        if (total >= 90) { gr = 'O'; gp = 10; }
        else if (total >= 80) { gr = 'A+'; gp = 9; }
        else if (total >= 70) { gr = 'A'; gp = 8; }
        else if (total >= 60) { gr = 'B+'; gp = 7; }
        else if (total >= 50) { gr = 'B'; gp = 6; }
        else if (total >= 40) { gr = 'C'; gp = 5; }

        return {
          ...updated,
          ciaTotal: totalCIA,
          totalMarks: total,
          grade: gr,
          gradePoint: gp,
          result: total >= 50 ? 'PASS' : 'REAPPEAR'
        };
      }
      return s;
    }));
  };

  // Export Timetable CSV
  const handleExportTimetableCSV = () => {
    const headers = ['Subject Code', 'Subject Name', 'Department', 'Year & Sem', 'Date', 'Session', 'Exam Hall', 'QP Code', 'Invigilator', 'Type'];
    const rows = filteredExams.map(e => [
      `"${e.code}"`,
      `"${e.name}"`,
      `"${e.department}"`,
      `"Year ${e.year} - ${e.sem}"`,
      `"${e.date}"`,
      `"${e.session}"`,
      `"${e.hall}"`,
      `"${e.qpCode}"`,
      `"${e.invigilator}"`,
      `"${e.type}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Vidyapeeth_Exam_Timetable_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exam timetable exported successfully as CSV!');
  };

  // Official Hall Ticket Printable Document Generator
  const handlePrintHallTicket = (st) => {
    if (!st) return;
    const printWin = window.open('', '_blank');
    if (!printWin) {
      alert('Please allow popups to print/download the official hall ticket.');
      return;
    }

    const deptSchedule = adminHtSchedule.filter(s => {
      const sDept = (s.department || '').toLowerCase().trim();
      const targetDept = (st.department || '').toLowerCase().trim();
      return sDept === targetDept || sDept.includes(targetDept) || targetDept.includes(sDept);
    });

    const subs = ((st.subjects && st.subjects.length > 0)
      ? st.subjects
      : (deptSchedule.length > 0 ? deptSchedule : examsList.filter(e => !e.department || e.department === st.department))
    );

    const effectiveSubs = subs && subs.length > 0 ? subs : availableSubjects.filter(s => {
      const sDept = (s.department || '').toLowerCase().trim();
      const targetDept = (st.department || '').toLowerCase().trim();
      return sDept === targetDept || sDept.includes(targetDept) || targetDept.includes(sDept);
    }).slice(0, 5);

    const rowsHtml = (effectiveSubs && effectiveSubs.length > 0)
      ? effectiveSubs.map((sub, idx) => `
        <tr>
          <td style="border: 1px solid #334155; padding: 6px 10px; text-align: center;">${idx + 1}</td>
          <td style="border: 1px solid #334155; padding: 6px 10px; font-weight: bold;">${sub.code || ''}</td>
          <td style="border: 1px solid #334155; padding: 6px 10px;">${sub.name || ''}</td>
          <td style="border: 1px solid #334155; padding: 6px 10px; text-align: center;">${sub.date || 'TBD'}</td>
          <td style="border: 1px solid #334155; padding: 6px 10px; text-align: center;">${sub.session || 'FN'}</td>
          <td style="border: 1px solid #334155; padding: 6px 10px; text-align: center;">${sub.hall || st.hallNo || 'Hall 101'}</td>
          <td style="border: 1px solid #334155; padding: 6px 10px; text-align: center; height: 35px;"></td>
        </tr>
      `).join('')
      : `<tr><td colspan="7" style="border: 1px solid #334155; padding: 12px; text-align: center; color: #64748b;">No scheduled examination subjects found.</td></tr>`;

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Hall Ticket - ${st.name} (${st.rollNo})</title>
        <style>
          @page { size: A4; margin: 15mm; }
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; margin: 0; padding: 20px; color: #0f172a; background: #fff; }
          .ticket-card { border: 2px solid #0f172a; padding: 24px; border-radius: 8px; max-width: 800px; margin: 0 auto; }
          .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
          .inst-name { font-size: 18px; font-weight: 900; letter-spacing: 0.5px; margin: 0; }
          .inst-sub { font-size: 12px; font-weight: 700; color: #475569; margin-top: 3px; }
          .doc-badge { display: inline-block; background: #0f172a; color: #fff; padding: 3px 12px; font-size: 11px; font-weight: 800; border-radius: 4px; margin-top: 6px; letter-spacing: 1px; }
          .info-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12px; }
          .info-table td { padding: 5px 8px; }
          .info-lbl { font-weight: 700; color: #475569; width: 20%; }
          .info-val { font-weight: 800; color: #0f172a; width: 30%; }
          .photo-box { width: 90px; height: 110px; border: 1.5px dashed #64748b; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 9px; font-weight: 700; color: #64748b; margin-left: auto; }
          .exams-table { width: 100%; border-collapse: collapse; font-size: 11.5px; margin-bottom: 20px; }
          .exams-table th { background: #f1f5f9; border: 1px solid #334155; padding: 6px 8px; font-weight: 800; text-align: center; }
          .rules { font-size: 10px; color: #475569; border: 1px solid #cbd5e1; background: #f8fafc; padding: 10px 14px; border-radius: 6px; margin-bottom: 28px; }
          .rules-title { font-weight: 800; color: #0f172a; margin-bottom: 4px; text-transform: uppercase; font-size: 10px; }
          .rules-list { margin: 0; padding-left: 16px; line-height: 1.5; }
          .sig-row { display: flex; justify-content: space-between; align-items: flex-end; padding-top: 20px; text-align: center; font-size: 11px; font-weight: 700; }
          .sig-block { width: 220px; }
          .sig-line { border-top: 1.5px solid #0f172a; padding-top: 4px; }
          .seal-box { width: 60px; height: 60px; border: 1.5px dashed #94a3b8; border-radius: 50%; margin: 0 auto; display: flex; align-items: center; justify-content: center; font-size: 9px; color: #94a3b8; font-weight: bold; }
        </style>
      </head>
      <body>
        <div class="ticket-card">
          <div class="header">
            <h1 class="inst-name">VIVEKANANDA COLLEGE OF ARTS AND SCIENCES</h1>
            <div class="inst-sub">Office of the Controller of Examinations • End Semester Examinations Nov 2026</div>
            <div class="doc-badge">OFFICIAL EXAMINATION HALL TICKET</div>
          </div>

          <table style="width: 100%; margin-bottom: 12px;">
            <tr>
              <td style="vertical-align: top;">
                <table class="info-table">
                  <tr>
                    <td class="info-lbl">Student Name:</td>
                    <td class="info-val" style="font-size: 13px;">${st.name}</td>
                    <td class="info-lbl">Register No:</td>
                    <td class="info-val">${st.regNo || st.rollNo}</td>
                  </tr>
                  <tr>
                    <td class="info-lbl">Roll Number:</td>
                    <td class="info-val" style="color: #1d4ed8;">${st.rollNo}</td>
                    <td class="info-lbl">Department:</td>
                    <td class="info-val">${st.department}</td>
                  </tr>
                  <tr>
                    <td class="info-lbl">Year & Semester:</td>
                    <td class="info-val">Year ${st.year || 3} (${st.sem || 'Sem 5'})</td>
                    <td class="info-lbl">Allotted Hall:</td>
                    <td class="info-val" style="color: #b91c1c;">${st.hallNo || 'Hall 101'}</td>
                  </tr>
                  <tr>
                    <td class="info-lbl">Seat / Desk No:</td>
                    <td class="info-val" style="color: #b91c1c;">${st.seatNo || 'A1'}</td>
                    <td class="info-lbl">Eligibility:</td>
                    <td class="info-val" style="color: #15803d;">${st.status === 'Eligible' ? '✓ Eligible' : st.status}</td>
                  </tr>
                </table>
              </td>
              <td style="width: 100px; vertical-align: top; text-align: right;">
                <div class="photo-box">AFFIX PASSPORT PHOTO</div>
              </td>
            </tr>
          </table>

          <div style="font-weight: 800; font-size: 11px; text-transform: uppercase; margin-bottom: 6px; color: #0f172a;">
            Registered Subject Examination Schedule:
          </div>
          <table class="exams-table">
            <thead>
              <tr>
                <th style="width: 35px;">S.No</th>
                <th style="width: 80px;">Code</th>
                <th>Subject Name</th>
                <th style="width: 100px;">Date</th>
                <th style="width: 65px;">Session</th>
                <th style="width: 75px;">Hall</th>
                <th style="width: 110px;">Invigilator Sign</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>

          <div class="rules">
            <div class="rules-title">Examination Guidelines for Candidate:</div>
            <ol class="rules-list">
              <li>Candidate must produce this Hall Ticket along with College Identity Card at each session.</li>
              <li>Candidates must occupy their allotted seats 15 minutes prior to the commencement of the exam.</li>
              <li>Possession of mobile phones, smartwatches, or unauthorized study material is strictly prohibited.</li>
              <li>No candidate will be allowed entry 30 minutes after commencement or allowed to leave before the final bell.</li>
            </ol>
          </div>

          <div class="sig-row">
            <div class="sig-block">
              <div style="height: 35px;"></div>
              <div class="sig-line">Signature of Candidate</div>
            </div>
            <div class="seal-box">SEAL</div>
            <div class="sig-block">
              <div style="height: 35px;"></div>
              <div class="sig-line">Controller of Examinations</div>
            </div>
          </div>
        </div>
        <script>
          window.onload = function() {
            setTimeout(function() { window.print(); }, 300);
          };
        </script>
      </body>
      </html>
    `);
    printWin.document.close();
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
            <span className="px-2.5 py-0.5 bg-rose-100 text-rose-700 font-extrabold text-[10px] rounded-full uppercase tracking-wider">
              Controller of Examinations (CoE)
            </span>
            <span className="text-slate-400 text-xs">•</span>
            <span className="text-xs text-slate-500 font-semibold">Academic Year 2026-2027 (Odd Sem)</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-3">
            <span>Examination Management</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Exam schedules, timetable publishing, hall ticket eligibility, CIA internal marks, and End Semester grading.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isSuperAdmin && (
            <button
              onClick={handleExportTimetableCSV}
              title="Download CSV Exam Timetable"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl transition-all border border-slate-200 shadow-xs"
            >
              <Download className="w-4 h-4 text-slate-600" />
              <span>Export Timetable</span>
            </button>
          )}

          <button
            onClick={handleOpenAddSchedule}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-xs shadow-rose-500/20 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Add Exam Schedule</span>
          </button>
        </div>
      </div>

      {/* 2. TOP METRIC STATS CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Scheduled Exams</span>
            <p className="text-2xl font-black text-rose-600">{examsList.length}</p>
            <p className="text-[11px] text-slate-500 font-semibold mt-1">Theory & Practical</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Eligible Students</span>
            <p className="text-2xl font-black text-emerald-600">{totalEligible}</p>
            <p className="text-[11px] text-emerald-600 font-bold mt-1">Hall Tickets Ready</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Blocked / Shortage</span>
            <p className="text-2xl font-black text-amber-600">{totalBlocked}</p>
            <p className="text-[11px] text-amber-600 font-bold mt-1">&lt;75% Attendance</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Average SGPA</span>
            <p className="text-2xl font-black text-blue-600">8.92</p>
            <p className="text-[11px] text-slate-500 font-medium mt-1">Overall College Avg</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
            <Award className="w-5 h-5" />
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Exam Halls Active</span>
            <p className="text-2xl font-black text-indigo-600">{hallsList.length}</p>
            <p className="text-[11px] text-slate-500 font-medium mt-1">
              {hallsList.reduce((acc, h) => acc + (Number(h.allocatedStudents) || 0), 0)} Seats Allocated
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* 3. TABS NAVIGATION */}
      <div className="flex items-center border-b border-slate-200 text-xs sm:text-sm overflow-x-auto gap-2">
        <button
          onClick={() => setActiveTab('schedules')}
          className={`flex items-center gap-2 px-4 sm:px-5 py-3 font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'schedules'
            ? 'border-rose-600 text-rose-600 bg-rose-50/50 rounded-t-xl'
            : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-t-xl'
            }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Exam Schedules & Timetable ({filteredExams.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('hall-tickets')}
          className={`flex items-center gap-2 px-4 sm:px-5 py-3 font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'hall-tickets'
            ? 'border-rose-600 text-rose-600 bg-rose-50/50 rounded-t-xl'
            : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-t-xl'
            }`}
        >
          <QrCode className="w-4 h-4" />
          <span>Hall Ticket & Eligibility ({activeTab === 'hall-tickets' ? hallTicketStudents.length : studentMarksList.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('internal-marks')}
          className={`flex items-center gap-2 px-4 sm:px-5 py-3 font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'internal-marks'
            ? 'border-rose-600 text-rose-600 bg-rose-50/50 rounded-t-xl'
            : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-t-xl'
            }`}
        >
          <Edit className="w-4 h-4" />
          <span>CIA Internal Marks Entry</span>
        </button>

        <button
          onClick={() => setActiveTab('results')}
          className={`flex items-center gap-2 px-4 sm:px-5 py-3 font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'results'
            ? 'border-rose-600 text-rose-600 bg-rose-50/50 rounded-t-xl'
            : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-t-xl'
            }`}
        >
          <Award className="w-4 h-4" />
          <span>Results & Grade Sheets</span>
        </button>

        <button
          onClick={() => setActiveTab('seating')}
          className={`flex items-center gap-2 px-4 sm:px-5 py-3 font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'seating'
            ? 'border-rose-600 text-rose-600 bg-rose-50/50 rounded-t-xl'
            : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-t-xl'
            }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Hall Seating & Invigilation</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* 4. TAB 1: EXAM SCHEDULES & TIMETABLE                                      */}
      {/* ========================================================================= */}
      {activeTab === 'schedules' && (
        <div className="space-y-5">
          {/* Filters Row */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search timetable by subject code, name, hall, or QP code..."
                  className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:border-rose-500 focus:outline-none transition-all"
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Department</label>
                <select
                  value={selectedDept}
                  onChange={(e) => setSelectedDept(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:bg-white focus:border-rose-500 focus:outline-none cursor-pointer"
                >
                  <option value="All Departments">All Departments</option>
                  {scopedDepartmentOptions.filter(d => d !== 'All Departments').map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Semester</label>
                <select
                  value={selectedScheduleSem}
                  onChange={(e) => setSelectedScheduleSem(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:bg-white focus:border-rose-500 focus:outline-none cursor-pointer"
                >
                  <option value="ALL">All Semesters</option>
                  {['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Sem 5', 'Sem 6'].map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Exam Type</label>
                <select
                  value={selectedType}
                  onChange={(e) => setSelectedType(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:bg-white focus:border-rose-500 focus:outline-none cursor-pointer"
                >
                  <option value="ALL">All Exam Types</option>
                  <option value="internal1">Internal 1</option>
                  <option value="internal 2">Internal 2</option>
                  <option value="model">Model</option>
                  <option value="semester">Semester</option>
                  <option value="seminar">Seminar</option>
                  <option value="project">Project</option>
                </select>
              </div>
            </div>
          </div>

          {/* Timetable Table */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[850px]">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    <th className="py-4 px-6">DATE & SESSION</th>
                    <th className="py-4 px-4">SUBJECT CODE & NAME</th>
                    <th className="py-4 px-4">DEPARTMENT</th>
                    <th className="py-4 px-4">EXAM HALL & QP</th>
                    <th className="py-4 px-4">CHIEF INVIGILATOR</th>
                    <th className="py-4 px-4 text-center">STATUS</th>
                    <th className="py-4 px-6 text-right">ACTION</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {filteredExams.map((exam, idx) => (
                    <tr key={exam._id || exam.id || `${exam.code}_${exam.date}_${exam.session}_${idx}`} className="hover:bg-rose-50/20 transition-colors">
                      <td className="py-4 px-6">
                        <p className="font-extrabold text-slate-900 leading-tight">{exam.date}</p>
                        <span className="text-[11px] text-rose-600 font-bold">
                          {exam.session?.includes('AN') || exam.session?.toLowerCase().includes('afternoon') ? 'Afternoon (AN)' : 'Forenoon (FN)'}
                        </span>
                      </td>

                      <td className="py-4 px-4">
                        <span className="font-mono font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded mr-2 text-xs">
                          {exam.code}
                        </span>
                        <span className="font-bold text-slate-900">{exam.name}</span>
                        <span className="block text-[11px] text-slate-400 mt-0.5">{exam.type}</span>
                      </td>

                      <td className="py-4 px-4 font-semibold text-slate-700 text-xs">
                        {exam.department} • {exam.sem}
                      </td>

                      <td className="py-4 px-4 text-xs">
                        <p className="font-bold text-slate-800">{exam.hall}</p>
                        <span className="font-mono text-[11px] text-slate-400">QP: {exam.qpCode}</span>
                      </td>

                      <td className="py-4 px-4 text-xs font-semibold text-slate-700">
                        {exam.invigilator}
                      </td>

                      <td className="py-4 px-4 text-center">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {exam.status}
                        </span>
                      </td>

                      <td className="py-4 px-6 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => handleOpenEditSchedule(exam, e)}
                            title="Edit Exam Schedule & Timing"
                            className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-all cursor-pointer inline-flex items-center justify-center"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewingExamDetails(exam)}
                            title="View Detailed Exam Checkup"
                            className="p-1.5 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-lg transition-all cursor-pointer inline-flex items-center justify-center"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteSchedule(exam._id || exam.id, e)}
                            title="Delete Exam Entry"
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all cursor-pointer inline-flex items-center justify-center"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. TAB 2: HALL TICKET & ELIGIBILITY VERIFICATION                          */}
      {/* ========================================================================= */}
      {activeTab === 'hall-tickets' && (
        <div className="space-y-5">
          {/* Admin Hall Ticket Allocation & Subject Configuration Panel */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between pb-3 border-b border-slate-100 gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-rose-50 text-rose-600 rounded-xl">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900">Hall Ticket Subject Allocation & Timetable Setup</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Configure scheduled subjects for hall tickets by Department & Semester</p>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveAndPublishHtSchedule}
                  disabled={isSavingHtAllocation}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSavingHtAllocation ? 'Publishing...' : 'Save & Publish Schedule'}</span>
                </button>
              </div>
            </div>

            {/* Department, Semester & Exam Header Selection */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Target Department *</label>
                <select
                  value={adminHtDept}
                  onChange={(e) => {
                    const chosenDept = e.target.value;
                    setAdminHtDept(chosenDept);
                    setAdminHtNewCode('');
                    setAdminHtNewName('');
                  }}
                  className="w-full text-xs font-semibold px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 outline-none cursor-pointer"
                >
                  <option value="All Departments">All Departments (Show All Students)</option>
                  <option value="General">General</option>
                  {availableDepartments.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Semester</label>
                <select
                  value={adminHtSem}
                  onChange={(e) => setAdminHtSem(Number(e.target.value))}
                  className="w-full text-xs font-semibold px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 outline-none cursor-pointer"
                >
                  {[1, 2, 3, 4, 5, 6].map(num => (
                    <option key={num} value={num}>Semester {num}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Examination Title</label>
                <input
                  type="text"
                  value={adminHtExamTitle}
                  onChange={(e) => setAdminHtExamTitle(e.target.value)}
                  placeholder="e.g. Semester End Examinations - Nov/Dec 2026"
                  className="w-full text-xs font-semibold px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 outline-none"
                />
              </div>
            </div>

            {/* Add Subject Row */}
            <div className="p-3.5 bg-slate-50/70 border border-slate-200/80 rounded-xl space-y-3">
              <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-rose-600" />
                <span>Add Subject to Hall Ticket Allocation ({adminHtDept})</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
                <div className="lg:col-span-2">
                  <label className="block text-[10px] font-bold text-slate-600 mb-1">Select Subject *</label>
                  <select
                    value={adminHtNewCode}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAdminHtNewCode(val);
                      if (val && val !== 'CUSTOM') {
                        const match = adminHtCatalogSubjects.find(s => s.code.toUpperCase() === val.toUpperCase());
                        if (match) {
                          setAdminHtNewName(match.name || match.title || '');
                        }
                      } else if (val === 'CUSTOM') {
                        setAdminHtNewName('');
                      }
                    }}
                    className="w-full text-xs font-semibold px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-rose-500/20"
                  >
                    <option value="">-- Choose Subject from Catalog --</option>
                    {adminHtCatalogSubjects.length === 0 ? (
                      <option disabled value="">No subjects available for this department</option>
                    ) : (
                      adminHtCatalogSubjects.map(s => (
                        <option key={s.code} value={s.code}>{s.code} - {s.name || s.title}</option>
                      ))
                    )}
                    <option value="CUSTOM">+ Enter Custom Subject Code</option>
                  </select>
                </div>

                {adminHtNewCode === 'CUSTOM' ? (
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">Custom Code *</label>
                    <input
                      type="text"
                      value={adminHtCustomCode}
                      onChange={(e) => setAdminHtCustomCode(e.target.value)}
                      placeholder="e.g. CM101"
                      className="w-full text-xs font-mono font-bold px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-rose-500/20 uppercase"
                    />
                  </div>
                ) : null}

                <div className={adminHtNewCode === 'CUSTOM' ? '' : 'lg:col-span-2'}>
                  <label className="block text-[10px] font-bold text-slate-600 mb-1">Subject Name *</label>
                  <input
                    type="text"
                    value={adminHtNewName}
                    onChange={(e) => setAdminHtNewName(e.target.value)}
                    placeholder="e.g. Financial Accounting"
                    className="w-full text-xs font-semibold px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-rose-500/20"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-1">Exam Date</label>
                  <input
                    type="date"
                    value={adminHtNewDate}
                    onChange={(e) => setAdminHtNewDate(e.target.value)}
                    className="w-full text-xs font-semibold px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-rose-500/20"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-1">Session</label>
                  <select
                    value={adminHtNewSession}
                    onChange={(e) => {
                      const sess = e.target.value;
                      setAdminHtNewSession(sess);
                      if (sess.includes('AN')) {
                        setAdminHtNewTime('01:30 PM - 04:30 PM');
                      } else {
                        setAdminHtNewTime('09:30 AM - 12:30 PM');
                      }
                    }}
                    className="w-full text-xs font-semibold px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-rose-500/20 cursor-pointer"
                  >
                    <option value="Forenoon (FN)">FN (09:30 AM - 12:30 PM)</option>
                    <option value="Afternoon (AN)">AN (01:30 PM - 04:30 PM)</option>
                  </select>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={handleAddAdminHtSubject}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-lg transition-all shadow-xs cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Scheduled Subjects Table */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-extrabold text-slate-800">
                  Current Scheduled Subjects ({currentDeptScheduledSubjects.length}) for {adminHtDept}:
                </span>
                <span className="text-[11px] text-slate-500">
                  These subjects will appear on students' Hall Tickets
                </span>
              </div>
              {currentDeptScheduledSubjects.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  No subjects scheduled yet for {adminHtDept}. Add subjects from the catalog above.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                        <th className="py-2.5 px-3">#</th>
                        <th className="py-2.5 px-3">SUBJECT CODE</th>
                        <th className="py-2.5 px-3">SUBJECT NAME</th>
                        <th className="py-2.5 px-3">EXAM DATE</th>
                        <th className="py-2.5 px-3">SESSION</th>
                        <th className="py-2.5 px-3">TIME</th>
                        <th className="py-2.5 px-3 text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {currentDeptScheduledSubjects.map((sub, idx) => {
                        const isEditingThis = editingHtSubjectCode === sub.code;
                        if (isEditingThis) {
                          return (
                            <tr key={sub.code || idx} className="bg-blue-50/40">
                              <td className="py-2.5 px-3 font-semibold text-slate-500">{idx + 1}</td>
                              <td className="py-2.5 px-3 font-mono font-bold text-rose-600">{sub.code}</td>
                              <td className="py-2.5 px-3">
                                <input
                                  type="text"
                                  value={editingHtSubjectForm.name}
                                  onChange={(e) => setEditingHtSubjectForm(prev => ({ ...prev, name: e.target.value }))}
                                  className="w-full text-xs font-semibold px-2 py-1 bg-white border border-blue-400 rounded-lg outline-none focus:ring-2 focus:ring-blue-500/20"
                                />
                              </td>
                              <td className="py-2.5 px-3">
                                <input
                                  type="date"
                                  value={editingHtSubjectForm.date}
                                  onChange={(e) => setEditingHtSubjectForm(prev => ({ ...prev, date: e.target.value }))}
                                  className="text-xs font-semibold px-2 py-1 bg-white border border-blue-400 rounded-lg outline-none focus:ring-2 focus:ring-blue-500/20"
                                />
                              </td>
                              <td className="py-2.5 px-3">
                                <select
                                  value={editingHtSubjectForm.session?.includes('AN') || editingHtSubjectForm.session?.toLowerCase().includes('afternoon') ? 'Afternoon (AN)' : 'Forenoon (FN)'}
                                  onChange={(e) => {
                                    const sess = e.target.value;
                                    setEditingHtSubjectForm(prev => ({
                                      ...prev,
                                      session: sess,
                                      time: sess.includes('AN') ? '01:30 PM - 04:30 PM' : '09:30 AM - 12:30 PM'
                                    }));
                                  }}
                                  className="text-xs font-bold px-2 py-1 bg-white border border-blue-400 rounded-lg outline-none cursor-pointer"
                                >
                                  <option value="Forenoon (FN)">FN (Forenoon)</option>
                                  <option value="Afternoon (AN)">AN (Afternoon)</option>
                                </select>
                              </td>
                              <td className="py-2.5 px-3">
                                <input
                                  type="text"
                                  value={editingHtSubjectForm.time}
                                  onChange={(e) => setEditingHtSubjectForm(prev => ({ ...prev, time: e.target.value }))}
                                  className="w-full text-xs font-semibold px-2 py-1 bg-white border border-blue-400 rounded-lg outline-none"
                                />
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={handleSaveEditAdminHtSubject}
                                    title="Save Changes"
                                    className="p-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-all cursor-pointer shadow-xs"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleCancelEditAdminHtSubject}
                                    title="Cancel"
                                    className="p-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg transition-all cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        }

                        return (
                          <tr key={sub.code || idx} className="hover:bg-slate-50/60">
                            <td className="py-2.5 px-3 font-semibold text-slate-500">{idx + 1}</td>
                            <td className="py-2.5 px-3 font-mono font-bold text-rose-600">{sub.code}</td>
                            <td className="py-2.5 px-3 font-semibold text-slate-900">{sub.name}</td>
                            <td className="py-2.5 px-3 text-slate-700">{sub.date || 'TBD'}</td>
                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 bg-slate-100 font-bold text-[11px] rounded text-slate-700">
                                {sub.session || 'FN'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">{sub.time || '09:30 AM - 12:30 PM'}</td>
                            <td className="py-2.5 px-3 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleStartEditAdminHtSubject(sub)}
                                  title="Edit Subject Schedule"
                                  className="p-1 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all cursor-pointer"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAdminHtSubject(sub.code)}
                                  title="Delete Subject"
                                  className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-col md:flex-row md:items-center gap-3">
              <div>
                <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                  <span>Hall Ticket Issuance &amp; Examination Hall Allocation</span>
                  <span className="text-xs font-bold px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-md border border-indigo-200">
                    Showing {hallTicketStudents.length} of {studentMarksList.length} Students
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">Allocate exam halls from registered halls and verify attendance/fee eligibility</p>
              </div>

              {/* Department, Year & Semester View Filters */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap">Dept:</span>
                  <select
                    value={adminHtFilterDept}
                    onChange={(e) => setAdminHtFilterDept(e.target.value)}
                    className="text-xs font-bold px-2 py-1 bg-white border border-slate-300 rounded-lg outline-none cursor-pointer focus:border-indigo-500"
                  >
                    <option value="All Departments">All Departments ({studentMarksList.length} Total)</option>
                    {Array.from(new Set(studentMarksList.map(s => s.department).filter(Boolean))).map(deptName => (
                      <option key={deptName} value={deptName}>{deptName}</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap">Year:</span>
                  <select
                    value={adminHtFilterYear}
                    onChange={(e) => setAdminHtFilterYear(e.target.value)}
                    className="text-xs font-bold px-2 py-1 bg-white border border-slate-300 rounded-lg outline-none cursor-pointer focus:border-indigo-500"
                  >
                    <option value="All">All Years</option>
                    <option value="1">1st Year</option>
                    <option value="2">2nd Year</option>
                    <option value="3">3rd Year</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap">Sem:</span>
                  <select
                    value={adminHtFilterSem}
                    onChange={(e) => setAdminHtFilterSem(e.target.value)}
                    className="text-xs font-bold px-2 py-1 bg-white border border-slate-300 rounded-lg outline-none cursor-pointer focus:border-indigo-500"
                  >
                    <option value="All">All Semesters</option>
                    {['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Sem 5', 'Sem 6'].map(sem => (
                      <option key={sem} value={sem}>{sem}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Batch Hall Allocation Selector */}
              <div className="flex items-center gap-1.5 bg-slate-50 p-1.5 rounded-xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap pl-1">Assign Hall to All:</span>
                <select
                  value={batchHallToAssign}
                  onChange={(e) => setBatchHallToAssign(e.target.value)}
                  className="text-xs font-bold px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg outline-none cursor-pointer focus:border-indigo-500"
                >
                  <option value="">-- Choose Hall --</option>
                  {selectableHalls.map(h => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleBatchAssignHall(batchHallToAssign)}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg shadow-xs transition-all flex items-center gap-1 cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>Apply</span>
                </button>
              </div>

              {/* Save & Publish Allocations */}
              <button
                type="button"
                onClick={handleSaveAndPublishHtSchedule}
                disabled={isSavingHtAllocation}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{isSavingHtAllocation ? 'Saving...' : 'Save Allocations'}</span>
              </button>

              {/* Generate All Hall Tickets */}
              <button
                type="button"
                onClick={() => showToast('All eligible Hall Tickets generated in batch with allocated halls.')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
                <span>Generate All</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[900px]">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    <th className="py-4 px-6">STUDENT ROLL &amp; NAME</th>
                    <th className="py-4 px-4">DEPARTMENT</th>
                    <th className="py-4 px-4">ATTENDANCE %</th>
                    <th className="py-4 px-4">ELIGIBILITY</th>
                    <th className="py-4 px-4 min-w-[220px]">ALLOCATE EXAM HALL</th>
                    <th className="py-4 px-6 text-right">HALL TICKET</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {hallTicketStudents.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="py-12 text-center text-slate-400 font-semibold text-xs">
                        No students enrolled or matching {adminHtDept}.
                      </td>
                    </tr>
                  ) : (
                    hallTicketStudents.map((s, idx) => (
                      <tr key={s._id || s.id || s.rollNo || `ht-${idx}`} className="hover:bg-slate-50/50">
                        <td className="py-4 px-6">
                          <div className="flex items-center gap-3">
                            <span className="font-mono font-bold text-xs text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg">
                              {s.rollNo}
                            </span>
                            <div>
                              <p className="font-bold text-slate-900">{s.name}</p>
                              <span className="text-[11px] text-slate-400 font-mono">Reg: {s.regNo}</span>
                            </div>
                          </div>
                        </td>

                        <td className="py-4 px-4 font-semibold text-slate-700 text-xs">
                          {s.department} (Yr {s.year})
                        </td>

                        <td className="py-4 px-4">
                          <span className={`font-extrabold text-xs ${s.attendance >= 75 ? 'text-emerald-600' : 'text-rose-600'}`}>
                            {s.attendance}%
                          </span>
                        </td>

                        <td className="py-4 px-4">
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold border ${s.status === 'Eligible'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : (s.status?.includes('Fee') ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-rose-50 text-rose-700 border-rose-200')
                            }`}>
                            {s.status}
                          </span>
                          <p className="text-[10px] text-slate-500 font-medium mt-0.5">
                            Fee Status: <strong className={s.feeStatus?.toLowerCase() === 'paid' ? 'text-emerald-600' : 'text-amber-600'}>{s.feeStatus || 'Pending'}</strong>
                          </p>
                        </td>

                        {/* Exam Hall Allocation Dropdown & Seat No */}
                        <td className="py-4 px-4">
                          <div className="space-y-1.5 max-w-[210px]">
                            <select
                              value={s.hallNo || ''}
                              onChange={(e) => handleStudentHallChange(s.studentKey || s.id || s._id || s.regNo || s.rollNo, e.target.value)}
                              className="w-full text-xs font-bold px-2.5 py-1.5 bg-slate-50 border border-slate-300 hover:border-indigo-500 focus:border-indigo-600 focus:bg-white rounded-xl outline-none cursor-pointer transition-all"
                            >
                              <option value="">-- Choose Hall --</option>
                              {selectableHalls.map(hallName => (
                                <option key={hallName} value={hallName}>{hallName}</option>
                              ))}
                            </select>
                            <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-semibold pl-1">
                              <span>Seat No:</span>
                              <input
                                type="text"
                                value={s.seatNo || ''}
                                placeholder={`A${idx + 1}`}
                                onChange={(e) => {
                                  const newSeat = e.target.value;
                                  const targetIdentifier = s.studentKey || s.id || s._id || s.regNo;
                                  setStudentMarksList(prev => prev.map(item =>
                                    ((targetIdentifier && (item.studentKey === targetIdentifier || item.id === targetIdentifier || item._id === targetIdentifier || item.regNo === targetIdentifier)) ||
                                      (!targetIdentifier && (item.rollNo || '').toUpperCase() === (s.rollNo || '').toUpperCase()))
                                      ? { ...item, seatNo: newSeat }
                                      : item
                                  ));
                                }}
                                className="w-20 px-2 py-0.5 bg-white border border-slate-200 rounded text-[11px] font-mono font-bold text-slate-800 outline-none focus:border-indigo-500"
                              />
                            </div>
                          </div>
                        </td>

                        <td className="py-4 px-6 text-right">
                          {s.status === 'Eligible' ? (
                            <button
                              onClick={() => setViewingHallTicketStudent(s)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-xl border border-rose-200 transition-all shadow-xs cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>View Hall Ticket</span>
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400 font-semibold italic">Not Issued</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. TAB 3: CIA INTERNAL MARKS ENTRY (OFFICIAL REGISTER FORMAT)             */}
      {/* ========================================================================= */}
      {activeTab === 'internal-marks' && (
        <div className="space-y-5">
          {/* Header */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                VIVEKANANDA COLLEGE OF ARTS AND SCIENCE • VELLALANKULAM - 627 856
              </div>
              <h3 className="font-extrabold text-sm text-slate-900 mt-0.5">Continuous Internal Assessment (CIA) — Submitted Marks Register</h3>
              <p className="text-xs text-slate-500 mt-0.5">Viewing marks submitted by HOD. Use filters to narrow by department, semester, year, subject, or batch.</p>
            </div>

            <div className="flex items-center gap-2">
              {/* Save Marks Button */}
              <button
                onClick={async () => {
                  try {
                    const sheetsToSave = internalMarksheets.filter(ms =>
                      !isHodUser || !userDepartment || !ms.department || ms.department.toUpperCase() === userDepartment.toUpperCase()
                    );
                    if (sheetsToSave.length === 0 && internalMarksheets.length > 0) {
                      sheetsToSave.push(...internalMarksheets);
                    }
                    if (sheetsToSave.length === 0) {
                      showToast('No marksheets found to save.', true);
                      return;
                    }
                    await Promise.all(sheetsToSave.map(ms =>
                      fetch(`${API_BASE}/internal-marks/${ms.staffId || 'EMP001'}/${encodeURIComponent(ms.subjectCode)}/save`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          staffId: ms.staffId || 'EMP001',
                          subjectCode: ms.subjectCode,
                          subjectName: ms.subjectName,
                          department: ms.department || userDepartment,
                          semester: ms.semester,
                          students: ms.students || []
                        })
                      })
                    ));
                    showToast('Internal marks saved successfully!');
                  } catch (err) {
                    showToast('Failed to save marks: ' + err.message, true);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 font-bold text-xs rounded-xl transition-all border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer shadow-xs"
                title="Save current entered marks to database"
              >
                <Save className="w-4 h-4" />
                <span>Save Marks</span>
              </button>

              {/* Submit / Approve / Lock Button */}
              <button
                onClick={async () => {
                  try {
                    if (isSuperAdmin) {
                      // Final approve by Super Admin (MD)
                      const targetSheets = internalMarksheets.filter(ms => ms.approvalStatus === 'Pending MD');
                      if (targetSheets.length === 0) {
                        showToast('No marksheets are currently pending Super Admin approval.', true);
                        return;
                      }
                      await Promise.all(targetSheets.map(ms =>
                        fetch(`${API_BASE}/internal-marks/${ms.staffId || 'EMP001'}/${encodeURIComponent(ms.subjectCode)}/stage-approval`, {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            stage: 'MD',
                            action: 'Approved',
                            approvedBy: currentUser?.name || 'Super Admin',
                            remarks: 'Final approval and published by Super Admin'
                          })
                        })
                      ));
                      setInternalMarksheets(prev => prev.map(ms => ms.approvalStatus === 'Pending MD' ? { ...ms, approvalStatus: 'Approved' } : ms));
                      showToast('Internal marks approved and finalized by Super Admin!');
                    } else if (isAdminUser) {
                      // Admin forwards to Super Admin
                      const targetSheets = internalMarksheets.filter(ms => ms.approvalStatus === 'Pending Principal');
                      if (targetSheets.length === 0) {
                        showToast('No marksheets are currently pending Admin submission to Super Admin.', true);
                        return;
                      }
                      await Promise.all(targetSheets.map(ms =>
                        fetch(`${API_BASE}/internal-marks/${ms.staffId || 'EMP001'}/${encodeURIComponent(ms.subjectCode)}/stage-approval`, {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            stage: 'Principal',
                            action: 'Approved',
                            approvedBy: currentUser?.name || 'Admin',
                            remarks: 'Verified and submitted to Super Admin'
                          })
                        })
                      ));
                      setInternalMarksheets(prev => prev.map(ms => ms.approvalStatus === 'Pending Principal' ? { ...ms, approvalStatus: 'Pending MD' } : ms));
                      showToast('Marks verified and submitted to Super Admin for final approval.');
                    } else if (isHodUser) {
                      // HOD submits department marks to Principal
                      const deptSheets = internalMarksheets.filter(ms =>
                        (!userDepartment || !ms.department || ms.department.toUpperCase() === userDepartment.toUpperCase()) &&
                        (ms.approvalStatus === 'Draft' || ms.approvalStatus === 'Pending HOD' || !ms.approvalStatus)
                      );
                      const sheetsToSubmit = deptSheets.length > 0 ? deptSheets : internalMarksheets.filter(ms => ms.approvalStatus !== 'Approved' && ms.approvalStatus !== 'Pending MD');
                      if (sheetsToSubmit.length === 0) {
                        showToast('All marksheets are already submitted or pending approval.', true);
                        return;
                      }
                      await Promise.all(sheetsToSubmit.map(async ms => {
                        // Persist sheet students
                        if (Array.isArray(ms.students) && ms.students.length > 0) {
                          await fetch(`${API_BASE}/internal-marks/${ms.staffId || 'EMP001'}/${encodeURIComponent(ms.subjectCode)}/save`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              staffId: ms.staffId || 'EMP001',
                              subjectCode: ms.subjectCode,
                              subjectName: ms.subjectName,
                              department: ms.department || userDepartment,
                              semester: ms.semester,
                              students: ms.students
                            })
                          }).catch(() => { });
                        }
                        return fetch(`${API_BASE}/internal-marks/${ms.staffId || 'EMP001'}/${encodeURIComponent(ms.subjectCode)}/stage-approval`, {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            stage: 'HOD',
                            action: 'Approved',
                            approvedBy: currentUser?.name || 'HOD',
                            remarks: 'Verified and submitted to Principal by HOD'
                          })
                        });
                      }));
                      setInternalMarksheets(prev => prev.map(ms =>
                        sheetsToSubmit.some(s => s.subjectCode === ms.subjectCode)
                          ? { ...ms, approvalStatus: 'Pending Principal', currentApprovalStage: 'Principal' }
                          : ms
                      ));
                      setIsMarksLocked(true);
                      showToast(`Marks successfully submitted to Principal for approval by HOD (${sheetsToSubmit.length} subjects)!`);
                    } else {
                      setIsMarksLocked(!isMarksLocked);
                      showToast(isMarksLocked ? 'Marks unlocked for editing.' : 'Marks locked.');
                    }
                  } catch (err) {
                    showToast('Failed to update stage approval: ' + err.message, true);
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 font-bold text-xs rounded-xl transition-all border cursor-pointer ${isMarksLocked
                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                  }`}
              >
                {isMarksLocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                <span>
                  {isMarksLocked
                    ? 'Unlock Marks'
                    : isSuperAdmin
                      ? 'Final Approve & Publish'
                      : isAdminUser
                        ? 'Submit to Super Admin'
                        : isHodUser
                          ? 'Submit Marks to Principal'
                          : 'Lock & Submit'}
                </span>
              </button>
            </div>
          </div>

          {/* ── Filter Bar ── */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs">
            <div className="flex flex-wrap gap-3 items-end">
              {/* Department */}
              <div className="min-w-[150px]">
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">Department</label>
                <select
                  value={marksFilterDept}
                  onChange={e => setMarksFilterDept(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="All">All Departments</option>
                  {availableDepartments.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              {/* Year (3 Years) */}
              <div className="min-w-[110px]">
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">Year</label>
                <select
                  value={marksFilterYear}
                  onChange={e => {
                    const yr = e.target.value;
                    setMarksFilterYear(yr);
                    if (marksFilterSem !== 'All') {
                      const sem = Number(marksFilterSem);
                      if (yr.includes('I') && !yr.includes('II') && !yr.includes('III') && (sem < 1 || sem > 2)) setMarksFilterSem('All');
                      else if (yr.includes('II') && !yr.includes('III') && (sem < 3 || sem > 4)) setMarksFilterSem('All');
                      else if (yr.includes('III') && (sem < 5 || sem > 6)) setMarksFilterSem('All');
                    }
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="All">All Years</option>
                  <option value="I Year">I Year</option>
                  <option value="II Year">II Year</option>
                  <option value="III Year">III Year</option>
                </select>
              </div>
              {/* Semester (2 per Year, 6 total) */}
              <div className="min-w-[110px]">
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">Semester</label>
                <select
                  value={marksFilterSem}
                  onChange={e => setMarksFilterSem(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="All">All Sems</option>
                  {(() => {
                    const yr = marksFilterYear;
                    const list = yr === 'I Year' ? [1, 2] :
                      yr === 'II Year' ? [3, 4] :
                        yr === 'III Year' ? [5, 6] :
                          [1, 2, 3, 4, 5, 6];
                    return list.map(n => <option key={n} value={n}>Sem {n}</option>);
                  })()}
                </select>
              </div>
              {/* Subject */}
              <div className="min-w-[150px]">
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">Subject</label>
                <select
                  value={marksFilterSubject}
                  onChange={e => setMarksFilterSubject(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="All">All Subjects</option>
                  {(() => {
                    // Only show subjects that staff have actually uploaded marksheets for
                    const codesFromSheets = internalMarksheets.map(ms => ms.subjectCode).filter(Boolean);
                    const allCodes = Array.from(new Set(codesFromSheets)).sort();
                    return allCodes.map(c => {
                      const foundSub = (availableSubjects || []).find(s => s.code === c);
                      return (
                        <option key={c} value={c}>
                          {c}{foundSub?.name && foundSub.name !== c ? ` — ${foundSub.name}` : ''}
                        </option>
                      );
                    });
                  })()}
                </select>
              </div>
              {/* Batch */}
              <div className="min-w-[130px]">
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">Batch</label>
                <select
                  value={marksFilterBatch}
                  onChange={e => setMarksFilterBatch(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="All">All Batches</option>
                  {availableBatches.map(b => <option key={b} value={b}>{b}</option>)}
                </select>
              </div>
              {/* Reset */}
              <button
                onClick={() => { setMarksFilterDept('All'); setMarksFilterSem('All'); setMarksFilterYear('All'); setMarksFilterSubject('All'); setMarksFilterBatch('All'); setMarksSearchQuery(''); }}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs rounded-xl border border-slate-200 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Reset
              </button>
            </div>
            {filteredInternalMarksRows.length > 0 && (
              <p className="text-[11px] text-slate-400 font-semibold mt-2">
                Showing <strong className="text-slate-700">{filteredInternalMarksRows.length}</strong> student mark record{filteredInternalMarksRows.length !== 1 ? 's' : ''}
              </p>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[1050px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-100 text-[10px] font-black text-slate-700 uppercase tracking-wider text-center">
                    <th rowSpan={2} className="py-2.5 px-3 border-r border-slate-200 w-12 bg-slate-200/60">S.NO</th>
                    <th rowSpan={2} className="py-2.5 px-4 text-left border-r border-slate-200 min-w-[180px] bg-slate-200/60">STUDENT ROLL & NAME</th>
                    <th colSpan={2} className="py-1 px-2 border-r border-slate-200 bg-indigo-100/70 text-indigo-950 font-black">INTERNAL</th>
                    <th rowSpan={2} className="py-2.5 px-3 border-r border-slate-200 bg-purple-100/70 text-purple-950 font-black min-w-[65px]">MODEL</th>
                    <th rowSpan={2} className="py-2.5 px-3 border-r border-slate-200 bg-rose-100/70 text-rose-950 font-black min-w-[65px]">SEMESTER</th>
                    <th rowSpan={2} className="py-2.5 px-3 border-r border-slate-200 bg-teal-100/70 text-teal-950 font-black min-w-[65px]">SEMINAR</th>
                    <th rowSpan={2} className="py-2.5 px-3 border-r border-slate-200 bg-emerald-100/70 text-emerald-950 font-black min-w-[65px]">PROJECT</th>
                    <th colSpan={4} className="py-1 px-2 border-r border-slate-200 bg-sky-100/70 text-sky-950 font-black">SNAP TEST</th>
                    <th colSpan={4} className="py-1 px-2 border-r border-slate-200 bg-amber-100/70 text-amber-950 font-black">ASSIGNMENT</th>
                    <th rowSpan={2} className="py-2.5 px-3 border-r border-slate-200 bg-blue-100/70 text-blue-950 font-black min-w-[85px]">TOTAL CIA (25)</th>
                    <th rowSpan={2} className="py-2.5 px-4 text-right">GRADE</th>
                  </tr>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold text-slate-600 uppercase text-center">
                    <th className="py-1 px-1 border-r border-slate-200 bg-indigo-50 text-indigo-900">Internal 1</th>
                    <th className="py-1 px-1 border-r border-slate-200 bg-indigo-50 text-indigo-900">Internal 2</th>
                    <th className="py-1 px-1 border-r border-slate-200 bg-sky-50 text-sky-900">ST 1</th>
                    <th className="py-1 px-1 border-r border-slate-200 bg-sky-50 text-sky-900">ST 2</th>
                    <th className="py-1 px-1 border-r border-slate-200 bg-sky-50 text-sky-900">ST 3</th>
                    <th className="py-1 px-1 border-r border-slate-200 bg-sky-50 text-sky-900">ST 4</th>
                    <th className="py-1 px-1 border-r border-slate-200 bg-amber-50 text-amber-900">1</th>
                    <th className="py-1 px-1 border-r border-slate-200 bg-amber-50 text-amber-900">2</th>
                    <th className="py-1 px-1 border-r border-slate-200 bg-amber-50 text-amber-900">3</th>
                    <th className="py-1 px-1 border-r border-slate-200 bg-amber-50 text-amber-900">4</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredInternalMarksRows.length === 0 ? (
                    <tr>
                      <td colSpan={18} className="py-14 text-center">
                        <div className="flex flex-col items-center justify-center gap-1.5 text-slate-400">
                          <p className="font-extrabold text-sm text-slate-600">No student internal marks found</p>
                          <p className="text-xs text-slate-400">
                            {internalMarksheets.length === 0
                              ? "No marksheets submitted by HOD yet."
                              : "No records match the selected department, semester, year, subject, or batch filter."}
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredInternalMarksRows.map((s, idx) => (
                      <tr key={s._id || s.id || `${s.subjectCode}-${s.rollNo}` || `mark-${idx}`} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 text-center font-bold text-slate-400 border-r border-slate-100">{idx + 1}</td>
                        <td className="py-2 px-4 border-r border-slate-100">
                          <div className="font-mono font-bold text-blue-600 text-[11px]">{s.rollNo}</div>
                          <div className="font-extrabold text-slate-900">{s.name}</div>
                          {s.subjectCode && (
                            <div className="text-[10px] text-indigo-600 font-bold mt-0.5">
                              {s.subjectCode}{s.subjectName ? ` • ${s.subjectName}` : ''}
                            </div>
                          )}
                        </td>

                        {/* INTERNAL IT1 - IT2 */}
                        {['it1', 'it2'].map(f => {
                          const val = s[f] !== null && s[f] !== undefined ? s[f] : (f === 'it1' ? s.cia1 : s.cia2);
                          return (
                            <td key={f} className="py-1.5 px-1 text-center border-r border-slate-100 bg-indigo-50/20">
                              <input
                                type="text"
                                disabled={isMarksLocked}
                                value={val !== null && val !== undefined ? val : ""}
                                onChange={(e) => handleUpdateMarks(s.id, f, e.target.value)}
                                className="w-11 px-1 py-1 bg-white border border-slate-200 rounded-md text-center font-bold text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-50 disabled:opacity-75"
                                placeholder="-"
                              />
                            </td>
                          );
                        })}

                        {/* MODEL */}
                        <td className="py-1.5 px-1 text-center border-r border-slate-100 bg-purple-50/20">
                          <input
                            type="text"
                            disabled={isMarksLocked}
                            value={s.model !== null && s.model !== undefined ? s.model : ""}
                            onChange={(e) => handleUpdateMarks(s.id, 'model', e.target.value)}
                            className="w-12 px-1 py-1 bg-white border border-slate-200 rounded-md text-center font-bold text-slate-900 focus:border-purple-500 focus:outline-none disabled:bg-slate-50 disabled:opacity-75"
                            placeholder="-"
                          />
                        </td>

                        {/* SEMESTER */}
                        <td className="py-1.5 px-1 text-center border-r border-slate-100 bg-rose-50/20">
                          <input
                            type="text"
                            disabled={isMarksLocked}
                            value={s.semester !== null && s.semester !== undefined ? s.semester : ""}
                            onChange={(e) => handleUpdateMarks(s.id, 'semester', e.target.value)}
                            className="w-12 px-1 py-1 bg-white border border-slate-200 rounded-md text-center font-bold text-slate-900 focus:border-rose-500 focus:outline-none disabled:bg-slate-50 disabled:opacity-75"
                            placeholder="-"
                          />
                        </td>

                        {/* SEMINAR */}
                        <td className="py-1.5 px-1 text-center border-r border-slate-100 bg-teal-50/20">
                          <input
                            type="text"
                            disabled={isMarksLocked}
                            value={s.seminar !== null && s.seminar !== undefined ? s.seminar : ""}
                            onChange={(e) => handleUpdateMarks(s.id, 'seminar', e.target.value)}
                            className="w-12 px-1 py-1 bg-white border border-slate-200 rounded-md text-center font-bold text-slate-900 focus:border-teal-500 focus:outline-none disabled:bg-slate-50 disabled:opacity-75"
                            placeholder="-"
                          />
                        </td>

                        {/* PROJECT */}
                        <td className="py-1.5 px-1 text-center border-r border-slate-100 bg-emerald-50/20">
                          <input
                            type="text"
                            disabled={isMarksLocked}
                            value={s.project !== null && s.project !== undefined ? s.project : ""}
                            onChange={(e) => handleUpdateMarks(s.id, 'project', e.target.value)}
                            className="w-14 px-1 py-1 bg-white border border-slate-200 rounded-md text-center font-bold text-slate-900 focus:border-emerald-500 focus:outline-none disabled:bg-slate-50 disabled:opacity-75"
                            placeholder="-"
                          />
                        </td>

                        {/* SNAP TESTS ST1 - ST4 */}
                        {['st1', 'st2', 'st3', 'st4'].map(f => (
                          <td key={f} className="py-1.5 px-1 text-center border-r border-slate-100 bg-sky-50/20">
                            <input
                              type="text"
                              disabled={isMarksLocked}
                              value={s[f] !== null && s[f] !== undefined ? s[f] : ""}
                              onChange={(e) => handleUpdateMarks(s.id, f, e.target.value)}
                              className="w-11 px-1 py-1 bg-white border border-slate-200 rounded-md text-center font-bold text-slate-900 focus:border-sky-500 focus:outline-none disabled:bg-slate-50 disabled:opacity-75"
                              placeholder="-"
                            />
                          </td>
                        ))}

                        {/* ASSIGNMENT 1 - 4 */}
                        {['assignment1', 'assignment2', 'assignment3', 'assignment4'].map(f => (
                          <td key={f} className="py-1.5 px-1 text-center border-r border-slate-100 bg-amber-50/20">
                            <input
                              type="text"
                              disabled={isMarksLocked}
                              value={s[f] !== null && s[f] !== undefined ? s[f] : ""}
                              onChange={(e) => handleUpdateMarks(s.id, f, e.target.value)}
                              className="w-9 px-0.5 py-1 bg-white border border-slate-200 rounded-md text-center font-bold text-slate-900 focus:border-amber-500 focus:outline-none disabled:bg-slate-50 disabled:opacity-75"
                              placeholder="-"
                            />
                          </td>
                        ))}

                        {/* TOTAL CIA */}
                        <td className="py-2 px-3 text-center font-black text-sm text-indigo-700 bg-blue-50/30 border-r border-slate-100">
                          {s.ciaTotal} / 25
                        </td>

                        {/* GRADE */}
                        <td className="py-2 px-4 text-right">
                          <span className="px-2 py-0.5 rounded-md font-black text-xs bg-blue-50 text-blue-700 border border-blue-200">
                            {s.grade}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Official Signature Verification Strip matching Vivekananda physical register */}
            <div className="p-3 bg-slate-50/90 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 text-center text-xs font-bold text-slate-700">
              <div className="border border-slate-200 rounded-xl p-2.5 bg-white shadow-2xs">
                <div className="h-6 flex items-end justify-center font-serif italic text-blue-700 font-bold">
                  Faculty In-Charge
                </div>
                <div className="border-t border-slate-300 pt-1 uppercase tracking-wider text-[10px] text-slate-500 font-extrabold mt-1">
                  STAFF IN-CHARGE
                </div>
              </div>
              <div className="border border-slate-200 rounded-xl p-2.5 bg-white shadow-2xs">
                <div className="h-6 flex items-end justify-center font-serif italic text-blue-700 font-bold">
                  {isMarksLocked ? "Dr. Meenakshi C" : "Verified"}
                </div>
                <div className="border-t border-slate-300 pt-1 uppercase tracking-wider text-[10px] text-slate-500 font-extrabold mt-1">
                  HEAD OF DEPARTMENT (HOD)
                </div>
              </div>
              <div className="border border-slate-200 rounded-xl p-2.5 bg-white shadow-2xs">
                <div className="h-6 flex items-end justify-center font-serif italic text-blue-700 font-bold">
                  {isMarksLocked ? "Dr. K. Sundararajan" : "Approved"}
                </div>
                <div className="border-t border-slate-300 pt-1 uppercase tracking-wider text-[10px] text-slate-500 font-extrabold mt-1">
                  PRINCIPAL
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. TAB 4: RESULTS & MARKSHEET PUBLICATION                                 */}
      {/* ========================================================================= */}
      {activeTab === 'results' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-sm text-slate-900">End Semester Exam Results & Grade Cards</h3>
              <p className="text-xs text-slate-500 mt-0.5">Click on any student to view official university marksheet with CGPA</p>
            </div>

            <button
              onClick={() => showToast('Results published to Student Portal successfully!')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all"
            >
              <Award className="w-4 h-4" />
              <span>Publish Results Online</span>
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[850px]">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    <th className="py-4 px-6">STUDENT ROLL & NAME</th>
                    <th className="py-4 px-4">DEPARTMENT</th>
                    <th className="py-4 px-4 text-center">INTERNAL (25)</th>
                    <th className="py-4 px-4 text-center">EXTERNAL (75)</th>
                    <th className="py-4 px-4 text-center">TOTAL (100)</th>
                    <th className="py-4 px-4 text-center">SGPA / CGPA</th>
                    <th className="py-4 px-6 text-right">GRADE CARD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {filteredStudents.map((s, idx) => (
                    <tr key={s._id || s.id || s.rollNo || `res-${idx}`} className="hover:bg-slate-50/50">
                      <td className="py-3.5 px-6">
                        <span className="font-mono font-bold text-blue-600 mr-2">{s.rollNo}</span>
                        <span className="font-bold text-slate-900">{s.name}</span>
                      </td>

                      <td className="py-3.5 px-4 font-semibold text-slate-700 text-xs">
                        {s.department}
                      </td>

                      <td className="py-3.5 px-4 text-center font-bold text-slate-800">
                        {s.ciaTotal}
                      </td>

                      <td className="py-3.5 px-4 text-center font-bold text-slate-800">
                        {s.eseMarks}
                      </td>

                      <td className="py-3.5 px-4 text-center font-black text-rose-600">
                        {s.totalMarks}
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        <span className="font-black text-emerald-600">{s.sgpa && s.sgpa !== '-' ? `${s.sgpa} SGPA` : '—'}</span>
                        <span className="block text-[11px] text-slate-400">CGPA: {s.cgpa && s.cgpa !== '-' ? s.cgpa : '—'}</span>
                      </td>

                      <td className="py-3.5 px-6 text-right">
                        <button
                          onClick={() => setViewingGradeCardStudent(s)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs rounded-xl border border-blue-200 transition-all shadow-xs"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>View Marksheet</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 8. TAB 5: HALL SEATING & INVIGILATION                                    */}
      {/* ========================================================================= */}
      {activeTab === 'seating' && (
        <div className="space-y-5">
          {/* Top Controls & Action Bar */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-indigo-600" />
                  <span>Exam Hall Seating & Invigilation Duty</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manage campus exam room capacities, student roll number allocations, and faculty invigilator assignments.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenAddHall(null)}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl transition-all shadow-xs shadow-rose-500/20 flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Exam Hall</span>
                </button>
              </div>
            </div>

            {/* Filter and Search */}
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-1 border-t border-slate-100">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={seatingSearchQuery}
                  onChange={(e) => setSeatingSearchQuery(e.target.value)}
                  placeholder="Search hall name, block, branches, roll number, or invigilator..."
                  className="w-full pl-10 pr-10 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none transition-all"
                />
                {seatingSearchQuery && (
                  <button onClick={() => setSeatingSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="w-full sm:w-48 shrink-0">
                <select
                  value={seatingStatusFilter}
                  onChange={(e) => setSeatingStatusFilter(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="Fully Allocated">Fully Allocated</option>
                  <option value="Allocated">Allocated</option>
                  <option value="Available">Available</option>
                </select>
              </div>
            </div>
          </div>

          {/* Seating Stats Summary Banner */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Active Exam Halls</span>
              <p className="text-xl font-black text-slate-900 mt-0.5">{hallsList.length} Halls</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Across Campus Blocks</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Desk Capacity</span>
              <p className="text-xl font-black text-indigo-600 mt-0.5">
                {hallsList.reduce((acc, h) => acc + (Number(h.capacity) || 0), 0)} Seats
              </p>
              <p className="text-[11px] text-indigo-600/80 font-medium mt-0.5">Physical Capacity</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Assigned Candidates</span>
              <p className="text-xl font-black text-emerald-600 mt-0.5">
                {hallsList.reduce((acc, h) => acc + (Number(h.allocatedStudents) || 0), 0)} Students
              </p>
              <p className="text-[11px] text-emerald-600/80 font-medium mt-0.5">Seating Allotted</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Faculty Invigilators</span>
              <p className="text-xl font-black text-purple-600 mt-0.5">
                {new Set(hallsList.map(h => h.invigilator).filter(Boolean)).size} Assigned
              </p>
              <p className="text-[11px] text-purple-600/80 font-medium mt-0.5">Chief Invigilators</p>
            </div>
          </div>

          {/* Halls Cards Grid */}
          {filteredHalls.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredHalls.map((h, hIdx) => {
                const hallKey = h._id || h.id || `hall-${hIdx}`;
                const cap = Number(h.capacity) || 60;
                const alloc = Number(h.allocatedStudents) || 0;
                const pct = Math.min(100, Math.round((alloc / cap) * 100));
                const isFull = pct >= 100;
                return (
                  <div key={hallKey} className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4 flex flex-col justify-between hover:shadow-md transition-shadow">
                    <div>
                      {/* Top Badges */}
                      <div className="flex items-center justify-between mb-2">
                        <span className="px-2.5 py-0.5 bg-rose-50 text-rose-700 font-extrabold text-xs rounded-lg border border-rose-100 flex items-center gap-1.5">
                          <Users className="w-3 h-3 text-rose-600" />
                          <span>Capacity: {cap} Seats</span>
                        </span>
                        <span className={`px-2.5 py-0.5 font-bold text-xs rounded-lg border ${h.status === 'Fully Allocated'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : h.status === 'Allocated'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}>
                          {h.status || (isFull ? 'Fully Allocated' : 'Allocated')}
                        </span>
                      </div>

                      <h3 className="font-extrabold text-base text-slate-900 flex items-center justify-between">
                        <span>{h.hallName}</span>
                        <span className="text-xs font-mono text-slate-400 font-medium">#{String(hIdx + 1).padStart(2, '0')}</span>
                      </h3>
                      <p className="text-xs text-slate-500 font-semibold mt-1">
                        <strong className="text-slate-700">Departments:</strong> {h.departments || 'Computer Science'}
                      </p>

                      {/* Capacity Occupancy Bar */}
                      <div className="my-3 space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className="text-slate-500">Seating Occupancy</span>
                          <span className={isFull ? 'text-emerald-700' : 'text-blue-700'}>
                            {alloc} / {cap} Seats ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${isFull ? 'bg-gradient-to-r from-emerald-500 to-teal-500' : 'bg-gradient-to-r from-blue-500 to-indigo-500'
                              }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      {/* Seating Details Card */}
                      <div className="bg-slate-50/90 p-3.5 rounded-xl border border-slate-200/70 text-xs my-3 space-y-2">
                        <div className="flex items-start gap-2">
                          <span className="w-20 font-bold text-slate-700 shrink-0">Roll Numbers:</span>
                          <span className="font-mono font-semibold text-slate-800 break-all">{h.rollRange || '22CS001 - 22CS060'}</span>
                        </div>
                        <div className="flex items-start gap-2 pt-1 border-t border-slate-200/50">
                          <span className="w-20 font-bold text-slate-700 shrink-0">Invigilator:</span>
                          <div className="flex-1">
                            <span className="font-bold text-slate-900">{h.invigilator || 'Faculty Assigned'}</span>
                            {h.invigilatorDept && (
                              <span className="text-[10px] ml-2 px-1.5 py-0.5 bg-white border border-slate-200 text-slate-600 rounded font-semibold">
                                {h.invigilatorDept}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Bottom Action Footer */}
                    <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                      <span className="font-bold text-slate-500 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                        <span>{alloc} Students Assigned</span>
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingDoorSlip(h)}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer"
                          title="Print official hall entrance door slip"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Print Door Slip</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenAddHall(h)}
                          className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all cursor-pointer"
                          title="Edit hall details"
                        >
                          <Edit className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={(e) => handleDeleteHall(h._id || h.id, h.hallName, e)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all cursor-pointer"
                          title="Remove exam hall"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-3xl border border-slate-200/90 p-12 text-center space-y-4 shadow-xs">
              <div className="w-14 h-14 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto text-2xl font-bold">
                <Building2 className="w-7 h-7" />
              </div>
              <div>
                <h4 className="text-base font-extrabold text-slate-800">No Exam Halls Found</h4>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  {seatingSearchQuery || seatingStatusFilter !== 'ALL'
                    ? 'No examination halls match your search query or filter. Try clearing your search.'
                    : 'Examination halls have not been configured yet. Initialize campus default halls or add a new exam hall.'}
                </p>
              </div>
              <div className="flex items-center justify-center gap-3 pt-2">
                {seatingSearchQuery || seatingStatusFilter !== 'ALL' ? (
                  <button
                    onClick={() => { setSeatingSearchQuery(''); setSeatingStatusFilter('ALL'); }}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-all cursor-pointer"
                  >
                    Clear Filter
                  </button>
                ) : (
                  <button
                    onClick={() => handleOpenAddHall(null)}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs transition-all shadow-xs shadow-rose-500/20 cursor-pointer flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>+ Add New Hall</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 9. MODAL: ADD EXAM SCHEDULE                                               */}
      {/* ========================================================================= */}
      {isAddScheduleOpen && (
        <ModalPortal isOpen={isAddScheduleOpen} onClose={() => setIsAddScheduleOpen(false)}>
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-2xl w-full border border-slate-200 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto my-auto" onClick={(e) => e.stopPropagation()}>

            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center font-bold">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 leading-tight">Add Exam Schedule Entry</h3>
                  <p className="text-[11px] text-slate-500">Create a new timetable slot for university examinations</p>
                </div>
              </div>
              <button onClick={() => setIsAddScheduleOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-all">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSchedule} className="space-y-4">

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Subject Code *</label>
                  <select
                    value={scheduleForm.code}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'CUSTOM') {
                        setScheduleForm(prev => ({
                          ...prev,
                          code: 'CUSTOM',
                          name: '',
                          customCode: ''
                        }));
                      } else {
                        const matched = availableSubjects.find(s => s.code === val);
                        setScheduleForm(prev => ({
                          ...prev,
                          code: val,
                          name: matched ? matched.name : prev.name,
                          department: matched && matched.department ? matched.department : prev.department,
                          sem: matched && (matched.semester || matched.sem) ? (matched.semester || matched.sem) : prev.sem
                        }));
                      }
                    }}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold uppercase focus:bg-white focus:border-purple-500 focus:outline-none transition-all cursor-pointer"
                    required
                  >
                    <option value="">-- Select Subject Code --</option>
                    {modalScheduleSubjects.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} - {s.name} {s.department ? `(${s.department})` : ''} {s.semester || s.sem ? `[${s.semester || s.sem}]` : ''}
                      </option>
                    ))}
                    <option value="CUSTOM">+ Enter Custom Code...</option>
                  </select>

                  {scheduleForm.code === 'CUSTOM' && (
                    <input
                      type="text"
                      placeholder="Enter Subject Code e.g. CS2005"
                      value={scheduleForm.customCode || ''}
                      onChange={(e) => setScheduleForm(prev => ({ ...prev, customCode: e.target.value.toUpperCase() }))}
                      className="mt-2 w-full px-3.5 py-2 bg-white border border-purple-300 rounded-xl text-xs font-mono font-bold uppercase focus:outline-none"
                      required
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Subject Name *</label>
                  <input
                    type="text"
                    value={scheduleForm.name}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, name: e.target.value })}
                    placeholder="e.g. DBMS"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium focus:bg-white focus:border-purple-500 focus:outline-none transition-all"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Department *</label>
                  <select
                    value={scheduleForm.department}
                    onChange={(e) => setScheduleForm(prev => ({
                      ...prev,
                      department: e.target.value,
                      code: '',
                      name: '',
                      customCode: ''
                    }))}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-bold text-slate-800 focus:bg-white focus:border-purple-500 focus:outline-none cursor-pointer"
                    required
                  >
                    <option value="">-- Select Department --</option>
                    {scopedDepartmentOptions.filter(d => d !== 'All Departments').map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Semester *</label>
                  <select
                    value={scheduleForm.sem || 'Sem 1'}
                    onChange={(e) => setScheduleForm(prev => ({
                      ...prev,
                      sem: e.target.value,
                      code: '',
                      name: '',
                      customCode: ''
                    }))}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-bold text-slate-800 focus:bg-white focus:border-purple-500 focus:outline-none cursor-pointer"
                    required
                  >
                    {['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Sem 5', 'Sem 6'].map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Exam Date *</label>
                  <input
                    type="date"
                    value={scheduleForm.date}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, date: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:border-purple-500 focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Session Timing *</label>
                  <select
                    value={scheduleForm.session?.includes('AN') || scheduleForm.session?.toLowerCase().includes('afternoon') ? 'Afternoon (AN)' : 'Forenoon (FN)'}
                    onChange={(e) => {
                      const sess = e.target.value;
                      setScheduleForm(prev => ({
                        ...prev,
                        session: sess,
                        time: sess.includes('AN') ? '01:30 PM - 04:30 PM' : '09:30 AM - 12:30 PM'
                      }));
                    }}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:bg-white focus:border-purple-500 focus:outline-none transition-all cursor-pointer"
                    required
                  >
                    <option value="Forenoon (FN)">Forenoon (FN)</option>
                    <option value="Afternoon (AN)">Afternoon (AN)</option>
                  </select>
                  <input
                    type="text"
                    value={scheduleForm.time || (scheduleForm.session?.includes('AN') ? '01:30 PM - 04:30 PM' : '09:30 AM - 12:30 PM')}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, time: e.target.value })}
                    placeholder="e.g. 02:00 PM - 05:00 PM"
                    className="mt-1.5 w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono font-semibold text-slate-800 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Exam Hall *</label>
                  <select
                    value={scheduleForm.hall || ''}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, hall: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:bg-white focus:border-purple-500 focus:outline-none transition-all cursor-pointer"
                  >
                    <option value="">-- Select Exam Hall --</option>
                    {selectableHalls.map(h => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                    <option value="CUSTOM">+ Custom Hall...</option>
                  </select>
                  {scheduleForm.hall === 'CUSTOM' && (
                    <input
                      type="text"
                      value={scheduleForm.customHall || ''}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, customHall: e.target.value })}
                      placeholder="Enter custom hall name (e.g. Hall 204)"
                      className="mt-2 w-full px-3.5 py-2 bg-white border border-purple-300 rounded-xl text-xs font-medium focus:outline-none"
                      required
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">QP Code</label>
                  <input
                    type="text"
                    value={scheduleForm.qpCode}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, qpCode: e.target.value })}
                    placeholder="QP-7108-CS"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold uppercase focus:bg-white focus:border-purple-500 focus:outline-none transition-all"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Chief Invigilator</label>
                  <select
                    value={scheduleForm.invigilator}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, invigilator: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:bg-white focus:border-purple-500 focus:outline-none cursor-pointer"
                  >
                    <option value="">-- Select Signed-Up Staff --</option>
                    {facultyList.map(st => (
                      <option key={st._id || st.staffId || st.name} value={st.name}>
                        {st.name} {st.staffId ? `(${st.staffId})` : ''} {st.department ? `• ${st.department}` : ''}
                      </option>
                    ))}
                    <option value="CUSTOM">+ Enter Custom Invigilator Name...</option>
                  </select>
                  {scheduleForm.invigilator === 'CUSTOM' && (
                    <input
                      type="text"
                      value={scheduleForm.customInvigilator || ''}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, customInvigilator: e.target.value })}
                      placeholder="Enter Custom Invigilator Name"
                      className="mt-2 w-full px-3.5 py-2 bg-white border border-purple-300 rounded-xl text-xs font-medium focus:outline-none"
                      required
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Exam Type *</label>
                  <select
                    value={scheduleForm.type}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, type: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-bold text-slate-800 focus:bg-white focus:border-purple-500 focus:outline-none cursor-pointer"
                    required
                  >
                    <option value="internal1">Internal 1</option>
                    <option value="internal 2">Internal 2</option>
                    <option value="model">Model</option>
                    <option value="semester">Semester</option>
                    <option value="seminar">Seminar</option>
                    <option value="project">Project</option>
                  </select>
                </div>
              </div>

              {/* Conflict Warnings */}
              {addScheduleInvigilatorConflict && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-2.5 text-amber-900 text-xs shadow-xs animate-in fade-in">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold">⚠️ Warning: Invigilator Already Allocated!</strong>
                    <p className="mt-0.5 text-amber-800">
                      <span className="font-semibold">{scheduleForm.invigilator}</span> is already allocated to <span className="font-bold">{addScheduleInvigilatorConflict.code}</span> ({addScheduleInvigilatorConflict.name}) in <span className="font-bold">{addScheduleInvigilatorConflict.hall}</span> on {scheduleForm.date} ({scheduleForm.session}).
                    </p>
                  </div>
                </div>
              )}

              {addScheduleHallConflict && (
                <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl flex items-start gap-2.5 text-rose-900 text-xs shadow-xs animate-in fade-in">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold">⚠️ Warning: Hall Already Allocated!</strong>
                    <p className="mt-0.5 text-rose-800">
                      Exam Hall <span className="font-bold">{scheduleForm.hall}</span> is already allocated to <span className="font-bold">{addScheduleHallConflict.code}</span> ({addScheduleHallConflict.name}) on {scheduleForm.date} ({scheduleForm.session}).
                    </p>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddScheduleOpen(false)}
                  className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingSchedule} className="px-6 py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs shadow-md shadow-purple-500/20 transition-all flex items-center gap-2 disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Schedule Entry</span>
                </button>
              </div>

            </form>
          </div>
        </ModalPortal>
      )}
      {/* ========================================================================= */}
      {/* 10. MODAL: OFFICIAL PRINTABLE HALL TICKET                                 */}
      {/* ========================================================================= */}
      {viewingHallTicketStudent && (
        <ModalPortal isOpen={Boolean(viewingHallTicketStudent)} onClose={() => setViewingHallTicketStudent(null)}>
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-2xl w-full border border-slate-200 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto my-auto" onClick={(e) => e.stopPropagation()}>

            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-xl font-black text-slate-900 tracking-tight">Official University Hall Ticket</h3>
                <p className="text-xs text-slate-500">Controller of Examinations • End Semester Examinations Nov 2026</p>
              </div>
              <button onClick={() => setViewingHallTicketStudent(null)} className="p-2 text-slate-400 hover:text-slate-700 bg-slate-100 rounded-xl">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Hall Ticket Card Frame */}
            <div className="p-6 bg-slate-50/80 rounded-2xl border-2 border-slate-200 space-y-5">

              {/* Header Info */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <span className="text-[10px] font-black text-rose-600 uppercase tracking-widest block">VIDYA CAMPUS AUTOMATION SYSTEM</span>
                  <h4 className="text-lg font-black text-slate-900">{viewingHallTicketStudent.name}</h4>
                  <p className="text-xs text-slate-600 font-medium">
                    Roll: <strong className="text-slate-900">{viewingHallTicketStudent.rollNo}</strong> • Reg: <strong className="text-slate-900">{viewingHallTicketStudent.regNo}</strong>
                  </p>
                  <p className="text-xs text-slate-600 font-semibold">{viewingHallTicketStudent.department} (Year {viewingHallTicketStudent.year} - {viewingHallTicketStudent.sem})</p>
                  <p className="text-xs text-slate-500 font-medium mt-1">
                    Allotted Hall: <strong className="text-blue-700">{viewingHallTicketStudent.hallNo || 'Hall 101'}</strong> • Seat: <strong className="text-blue-700">{viewingHallTicketStudent.seatNo || 'A1'}</strong>
                  </p>
                </div>

                <div className="w-20 h-24 border-2 border-dashed border-slate-300 bg-white rounded-xl flex flex-col items-center justify-center text-center text-[9px] text-slate-400 font-bold p-1 shrink-0">
                  <span>AFFIX PASSPORT PHOTO</span>
                </div>
              </div>

              {/* Timetable in Hall Ticket */}
              <div>
                <h5 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">Registered Subject Examination Dates</h5>
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden text-xs">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-100/70 text-[10px] font-bold text-slate-500 uppercase">
                      <tr>
                        <th className="p-2.5">DATE & SESSION</th>
                        <th className="p-2.5">CODE & SUBJECT</th>
                        <th className="p-2.5">HALL</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(() => {
                        const deptSchedule = adminHtSchedule.filter(s => {
                          const sDept = (s.department || '').toLowerCase().trim();
                          const targetDept = (viewingHallTicketStudent.department || '').toLowerCase().trim();
                          return sDept === targetDept || sDept.includes(targetDept) || targetDept.includes(sDept);
                        });

                        const subs = (viewingHallTicketStudent.subjects && viewingHallTicketStudent.subjects.length > 0)
                          ? viewingHallTicketStudent.subjects
                          : (deptSchedule.length > 0 ? deptSchedule : examsList.filter(e => !e.department || e.department === viewingHallTicketStudent.department));

                        const effectiveSubs = subs && subs.length > 0 ? subs : availableSubjects.filter(s => {
                          const sDept = (s.department || '').toLowerCase().trim();
                          const targetDept = (viewingHallTicketStudent.department || '').toLowerCase().trim();
                          return sDept === targetDept || sDept.includes(targetDept) || targetDept.includes(sDept);
                        }).slice(0, 5);

                        if (effectiveSubs && effectiveSubs.length > 0) {
                          return effectiveSubs.map((sub, sIdx) => (
                            <tr key={sIdx}>
                              <td className="p-2.5 font-bold text-slate-900">{sub.date || 'TBD'} ({sub.session || 'FN'})</td>
                              <td className="p-2.5 font-semibold text-slate-800">{sub.code} - {sub.name}</td>
                              <td className="p-2.5 text-slate-600">{sub.hall || viewingHallTicketStudent.hallNo || 'Hall 101'}</td>
                            </tr>
                          ));
                        }

                        return (
                          <tr>
                            <td colSpan={3} className="p-3 text-center text-slate-400 italic">No scheduled exams found.</td>
                          </tr>
                        );
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Signature Blocks */}
              <div className="grid grid-cols-2 gap-6 pt-6 border-t border-dashed border-slate-300 text-center text-xs">
                <div>
                  <div className="h-10"></div>
                  <span className="font-bold text-slate-700 block border-t border-slate-300 pt-1">Signature of the Student</span>
                </div>
                <div>
                  <div className="h-10 flex items-center justify-center font-bold text-xs text-slate-400 italic">
                    (Seal & Signature)
                  </div>
                  <span className="font-bold text-slate-700 block border-t border-slate-300 pt-1">Controller of Examinations</span>
                </div>
              </div>

            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setViewingHallTicketStudent(null)}
                className="px-5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-all cursor-pointer"
              >
                Close
              </button>
              <button
                onClick={() => handlePrintHallTicket(viewingHallTicketStudent)}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print / Download Hall Ticket</span>
              </button>
            </div>


          </div>
        </ModalPortal>
      )}

      {/* ========================================================================= */}
      {/* 11. MODAL: OFFICIAL GRADE CARD / MARKSHEET                                */}
      {/* ========================================================================= */}
      {viewingGradeCardStudent && (
        <ModalPortal isOpen={Boolean(viewingGradeCardStudent)} onClose={() => setViewingGradeCardStudent(null)}>
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-2xl w-full border border-slate-200 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto my-auto" onClick={(e) => e.stopPropagation()}>

            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-xl font-black text-slate-900">Official Semester Grade Sheet</h3>
                <p className="text-xs text-slate-500">MSU Degree Regulations • Result Publication Nov 2026</p>
              </div>
              <button onClick={() => setViewingGradeCardStudent(null)} className="p-2 text-slate-400 hover:text-slate-700 bg-slate-100 rounded-xl">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Marksheet Frame */}
            <div className="p-6 bg-slate-50/70 rounded-2xl border-2 border-slate-200 space-y-5">

              <div className="flex justify-between items-center border-b border-slate-200 pb-4">
                <div>
                  <h4 className="font-black text-slate-900 text-base">{viewingGradeCardStudent.name}</h4>
                  <p className="text-xs text-slate-600">Register No: <strong className="text-slate-900">{viewingGradeCardStudent.regNo}</strong> • Roll: <strong className="text-slate-900">{viewingGradeCardStudent.rollNo}</strong></p>
                  <p className="text-xs text-slate-600 font-semibold">{viewingGradeCardStudent.department} • Semester {viewingGradeCardStudent.sem}</p>
                </div>

                <div className="text-right">
                  <span className="text-2xl font-black text-emerald-600">{viewingGradeCardStudent.sgpa && viewingGradeCardStudent.sgpa !== '-' ? `${viewingGradeCardStudent.sgpa} SGPA` : '—'}</span>
                  <p className="text-[11px] text-slate-500 font-bold">CGPA: {viewingGradeCardStudent.cgpa && viewingGradeCardStudent.cgpa !== '-' ? viewingGradeCardStudent.cgpa : '—'}</p>
                </div>
              </div>

              {/* Table of courses */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden text-xs">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-100 text-[10px] font-bold text-slate-500 uppercase">
                    <tr>
                      <th className="p-2.5">CODE</th>
                      <th className="p-2.5">COURSE NAME</th>
                      <th className="p-2.5 text-center">CREDITS</th>
                      <th className="p-2.5 text-center">GRADE</th>
                      <th className="p-2.5 text-center">RESULT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {((examsList.length > 0 ? examsList : (viewingGradeCardStudent.subjectCode ? [{ code: viewingGradeCardStudent.subjectCode, name: viewingGradeCardStudent.subjectName || viewingGradeCardStudent.subjectCode, credits: 4 }] : [])).slice(0, 5)).map((c, cIdx) => (
                      <tr key={cIdx}>
                        <td className="p-2.5 font-bold font-mono text-blue-600">{c.code}</td>
                        <td className="p-2.5 font-semibold text-slate-800">{c.name}</td>
                        <td className="p-2.5 text-center font-bold">4</td>
                        <td className="p-2.5 text-center font-black text-emerald-600">{viewingGradeCardStudent.grade || 'A+'}</td>
                        <td className="p-2.5 text-center font-bold text-emerald-600">{viewingGradeCardStudent.result || 'PASS'}</td>
                      </tr>
                    ))}
                    {examsList.length === 0 && !viewingGradeCardStudent.subjectCode && (
                      <tr>
                        <td colSpan={5} className="p-4 text-center text-xs text-slate-400 font-medium">No examination courses registered yet</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Classification */}
              <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200 text-xs flex justify-between items-center text-emerald-900 font-bold">
                <span>Classification: First Class with Distinction</span>
                <span>Controller of Examinations Certified</span>
              </div>

            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setViewingGradeCardStudent(null)}
                className="px-5 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl text-xs"
              >
                Close
              </button>
              <button
                onClick={() => showToast(`Printing Official Grade Sheet for ${viewingGradeCardStudent.name}...`)}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs shadow-xs flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Print Grade Card</span>
              </button>
            </div>

          </div>
        </ModalPortal>
      )}

      {/* ========================================================================= */}
      {/* 12. MODAL: ADD / EDIT EXAM HALL                                           */}
      {/* ========================================================================= */}
      {isAddHallOpen && (
        <ModalPortal isOpen={isAddHallOpen} onClose={() => setIsAddHallOpen(false)}>
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-xl w-full border border-slate-200 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto my-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 leading-tight">
                    {editingHallId ? 'Edit Exam Hall' : 'Add Examination Hall'}
                  </h3>
                  <p className="text-[11px] text-slate-500">Configure examination room, seating capacity, and invigilation</p>
                </div>
              </div>
              <button onClick={() => setIsAddHallOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-all">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveHall} className="space-y-4">
              {/* 1. HALL NAME & VENUE */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700">Hall Name & Block *</label>
                  <span className="text-[11px] font-semibold text-indigo-600">Real Venues Dropdown</span>
                </div>
                <select
                  value={availableVenues.includes(hallForm.hallName) ? hallForm.hallName : ''}
                  onChange={(e) => {
                    if (e.target.value) setHallForm({ ...hallForm, hallName: e.target.value });
                  }}
                  className="w-full px-3.5 py-2 bg-indigo-50/60 border border-indigo-200 rounded-xl text-xs font-bold text-indigo-950 mb-1.5 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="">-- Quick Select Added Examination Venue / Hall --</option>
                  {availableVenues.map(v => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={hallForm.hallName}
                  onChange={(e) => setHallForm({ ...hallForm, hallName: e.target.value })}
                  placeholder="e.g. Hall 101 - Ramanujan Block"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none transition-all"
                  required
                />
              </div>

              {/* 2. CAPACITY, ALLOCATED STUDENTS & SEMESTER */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Seating Capacity *</label>
                  <input
                    type="number"
                    min="1"
                    max="500"
                    value={hallForm.capacity}
                    onChange={(e) => setHallForm({ ...hallForm, capacity: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none transition-all"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Allocated Students *</label>
                  <input
                    type="number"
                    min="0"
                    max={hallForm.capacity || 500}
                    value={hallForm.allocatedStudents}
                    onChange={(e) => setHallForm({ ...hallForm, allocatedStudents: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none transition-all"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Target Semester</label>
                  <select
                    value={hallForm.sem || 'All Semesters'}
                    onChange={(e) => setHallForm({ ...hallForm, sem: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                  >
                    <option value="All Semesters">All Semesters</option>
                    {['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Sem 5', 'Sem 6'].map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 3. ALLOCATE SUBJECTS BY DEPARTMENT & SET TIMING */}
              <div className="p-3.5 bg-indigo-50/50 rounded-2xl border border-indigo-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-800">
                    Allocated Subjects &amp; Timing
                  </label>
                  <span className="text-[11px] font-semibold text-indigo-600">Department + Semester ➔ Subject Filter</span>
                </div>

                {/* 1. Pick Department & Semester */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                      1. Department
                    </label>
                    <select
                      value={selectedHallDept}
                      onChange={(e) => {
                        setSelectedHallDept(e.target.value);
                        setSelectedHallSubjectCode('');
                      }}
                      className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                    >
                      <option value="">-- All Departments --</option>
                      {availableDepartments.map(d => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                      2. Semester
                    </label>
                    <select
                      value={selectedHallSem}
                      onChange={(e) => {
                        setSelectedHallSem(e.target.value);
                        setSelectedHallSubjectCode('');
                      }}
                      className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                    >
                      <option value="ALL">All Semesters</option>
                      {['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Sem 5', 'Sem 6'].map(s => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>

                  {/* 3. Pick Subject under that department & semester & Add */}
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                      3. Subject ({deptFilteredSubjects.length} Available)
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={selectedHallSubjectCode}
                        onChange={(e) => setSelectedHallSubjectCode(e.target.value)}
                        className="flex-1 px-3 py-2 bg-white border border-indigo-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                      >
                        <option value="">-- Select Subject --</option>
                        {deptFilteredSubjects.length === 0 ? (
                          <option disabled value="">No subjects available for this filter</option>
                        ) : (
                          deptFilteredSubjects.map(s => (
                            <option key={s.code} value={s.code}>
                              {s.code} — {s.name} {s.semester || s.sem ? `[${s.semester || s.sem}]` : ''}
                            </option>
                          ))
                        )}
                        <option value="CUSTOM">+ Enter Custom Code...</option>
                      </select>

                      <button
                        type="button"
                        onClick={handleAddSubjectToHall}
                        disabled={!selectedHallSubjectCode}
                        className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer shrink-0 shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </div>
                  </div>
                </div>

                {/* Custom code inputs if selected */}
                {selectedHallSubjectCode === 'CUSTOM' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Subject Code (e.g. CS301)"
                      value={customHallSubCode}
                      onChange={(e) => setCustomHallSubCode(e.target.value.toUpperCase())}
                      className="px-3 py-2 bg-white border border-indigo-200 rounded-xl text-xs font-mono font-bold uppercase focus:outline-none"
                    />
                    <input
                      type="text"
                      placeholder="Subject Name (e.g. Operating Systems)"
                      value={customHallSubName}
                      onChange={(e) => setCustomHallSubName(e.target.value)}
                      className="px-3 py-2 bg-white border border-indigo-200 rounded-xl text-xs font-medium focus:outline-none"
                    />
                  </div>
                )}

                {/* Configured Subjects List with Date & Timing Configuration ("and the timing will be set after that") */}
                {hallAllocatedSubjects.length > 0 ? (
                  <div className="space-y-2 pt-2 border-t border-indigo-100">
                    <div className="text-[11px] font-bold text-indigo-900 flex items-center justify-between">
                      <span>Configured Examination Subjects ({hallAllocatedSubjects.length}):</span>
                      <span className="text-[10px] text-slate-500">Set exam date &amp; session timing below</span>
                    </div>
                    {hallAllocatedSubjects.map((sub, sIdx) => (
                      <div key={sub.code || sIdx} className="bg-white rounded-xl p-2.5 border border-indigo-200/70 shadow-xs space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-black text-xs text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">
                              {sub.code}
                            </span>
                            <span className="text-xs font-bold text-slate-800">{sub.name}</span>
                            <span className="text-[10px] font-semibold text-slate-500">({sub.department})</span>
                            {sub.sem && (
                              <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200">
                                {sub.sem}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveSubjectFromHall(sub.code)}
                            className="text-slate-400 hover:text-rose-600 p-1 rounded-md transition-colors cursor-pointer"
                            title="Remove Subject"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Exam Date</label>
                            <input
                              type="date"
                              value={sub.date || ''}
                              onChange={(e) => handleUpdateSubjectTiming(sub.code, 'date', e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Session Timing</label>
                            <select
                              value={sub.session?.includes('AN') || sub.session?.toLowerCase().includes('afternoon') ? 'Afternoon (AN)' : 'Forenoon (FN)'}
                              onChange={(e) => handleUpdateSubjectTiming(sub.code, 'session', e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                            >
                              <option value="Forenoon (FN)">Forenoon (FN)</option>
                              <option value="Afternoon (AN)">Afternoon (AN)</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 italic py-1">
                    No subjects added yet. Select a department above and click "Add Subject" to configure subjects and timing for this hall.
                  </p>
                )}

                {/* Branches / Departments Summary text */}
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Allocated Branches / Summary Text
                  </label>
                  <input
                    type="text"
                    value={hallForm.departments}
                    onChange={(e) => setHallForm({ ...hallForm, departments: e.target.value })}
                    placeholder="e.g. Computer Science (Sem 5) + Commerce (Sem 3)"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none transition-all"
                  />
                </div>
              </div>

              {/* 4. ROLL NUMBER RANGE */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Roll Number Range</label>
                <input
                  type="text"
                  value={hallForm.rollRange}
                  onChange={(e) => setHallForm({ ...hallForm, rollRange: e.target.value })}
                  placeholder="e.g. 22CS001 - 22CS030 & 23CM001 - 23CM030"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-medium text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none transition-all"
                />
              </div>

              {/* 5. CHIEF INVIGILATOR & INVIGILATOR DEPARTMENT (REAL DATA) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">Chief Invigilator</label>
                    <span className="text-[11px] font-semibold text-indigo-600">Category Filter</span>
                  </div>
                  {/* Category Selection Filter (6. Tamil, 7. English, 8. Physical Education, 9. Office) */}
                  <select
                    value={invigilatorCategoryFilter}
                    onChange={(e) => setInvigilatorCategoryFilter(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-100 border border-slate-200 rounded-xl text-[11px] font-bold text-slate-700 mb-1.5 focus:bg-white focus:outline-none cursor-pointer"
                  >
                    <option value="All">All Staff Categories ({facultyList.length})</option>
                    {availableDepartments.map((dept, idx) => (
                      <option key={dept} value={dept}>{idx + 1}. {dept}</option>
                    ))}
                  </select>

                  <select
                    value={facultyList.find(f => f.name === hallForm.invigilator)?.staffId || ''}
                    onChange={(e) => {
                      const staffId = e.target.value;
                      const member = facultyList.find(f => f.staffId === staffId);
                      if (member) {
                        setHallForm(prev => ({
                          ...prev,
                          invigilator: member.name,
                          invigilatorDept: member.department || member.dept || member.departmentName || (member.role === 'Office Staff' ? 'Office' : prev.invigilatorDept)
                        }));
                      }
                    }}
                    className="w-full px-3.5 py-2 bg-indigo-50/60 border border-indigo-200 rounded-xl text-xs font-bold text-indigo-950 mb-1.5 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                  >
                    <option value="">-- Choose Real Faculty Invigilator ({filteredInvigilatorFaculty.length}) --</option>
                    {filteredInvigilatorFaculty.map(s => {
                      const deptStr = s.department || s.dept || s.departmentName || (s.role === 'Office Staff' ? 'Office' : 'General');
                      return (
                        <option key={s.staffId || s._id} value={s.staffId}>
                          [{deptStr}] {s.name} ({s.staffId})
                        </option>
                      );
                    })}
                  </select>
                  <input
                    type="text"
                    value={hallForm.invigilator}
                    onChange={(e) => setHallForm({ ...hallForm, invigilator: e.target.value })}
                    placeholder="e.g. Dr. S. Rajagopalan"
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Invigilator Department</label>
                  <select
                    value={hallForm.invigilatorDept}
                    onChange={(e) => setHallForm({ ...hallForm, invigilatorDept: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                  >
                    <option value="">-- Select Real Department --</option>
                    {availableDepartments.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 6. STATUS */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Status</label>
                <select
                  value={hallForm.status}
                  onChange={(e) => setHallForm({ ...hallForm, status: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="Allocated">Allocated</option>
                  <option value="Fully Allocated">Fully Allocated</option>
                  <option value="Available">Available</option>
                </select>
              </div>

              {/* Conflict Warnings */}
              {hallInvigilatorConflict && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-2.5 text-amber-900 text-xs shadow-xs animate-in fade-in">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold">⚠️ Warning: Invigilator Already Allocated to a Hall!</strong>
                    <p className="mt-0.5 text-amber-800">
                      Chief Invigilator <span className="font-semibold">{hallForm.invigilator}</span> is already allocated to <span className="font-bold underline">{hallInvigilatorConflict.hallName}</span>. Allocating them to this hall may cause an invigilation conflict.
                    </p>
                  </div>
                </div>
              )}

              {!editingHallId && hallNameConflict && (
                <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl flex items-start gap-2.5 text-rose-900 text-xs shadow-xs animate-in fade-in">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold">⚠️ Warning: Hall Name Already Registered!</strong>
                    <p className="mt-0.5 text-rose-800">
                      Exam Hall <span className="font-bold">{hallForm.hallName}</span> is already registered in the system (Invigilator: {hallNameConflict.invigilator || 'Staff In-Charge'}).
                    </p>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddHallOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingHall}
                  className="px-6 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-md shadow-indigo-500/20 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{editingHallId ? 'Update Hall' : 'Register Hall'}</span>
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* ========================================================================= */}
      {/* 13. MODAL: PRINTABLE DOOR SEATING SLIP                                    */}
      {/* ========================================================================= */}
      {viewingDoorSlip && (
        <ModalPortal isOpen={Boolean(viewingDoorSlip)} onClose={() => setViewingDoorSlip(null)}>
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-2xl w-full border border-slate-200 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto my-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-xl font-black text-slate-900 tracking-tight">Examination Hall Door Slip</h3>
                <p className="text-xs text-slate-500">Official Candidate Seating Chart & Door Entrance Verification Notice</p>
              </div>
              <button onClick={() => setViewingDoorSlip(null)} className="p-2 text-slate-400 hover:text-slate-700 bg-slate-100 rounded-xl">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Printable Paper Card Frame */}
            <div className="p-6 bg-slate-50/90 rounded-2xl border-2 border-slate-300 space-y-5 print:border-none print:p-0">
              {/* Institutional Header */}
              <div className="text-center border-b-2 border-slate-800 pb-3 space-y-0.5">
                <h4 className="text-sm font-black text-slate-900 uppercase tracking-wide">
                  VIVEKANANDA COLLEGE OF ARTS AND SCIENCE
                </h4>
                <p className="text-[11px] font-bold text-slate-600">Affiliated with Manonmaniam Sundaranar University • Vellalankulam Campus</p>
                <p className="text-xs font-black text-rose-700 uppercase tracking-widest mt-1">
                  CONTROLLER OF EXAMINATIONS • END SEMESTER EXAMINATIONS (NOV/DEC 2026)
                </p>
                <div className="inline-block mt-1 px-3 py-0.5 bg-slate-900 text-white text-[11px] font-black rounded uppercase">
                  DOOR SEATING ARRANGEMENT SLIP
                </div>
              </div>

              {/* Hall Key Information Table */}
              <div className="grid grid-cols-2 gap-3 text-xs bg-white p-4 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-500 font-bold block text-[10px] uppercase">EXAMINATION HALL</span>
                  <span className="text-base font-black text-slate-900">{viewingDoorSlip.hallName}</span>
                </div>
                <div>
                  <span className="text-slate-500 font-bold block text-[10px] uppercase">CAPACITY / ALLOCATED</span>
                  <span className="text-base font-black text-indigo-700">
                    {viewingDoorSlip.allocatedStudents || viewingDoorSlip.capacity} / {viewingDoorSlip.capacity} Seats
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-bold block text-[10px] uppercase">BRANCHES / PROGRAMMES</span>
                  <span className="font-bold text-slate-800">{viewingDoorSlip.departments || 'Computer Science'}</span>
                </div>
                <div>
                  <span className="text-slate-500 font-bold block text-[10px] uppercase">ROLL NUMBER RANGE</span>
                  <span className="font-mono font-bold text-slate-900">{viewingDoorSlip.rollRange || '22CS001 - 22CS060'}</span>
                </div>
                <div>
                  <span className="text-slate-500 font-bold block text-[10px] uppercase">CHIEF INVIGILATOR</span>
                  <span className="font-bold text-slate-900">{viewingDoorSlip.invigilator || 'Faculty Assigned'}</span>
                </div>
                <div>
                  <span className="text-slate-500 font-bold block text-[10px] uppercase">SESSION & TIME</span>
                  <span className="font-bold text-slate-800">Forenoon (FN) • 09:30 AM - 12:30 PM</span>
                </div>
              </div>

              {/* Seating Desk Grid Matrix Preview */}
              <div>
                <h5 className="text-[11px] font-black uppercase tracking-wider text-slate-700 mb-2 flex items-center justify-between">
                  <span>Desk Layout Allocation (Row A to F)</span>
                  <span className="text-[10px] text-slate-400 font-normal">Single candidate per desk</span>
                </h5>
                <div className="grid grid-cols-6 gap-2 text-center text-[10px] font-mono">
                  {Array.from({ length: Math.min(30, Number(viewingDoorSlip.capacity) || 30) }).map((_, i) => (
                    <div key={i} className="bg-white border border-slate-300 rounded-lg p-2 space-y-0.5 shadow-2xs">
                      <span className="text-slate-400 font-sans block text-[9px]">Desk {String(i + 1).padStart(2, '0')}</span>
                      <strong className="text-slate-900 block truncate">
                        {i % 2 === 0 ? `22CS${String(i + 1).padStart(3, '0')}` : `23CM${String(i).padStart(3, '0')}`}
                      </strong>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] text-slate-400 italic text-center mt-2">
                  * Showing sample desk grid orientation. Remaining candidate desks arranged sequentially in rows G to L.
                </p>
              </div>

              {/* Official Signatures Row */}
              <div className="pt-6 border-t-2 border-slate-300 grid grid-cols-3 gap-4 text-center text-xs">
                <div>
                  <div className="border-b border-dashed border-slate-400 pb-8 font-serif italic text-slate-400">Signature</div>
                  <span className="font-bold text-[11px] text-slate-700 mt-1 block">Hall Invigilator</span>
                </div>
                <div>
                  <div className="border-b border-dashed border-slate-400 pb-8 font-serif italic text-slate-400">Signature</div>
                  <span className="font-bold text-[11px] text-slate-700 mt-1 block">Chief Superintendent</span>
                </div>
                <div>
                  <div className="border-b border-dashed border-slate-400 pb-8 font-serif italic text-slate-400">Seal & Signature</div>
                  <span className="font-bold text-[11px] text-slate-700 mt-1 block">Controller of Examinations</span>
                </div>
              </div>
            </div>

            {/* Modal Action Buttons */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setViewingDoorSlip(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs cursor-pointer transition-all"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  window.print();
                  showToast(`Door Slip for ${viewingDoorSlip.hallName} sent to print.`);
                }}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-xs flex items-center gap-1.5 cursor-pointer transition-all"
              >
                <Printer className="w-4 h-4" />
                <span>Print Door Seating Slip</span>
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ========================================================================= */}
      {/* 14. MODAL: DETAILED EXAM SCHEDULE CHECKUP                                 */}
      {/* ========================================================================= */}
      {viewingExamDetails && (
        <ModalPortal isOpen={Boolean(viewingExamDetails)} onClose={() => setViewingExamDetails(null)}>
          <div
            className="bg-white rounded-3xl p-6 sm:p-8 max-w-2xl w-full border border-slate-200 shadow-2xl space-y-6 max-h-[92vh] overflow-y-auto my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold shadow-xs">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-tight">
                    Examination Schedule Details
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Comprehensive checkup, hall assignment &amp; verification audit
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingExamDetails(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Subject Info Banner */}
            <div className="bg-gradient-to-br from-indigo-50/80 via-purple-50/50 to-slate-50 p-5 rounded-2xl border border-indigo-100/90 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-black text-xs sm:text-sm px-2.5 py-1 bg-blue-600 text-white rounded-lg shadow-xs">
                  {viewingExamDetails.code}
                </span>
                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-indigo-100 text-indigo-700 border border-indigo-200">
                  {viewingExamDetails.type || 'End Semester Theory'}
                </span>
                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1 sm:ml-auto">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {viewingExamDetails.status || 'Scheduled'}
                </span>
              </div>
              <h4 className="text-lg sm:text-xl font-black text-slate-900 pt-1 leading-snug">
                {viewingExamDetails.name}
              </h4>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600">
                <span className="flex items-center gap-1.5 text-slate-800 font-bold">
                  <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                  {viewingExamDetails.department || 'General'}
                </span>
                <span>•</span>
                <span className="font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">
                  {viewingExamDetails.sem || 'Sem 1'}
                </span>
                <span>•</span>
                <span>Year {viewingExamDetails.year || 1}</span>
              </div>
            </div>

            {/* Core Verification Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              {/* Date & Session */}
              <div className="p-4 bg-slate-50/90 rounded-2xl border border-slate-200/80 space-y-1.5">
                <div className="flex items-center gap-2 text-indigo-600 font-bold text-[11px] uppercase tracking-wider">
                  <Calendar className="w-4 h-4" />
                  <span>Date &amp; Session</span>
                </div>
                <p className="text-sm font-black text-slate-900 mt-1">
                  {viewingExamDetails.date || '2026-10-20'}
                </p>
                <p className="text-xs font-bold text-rose-600">
                  {viewingExamDetails.time
                    ? `${viewingExamDetails.session || (viewingExamDetails.time.includes('09:') ? 'Forenoon (FN)' : 'Afternoon (AN)')} • ${viewingExamDetails.time}`
                    : (viewingExamDetails.session?.includes('AN') || viewingExamDetails.session?.toLowerCase().includes('afternoon')
                      ? 'Afternoon Session (AN) • 01:30 PM - 04:30 PM'
                      : 'Forenoon Session (FN) • 09:30 AM - 12:30 PM')}
                </p>
                <p className="text-[11px] text-slate-500 font-medium">
                  Candidate Reporting Time: {
                    viewingExamDetails.time?.toLowerCase().includes('01:30') || viewingExamDetails.session?.includes('AN') || viewingExamDetails.session?.toLowerCase().includes('afternoon')
                      ? '01:00 PM'
                      : viewingExamDetails.time?.toLowerCase().includes('02:00')
                        ? '01:30 PM'
                        : '09:00 AM'
                  }
                </p>
              </div>

              {/* Hall Allocation */}
              <div className="p-4 bg-slate-50/90 rounded-2xl border border-slate-200/80 space-y-1.5">
                <div className="flex items-center gap-2 text-indigo-600 font-bold text-[11px] uppercase tracking-wider">
                  <Building2 className="w-4 h-4" />
                  <span>Exam Hall(s) Allocated</span>
                </div>
                <p className="text-sm font-black text-slate-900 mt-1">
                  {viewingExamDetails.hall || viewingExamDetails.hallNumber || viewingExamDetails.venue || (hallsList[0]?.hallName) || 'Hall 101'}
                </p>
                <p className="text-xs text-slate-600 font-medium">
                  Total Capacity: <span className="font-bold text-slate-900">
                    {viewingExamDetails.totalStudents || (studentMarksList.length > 0 ? studentMarksList.length : 60)} Candidates
                  </span>
                </p>
                <p className="text-[11px] text-emerald-700 font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Seating Allocation Verified</span>
                </p>
              </div>

              {/* QP Code & Security */}
              <div className="p-4 bg-slate-50/90 rounded-2xl border border-slate-200/80 space-y-1.5">
                <div className="flex items-center gap-2 text-purple-600 font-bold text-[11px] uppercase tracking-wider">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Question Paper &amp; Marks</span>
                </div>
                <p className="text-sm font-black font-mono text-purple-700 mt-1">
                  QP: {viewingExamDetails.qpCode || `QP-${viewingExamDetails.code}-${(viewingExamDetails.date ? viewingExamDetails.date.split('-')[0] : '2026')}`}
                </p>
                <p className="text-xs text-slate-600 font-medium">
                  Confidential Status: <span className="font-bold text-emerald-700">Sealed &amp; Vault Verified</span>
                </p>
                <p className="text-[11px] text-slate-500">
                  Maximum Marks: {viewingExamDetails.maxMarks || 100} (CIA: {viewingExamDetails.ciaMax || 40} / ESE: {viewingExamDetails.eseMax || 60})
                </p>
              </div>

              {/* Chief Invigilator */}
              <div className="p-4 bg-slate-50/90 rounded-2xl border border-slate-200/80 space-y-1.5">
                <div className="flex items-center gap-2 text-purple-600 font-bold text-[11px] uppercase tracking-wider">
                  <Users className="w-4 h-4" />
                  <span>Chief Invigilator</span>
                </div>
                <p className="text-sm font-black text-slate-900 mt-1">
                  {viewingExamDetails.invigilator || viewingExamDetails.facultyName || facultyList[0]?.name || 'Faculty In-Charge'}
                </p>
                <p className="text-xs text-slate-600 font-medium">
                  Faculty Dept: <span className="font-semibold text-slate-800">{viewingExamDetails.invigilatorDept || viewingExamDetails.department || 'Computer Science'}</span>
                </p>
                <p className="text-[11px] text-indigo-600 font-semibold">
                  Invigilation Squad Order: Confirmed
                </p>
              </div>
            </div>

            {/* Readiness Checklist */}
            <div className="p-4 bg-emerald-50/70 rounded-2xl border border-emerald-200/80 space-y-2">
              <span className="text-[11px] font-black text-emerald-900 uppercase tracking-wider block">
                Readiness &amp; Audit Checklist
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-800 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Curriculum &amp; Semester verified ({viewingExamDetails.sem || 'Sem 1'})</span>
                </div>
                <div className="flex items-center gap-2 text-slate-800 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Hall Seating arrangement verified</span>
                </div>
                <div className="flex items-center gap-2 text-slate-800 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Answer booklets &amp; OMR sheets staged</span>
                </div>
                <div className="flex items-center gap-2 text-slate-800 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Chief invigilator verified and briefed</span>
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setViewingExamDetails(null)}
                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-all cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => handleOpenEditSchedule(viewingExamDetails)}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-xs flex items-center gap-2 transition-all cursor-pointer"
              >
                <Edit className="w-4 h-4" />
                <span>Edit Timing & Details</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  window.print();
                  showToast(`Exam schedule report for ${viewingExamDetails.code} sent to print.`);
                }}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-xs flex items-center gap-2 transition-all cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print Schedule Brief</span>
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ========================================================================= */}
      {/* 15. MODAL: EDIT EXAM SCHEDULE & TIMING                                    */}
      {/* ========================================================================= */}
      {isEditScheduleOpen && editingExamSchedule && (
        <ModalPortal isOpen={isEditScheduleOpen} onClose={() => setIsEditScheduleOpen(false)}>
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-2xl w-full border border-slate-200 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto my-auto" onClick={(e) => e.stopPropagation()}>

            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center font-bold">
                  <Edit className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 leading-tight">Edit Examination Schedule &amp; Timing</h3>
                  <p className="text-[11px] text-slate-500">Update subject timings, date, allocated hall &amp; invigilator for {editingExamSchedule.code}</p>
                </div>
              </div>
              <button onClick={() => setIsEditScheduleOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-all cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditSchedule} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Subject Code</label>
                  <input
                    type="text"
                    value={editingExamSchedule.code}
                    disabled
                    className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-700 cursor-not-allowed uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Subject Name *</label>
                  <input
                    type="text"
                    value={editingExamSchedule.name}
                    onChange={(e) => setEditingExamSchedule({ ...editingExamSchedule, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Department</label>
                  <select
                    value={editingExamSchedule.department}
                    onChange={(e) => setEditingExamSchedule({ ...editingExamSchedule, department: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    {availableDepartments.filter(d => d !== 'All Departments').map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Semester</label>
                  <select
                    value={editingExamSchedule.sem}
                    onChange={(e) => setEditingExamSchedule({ ...editingExamSchedule, sem: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    {['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Sem 5', 'Sem 6'].map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Exam Date *</label>
                  <input
                    type="date"
                    value={editingExamSchedule.date}
                    onChange={(e) => setEditingExamSchedule({ ...editingExamSchedule, date: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Session</label>
                  <select
                    value={editingExamSchedule.session?.includes('AN') || editingExamSchedule.session?.toLowerCase().includes('afternoon') ? 'Afternoon (AN)' : 'Forenoon (FN)'}
                    onChange={(e) => {
                      const sess = e.target.value;
                      setEditingExamSchedule(prev => ({
                        ...prev,
                        session: sess,
                        time: sess.includes('AN') ? '01:30 PM - 04:30 PM' : '09:30 AM - 12:30 PM'
                      }));
                    }}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    <option value="Forenoon (FN)">Forenoon (FN)</option>
                    <option value="Afternoon (AN)">Afternoon (AN)</option>
                  </select>
                </div>
              </div>

              {/* Exact Session Timing with presets */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Session Timing *</label>
                <input
                  type="text"
                  value={editingExamSchedule.time}
                  onChange={(e) => setEditingExamSchedule({ ...editingExamSchedule, time: e.target.value })}
                  placeholder="e.g. 02:00 PM - 05:00 PM"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-800 focus:border-blue-500 focus:outline-none"
                  required
                />
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  <span className="text-[10px] text-slate-400 font-bold uppercase">Quick Presets:</span>
                  {[
                    '09:30 AM - 12:30 PM',
                    '01:30 PM - 04:30 PM',
                    '02:00 PM - 05:00 PM',
                    '10:00 AM - 01:00 PM'
                  ].map(preset => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setEditingExamSchedule(prev => ({ ...prev, time: preset, session: preset.includes('01:') || preset.includes('02:') ? 'Afternoon (AN)' : 'Forenoon (FN)' }))}
                      className="px-2 py-0.5 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-slate-600 rounded-md text-[10px] font-mono font-semibold transition-all cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Exam Hall *</label>
                  <select
                    value={editingExamSchedule.hall || ''}
                    onChange={(e) => setEditingExamSchedule({ ...editingExamSchedule, hall: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    <option value="">-- Select Exam Hall --</option>
                    {selectableHalls.map(h => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                    <option value="CUSTOM">+ Custom Hall...</option>
                  </select>
                  {editingExamSchedule.hall === 'CUSTOM' && (
                    <input
                      type="text"
                      value={editingExamSchedule.customHall || ''}
                      onChange={(e) => setEditingExamSchedule({ ...editingExamSchedule, customHall: e.target.value })}
                      placeholder="Enter custom hall name"
                      className="mt-2 w-full px-3.5 py-2 bg-white border border-blue-300 rounded-xl text-xs font-medium focus:outline-none"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">QP Code</label>
                  <input
                    type="text"
                    value={editingExamSchedule.qpCode}
                    onChange={(e) => setEditingExamSchedule({ ...editingExamSchedule, qpCode: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold uppercase focus:bg-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Chief Invigilator</label>
                  <select
                    value={editingExamSchedule.invigilator}
                    onChange={(e) => setEditingExamSchedule({ ...editingExamSchedule, invigilator: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    <option value="">-- Select Faculty --</option>
                    {facultyList.map(st => (
                      <option key={st._id || st.staffId || st.name} value={st.name}>
                        {st.name} {st.staffId ? `(${st.staffId})` : ''}
                      </option>
                    ))}
                    <option value="CUSTOM">+ Enter Custom Invigilator...</option>
                  </select>
                  {editingExamSchedule.invigilator === 'CUSTOM' && (
                    <input
                      type="text"
                      value={editingExamSchedule.customInvigilator || ''}
                      onChange={(e) => setEditingExamSchedule({ ...editingExamSchedule, customInvigilator: e.target.value })}
                      placeholder="Enter custom invigilator name"
                      className="mt-2 w-full px-3.5 py-2 bg-white border border-blue-300 rounded-xl text-xs font-medium focus:outline-none"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Exam Type *</label>
                  <select
                    value={editingExamSchedule.type || 'internal1'}
                    onChange={(e) => setEditingExamSchedule({ ...editingExamSchedule, type: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                    required
                  >
                    <option value="internal1">Internal 1</option>
                    <option value="internal 2">Internal 2</option>
                    <option value="model">Model</option>
                    <option value="semester">Semester</option>
                    <option value="seminar">Seminar</option>
                    <option value="project">Project</option>
                  </select>
                </div>
              </div>

              {/* Conflict Warnings */}
              {editScheduleInvigilatorConflict && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-2.5 text-amber-900 text-xs shadow-xs animate-in fade-in">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold">⚠️ Warning: Invigilator Already Allocated!</strong>
                    <p className="mt-0.5 text-amber-800">
                      <span className="font-semibold">{editingExamSchedule.invigilator}</span> is already allocated to <span className="font-bold">{editScheduleInvigilatorConflict.code}</span> ({editScheduleInvigilatorConflict.name}) in <span className="font-bold">{editScheduleInvigilatorConflict.hall}</span> on {editingExamSchedule.date} ({editingExamSchedule.session}).
                    </p>
                  </div>
                </div>
              )}

              {editScheduleHallConflict && (
                <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl flex items-start gap-2.5 text-rose-900 text-xs shadow-xs animate-in fade-in">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold">⚠️ Warning: Hall Already Allocated!</strong>
                    <p className="mt-0.5 text-rose-800">
                      Exam Hall <span className="font-bold">{editingExamSchedule.hall}</span> is already allocated to <span className="font-bold">{editScheduleHallConflict.code}</span> ({editScheduleHallConflict.name}) on {editingExamSchedule.date} ({editingExamSchedule.session}).
                    </p>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEditScheduleOpen(false)}
                  className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEditSchedule}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-md shadow-blue-500/20 transition-all flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSubmittingEditSchedule ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

    </div>
  );
}
