import React, { useState, useEffect, useMemo } from 'react';
import { API_BASE, BACKEND_URL } from '../apiConfig';
import { createPortal } from 'react-dom';
import {
  Calendar,
  Clock,
  Building2,
  Users,
  BookOpen,
  Download,
  Printer,
  Plus,
  Edit,
  Search,
  CheckCircle2,
  X,
  Layers,
  Coffee,
  Utensils,
  ShieldCheck,
  Save,
  Pencil,
  GraduationCap,
  Sparkles,
  UserCheck,
  RefreshCw,
  AlertTriangle
} from 'lucide-react';
import ModalPortal from './ModalPortal';

// API_BASE imported from apiConfig

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const normalizeDepartment = (department) => {
  const normalized = String(department || '').trim().toLowerCase();
  return normalized === 'ai' || normalized === 'artificial intelligence'
    ? 'artificial intelligence'
    : normalized;
};

const departmentsMatch = (first, second) => {
  const a = normalizeDepartment(first);
  const b = normalizeDepartment(second);
  return Boolean(a && b && (a === b || a.includes(b) || b.includes(a)));
};

const DEFAULT_FACULTY_PERIODS = [
  { slot: 1, time: '09:30 AM - 10:30 AM' },
  { slot: 2, time: '10:30 AM - 11:20 AM' },
  { slot: 3, time: '11:30 AM - 12:20 PM' },
  { slot: 4, time: '12:20 PM - 01:00 PM' },
  { slot: 5, time: '01:30 PM - 02:15 PM' },
  { slot: 6, time: '02:15 PM - 03:00 PM' },
];

const DEFAULT_CLASS_PERIODS = [
  { slot: 1, time: '09:30 AM - 10:30 AM' },
  { slot: 2, time: '10:30 AM - 11:20 AM' },
  { slot: 3, time: '11:30 AM - 12:20 PM' },
  { slot: 4, time: '12:20 PM - 01:00 PM' },
  { slot: 5, time: '01:30 PM - 02:15 PM' },
  { slot: 6, time: '02:15 PM - 03:00 PM' },
];

const DEFAULT_BREAK_TIMINGS = {
  tea: '11:20 AM - 11:30 AM (Break)',
  lunch: '01:00 PM - 01:30 PM (Lunch)'
};

const FACULTY_PERIODS = DEFAULT_FACULTY_PERIODS;

const INITIAL_SCHEDULES = {};

const DEFAULT_CLASS_METRICS = {
  weeklyPeriods: '36 Hours',
  weeklyPeriodsSub: '6 Periods / Day × 6 Days',
  smartClassrooms: '18 Rooms',
  smartClassroomsSub: 'Projector Enabled',
  activeLabs: '8 Labs',
  activeLabsSub: 'Hardware & Software',
  facultyConflicts: '0 Clashes',
  facultyConflictsSub: '100% Conflict-Free'
};

const COLOR_MAP = {
  theory: 'blue',
  lab: 'emerald',
  elective: 'rose',
  tutorial: 'amber',
  library: 'teal',
  project: 'purple',
  sports: 'emerald',
  'part-time': 'orange',
  combined: 'violet'
};

export default function TimetableManagement({ user }) {
  const isSuperAdmin = user?.role === 'Super Admin' || user?.isSuperAdmin || JSON.parse(sessionStorage.getItem('vcas_user') || '{}')?.role === 'Super Admin';
  // Navigation: 'faculty' (Assigned Faculty Timetable) vs 'class' (Class / Section View)
  // Super Admins land on the complete class/department timetable instead of a single staff member.
  const [viewMode, setViewMode] = useState(() => (isSuperAdmin ? 'class' : 'faculty'));

  // Period Timings State (Admin Configurable & Persistent in localStorage)
  const [facultyPeriods, setFacultyPeriods] = useState(() => {
    try {
      const saved = localStorage.getItem('vcas_faculty_period_timings');
      if (saved) {
        let parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          parsed = parsed.filter(p => p.slot <= 6);
          if (!parsed.some(p => p.slot === 6)) {
            parsed.push({ slot: 6, time: '02:15 PM - 03:00 PM' });
          }
          return parsed;
        }
      }
      return DEFAULT_FACULTY_PERIODS;
    } catch {
      return DEFAULT_FACULTY_PERIODS;
    }
  });

  const [classPeriods, setClassPeriods] = useState(() => {
    try {
      const saved = localStorage.getItem('vcas_class_period_timings');
      if (saved) {
        let parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          parsed = parsed.filter(p => p.slot <= 6);
          if (!parsed.some(p => p.slot === 6)) {
            parsed.push({ slot: 6, time: '02:15 PM - 03:00 PM' });
          }
          return parsed;
        }
      }
      return DEFAULT_CLASS_PERIODS;
    } catch {
      return DEFAULT_CLASS_PERIODS;
    }
  });

  const [breakTimings, setBreakTimings] = useState(() => {
    try {
      const saved = localStorage.getItem('vcas_break_timings');
      return saved ? JSON.parse(saved) : DEFAULT_BREAK_TIMINGS;
    } catch {
      return DEFAULT_BREAK_TIMINGS;
    }
  });

  // Modal State for Editing Period Timings
  const [isEditTimingsOpen, setIsEditTimingsOpen] = useState(false);
  const [activeTimingTab, setActiveTimingTab] = useState('faculty'); // 'faculty' | 'class' | 'breaks'
  const [tempFacultyPeriods, setTempFacultyPeriods] = useState(DEFAULT_FACULTY_PERIODS);
  const [tempClassPeriods, setTempClassPeriods] = useState(DEFAULT_CLASS_PERIODS);
  const [tempBreakTimings, setTempBreakTimings] = useState(DEFAULT_BREAK_TIMINGS);

  const handleOpenEditTimings = (tab) => {
    setActiveTimingTab(tab || (viewMode === 'faculty' ? 'faculty' : 'class'));
    const cleanFaculty = facultyPeriods.filter(p => p.slot <= 6);
    if (!cleanFaculty.some(p => p.slot === 6)) {
      cleanFaculty.push({ slot: 6, time: '02:15 PM - 03:00 PM' });
    }
    const cleanClass = classPeriods.filter(p => p.slot <= 6);
    if (!cleanClass.some(p => p.slot === 6)) {
      cleanClass.push({ slot: 6, time: '02:15 PM - 03:00 PM' });
    }
    setTempFacultyPeriods(cleanFaculty);
    setTempClassPeriods(cleanClass);
    setTempBreakTimings(breakTimings);
    setIsEditTimingsOpen(true);
  };

  const handleSavePeriodTimings = (e) => {
    if (e) e.preventDefault();
    const cleanFaculty = tempFacultyPeriods.filter(p => p.slot <= 6);
    const cleanClass = tempClassPeriods.filter(p => p.slot <= 6);
    setFacultyPeriods(cleanFaculty);
    setClassPeriods(cleanClass);
    setBreakTimings(tempBreakTimings);
    try {
      localStorage.setItem('vcas_faculty_period_timings', JSON.stringify(cleanFaculty));
      localStorage.setItem('vcas_class_period_timings', JSON.stringify(cleanClass));
      localStorage.setItem('vcas_break_timings', JSON.stringify(tempBreakTimings));
    } catch (err) {
      console.error('Failed to save period timings:', err);
    }
    setIsEditTimingsOpen(false);
    showToast('✓ Period timings updated successfully!');
  };

  const handleResetPeriodTimings = () => {
    if (window.confirm('Reset all period timings to college defaults?')) {
      setTempFacultyPeriods(DEFAULT_FACULTY_PERIODS);
      setTempClassPeriods(DEFAULT_CLASS_PERIODS);
      setTempBreakTimings(DEFAULT_BREAK_TIMINGS);
      setFacultyPeriods(DEFAULT_FACULTY_PERIODS);
      setClassPeriods(DEFAULT_CLASS_PERIODS);
      setBreakTimings(DEFAULT_BREAK_TIMINGS);
      localStorage.removeItem('vcas_faculty_period_timings');
      localStorage.removeItem('vcas_class_period_timings');
      localStorage.removeItem('vcas_break_timings');
      setIsEditTimingsOpen(false);
      showToast('Period timings restored to defaults.');
    }
  };

  const getPeriodTime = (slotNum, mode = viewMode) => {
    if (mode === 'faculty') {
      const p = facultyPeriods.find(item => item.slot === Number(slotNum));
      return p ? p.time : '';
    } else {
      const p = classPeriods.find(item => item.slot === Number(slotNum));
      return p ? p.time : '';
    }
  };

  // Live Database Timetables & Staff State
  const [staffList, setStaffList] = useState([]);
  const [allTimetables, setAllTimetables] = useState([]);
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [facultySchedule, setFacultySchedule] = useState({});
  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [isSavingSlot, setIsSavingSlot] = useState(false);

  // Class Schedules Matrix State
  const [schedules, setSchedules] = useState(() => {
    try {
      const saved = localStorage.getItem('vcas_class_schedules');
      return saved ? JSON.parse(saved) : INITIAL_SCHEDULES;
    } catch {
      return INITIAL_SCHEDULES;
    }
  });
  const [availableDepartments, setAvailableDepartments] = useState([]);
  const [availableSubjects, setAvailableSubjects] = useState([]);
  const [availableRooms, setAvailableRooms] = useState([]);
  const [selectedFacultyDepartment, setSelectedFacultyDepartment] = useState('All');
  const [selectedFacultyYear, setSelectedFacultyYear] = useState('All');
  const [selectedDept, setSelectedDept] = useState('');
  const [selectedYear, setSelectedYear] = useState(1);
  const [selectedSem, setSelectedSem] = useState('Sem 1');
  const [selectedSection, setSelectedSection] = useState('Section A');
  const [selectedVenue, setSelectedVenue] = useState('');

  // Class Metrics State (Admin Editable)
  const [classMetrics, setClassMetrics] = useState(() => {
    try {
      const saved = localStorage.getItem('vcas_class_schedule_metrics');
      return saved ? JSON.parse(saved) : DEFAULT_CLASS_METRICS;
    } catch {
      return DEFAULT_CLASS_METRICS;
    }
  });
  const [isEditMetricsOpen, setIsEditMetricsOpen] = useState(false);
  const [tempMetrics, setTempMetrics] = useState(DEFAULT_CLASS_METRICS);

  // Modals & Notifications
  const [isEditSlotOpen, setIsEditSlotOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);
  const [editingInitialSlot, setEditingInitialSlot] = useState(null);

  // Slot Form State
  const [slotForm, setSlotForm] = useState({
    day: 'Monday',
    period: 1,
    year: 1,
    code: '',
    name: '',
    faculty: '',
    room: '',
    type: 'theory',
    isContinuousLab: false,
    continuousHours: 3,
    partTimeSchedule: 'before-break',
    combinedDept: '',
    combinedYear: ''
  });

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Lock background scroll when modal is open
  useEffect(() => {
    const isAnyModalOpen = Boolean(isEditSlotOpen || isPrintModalOpen || isEditMetricsOpen);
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
  }, [isEditSlotOpen, isPrintModalOpen, isEditMetricsOpen]);

  // Fetch all staff members & live timetables on mount
  const fetchStaffAndTimetables = async () => {
    try {
      const [sRes, tRes, dRes, subRes, cRes] = await Promise.all([
        fetch(`${API_BASE}/staff`),
        fetch(`${API_BASE}/timetable`),
        fetch(`${API_BASE}/departments`).catch(() => null),
        fetch(`${API_BASE}/subjects`).catch(() => null),
        fetch(`${API_BASE}/classes`).catch(() => null)
      ]);
      const sData = await sRes.json();
      const tData = await tRes.json();

      const staffArr = sData?.data || [];
      setStaffList(staffArr);

      const timetablesArr = tData?.timetables || [];
      setAllTimetables(timetablesArr);

      if (dRes && dRes.ok) {
        const dData = await dRes.json();
        const rawDepts = dData?.departments || dData?.data || (Array.isArray(dData) ? dData : []);
        const deptList = rawDepts
          .map(d => (typeof d === 'string' ? d : d.name || d.departmentName))
          .filter(Boolean);
        const finalDepts = Array.from(new Set(deptList));
        setAvailableDepartments(finalDepts);
        if (finalDepts.length > 0) {
          // Prefer CSE (Computer Science) for the default full class timetable view when available.
          const preferredDept = isSuperAdmin
            ? (finalDepts.find(d => /(^|\b)(cse|computer\s*science)/i.test(d)) || finalDepts[0])
            : finalDepts[0];
          setSelectedDept(prev => (prev && finalDepts.includes(prev) ? prev : preferredDept));
        } else {
          setSelectedDept('');
        }
      } else {
        console.error('Failed to load registered departments for timetable.');
        setAvailableDepartments([]);
        setSelectedDept('');
      }

      if (subRes && subRes.ok) {
        const subData = await subRes.json();
        const rawSubs = subData?.subjects || subData?.data || (Array.isArray(subData) ? subData : []);
        setAvailableSubjects(rawSubs);
      }

      // Collect real-time venues from backend classes, custom exam halls, and stored timetables
      let roomList = [];
      if (cRes && cRes.ok) {
        const cData = await cRes.json();
        const classes = cData?.classes || cData?.data || (Array.isArray(cData) ? cData : []);
        roomList = classes.map(c => c.room).filter(Boolean);
      }
      try {
        const customHalls = localStorage.getItem('vcas_custom_exam_halls');
        if (customHalls) {
          const parsed = JSON.parse(customHalls);
          const hallNames = parsed.map(h => typeof h === 'string' ? h : h.name || h.hallName || h.room).filter(Boolean);
          roomList = [...roomList, ...hallNames];
        }
      } catch (e) { }
      const combinedRooms = Array.from(new Set(roomList));
      setAvailableRooms(combinedRooms);

      // Auto-select staff: prefer one who already has timetable data, or first staff
      if (!selectedStaffId && staffArr.length > 0) {
        const staffWithTimetable = timetablesArr.find(t => {
          if (!t.schedule) return false;
          const s = t.schedule instanceof Map ? Object.fromEntries(t.schedule) : t.schedule;
          return Object.values(s).some(day => day && Object.keys(day).length > 0);
        });

        if (staffWithTimetable) {
          setSelectedStaffId(staffWithTimetable.staffId);
        } else {
          setSelectedStaffId(staffArr[0].staffId);
        }
      }
    } catch (err) {
      console.error('Failed to load staff/timetables:', err);
    }
  };

  useEffect(() => {
    fetchStaffAndTimetables();
  }, []);

  // Fetch the selected staff member's timetable for the active department/year filters.
  const fetchSelectedStaffTimetable = async (staffId) => {
    if (!staffId) return;
    try {
      setLoadingSchedule(true);
      const params = new URLSearchParams();
      if (selectedFacultyDepartment !== 'All') params.set('department', selectedFacultyDepartment);
      if (selectedFacultyYear !== 'All') params.set('year', selectedFacultyYear);
      const query = params.toString();
      const res = await fetch(`${API_BASE}/timetable/staff/${encodeURIComponent(staffId)}${query ? `?${query}` : ''}`);
      const data = await res.json();
      if (data?.success && data?.schedule) {
        const sched = data.schedule instanceof Map ? Object.fromEntries(data.schedule) : data.schedule;
        setFacultySchedule(sched || {});
      } else {
        setFacultySchedule({});
      }
    } catch (err) {
      console.error('Error fetching timetable for staff:', err);
      setFacultySchedule({});
    } finally {
      setLoadingSchedule(false);
    }
  };

  useEffect(() => {
    if (selectedStaffId) {
      fetchSelectedStaffTimetable(selectedStaffId);
    } else {
      setFacultySchedule({});
    }
  }, [selectedStaffId, selectedFacultyDepartment, selectedFacultyYear]);

  // Current selected staff object
  const currentStaff = useMemo(() => {
    return staffList.find(s => s.staffId === selectedStaffId) || null;
  }, [staffList, selectedStaffId]);

  // Filter staff by department and by study year assignments.
  const filteredStaffList = useMemo(() => {
    return staffList.filter(s => {
      const dept = String(s.department || s.dept || s.departmentName || '').toLowerCase();
      const matchesDepartment = selectedFacultyDepartment === 'All'
        || departmentsMatch(dept, selectedFacultyDepartment);
      if (!matchesDepartment) return false;
      if (selectedFacultyYear === 'All') return true;
      return allTimetables.some(t => (
        t.staffId === s.staffId
        && Number(t.year) === Number(selectedFacultyYear)
        && (selectedFacultyDepartment === 'All'
          || departmentsMatch(t.department, selectedFacultyDepartment))
      ));
    });
  }, [staffList, allTimetables, selectedFacultyDepartment, selectedFacultyYear]);

  useEffect(() => {
    if (filteredStaffList.length === 0) {
      if (selectedStaffId) setSelectedStaffId('');
      return;
    }
    if (!filteredStaffList.some(staff => staff.staffId === selectedStaffId)) {
      setSelectedStaffId(filteredStaffList[0].staffId);
    }
  }, [filteredStaffList, selectedStaffId]);

  // Helper to count assigned slots for any staff member
  const getStaffAssignedCount = (staffId) => {
    return allTimetables
      .filter(item => item.staffId === staffId
        && (selectedFacultyYear === 'All' || Number(item.year) === Number(selectedFacultyYear))
        && (selectedFacultyDepartment === 'All'
          || departmentsMatch(item.department, selectedFacultyDepartment)))
      .reduce((total, item) => {
        const sched = item.schedule instanceof Map ? Object.fromEntries(item.schedule) : item.schedule;
        return total + Object.values(sched || {}).reduce((dayTotal, day) => (
          dayTotal + (day && typeof day === 'object' ? Object.keys(day).length : 0)
        ), 0);
      }, 0);
  };

  // Derive list of all known subjects from database and existing timetable records
  // Derive list of ONLY the real added subjects and codes from the database
  const allKnownSubjects = useMemo(() => {
    const list = [];
    const seen = new Set();

    // Strictly from database /api/subjects (only real added subjects)
    availableSubjects.forEach(s => {
      const code = (s.code || s.subjectCode || '').trim().toUpperCase();
      const name = (s.name || s.subjectName || '').trim();
      if (code && !seen.has(code)) {
        seen.add(code);
        list.push({
          code,
          name: name || code,
          type: (s.type && s.type.toLowerCase().includes('lab')) ? 'lab' : 'theory',
          department: s.department || '',
          faculty: s.faculty || ''
        });
      }
    });

    return list;
  }, [availableSubjects]);

  const getSubjectName = (slot) => {
    if (!slot) return '';
    const code = String(slot.code || '').trim().toUpperCase();
    return slot.name
      || slot.subjectName
      || allKnownSubjects.find(subject => subject.code === code)?.name
      || '';
  };

  // Derive list of ONLY the real classrooms added by staff or admin
  const allVenues = useMemo(() => {
    const set = new Set();
    // 1. From database classes & rooms
    availableRooms.forEach(r => {
      if (r && typeof r === 'string' && r.trim()) set.add(r.trim());
    });
    // 2. From allTimetables (assigned by staff/admin)
    allTimetables.forEach(t => {
      const sched = t.schedule instanceof Map ? Object.fromEntries(t.schedule) : (t.schedule || {});
      Object.values(sched).forEach(day => {
        if (day && typeof day === 'object') {
          Object.values(day).forEach(slot => {
            if (slot?.room && typeof slot.room === 'string' && slot.room.trim()) {
              set.add(slot.room.trim());
            }
          });
        }
      });
    });
    // 3. From custom added venues in localStorage
    try {
      const custom = JSON.parse(localStorage.getItem('vcas_custom_venues') || '[]');
      if (Array.isArray(custom)) {
        custom.forEach(v => {
          if (v && typeof v === 'string' && v.trim()) set.add(v.trim());
        });
      }
    } catch (e) { }

    const result = Array.from(set);
    return result;
  }, [availableRooms, allTimetables]);

  // Derive count and list of assigned classrooms
  const assignedRoomsList = useMemo(() => {
    const set = new Set();
    allTimetables.forEach(t => {
      const sched = t.schedule instanceof Map ? Object.fromEntries(t.schedule) : (t.schedule || {});
      Object.values(sched).forEach(day => {
        if (day && typeof day === 'object') {
          Object.values(day).forEach(slot => {
            if (slot?.room && typeof slot.room === 'string' && slot.room.trim()) {
              set.add(slot.room.trim());
            }
          });
        }
      });
    });
    return Array.from(set);
  }, [allTimetables]);

  // Get active schedule for Class View: aggregates live assigned slots across faculty + class overrides
  const activeClassSchedule = useMemo(() => {
    const userDeptSchedule = schedules[selectedDept]?.[selectedYear] || {};

    // Aggregate live faculty slots from allTimetables
    const aggregated = {};
    DAYS.forEach(day => {
      aggregated[day] = {};
    });

    const assignedForSelectedYear = allTimetables.filter(t => (
      Number(t.year) === Number(selectedYear)
      && departmentsMatch(t.department, selectedDept)
    ));
    const schedulesToAggregate = assignedForSelectedYear.length > 0
      ? assignedForSelectedYear
      : allTimetables.filter(t => t.isLegacy);

    schedulesToAggregate.forEach(t => {
      const staffMember = staffList.find(s => s.staffId === t.staffId);
      const staffLabel = staffMember?.name ? `${staffMember.name} (${t.staffId})` : (t.staffId || 'Faculty');
      const sched = t.schedule instanceof Map ? Object.fromEntries(t.schedule) : (t.schedule || {});

      Object.entries(sched).forEach(([day, daySlots]) => {
        if (daySlots && typeof daySlots === 'object') {
          Object.entries(daySlots).forEach(([periodNum, slot]) => {
            if (slot && slot.code) {
              if (!aggregated[day]) aggregated[day] = {};
              aggregated[day][periodNum] = {
                ...slot,
                faculty: slot.faculty || staffLabel,
                color: slot.color || COLOR_MAP[slot.type] || 'blue'
              };
            }
          });
        }
      });
    });

    // Merge: custom class schedule overrides aggregated slots
    const merged = {};
    DAYS.forEach(day => {
      merged[day] = {
        ...(aggregated[day] || {}),
        ...(userDeptSchedule[day] || {})
      };
    });

    return merged;
  }, [schedules, selectedDept, selectedYear, allTimetables, staffList]);

  // Open Edit Slot Modal (supports both Faculty Mode and Class Mode)
  const handleOpenEditSlot = (day, periodNum, currentSlot) => {
    const defaultFaculty = viewMode === 'faculty'
      ? (currentStaff?.name ? `${currentStaff.name} (${currentStaff.staffId})` : selectedStaffId)
      : (currentSlot?.faculty || '');

    setEditingInitialSlot(currentSlot || null);

    const initialYear = Number(currentSlot?.year || (selectedFacultyYear !== 'All' ? selectedFacultyYear : (selectedYear || 1)));

    const isLab = Boolean(currentSlot?.type === 'lab' || currentSlot?.name?.toLowerCase().includes('lab'));
    setSlotForm({
      day,
      period: periodNum,
      year: initialYear,
      department: currentSlot?.department || '',
      code: currentSlot?.code || '',
      name: currentSlot?.name || '',
      faculty: currentSlot?.faculty || defaultFaculty || '',
      room: currentSlot?.room || (allVenues[0] || ''),
      type: currentSlot?.type || (isLab ? 'lab' : 'theory'),
      isContinuousLab: Boolean(currentSlot?.isContinuousLab || isLab),
      continuousHours: Number(currentSlot?.labHours) || 3,
      partTimeSchedule: currentSlot?.partTimeSchedule || 'before-break',
      combinedDept: currentSlot?.combinedDept || '',
      combinedYear: currentSlot?.combinedYear || ''
    });
    setIsEditSlotOpen(true);
  };

  // Real-time conflict checks for the Slot Modal in TimetableManagement
  const slotConflictInfo = useMemo(() => {
    if (!isEditSlotOpen) return null;
    const targetPeriod = Number(slotForm.period);
    const targetDay = slotForm.day;
    const targetRoom = (slotForm.room || '').trim().toLowerCase();
    const targetFaculty = (slotForm.faculty || '').trim();
    const targetStaffId = viewMode === 'faculty'
      ? selectedStaffId
      : (staffList.find(s => `${s.name} (${s.staffId})` === slotForm.faculty)?.staffId || slotForm.faculty);

    let periodClash = null;
    let roomClash = null;
    let classPeriodClash = null;
    let facultyReallocationNotice = null;

    // 1. Check if period is already assigned in class view
    if (viewMode === 'class') {
      const existingSlot = activeClassSchedule[targetDay]?.[targetPeriod];
      if (existingSlot && existingSlot.code) {
        const isEditingSame = editingInitialSlot && (editingInitialSlot.code === existingSlot.code);
        if (!isEditingSame) {
          classPeriodClash = {
            subject: `${existingSlot.code} (${existingSlot.name})`,
            faculty: existingSlot.faculty || 'Faculty Member',
            room: existingSlot.room || 'Classroom'
          };
        }
      }
    }

    // 2. Check if this faculty already has this period allocated
    if (targetStaffId) {
      if (viewMode === 'faculty') {
        const currentAssigned = facultySchedule[targetDay]?.[String(targetPeriod)];
        if (currentAssigned && currentAssigned.code && (!editingInitialSlot || editingInitialSlot.code !== currentAssigned.code)) {
          facultyReallocationNotice = {
            facultyName: currentStaff?.name || selectedStaffId,
            code: currentAssigned.code,
            name: currentAssigned.name,
            room: currentAssigned.room
          };
        }
      }

      const clash = allTimetables.find(t => {
        const matchesStaff = (t.staffId === targetStaffId) || (targetFaculty && targetFaculty.includes(t.staffId));
        if (!matchesStaff) return false;

        const sched = t.schedule instanceof Map ? Object.fromEntries(t.schedule) : (t.schedule || {});
        const daySched = sched[targetDay] || {};
        const existing = daySched[String(targetPeriod)];
        if (!existing || !existing.code) return false;

        if (viewMode === 'faculty' && t.staffId === selectedStaffId) {
          return false;
        }
        return true;
      });

      if (clash) {
        const sched = clash.schedule instanceof Map ? Object.fromEntries(clash.schedule) : (clash.schedule || {});
        const existing = sched[targetDay]?.[String(targetPeriod)];
        const staffObj = staffList.find(s => s.staffId === clash.staffId);
        periodClash = {
          facultyName: staffObj?.name || clash.staffName || targetFaculty || clash.staffId,
          code: existing?.code,
          name: existing?.name,
          room: existing?.room
        };
      }
    }

    // 3. Check if room/hall is already occupied by someone else at this period & day
    if (targetRoom) {
      const clash = allTimetables.find(t => {
        if (viewMode === 'faculty' && t.staffId === selectedStaffId) return false;
        const sched = t.schedule instanceof Map ? Object.fromEntries(t.schedule) : (t.schedule || {});
        const existing = sched[targetDay]?.[String(targetPeriod)];
        return existing && existing.room && existing.room.trim().toLowerCase() === targetRoom;
      });

      if (clash) {
        const sched = clash.schedule instanceof Map ? Object.fromEntries(clash.schedule) : (clash.schedule || {});
        const existing = sched[targetDay]?.[String(targetPeriod)];
        const staffObj = staffList.find(s => s.staffId === clash.staffId);
        roomClash = {
          room: slotForm.room,
          facultyName: staffObj?.name || clash.staffName || clash.staffId,
          code: existing?.code,
          name: existing?.name
        };
      }
    }

    return { periodClash, roomClash, classPeriodClash, facultyReallocationNotice };
  }, [isEditSlotOpen, slotForm, viewMode, selectedStaffId, staffList, allTimetables, activeClassSchedule, facultySchedule, currentStaff, editingInitialSlot]);

  // Save Slot Edit
  const handleSaveSlot = async (e) => {
    e.preventDefault();

    if (!slotForm.name) {
      showToast('Please select a subject or provide subject name.');
      return;
    }

    const targetStaffId = viewMode === 'faculty'
      ? selectedStaffId
      : (staffList.find(s => `${s.name} (${s.staffId})` === slotForm.faculty)?.staffId || slotForm.faculty);

    // ── 1. CHECK IF PERIOD IS ALREADY ASSIGNED IN THIS CLASS (Class View) ──
    if (viewMode === 'class' && slotConflictInfo?.classPeriodClash) {
      const proceed = window.confirm(`⚠️ Period Conflict Warning:\n\nPeriod ${slotForm.period} on ${slotForm.day} is already assigned to ${slotConflictInfo.classPeriodClash.faculty} for ${slotConflictInfo.classPeriodClash.subject}.\n\nDo you want to re-allocate this period?`);
      if (!proceed) return;
    }

    // ── 2. CHECK IF THIS FACULTY ALREADY HAS THIS PERIOD ALLOCATED ──
    if (slotConflictInfo?.facultyReallocationNotice) {
      const proceed = window.confirm(`⚠️ Period Re-allocation Warning:\n\n${slotConflictInfo.facultyReallocationNotice.facultyName} already has Period ${slotForm.period} on ${slotForm.day} allocated to ${slotConflictInfo.facultyReallocationNotice.code} (${slotConflictInfo.facultyReallocationNotice.name}).\n\nDo you want to re-allocate this period to ${slotForm.code}?`);
      if (!proceed) return;
    }

    // ── 3. CHECK IF THIS FACULTY IS ALREADY ASSIGNED TO ANOTHER CLASS AT THIS SAME PERIOD ──
    if (slotConflictInfo?.periodClash) {
      const proceed = window.confirm(`⚠️ Period Already Assigned Warning:\n\n${slotConflictInfo.periodClash.facultyName} is already assigned to Period ${slotForm.period} on ${slotForm.day} for ${slotConflictInfo.periodClash.code} (${slotConflictInfo.periodClash.name}) in ${slotConflictInfo.periodClash.room || 'Room'}.\n\nDo you want to proceed with this allocation?`);
      if (!proceed) return;
    }

    // ── 4. CHECK IF THE ROOM/VENUE IS ALREADY OCCUPIED BY SOMEONE ELSE AT THIS PERIOD ──
    if (slotConflictInfo?.roomClash) {
      const proceed = window.confirm(`⚠️ Room/Hall Already Occupied Warning:\n\nVenue "${slotForm.room}" is already allocated on ${slotForm.day} Period ${slotForm.period} to ${slotConflictInfo.roomClash.facultyName} for ${slotConflictInfo.roomClash.code}.\n\nDo you want to proceed and allocate this room anyway?`);
      if (!proceed) return;
    }

    const isContinuous = Boolean(slotForm.type === 'lab' && slotForm.isContinuousLab);
    const continuousHoursCount = isContinuous ? (Number(slotForm.continuousHours) || 3) : 1;
    const continuousSlots = [];
    if (isContinuous) {
      const startP = Number(slotForm.period);
      for (let i = 0; i < continuousHoursCount; i++) {
        if (startP + i <= 5) continuousSlots.push(startP + i);
      }
    }

    const targetYear = Number(slotForm.year || (selectedFacultyYear !== 'All' ? selectedFacultyYear : (selectedYear || 1)));

    const updatedSlot = {
      code: slotForm.code.trim().toUpperCase(),
      name: slotForm.name.trim(),
      faculty: slotForm.faculty,
      room: slotForm.room.trim() || (allVenues[0] || ''),
      type: slotForm.type,
      color: COLOR_MAP[slotForm.type] || (slotForm.type === 'lab' ? 'emerald' : 'blue'),
      isContinuousLab: isContinuous,
      labHours: isContinuous ? continuousHoursCount : 0,
      partTimeSchedule: slotForm.type === 'part-time' ? (slotForm.partTimeSchedule || 'before-break') : undefined,
      combinedDept: slotForm.type === 'combined' ? (slotForm.combinedDept || '') : undefined,
      combinedYear: slotForm.type === 'combined' ? (slotForm.combinedYear || '') : undefined,
      year: targetYear
    };

    if (viewMode === 'faculty') {
      if (!selectedStaffId) {
        showToast('Please select a faculty member first.');
        return;
      }

      const selectedDepartment = currentStaff?.department || currentStaff?.dept
        || currentStaff?.departmentName || selectedFacultyDepartment;

      try {
        setIsSavingSlot(true);
        const res = await fetch(`${API_BASE}/timetable/staff/${encodeURIComponent(selectedStaffId)}/slot`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            day: slotForm.day,
            slot: slotForm.period,
            department: selectedDepartment,
            year: targetYear,
            slotData: {
              ...updatedSlot,
              year: targetYear,
              continuousSlots: continuousSlots.length > 0 ? continuousSlots : undefined
            }
          })
        });

        const data = await res.json();
        if (res.ok) {
          const sched = data.schedule instanceof Map ? Object.fromEntries(data.schedule) : data.schedule;
          setFacultySchedule(sched || {});
          fetchStaffAndTimetables(); // Sync counts
          setIsEditSlotOpen(false);
          const feedback = continuousSlots.length > 1
            ? `✓ Assigned Year ${targetYear} Continuous Lab Periods ${continuousSlots.join(', ')} (${continuousSlots.length} Hrs) on ${slotForm.day} for ${currentStaff?.name || selectedStaffId}`
            : `✓ Assigned Year ${targetYear} Period ${slotForm.period} on ${slotForm.day} for ${currentStaff?.name || selectedStaffId}`;
          showToast(feedback);
        } else {
          showToast(`Error: ${data.message || 'Could not save slot'}`);
        }
      } catch (err) {
        showToast('Failed to save slot.');
      } finally {
        setIsSavingSlot(false);
      }
    } else {
      // Class View: Save into React state
      const targetClassYear = targetYear;
      setSchedules(prev => {
        const deptData = prev[selectedDept] || {};
        const baseYearData = deptData[targetClassYear] || prev['Computer Science']?.[3] || {};
        const yearData = JSON.parse(JSON.stringify(baseYearData));
        const dayData = yearData[slotForm.day] || {};

        if (continuousSlots.length > 1) {
          continuousSlots.forEach(p => {
            dayData[p] = { ...updatedSlot };
          });
        } else {
          dayData[slotForm.period] = updatedSlot;
        }
        yearData[slotForm.day] = dayData;

        return {
          ...prev,
          [selectedDept]: {
            ...deptData,
            [targetClassYear]: yearData
          }
        };
      });

      setIsEditSlotOpen(false);
      const feedback = continuousSlots.length > 1
        ? `✓ Saved! Year ${targetClassYear} Continuous Lab Periods ${continuousSlots.join(', ')} (${continuousSlots.length} Continuous Hrs) updated with ${updatedSlot.code}`
        : `✓ Saved! Year ${targetClassYear} ${slotForm.day} Period ${slotForm.period} updated with ${updatedSlot.code} (${updatedSlot.name})`;
      showToast(feedback);
    }
  };

  // Clear / Remove Slot
  const handleClearSlot = async () => {
    if (viewMode === 'faculty') {
      if (!selectedStaffId) return;

      const selectedDepartment = slotForm.department || currentStaff?.department || currentStaff?.dept
        || currentStaff?.departmentName || (selectedFacultyDepartment !== 'All' ? selectedFacultyDepartment : '');
      const targetYear = Number(slotForm.year || (selectedFacultyYear !== 'All' ? selectedFacultyYear : 1));

      try {
        setIsSavingSlot(true);
        const params = new URLSearchParams();
        if (selectedDepartment && selectedDepartment !== 'All') {
          params.set('department', selectedDepartment);
        }
        if (targetYear) {
          params.set('year', targetYear);
        }
        const query = params.toString();
        const res = await fetch(`${API_BASE}/timetable/staff/${encodeURIComponent(selectedStaffId)}/slot/${slotForm.day}/${slotForm.period}${query ? `?${query}` : ''}`, {
          method: 'DELETE'
        });

        const data = await res.json();
        if (res.ok) {
          const sched = data.schedule instanceof Map ? Object.fromEntries(data.schedule) : data.schedule;
          setFacultySchedule(sched || {});
          fetchSelectedStaffTimetable(selectedStaffId);
          fetchStaffAndTimetables();
          setIsEditSlotOpen(false);
          showToast(`✓ Cleared Period ${slotForm.period} on ${slotForm.day}`);
        } else {
          showToast(`Error: ${data.message || 'Could not clear slot'}`);
        }
      } catch (err) {
        showToast('Failed to clear slot.');
      } finally {
        setIsSavingSlot(false);
      }
    } else {
      setSchedules(prev => {
        const deptData = prev[selectedDept] || {};
        const baseYearData = deptData[selectedYear] || prev['Computer Science']?.[3] || {};
        const yearData = JSON.parse(JSON.stringify(baseYearData));
        const dayData = { ...(yearData[slotForm.day] || {}) };

        delete dayData[slotForm.period];
        yearData[slotForm.day] = dayData;

        return {
          ...prev,
          [selectedDept]: {
            ...deptData,
            [selectedYear]: yearData
          }
        };
      });

      setIsEditSlotOpen(false);
      showToast(`Cleared slot for ${slotForm.day} - Period ${slotForm.period}`);
    }
  };

  // Export Timetable CSV
  const handleExportCSV = () => {
    if (viewMode === 'faculty') {
      const headers = ['Day', ...facultyPeriods.map(p => `P${p.slot} (${p.time})`)];
      const rows = DAYS.map(day => {
        const d = facultySchedule[day] || {};
        return [
          `"${day}"`,
          ...facultyPeriods.map(p => {
            const slot = d[p.slot];
            return slot ? `"${slot.code}: ${slot.name} (${slot.room})"` : `"--"`;
          })
        ];
      });

      const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `Faculty_Timetable_${selectedStaffId}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast(`Timetable for ${currentStaff?.name || selectedStaffId} exported as CSV!`);
    } else {
      const headers = ['Day', ...classPeriods.map(p => `Period ${p.slot} (${p.time})`)];
      const rows = DAYS.map(day => {
        const d = activeClassSchedule[day] || {};
        return [
          `"${day}"`,
          ...classPeriods.map(p => {
            const slot = d[p.slot];
            return slot ? `"${slot.name || '--'} (${slot.faculty || ''})"` : `"--"`;
          })
        ];
      });

      const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `Vidyapeeth_${selectedDept}_Yr${selectedYear}_Timetable.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast('Class Timetable exported successfully as CSV!');
    }
  };

  // Calculate stats for Faculty View
  const totalAssignedSlots = useMemo(() => {    let count = 0;
    Object.values(facultySchedule).forEach(day => {
      if (day && typeof day === 'object') {
        count += Object.keys(day).length;
      }
    });
    return count;
  }, [facultySchedule]);

  const handlePrintTimetable = () => {
    // Temporarily blank the document title so the browser print header does not
    // show "VCAS - Campus Automation System". Restored after the print dialog closes.
    const previousTitle = document.title;
    document.title = ' ';
    const restoreTitle = () => {
      document.title = previousTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    window.addEventListener('afterprint', restoreTitle);
    window.print();
    setTimeout(restoreTitle, 1500);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto w-full font-sans animate-fadeIn">

      {/* PRINT-ONLY LAYOUT: removes browser header/footer (title, date, time)
          and prints only the official timetable sheet with fully closed borders. */}
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 0; }
          html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
          body:has(.timetable-print-root) > *:not(.timetable-print-root) { display: none !important; }
          .timetable-print-root {
            position: static !important;
            inset: auto !important;
            display: block !important;
            width: 100% !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
            background: #fff !important;
            padding: 0 !important;
            backdrop-filter: none !important;
          }
          .timetable-print-root > div {
            display: block !important;
            width: 100% !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .timetable-print-root > div > div {
            display: block !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .timetable-print-sheet {
            width: 100% !important;
            max-width: none !important;
            max-height: none !important;
            margin: 0 !important;
            padding: 10mm !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            overflow: visible !important;
            background: #fff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .timetable-print-sheet .print-sheet-body {
            border: 1px solid #0f172a !important;
            border-radius: 0 !important;
            background: #fff !important;
            padding: 4mm !important;
          }
          .timetable-print-sheet .print-table {
            width: 100% !important;
            border-collapse: collapse !important;
            table-layout: fixed !important;
            font-size: 10px !important;
          }
          .timetable-print-sheet .print-table th,
          .timetable-print-sheet .print-table td {
            border: 1px solid #0f172a !important;
            padding: 4px !important;
            word-break: break-word !important;
          }
          .timetable-print-sheet .print-table thead th {
            background: #e2e8f0 !important;
            color: #0f172a !important;
          }
          .timetable-print-sheet .print-table th:first-child,
          .timetable-print-sheet .print-table td:first-child {
            width: 15% !important;
          }
          .timetable-print-sheet .print-table tr,
          .timetable-print-sheet .print-table tbody {
            border: 1px solid #0f172a !important;
            page-break-inside: avoid !important;
          }
          .timetable-print-sheet .print-hide { display: none !important; }
        }
      `}</style>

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

      {/* 1. TOP HEADER & VIEW MODE TABS */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 bg-indigo-100 text-indigo-700 font-extrabold text-[10px] rounded-full uppercase tracking-wider">
              Academic Schedule Planner
            </span>
            <span className="text-slate-400 text-xs">•</span>
            <span className="text-xs text-slate-500 font-semibold">Live Timetable System</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-3">
            <span>{viewMode === 'faculty' ? 'Assigned Faculty Timetable' : 'Class Weekly Timetable'}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            {viewMode === 'faculty'
              ? 'View and manage real-time weekly timetable assigned to faculty members.'
              : 'Master weekly classroom schedule matrix, period timings, subject allocations, and faculty assignments.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => handleOpenEditSlot('Monday', 1, null)}
            title="Assign or Edit Timetable Slot"
            className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition-all shadow-xs shadow-blue-500/20 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-white" />
            <span>Assign / Edit Slot</span>
          </button>

          <button
            onClick={() => handleOpenEditTimings()}
            title="Edit Period Timings"
            className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs rounded-xl transition-all border border-indigo-200 shadow-xs cursor-pointer"
          >
            <Clock className="w-4 h-4 text-indigo-600" />
            <span>Edit Period Timings</span>
          </button>

          <button
            onClick={() => {
              fetchStaffAndTimetables();
              if (selectedStaffId) fetchSelectedStaffTimetable(selectedStaffId);
              showToast('Refreshed timetable data.');
            }}
            title="Refresh Timetable"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl transition-all border border-slate-200 shadow-xs cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-slate-600" />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          {isSuperAdmin && (
            <button
              onClick={handleExportCSV}
              title="Download CSV Timetable"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl transition-all border border-slate-200 shadow-xs cursor-pointer"
            >
              <Download className="w-4 h-4 text-slate-600" />
              <span>Export CSV</span>
            </button>
          )}

          <button
            onClick={() => setIsPrintModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs shadow-indigo-500/20 transition-all cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print Timetable</span>
          </button>
        </div>
      </div>

      {/* 2. MODE SWITCHER TABS */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setViewMode('faculty')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${viewMode === 'faculty'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>Faculty Assigned Timetables</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${viewMode === 'faculty' ? 'bg-indigo-500 text-white' : 'bg-indigo-100 text-indigo-700'
            }`}>
            {allTimetables.length} Assigned
          </span>
        </button>

        <button
          onClick={() => setViewMode('class')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${viewMode === 'class'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Class / Department Timetable</span>
        </button>
      </div>

      {/* 3. FACULTY MODE CONTROLS & STATS */}
      {viewMode === 'faculty' ? (
        <>
          {/* FACULTY SELECTOR CARD */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Department</span>
                </label>
                <select
                  value={selectedFacultyDepartment}
                  onChange={e => setSelectedFacultyDepartment(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="All">All Departments</option>
                  {availableDepartments.map(department => (
                    <option key={department} value={department}>{department}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Study Year</span>
                </label>
                <select
                  value={selectedFacultyYear}
                  onChange={e => setSelectedFacultyYear(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="All">All Years</option>
                  <option value="1">1st Year</option>
                  <option value="2">2nd Year</option>
                  <option value="3">3rd Year</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Select Staff ({filteredStaffList.length} Available)</span>
                </label>
                <select
                  value={selectedStaffId}
                  onChange={e => setSelectedStaffId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="">-- Choose Faculty Member --</option>
                  {filteredStaffList.map(staff => (
                    <option key={staff.staffId} value={staff.staffId}>
                      {staff.name} ({staff.staffId})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-1">
              {/* ACTIVE FACULTY PROFILE SUMMARY */}
              {currentStaff && (
                <div className="flex items-center gap-3 bg-indigo-50/70 border border-indigo-100 px-4 py-2.5 rounded-2xl">
                  <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-sm uppercase shrink-0 shadow-sm">
                    {currentStaff.name ? currentStaff.name.charAt(0) : 'F'}
                  </div>
                  <div>
                    <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 leading-tight">
                      {currentStaff.name}
                    </h3>
                    <p className="text-[11px] text-indigo-700 font-semibold">
                      ID: <span className="font-mono font-bold">{currentStaff.staffId}</span> • {currentStaff.department || currentStaff.dept || currentStaff.departmentName || 'General'}
                    </p>
                    <p className="text-[10px] text-slate-500 font-medium">
                      {currentStaff.designation || 'Faculty'}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* QUICK SELECTOR PILLS OF ACTIVE FACULTY */}
            {allTimetables.length > 0 && (
              <div className="pt-3 border-t border-slate-100 flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Quick Select Active Timetables:
                </span>
                {filteredStaffList.filter(staff => getStaffAssignedCount(staff.staffId) > 0).map(staff => {
                  const isSelected = staff.staffId === selectedStaffId;
                  const count = getStaffAssignedCount(staff.staffId);
                  return (
                    <button
                      key={staff.staffId}
                      onClick={() => setSelectedStaffId(staff.staffId)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold transition-all ${isSelected
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                    >
                      <span>{staff.name || staff.staffId}</span>
                      <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-extrabold ${isSelected ? 'bg-indigo-700 text-white' : 'bg-slate-200 text-slate-600'
                        }`}>
                        {count} slots
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* SUMMARY STATS */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Weekly Assigned</span>
                <p className="text-2xl font-black text-indigo-600">{totalAssignedSlots} Periods</p>
                <p className="text-[11px] text-slate-500 font-semibold mt-1">Live Schedule</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold shrink-0">
                <Clock className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Faculty Status</span>
                <p className="text-2xl font-black text-emerald-600">{currentStaff ? 'Active' : 'Select'}</p>
                <p className="text-[11px] text-emerald-600 font-bold mt-1">{currentStaff?.staffId || '--'}</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Teaching Days</span>
                <p className="text-2xl font-black text-blue-600">
                  {Object.keys(facultySchedule).filter(d => facultySchedule[d] && Object.keys(facultySchedule[d]).length > 0).length} / 6 Days
                </p>
                <p className="text-[11px] text-slate-500 font-medium mt-1">Mon – Sat</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
                <Calendar className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Total Faculty</span>
                <p className="text-2xl font-black text-purple-600">{staffList.length} Members</p>
                <p className="text-[11px] text-purple-600 font-bold mt-1">{allTimetables.length} Scheduled</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold shrink-0">
                <Users className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* FACULTY MASTER TIMETABLE GRID */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">Weekly Period Matrix</h3>
                <p className="text-xs text-slate-500">Live active classroom hours for {currentStaff?.name || selectedStaffId}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleOpenEditTimings('faculty')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-indigo-50 text-indigo-700 font-bold text-xs rounded-xl border border-indigo-200 shadow-xs transition-all cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Change Period Timings</span>
                </button>
                <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-xl border border-indigo-200">
                  Periods 1 to {facultyPeriods.length}
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[1100px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[10px] font-extrabold text-slate-500 uppercase tracking-wider text-center">
                    <th className="py-3 px-3 text-left w-24 bg-slate-100/70 border-r border-slate-200">DAY</th>
                    <th className="py-3 px-2 w-36 group hover:bg-indigo-50/50 transition-colors cursor-pointer" onClick={() => handleOpenEditTimings('faculty')} title="Click to change period timings">
                      <div className="flex items-center justify-center gap-1">
                        <span>P1</span>
                        <Pencil className="w-2.5 h-2.5 text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <span className="block text-[8.5px] text-slate-500 font-mono font-normal mt-0.5">{getPeriodTime(1, 'faculty')}</span>
                    </th>
                    <th className="py-3 px-2 w-36 group hover:bg-indigo-50/50 transition-colors cursor-pointer" onClick={() => handleOpenEditTimings('faculty')} title="Click to change period timings">
                      <div className="flex items-center justify-center gap-1">
                        <span>P2</span>
                        <Pencil className="w-2.5 h-2.5 text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <span className="block text-[8.5px] text-slate-500 font-mono font-normal mt-0.5">{getPeriodTime(2, 'faculty')}</span>
                    </th>
                    {/* Morning Break */}
                    <th className="py-3 px-1 w-12 bg-amber-50/60 text-amber-800 border-x border-amber-100 text-[9px] group hover:bg-amber-100/60 transition-colors cursor-pointer" onClick={() => handleOpenEditTimings('breaks')} title="Click to change break timings">
                      <Coffee className="w-3 h-3 mx-auto mb-0.5 text-amber-600" />
                      <span>BREAK</span>
                      <span className="block text-[8px] text-amber-700 font-mono font-normal">{breakTimings.tea.split('(')[0].trim()}</span>
                    </th>
                    {/* P3 */}
                    <th className="py-3 px-2 w-36 group hover:bg-indigo-50/50 transition-colors cursor-pointer" onClick={() => handleOpenEditTimings('faculty')} title="Click to change period timings">
                      <div className="flex items-center justify-center gap-1">
                        <span>P3</span>
                        <Pencil className="w-2.5 h-2.5 text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <span className="block text-[8.5px] text-slate-500 font-mono font-normal mt-0.5">{getPeriodTime(3, 'faculty')}</span>
                    </th>
                    {/* P4 */}
                    <th className="py-3 px-2 w-36 group hover:bg-indigo-50/50 transition-colors cursor-pointer" onClick={() => handleOpenEditTimings('faculty')} title="Click to change period timings">
                      <div className="flex items-center justify-center gap-1">
                        <span>P4</span>
                        <Pencil className="w-2.5 h-2.5 text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <span className="block text-[8.5px] text-slate-500 font-mono font-normal mt-0.5">{getPeriodTime(4, 'faculty')}</span>
                    </th>
                    {/* Lunch Break alone after 4th Period */}
                    <th className="py-3 px-1 w-12 bg-emerald-50/60 text-emerald-800 border-x border-emerald-100 text-[9px] group hover:bg-emerald-100/60 transition-colors cursor-pointer" onClick={() => handleOpenEditTimings('breaks')} title="Click to change break timings">
                      <Utensils className="w-3 h-3 mx-auto mb-0.5 text-emerald-600" />
                      <span>LUNCH</span>
                      <span className="block text-[8px] text-emerald-700 font-mono font-normal">{breakTimings.lunch.split('(')[0].trim()}</span>
                    </th>
                    {/* P5 */}
                    <th className="py-3 px-2 w-36 group hover:bg-indigo-50/50 transition-colors cursor-pointer" onClick={() => handleOpenEditTimings('faculty')} title="Click to change period timings">
                      <div className="flex items-center justify-center gap-1">
                        <span>P5</span>
                        <Pencil className="w-2.5 h-2.5 text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <span className="block text-[8.5px] text-slate-500 font-mono font-normal mt-0.5">{getPeriodTime(5, 'faculty')}</span>
                    </th>
                    {/* P6 */}
                    <th className="py-3 px-2 w-36 group hover:bg-indigo-50/50 transition-colors cursor-pointer" onClick={() => handleOpenEditTimings('faculty')} title="Click to change period timings">
                      <div className="flex items-center justify-center gap-1">
                        <span>P6</span>
                        <Pencil className="w-2.5 h-2.5 text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <span className="block text-[8.5px] text-slate-500 font-mono font-normal mt-0.5">{getPeriodTime(6, 'faculty')}</span>
                    </th>
                    <th className="py-3 px-2 w-28 bg-slate-100/80 border-l border-slate-200 text-slate-700">
                      <span>Daily Hours</span>
                      <span className="block text-[8.5px] text-slate-500 font-normal">Taken (Max 6)</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {DAYS.map(day => {
                    const dayData = facultySchedule[day] || {};
                    const dayHours = Object.values(dayData).filter(s => s && s.code).length;
                    return (
                      <tr key={day} className="hover:bg-slate-50/40 transition-colors">
                        <td className="py-3 px-3 font-black text-slate-900 bg-slate-50/50 border-r border-slate-200 text-left">
                          {day}
                        </td>

                        {/* P1 */}
                        <td className="p-1.5 align-top">
                          <SlotCell slot={dayData['1']} onEdit={() => handleOpenEditSlot(day, 1, dayData['1'])} />
                        </td>
                        {/* P2 */}
                        <td className="p-1.5 align-top">
                          <SlotCell slot={dayData['2']} onEdit={() => handleOpenEditSlot(day, 2, dayData['2'])} />
                        </td>

                        {/* Morning Break */}
                        <td className="p-1 bg-amber-50/30 border-x border-amber-100 text-center text-[9px] font-bold text-amber-700">
                          10m
                        </td>

                        {/* P3 */}
                        <td className="p-1.5 align-top">
                          <SlotCell slot={dayData['3']} onEdit={() => handleOpenEditSlot(day, 3, dayData['3'])} />
                        </td>
                        {/* P4 */}
                        <td className="p-1.5 align-top">
                          <SlotCell slot={dayData['4']} onEdit={() => handleOpenEditSlot(day, 4, dayData['4'])} />
                        </td>

                        {/* Lunch Break alone after 4th Period */}
                        <td className="p-1 bg-emerald-50/30 border-x border-emerald-100 text-center text-[9px] font-bold text-emerald-700">
                          30m
                        </td>

                        {/* P5 */}
                        <td className="p-1.5 align-top">
                          <SlotCell slot={dayData['5']} onEdit={() => handleOpenEditSlot(day, 5, dayData['5'])} />
                        </td>
                        {/* P6 */}
                        <td className="p-1.5 align-top">
                          <SlotCell slot={dayData['6']} onEdit={() => handleOpenEditSlot(day, 6, dayData['6'])} />
                        </td>

                        {/* Daily Hours Taken */}
                        <td className="p-2 border-l border-slate-200 bg-slate-50/50 text-center align-middle">
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-black ${dayHours > 0
                              ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                              : 'text-slate-400 font-medium'
                            }`}>
                            {dayHours} {dayHours === 1 ? 'hr' : 'hrs'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50/80 text-xs font-bold text-slate-700">
                    <td className="p-3 text-left">Weekly Total</td>
                    <td colSpan={8} className="p-3 text-right text-slate-500 font-medium">
                      Total Assigned Teaching Hours:
                    </td>
                    <td className="p-3 text-center border-l border-slate-200 text-indigo-700 font-black bg-indigo-50/50">
                      {totalAssignedSlots} hrs
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* ========================================================================= */
        /* 4. CLASS / DEPARTMENT MODE VIEW                                           */
        /* ========================================================================= */
        <>
          {/* STATS SUMMARY CARDS HEADER & CARDS */}
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Schedule Metrics & Capacity</h2>
            </div>
            <button
              onClick={() => {
                setTempMetrics(classMetrics);
                setIsEditMetricsOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs rounded-xl border border-indigo-200 shadow-xs transition-all cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit Metrics</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Weekly Periods</span>
                <p className="text-2xl font-black text-indigo-600">{classMetrics.weeklyPeriods}</p>
                <p className="text-[11px] text-slate-500 font-semibold mt-1">{classMetrics.weeklyPeriodsSub}</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold shrink-0">
                <Clock className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Classroom</span>
                <p className="text-2xl font-black text-emerald-600">{assignedRoomsList.length} {assignedRoomsList.length === 1 ? 'Room' : 'Rooms'}</p>
                <p className="text-[11px] text-emerald-600 font-bold mt-1">{assignedRoomsList.length} Assigned</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Active Labs</span>
                <p className="text-2xl font-black text-blue-600">{classMetrics.activeLabs}</p>
                <p className="text-[11px] text-slate-500 font-medium mt-1">{classMetrics.activeLabsSub}</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
                <Layers className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Faculty Conflicts</span>
                <p className="text-2xl font-black text-emerald-600">{classMetrics.facultyConflicts}</p>
                <p className="text-[11px] text-emerald-600 font-bold mt-1">{classMetrics.facultyConflictsSub}</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* CLASS SELECTORS BAR */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Department</label>
                <select
                  value={selectedDept}
                  onChange={(e) => setSelectedDept(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  {availableDepartments.length === 0 ? (
                    <option value="">No departments added</option>
                  ) : (
                    availableDepartments.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Year & Semester</label>
                <select
                  value={selectedYear}
                  onChange={(e) => {
                    const y = Number(e.target.value);
                    setSelectedYear(y);
                    setSelectedSem(`Sem ${y * 2 - 1}`);
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value={1}>1st Year (Sem 1 & 2)</option>
                  <option value={2}>2nd Year (Sem 3 & 4)</option>
                  <option value={3}>3rd Year (Sem 5 & 6)</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
              <div className="flex items-center gap-1.5 bg-indigo-50/90 px-3 py-1.5 rounded-xl border border-indigo-200 shadow-xs">
                <Building2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span className="text-[10px] font-extrabold text-indigo-900 uppercase tracking-wider">
                  Venue:
                </span>
                <select
                  value={selectedVenue}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__add_new__') {
                      const newVenue = window.prompt('Enter new classroom / lab venue name (e.g. LH-205, Smart Lab 3):');
                      if (newVenue && newVenue.trim()) {
                        const trimmed = newVenue.trim();
                        try {
                          const saved = JSON.parse(localStorage.getItem('vcas_custom_venues') || '[]');
                          if (!saved.includes(trimmed)) {
                            saved.push(trimmed);
                            localStorage.setItem('vcas_custom_venues', JSON.stringify(saved));
                          }
                        } catch (err) { }
                        setAvailableRooms(prev => Array.from(new Set([...prev, trimmed])));
                        setSelectedVenue(trimmed);
                        showToast(`✓ Venue "${trimmed}" added!`);
                      }
                    } else {
                      setSelectedVenue(val);
                    }
                  }}
                  className="bg-transparent text-xs font-bold text-indigo-800 focus:outline-none cursor-pointer max-w-[200px]"
                >
                  {allVenues.map(v => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                  <option value="__add_new__">+ Add New Venue...</option>
                </select>
              </div>
            </div>
          </div>

          {/* MASTER TIMETABLE MATRIX GRID */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">
                  {selectedDept ? `${selectedDept} — Year ${selectedYear}` : 'Full Class Timetable'}
                </h3>
                <p className="text-xs text-slate-500">
                  Complete weekly class timetable for all faculty assigned to this department &amp; year ({selectedSem})
                </p>
              </div>
              <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-xl border border-indigo-200">
                {DAYS.reduce((total, day) => total + Object.keys(activeClassSchedule[day] || {}).length, 0)} Periods Assigned
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[1000px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider text-center">
                    <th className="py-4 px-4 text-left w-28 bg-slate-100/70 border-r border-slate-200">DAY / PERIOD</th>
                    <th className="py-4 px-3 w-40 group hover:bg-indigo-50/50 transition-colors cursor-pointer" onClick={() => handleOpenEditTimings('class')} title="Click to change period timings">
                      <div className="flex items-center justify-center gap-1">
                        <span>P1</span>
                        <Pencil className="w-3 h-3 text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <span className="block text-[9px] text-slate-500 font-mono font-normal mt-0.5">{getPeriodTime(1, 'class')}</span>
                    </th>
                    <th className="py-4 px-3 w-40 group hover:bg-indigo-50/50 transition-colors cursor-pointer" onClick={() => handleOpenEditTimings('class')} title="Click to change period timings">
                      <div className="flex items-center justify-center gap-1">
                        <span>P2</span>
                        <Pencil className="w-3 h-3 text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <span className="block text-[9px] text-slate-500 font-mono font-normal mt-0.5">{getPeriodTime(2, 'class')}</span>
                    </th>
                    <th className="py-4 px-1.5 w-10 bg-amber-50/60 text-amber-800 border-x border-amber-100 text-[10px] group hover:bg-amber-100/60 transition-colors cursor-pointer" onClick={() => handleOpenEditTimings('breaks')} title="Click to change break timings">
                      <Coffee className="w-3.5 h-3.5 mx-auto mb-0.5 text-amber-600" />
                      <span>TEA</span>
                      <span className="block text-[8px] text-amber-700 font-mono">{breakTimings.tea.split('(')[0].trim()}</span>
                    </th>
                    <th className="py-4 px-3 w-40 group hover:bg-indigo-50/50 transition-colors cursor-pointer" onClick={() => handleOpenEditTimings('class')} title="Click to change period timings">
                      <div className="flex items-center justify-center gap-1">
                        <span>P3</span>
                        <Pencil className="w-3 h-3 text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <span className="block text-[9px] text-slate-500 font-mono font-normal mt-0.5">{getPeriodTime(3, 'class')}</span>
                    </th>
                    <th className="py-4 px-3 w-40 group hover:bg-indigo-50/50 transition-colors cursor-pointer" onClick={() => handleOpenEditTimings('class')} title="Click to change period timings">
                      <div className="flex items-center justify-center gap-1">
                        <span>P4</span>
                        <Pencil className="w-3 h-3 text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <span className="block text-[9px] text-slate-500 font-mono font-normal mt-0.5">{getPeriodTime(4, 'class')}</span>
                    </th>
                    <th className="py-4 px-1.5 w-10 bg-emerald-50/60 text-emerald-800 border-x border-emerald-100 text-[10px] group hover:bg-emerald-100/60 transition-colors cursor-pointer" onClick={() => handleOpenEditTimings('breaks')} title="Click to change break timings">
                      <Utensils className="w-3.5 h-3.5 mx-auto mb-0.5 text-emerald-600" />
                      <span>LUNCH</span>
                      <span className="block text-[8px] text-emerald-700 font-mono">{breakTimings.lunch.split('(')[0].trim()}</span>
                    </th>
                    <th className="py-4 px-3 w-40 group hover:bg-indigo-50/50 transition-colors cursor-pointer" onClick={() => handleOpenEditTimings('class')} title="Click to change period timings">
                      <div className="flex items-center justify-center gap-1">
                        <span>P5</span>
                        <Pencil className="w-3 h-3 text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <span className="block text-[9px] text-slate-500 font-mono font-normal mt-0.5">{getPeriodTime(5, 'class')}</span>
                    </th>
                    <th className="py-4 px-3 w-40 group hover:bg-indigo-50/50 transition-colors cursor-pointer" onClick={() => handleOpenEditTimings('class')} title="Click to change period timings">
                      <div className="flex items-center justify-center gap-1">
                        <span>P6</span>
                        <Pencil className="w-3 h-3 text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <span className="block text-[9px] text-slate-500 font-mono font-normal mt-0.5">{getPeriodTime(6, 'class')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {DAYS.map((day) => {
                    const daySchedule = activeClassSchedule[day] || {};
                    return (
                      <tr key={day} className="hover:bg-slate-50/40 transition-colors">
                        <td className="py-4 px-4 font-black text-slate-900 bg-slate-50/50 border-r border-slate-200 text-left">
                          {day}
                        </td>

                        <td className="p-2 align-top">
                          <SlotCell slot={daySchedule[1]} onEdit={() => handleOpenEditSlot(day, 1, daySchedule[1])} />
                        </td>
                        <td className="p-2 align-top">
                          <SlotCell slot={daySchedule[2]} onEdit={() => handleOpenEditSlot(day, 2, daySchedule[2])} />
                        </td>

                        <td className="p-1 bg-amber-50/30 border-x border-amber-100 text-center text-[10px] font-bold text-amber-700">
                          10m
                        </td>

                        <td className="p-2 align-top">
                          <SlotCell slot={daySchedule[3]} onEdit={() => handleOpenEditSlot(day, 3, daySchedule[3])} />
                        </td>
                        <td className="p-2 align-top">
                          <SlotCell slot={daySchedule[4]} onEdit={() => handleOpenEditSlot(day, 4, daySchedule[4])} />
                        </td>

                        <td className="p-1 bg-emerald-50/30 border-x border-emerald-100 text-center text-[10px] font-bold text-emerald-700">
                          30m
                        </td>
                        <td className="p-2 align-top">
                          <SlotCell slot={daySchedule[5]} onEdit={() => handleOpenEditSlot(day, 5, daySchedule[5])} />
                        </td>
                        <td className="p-2 align-top">
                          <SlotCell slot={daySchedule[6]} onEdit={() => handleOpenEditSlot(day, 6, daySchedule[6])} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* 5. LEGEND */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex items-center justify-between flex-wrap gap-3 text-xs">
        <span className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">Timetable Legend:</span>
        <div className="flex items-center gap-4 flex-wrap">
          <span className="flex items-center gap-1.5 font-semibold text-slate-700">
            <span className="w-3 h-3 rounded bg-blue-500"></span> Core Theory
          </span>
          <span className="flex items-center gap-1.5 font-semibold text-slate-700">
            <span className="w-3 h-3 rounded bg-emerald-500"></span> Practical / Lab
          </span>
          <span className="flex items-center gap-1.5 font-semibold text-slate-700">
            <span className="w-3 h-3 rounded bg-orange-500"></span> Part-Time Class
          </span>
          <span className="flex items-center gap-1.5 font-semibold text-slate-700">
            <span className="w-3 h-3 rounded bg-violet-500"></span> Combined Class
          </span>
          <span className="flex items-center gap-1.5 font-semibold text-slate-700">
            <span className="w-3 h-3 rounded bg-purple-500"></span> Electives / Project
          </span>
          <span className="flex items-center gap-1.5 font-semibold text-slate-700">
            <span className="w-3 h-3 rounded bg-amber-500"></span> Mathematics / Tutorial
          </span>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 6. MODAL: EDIT / ASSIGN TIMETABLE SLOT                                    */}
      {/* ========================================================================= */}
      {isEditSlotOpen && (
        <ModalPortal isOpen={isEditSlotOpen} onClose={() => setIsEditSlotOpen(false)}>
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-xl w-full border border-slate-200 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto my-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center font-bold">
                  <Pencil className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 leading-tight">
                    {viewMode === 'faculty' ? 'Assign Faculty Period' : 'Edit Class Timetable Slot'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {slotForm.day} • Period {slotForm.period} {getPeriodTime(slotForm.period) ? `(${getPeriodTime(slotForm.period)})` : ''} {viewMode === 'faculty' && currentStaff ? `• ${currentStaff.name}` : ''}
                  </p>
                </div>
              </div>
              <button onClick={() => setIsEditSlotOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-all">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSlot} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Study Year *</label>
                  <select
                    value={slotForm.year || 1}
                    onChange={(e) => setSlotForm({ ...slotForm, year: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-indigo-50 border border-indigo-200 rounded-xl text-xs font-bold text-indigo-950 focus:bg-white focus:border-purple-500 cursor-pointer"
                  >
                    <option value={1}>1st Year</option>
                    <option value={2}>2nd Year</option>
                    <option value={3}>3rd Year</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Day of Week *</label>
                  <select
                    value={slotForm.day}
                    onChange={(e) => setSlotForm({ ...slotForm, day: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:border-purple-500 cursor-pointer"
                  >
                    {DAYS.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Period Slot *</label>
                  <select
                    value={slotForm.period}
                    onChange={(e) => setSlotForm({ ...slotForm, period: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:border-purple-500 cursor-pointer"
                  >
                    {[1, 2, 3, 4, 5, 6]
                      .filter(p => {
                        if (slotForm.type === 'part-time') {
                          if (slotForm.partTimeSchedule === 'before-break') return p <= 2;
                          if (slotForm.partTimeSchedule === 'before-lunch') return p <= 4;
                        }
                        return true;
                      })
                      .map(p => (
                        <option key={p} value={p}>Period {p} {getPeriodTime(p) ? `(${getPeriodTime(p)})` : ''}</option>
                      ))}
                  </select>
                </div>
              </div>

              {/* SUBJECT SELECTION DROPDOWN */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Select Subject <span className="text-[11px] font-normal text-indigo-600">(Dropdown Option)</span>
                </label>
                <select
                  value={allKnownSubjects.some(s => s.code === slotForm.code) ? slotForm.code : (slotForm.code ? '__custom__' : '')}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__custom__') {
                      // Keep current values for manual editing
                    } else if (val) {
                      const sel = allKnownSubjects.find(s => s.code === val);
                      if (sel) {
                        setSlotForm(prev => ({
                          ...prev,
                          code: sel.code,
                          name: sel.name,
                          type: sel.type || prev.type,
                          room: prev.room || (sel.type === 'lab' ? 'Computer Lab 1' : 'LH-101')
                        }));
                      }
                    }
                  }}
                  className="w-full px-3.5 py-2.5 bg-indigo-50/60 border border-indigo-200 rounded-xl text-xs sm:text-sm font-bold text-indigo-950 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer transition-all mb-2"
                >
                  <option value="">-- Choose Subject from Dropdown --</option>
                  {allKnownSubjects.length === 0 ? (
                    <option value="" disabled>No added subjects found</option>
                  ) : (
                    allKnownSubjects.map(sub => (
                      <option key={sub.code} value={sub.code}>
                        {sub.code} — {sub.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Subject Name *</label>
                <input
                  type="text"
                  value={slotForm.name}
                  onChange={(e) => setSlotForm({ ...slotForm, name: e.target.value })}
                  placeholder="e.g. Cloud Computing & DevOps"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium focus:bg-white focus:border-purple-500 focus:outline-none transition-all"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Subject Code <span className="text-slate-400 font-normal">(optional)</span></label>
                  <input
                    type="text"
                    value={slotForm.code}
                    onChange={(e) => setSlotForm({ ...slotForm, code: e.target.value })}
                    placeholder="e.g. CS2005 (optional)"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold uppercase focus:bg-white focus:border-purple-500 focus:outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Slot Type</label>
                  <select
                    value={slotForm.type}
                    onChange={(e) => {
                      const t = e.target.value;
                      let adjustedPeriod = slotForm.period;
                      if (t === 'part-time') {
                        if (slotForm.partTimeSchedule === 'before-break' && adjustedPeriod > 2) adjustedPeriod = 1;
                        if (slotForm.partTimeSchedule === 'before-lunch' && adjustedPeriod > 4) adjustedPeriod = 1;
                      }
                      setSlotForm(prev => ({
                        ...prev,
                        type: t,
                        period: adjustedPeriod,
                        isContinuousLab: t === 'lab' ? true : prev.isContinuousLab
                      }));
                    }}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-bold text-slate-800 focus:bg-white focus:border-purple-500 focus:outline-none cursor-pointer"
                  >
                    <option value="theory">Theory Lecture</option>
                    <option value="lab">Practical / Lab</option>
                    <option value="part-time">Part-Time Class</option>
                    <option value="combined">Combined Class (Multi-Dept)</option>
                    <option value="elective">Elective</option>
                    <option value="tutorial">Tutorial</option>
                    <option value="library">Library / Research</option>
                    <option value="project">Project / Capstone</option>
                    <option value="sports">Sports / Activity</option>
                  </select>
                </div>
              </div>

              {/* CONTINUOUS LAB HOURS CONFIGURATION */}
              {slotForm.type === 'lab' && (
                <div className="p-3.5 bg-emerald-50/80 border border-emerald-300 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-black text-emerald-950">
                      <input
                        type="checkbox"
                        checked={slotForm.isContinuousLab}
                        onChange={(e) => setSlotForm({ ...slotForm, isContinuousLab: e.target.checked })}
                        className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
                      />
                      <span>Continuous Lab Hours Block</span>
                    </label>
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900 border border-emerald-300">
                      Continuous Lab Block
                    </span>
                  </div>

                  {slotForm.isContinuousLab && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 items-center">
                      <div>
                        <label className="block text-[11px] font-bold text-emerald-800 mb-0.5">Continuous Hours Count</label>
                        <select
                          value={slotForm.continuousHours}
                          onChange={(e) => setSlotForm({ ...slotForm, continuousHours: Number(e.target.value) })}
                          className="w-full bg-white border border-emerald-300 rounded-xl px-3 py-1.5 text-xs font-black text-emerald-950 focus:outline-none focus:border-emerald-600"
                        >
                          <option value={2}>2 Continuous Hours (2 Periods)</option>
                          <option value={3}>3 Continuous Hours (3 Periods)</option>
                          <option value={4}>4 Continuous Hours (4 Periods)</option>
                        </select>
                      </div>
                      <div className="text-[11px] font-bold text-emerald-900 bg-white/80 p-2 rounded-xl border border-emerald-200">
                        ⚡ Consecutively allocates Period {slotForm.period} to Period {Math.min(5, Number(slotForm.period) + Number(slotForm.continuousHours) - 1)} without breaks.
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* PART-TIME CLASS CONFIGURATION */}
              {slotForm.type === 'part-time' && (
                <div className="p-3.5 bg-orange-50/80 border border-orange-300 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-orange-950">Part-Time Teaching Window:</span>
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-orange-200 text-orange-900 border border-orange-300">
                      Part-Time Mode
                    </span>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-orange-900 mb-1">Shift / Availability</label>
                    <select
                      value={slotForm.partTimeSchedule}
                      onChange={(e) => {
                        const val = e.target.value;
                        let p = slotForm.period;
                        if (val === 'before-break' && p > 2) p = 1;
                        if (val === 'before-lunch' && p > 4) p = 1;
                        setSlotForm(prev => ({ ...prev, partTimeSchedule: val, period: p }));
                      }}
                      className="w-full bg-white border border-orange-300 rounded-xl px-3 py-2 text-xs font-bold text-orange-950 focus:outline-none focus:border-orange-500"
                    >
                      <option value="before-break">Before Break Only (Periods 1 &amp; 2)</option>
                      <option value="before-lunch">Before Lunch Only (Periods 1, 2, 3 &amp; 4)</option>
                    </select>
                  </div>
                  <div className="text-[11px] font-medium text-orange-800 bg-white/80 p-2 rounded-xl border border-orange-200">
                    {slotForm.partTimeSchedule === 'before-break'
                      ? '⏰ Staff teaches only before Morning Break (P1: 9:30 AM – 10:30 AM & P2: 10:30 AM – 11:20 AM).'
                      : '⏰ Staff teaches only before Lunch Break (Periods 1 to 4: 9:30 AM – 1:00 PM).'}
                  </div>
                </div>
              )}

              {/* COMBINED CLASS (MULTI-DEPARTMENT) CONFIGURATION */}
              {slotForm.type === 'combined' && (
                <div className="p-3.5 bg-violet-50/80 border border-violet-300 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-violet-950">Combined Class (2 Departments Combined):</span>
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-violet-200 text-violet-900 border border-violet-300">
                      Multi-Dept
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-violet-900 mb-1">Combined Department *</label>
                      <select
                        value={slotForm.combinedDept}
                        onChange={(e) => setSlotForm({ ...slotForm, combinedDept: e.target.value })}
                        className="w-full bg-white border border-violet-300 rounded-xl px-3 py-2 text-xs font-bold text-violet-950 focus:outline-none focus:border-violet-500"
                        required
                      >
                        <option value="">-- Choose 2nd Department --</option>
                        {availableDepartments.map(d => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-violet-900 mb-1">Combined Dept Year / Section</label>
                      <input
                        type="text"
                        value={slotForm.combinedYear}
                        onChange={(e) => setSlotForm({ ...slotForm, combinedYear: e.target.value })}
                        placeholder="e.g. 2nd Year Section A"
                        className="w-full bg-white border border-violet-300 rounded-xl px-3 py-2 text-xs font-medium text-violet-950 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                  </div>
                  {slotForm.combinedDept && (
                    <div className="text-[11px] font-medium text-violet-800 bg-white/80 p-2 rounded-xl border border-violet-200">
                      🏫 <strong>Joint Session:</strong> Combined with <strong>{slotForm.combinedDept}</strong> {slotForm.combinedYear ? `(${slotForm.combinedYear})` : ''}. Single faculty teaches both departments together.
                    </div>
                  )}
                </div>
              )}

              {/* CLASSROOM OR LAB VENUE DROPDOWN */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Classroom / Lab Venue <span className="text-[11px] font-normal text-indigo-600">(Dropdown Option)</span>
                </label>
                <select
                  value={slotForm.room}
                  onChange={(e) => {
                    const val = e.target.value;
                    const isLab = val.toLowerCase().includes('lab');
                    setSlotForm(prev => ({
                      ...prev,
                      room: val,
                      type: isLab ? 'lab' : (prev.type === 'lab' ? 'theory' : prev.type)
                    }));
                  }}
                  className="w-full px-3.5 py-2.5 bg-indigo-50/60 border border-indigo-200 rounded-xl text-xs sm:text-sm font-bold text-indigo-950 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer transition-all mb-1.5"
                >
                  <option value="">-- Choose Classroom / Lab Venue --</option>
                  {allVenues.length === 0 ? (
                    <option value="" disabled>No added classrooms found</option>
                  ) : (
                    allVenues.map(venue => (
                      <option key={venue} value={venue}>{venue}</option>
                    ))
                  )}
                </select>
                <input
                  type="text"
                  value={slotForm.room}
                  onChange={(e) => {
                    const val = e.target.value;
                    const isLab = val.toLowerCase().includes('lab');
                    setSlotForm(prev => ({
                      ...prev,
                      room: val,
                      type: isLab ? 'lab' : (prev.type === 'lab' ? 'theory' : prev.type)
                    }));
                  }}
                  placeholder="Or type custom classroom / lab room"
                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-purple-500 focus:outline-none transition-all"
                />
              </div>

              {/* FACULTY / STAFF DROPDOWN SELECTION */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Faculty / Staff <span className="text-[11px] font-normal text-indigo-600">(Dropdown Option)</span>
                </label>
                <select
                  value={slotForm.faculty}
                  onChange={(e) => setSlotForm({ ...slotForm, faculty: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-indigo-50/60 border border-indigo-200 rounded-xl text-xs sm:text-sm font-bold text-indigo-950 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer transition-all"
                >
                  <option value="">-- Select Faculty / Staff Member --</option>
                  {staffList.map(s => {
                    const label = `${s.name} (${s.staffId})`;
                    const deptName = s.department || s.dept || s.departmentName || (s.role === 'Office Staff' ? 'Office' : 'General');
                    return (
                      <option key={s.staffId || s._id} value={label}>
                        [{deptName}] {s.name} — {s.staffId}
                      </option>
                    );
                  })}
                  {slotForm.faculty && !staffList.some(s => `${s.name} (${s.staffId})` === slotForm.faculty) && (
                    <option value={slotForm.faculty}>{slotForm.faculty} (Current)</option>
                  )}
                </select>
                <input
                  type="text"
                  value={slotForm.faculty}
                  onChange={(e) => setSlotForm({ ...slotForm, faculty: e.target.value })}
                  placeholder="Or type custom faculty name"
                  className="w-full mt-1.5 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:border-purple-500 focus:outline-none transition-all"
                />
              </div>

              {/* Conflict Warnings */}
              {slotConflictInfo?.periodClash && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-2.5 text-amber-900 text-xs shadow-xs animate-in fade-in">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold">⚠️ Warning: Period Already Allocated to Faculty!</strong>
                    <p className="mt-0.5 text-amber-800">
                      <strong>{slotConflictInfo.periodClash.facultyName}</strong> is already assigned to Period {slotForm.period} on {slotForm.day} for {slotConflictInfo.periodClash.code} ({slotConflictInfo.periodClash.name}) in {slotConflictInfo.periodClash.room || 'Room'}.
                    </p>
                  </div>
                </div>
              )}

              {slotConflictInfo?.facultyReallocationNotice && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-2.5 text-amber-900 text-xs shadow-xs animate-in fade-in">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold">⚠️ Warning: Period Already Allocated!</strong>
                    <p className="mt-0.5 text-amber-800">
                      <strong>{slotConflictInfo.facultyReallocationNotice.facultyName}</strong> already has Period {slotForm.period} on {slotForm.day} allocated to {slotConflictInfo.facultyReallocationNotice.code} ({slotConflictInfo.facultyReallocationNotice.name}). Saving will overwrite and re-allocate this period.
                    </p>
                  </div>
                </div>
              )}

              {slotConflictInfo?.roomClash && (
                <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl flex items-start gap-2.5 text-rose-900 text-xs shadow-xs animate-in fade-in">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold">⚠️ Warning: Hall / Room Already Occupied!</strong>
                    <p className="mt-0.5 text-rose-800">
                      Venue "<strong>{slotForm.room}</strong>" is already allocated on {slotForm.day} Period {slotForm.period} to <strong>{slotConflictInfo.roomClash.facultyName}</strong> for {slotConflictInfo.roomClash.code}.
                    </p>
                  </div>
                </div>
              )}

              {slotConflictInfo?.classPeriodClash && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-2.5 text-amber-900 text-xs shadow-xs animate-in fade-in">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold">⚠️ Warning: Class Period Already Assigned!</strong>
                    <p className="mt-0.5 text-amber-800">
                      Period {slotForm.period} on {slotForm.day} is already assigned to <strong>{slotConflictInfo.classPeriodClash.faculty}</strong> for {slotConflictInfo.classPeriodClash.subject}.
                    </p>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleClearSlot}
                  disabled={isSavingSlot}
                  className="px-4 py-2.5 text-rose-600 hover:bg-rose-50 border border-rose-200 font-bold rounded-xl text-xs transition-all disabled:opacity-50"
                >
                  Clear Slot
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditSlotOpen(false)}
                    disabled={isSavingSlot}
                    className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-all disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingSlot}
                    className="px-6 py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs shadow-md shadow-purple-500/20 transition-all flex items-center gap-2 disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>{isSavingSlot ? 'Saving...' : 'Save Slot'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* ========================================================================= */}
      {/* 7. MODAL: PRINT OFFICIAL TIMETABLE                                         */}
      {/* ========================================================================= */}
      {isPrintModalOpen && (
        <ModalPortal isOpen={isPrintModalOpen} onClose={() => setIsPrintModalOpen(false)} className="timetable-print-root">
          <div className="timetable-print-sheet bg-white rounded-3xl p-6 sm:p-8 max-w-4xl w-full border border-slate-200 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto my-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-xl font-black text-slate-900">
                  {viewMode === 'faculty' ? `Faculty Timetable — ${currentStaff?.name || selectedStaffId}` : 'Official Class Timetable Sheet'}
                </h3>
              </div>
              <button onClick={() => setIsPrintModalOpen(false)} className="print-hide p-2 text-slate-400 hover:text-slate-700 bg-slate-100 rounded-xl">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="print-sheet-body p-6 bg-slate-50/80 rounded-2xl border-2 border-slate-200 space-y-4 text-center">
              <div>
                <span className="text-[10px] font-black text-indigo-700 uppercase tracking-widest block">
                  {viewMode === 'faculty'
                    ? `FACULTY SCHEDULE • ${currentStaff?.department?.toUpperCase() || 'GENERAL'}`
                    : `DEPARTMENT OF ${(selectedDept || 'GENERAL').toUpperCase()}`}
                </span>
                <h4 className="text-base font-black text-slate-900 mt-0.5">
                  {viewMode === 'faculty'
                    ? `${currentStaff?.name} (${currentStaff?.staffId || selectedStaffId})`
                    : `Bachelor of Technology • Year ${selectedYear} (${selectedSem})`}
                </h4>
              </div>

              {viewMode === 'faculty' ? (
                <div className="overflow-x-auto">
                  <table className="print-table w-full text-left border-collapse border border-slate-300 text-[11px] bg-white">
                    <thead>
                      <tr className="bg-slate-100 font-bold text-center border-b border-slate-300">
                        <th className="p-2 border border-slate-300">Day</th>
                        {facultyPeriods.map(p => (
                          <th key={p.slot} className="p-1 border border-slate-300 text-[9.5px]">
                            P{p.slot} ({p.time})
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {DAYS.map(day => {
                        const d = facultySchedule[day] || {};
                        return (
                          <tr key={day} className="border-b border-slate-200 text-center">
                            <td className="p-2 font-bold bg-slate-50 border border-slate-300">{day}</td>
                            {facultyPeriods.map(p => {
                              const s = d[p.slot];
                              return (
                                <td key={p.slot} className="p-1 border border-slate-300 text-[9px]">
                                  {s ? (
                                    <div>
                                      <span className="font-bold block">{s.code}</span>
                                      {getSubjectName(s) && <span className="block">{getSubjectName(s)}</span>}
                                      <span className="text-slate-500">{s.room}</span>
                                    </div>
                                  ) : '--'}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="print-table w-full text-left border-collapse border border-slate-300 text-xs bg-white">
                    <thead>
                      <tr className="bg-slate-100 font-bold text-center border-b border-slate-300">
                        <th className="p-2 border border-slate-300">Day</th>
                        {classPeriods.map(p => (
                          <th key={p.slot} className="p-2 border border-slate-300">
                            P{p.slot} ({p.time})
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {DAYS.map(day => {
                        const d = activeClassSchedule[day] || {};
                        return (
                          <tr key={day} className="border-b border-slate-200 text-center">
                            <td className="p-2 font-bold bg-slate-50 border border-slate-300">{day}</td>
                            {[1, 2, 3, 4, 5, 6].map(p => (
                              <td key={p} className="p-2 border border-slate-300">
                                {d[p] ? (
                                  <div>
                                    <span className="font-bold block">{d[p].code}</span>
                                    {getSubjectName(d[p]) && <span className="block">{getSubjectName(d[p])}</span>}
                                    <span className="text-[10px] text-slate-500">{d[p].room}</span>
                                  </div>
                                ) : '--'}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="print-hide flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                onClick={() => setIsPrintModalOpen(false)}
                className="px-5 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl text-xs hover:bg-slate-200 cursor-pointer"
              >
                Close
              </button>
              <button
                onClick={handlePrintTimetable}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print Timetable Sheet</span>
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* EDIT SCHEDULE METRICS MODAL */}
      {isEditMetricsOpen && (
        <ModalPortal>
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-3xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 font-bold">
                    <Pencil className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-base text-slate-900">Edit Schedule Metrics</h3>
                    <p className="text-xs text-slate-500 font-medium">Customize timetable capacity, classroom, lab, and clash statistics</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsEditMetricsOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setClassMetrics(tempMetrics);
                  try {
                    localStorage.setItem('vcas_class_schedule_metrics', JSON.stringify(tempMetrics));
                  } catch (err) {
                    console.error(err);
                  }
                  setIsEditMetricsOpen(false);
                  showToast('Schedule metrics updated successfully!');
                }}
                className="p-5 space-y-4"
              >
                {/* Metric 1 */}
                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-indigo-600" />
                    <span className="text-xs font-extrabold text-slate-800">Weekly Periods Metric</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Value</label>
                      <input
                        type="text"
                        value={tempMetrics.weeklyPeriods}
                        onChange={(e) => setTempMetrics(prev => ({ ...prev, weeklyPeriods: e.target.value }))}
                        placeholder="e.g. 36 Hours"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Subtitle</label>
                      <input
                        type="text"
                        value={tempMetrics.weeklyPeriodsSub}
                        onChange={(e) => setTempMetrics(prev => ({ ...prev, weeklyPeriodsSub: e.target.value }))}
                        placeholder="e.g. 6 Periods / Day × 6 Days"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* Metric 2 */}
                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-extrabold text-slate-800">Classrooms Metric</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Value</label>
                      <input
                        type="text"
                        value={tempMetrics.smartClassrooms}
                        onChange={(e) => setTempMetrics(prev => ({ ...prev, smartClassrooms: e.target.value }))}
                        placeholder="e.g. 18 Rooms"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Subtitle</label>
                      <input
                        type="text"
                        value={tempMetrics.smartClassroomsSub}
                        onChange={(e) => setTempMetrics(prev => ({ ...prev, smartClassroomsSub: e.target.value }))}
                        placeholder="e.g. Projector Enabled"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* Metric 3 */}
                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-blue-600" />
                    <span className="text-xs font-extrabold text-slate-800">Active Labs Metric</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Value</label>
                      <input
                        type="text"
                        value={tempMetrics.activeLabs}
                        onChange={(e) => setTempMetrics(prev => ({ ...prev, activeLabs: e.target.value }))}
                        placeholder="e.g. 8 Labs"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Subtitle</label>
                      <input
                        type="text"
                        value={tempMetrics.activeLabsSub}
                        onChange={(e) => setTempMetrics(prev => ({ ...prev, activeLabsSub: e.target.value }))}
                        placeholder="e.g. Hardware & Software"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* Metric 4 */}
                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-extrabold text-slate-800">Faculty Conflicts Metric</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Value</label>
                      <input
                        type="text"
                        value={tempMetrics.facultyConflicts}
                        onChange={(e) => setTempMetrics(prev => ({ ...prev, facultyConflicts: e.target.value }))}
                        placeholder="e.g. 0 Clashes"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Subtitle</label>
                      <input
                        type="text"
                        value={tempMetrics.facultyConflictsSub}
                        onChange={(e) => setTempMetrics(prev => ({ ...prev, facultyConflictsSub: e.target.value }))}
                        placeholder="e.g. 100% Conflict-Free"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
                        required
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsEditMetricsOpen(false)}
                    className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl text-xs hover:bg-slate-200 cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save Metrics</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ========================================================================= */}
      {/* 7. MODAL: EDIT PERIOD TIMINGS (ADMIN CUSTOMIZABLE)                       */}
      {/* ========================================================================= */}
      {isEditTimingsOpen && (
        <ModalPortal isOpen={isEditTimingsOpen} onClose={() => setIsEditTimingsOpen(false)}>
          <div className="bg-white rounded-3xl max-w-2xl w-full border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col my-auto" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 font-bold">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">Customize Period Timings</h3>
                  <p className="text-xs text-slate-500 font-medium">Set period hours and bell timings for classroom timetables</p>
                </div>
              </div>
              <button
                onClick={() => setIsEditTimingsOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tabs inside modal */}
            <div className="px-5 pt-3 border-b border-slate-100 flex items-center gap-2 bg-slate-50/30 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTimingTab('faculty')}
                className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${activeTimingTab === 'faculty'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                  }`}
              >
                Faculty Periods (P1 – P6)
              </button>
              <button
                type="button"
                onClick={() => setActiveTimingTab('class')}
                className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${activeTimingTab === 'class'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                  }`}
              >
                Class Periods (P1 – P6)
              </button>
              <button
                type="button"
                onClick={() => setActiveTimingTab('breaks')}
                className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${activeTimingTab === 'breaks'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                  }`}
              >
                Break & Recess Timings
              </button>
            </div>

            {/* Form Content */}
            <form onSubmit={handleSavePeriodTimings} className="p-5 space-y-4 overflow-y-auto flex-1">
              {activeTimingTab === 'faculty' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-700">6-Period Faculty Timetable Timings</span>
                    <span className="text-[11px] text-indigo-600 font-semibold">Reflected across faculty schedule</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {tempFacultyPeriods.map((p) => (
                      <div key={p.slot} className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-1.5 focus-within:bg-white focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/10 transition-all">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-black text-indigo-700 bg-indigo-100/70 px-2 py-0.5 rounded-md">
                            Period {p.slot}
                          </span>
                          <span className="text-[10px] text-slate-400 font-bold uppercase">P{p.slot} Slot</span>
                        </div>
                        <input
                          type="text"
                          value={p.time}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTempFacultyPeriods(prev => prev.map(item => item.slot === p.slot ? { ...item, time: val } : item));
                          }}
                          placeholder="e.g. 8:30 – 9:20 AM"
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                          required
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTimingTab === 'class' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-700">6-Period Class Schedule Timings</span>
                    <span className="text-[11px] text-indigo-600 font-semibold">Reflected across department matrix</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {tempClassPeriods.map((p) => (
                      <div key={p.slot} className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-1.5 focus-within:bg-white focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/10 transition-all">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-black text-indigo-700 bg-indigo-100/70 px-2 py-0.5 rounded-md">
                            Period {p.slot}
                          </span>
                          <span className="text-[10px] text-slate-400 font-bold uppercase">P{p.slot} Slot</span>
                        </div>
                        <input
                          type="text"
                          value={p.time}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTempClassPeriods(prev => prev.map(item => item.slot === p.slot ? { ...item, time: val } : item));
                          }}
                          placeholder="e.g. 09:00 - 10:00 AM"
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                          required
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTimingTab === 'breaks' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-700">Break & Lunch Intervals</span>
                    <span className="text-[11px] text-amber-600 font-semibold">Displayed in timetable columns</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3.5 bg-amber-50/50 rounded-2xl border border-amber-200 space-y-2">
                      <div className="flex items-center gap-2">
                        <Coffee className="w-4 h-4 text-amber-600" />
                        <span className="text-xs font-extrabold text-slate-800">Tea Break</span>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Timing Description</label>
                        <input
                          type="text"
                          value={tempBreakTimings.tea}
                          onChange={(e) => setTempBreakTimings(prev => ({ ...prev, tea: e.target.value }))}
                          placeholder="e.g. 11:20 - 11:30 AM (10m)"
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-amber-500"
                          required
                        />
                      </div>
                    </div>

                    <div className="p-3.5 bg-emerald-50/50 rounded-2xl border border-emerald-200 space-y-2">
                      <div className="flex items-center gap-2">
                        <Utensils className="w-4 h-4 text-emerald-600" />
                        <span className="text-xs font-extrabold text-slate-800">Lunch Break</span>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Timing Description</label>
                        <input
                          type="text"
                          value={tempBreakTimings.lunch}
                          onChange={(e) => setTempBreakTimings(prev => ({ ...prev, lunch: e.target.value }))}
                          placeholder="e.g. 01:00 - 01:30 PM (30m)"
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-emerald-500"
                          required
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Footer Buttons */}
              <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleResetPeriodTimings}
                  className="px-3.5 py-2 text-rose-600 hover:bg-rose-50 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                >
                  Reset Defaults
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditTimingsOpen(false)}
                    className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl text-xs hover:bg-slate-200 cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save Period Timings</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

    </div>
  );
}

// Subcomponent: Individual Slot Cell
function SlotCell({ slot, onEdit }) {
  if (!slot || slot.type === 'free') {
    return (
      <div
        onClick={onEdit}
        className="h-20 rounded-xl border-2 border-dashed border-slate-200/80 p-2 flex flex-col items-center justify-center text-slate-400 hover:border-indigo-400 hover:bg-indigo-50/20 transition-all cursor-pointer group"
      >
        <span className="text-[10px] font-bold group-hover:text-indigo-600">+ Assign</span>
      </div>
    );
  }

  const colorStyles = {
    blue: 'bg-blue-50/90 border-blue-200 text-blue-900 hover:border-blue-400',
    indigo: 'bg-indigo-50/90 border-indigo-200 text-indigo-900 hover:border-indigo-400',
    purple: 'bg-purple-50/90 border-purple-200 text-purple-900 hover:border-purple-400',
    emerald: 'bg-emerald-50/90 border-emerald-200 text-emerald-900 hover:border-emerald-400',
    amber: 'bg-amber-50/90 border-amber-200 text-amber-900 hover:border-amber-400',
    rose: 'bg-rose-50/90 border-rose-200 text-rose-900 hover:border-rose-400',
    orange: 'bg-orange-50/90 border-orange-200 text-orange-900 hover:border-orange-400',
    violet: 'bg-violet-50/90 border-violet-200 text-violet-900 hover:border-violet-400',
    cyan: 'bg-cyan-50/90 border-cyan-200 text-cyan-900 hover:border-cyan-400',
    teal: 'bg-teal-50/90 border-teal-200 text-teal-900 hover:border-teal-400',
    slate: 'bg-slate-50 border-slate-200 text-slate-600'
  };

  const style = colorStyles[slot.color] || colorStyles.blue;

  return (
    <div
      onClick={onEdit}
      className={`h-20 rounded-xl border p-2 flex flex-col justify-between transition-all cursor-pointer shadow-xs hover:shadow-md ${style}`}
    >
      <div>
        <div className="flex items-center justify-between mb-0.5">
          <span className="font-mono font-black text-[9px] bg-white/90 px-1 py-0.2 rounded shadow-xs">
            {slot.code}
          </span>
          <div className="flex items-center gap-1">
            {slot.year && (
              <span className="font-bold text-[8px] bg-indigo-100 text-indigo-800 px-1 py-0.2 rounded">
                Yr {slot.year}
              </span>
            )}
            <span className="text-[8px] uppercase font-bold opacity-75">
              {slot.type === 'part-time' ? 'Part-Time' : slot.type === 'combined' ? 'Combined' : slot.type}
            </span>
          </div>
        </div>
        <p className="font-extrabold text-[10px] leading-tight line-clamp-1 mt-0.5" title={slot.name}>
          {slot.name}
        </p>
        {slot.type === 'part-time' && (
          <div className="text-[8px] font-black text-orange-700 tracking-tight mt-0.5">
            ⏰ {slot.partTimeSchedule === 'before-lunch' ? 'Pre-Lunch' : 'Pre-Break'}
          </div>
        )}
        {slot.type === 'combined' && (
          <div className="text-[8px] font-black text-violet-700 tracking-tight mt-0.5 truncate" title={`Combined with ${slot.combinedDept || ''}`}>
            🏫 +{slot.combinedDept ? slot.combinedDept.split(' ')[0] : 'Dept'}
          </div>
        )}
      </div>

      <div className="pt-0.5 border-t border-black/5 flex items-center justify-between text-[9px] opacity-90 font-medium">
        <span className="truncate max-w-[65px]">{slot.faculty || 'Assigned'}</span>
        <span className="font-bold shrink-0 text-slate-700 bg-white/70 px-1 rounded text-[8.5px]">
          {slot.room ? slot.room.split(' ')[0] : 'LH-101'}
        </span>
      </div>
    </div>
  );
}
