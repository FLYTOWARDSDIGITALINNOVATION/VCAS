import React, { useState, useEffect, useMemo } from 'react';
import { API_BASE, BACKEND_URL, getKnownDepartments } from '../apiConfig';
import AddStudentWizard from './AddStudentWizard';
import StudentProfileView from './StudentProfileView';
import ExcelStudentUploadModal from './ExcelStudentUploadModal';
import {
  Search,
  Filter,
  Download,
  Plus,
  Eye,
  Edit,
  Trash2,
  ChevronDown,
  Check,
  X,
  UserPlus,
  ArrowUpDown,
  AlertTriangle,
  Key,
  Copy,
  Printer,
  Loader2,
  RefreshCw,
  CheckCircle2,
  Layers,
  FileSpreadsheet
} from 'lucide-react';
import ModalPortal from './ModalPortal';
import CollegeLogo, { getCollegeLogoHtml } from './CollegeLogo';
import { downloadStructuredPdf } from '../utils/pdfExport';

function getStudentIdentifier(student) {
  if (!student) return '';
  return String(student.id || student.regNo || student.studentId || student._id || student.rollNo || '').trim();
}

export function normalizeYear(val) {
  if (val === null || val === undefined) return 0;
  const v = String(val).toLowerCase().trim();
  if (v.includes('3') || v.includes('iii') || v.startsWith('third')) return 3;
  if (v.includes('2') || v.includes('ii') || v.startsWith('second')) return 2;
  if (v.includes('1') || v.includes('i ') || v === 'i' || v.startsWith('first')) return 1;
  if (v.includes('4') || v.includes('iv') || v.startsWith('fourth')) return 4;
  const match = v.match(/\d+/);
  return match ? parseInt(match[0], 10) : 0;
}

export function normalizeSemester(val) {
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
}

function normalizeStudent(s) {
  if (!s) return null;
  const regNo = s.regNo || s.registerNo || s.studentId || s.id || s._id || '';
  return {
    ...s,
    id: regNo,
    regNo: regNo,
    studentId: regNo,
    admNo: s.admNo || s.admissionNo || '',
    admissionNo: s.admNo || s.admissionNo || '',
    rollNo: s.rollNo || '—',
    year: s.year || '1st Year',
    loginId: regNo || s.loginId,
    name: s.name || s.fullName || '',
    fullName: s.name || s.fullName || '',
    sem: s.sem || s.semester || '1st Sem',
    semester: s.sem || s.semester || '1st Sem',
    department: s.department || '',
    course: s.course || '',
    phone: s.phone || s.mobile || '',
    mobile: s.phone || s.mobile || '',
    email: s.email || '',
    attendance: s.attendance !== undefined ? Number(s.attendance) : 85,
    feeStatus: (() => {
      const paid = Number(s.paidFee) || 0;
      const total = Number(s.totalFee) || 0;
      const pending = Number(s.pendingFee) || (total > 0 ? Math.max(0, total - paid) : 0);
      if (paid > 0 && pending <= 0 && total > 0) return 'Paid';
      if (paid > 0) return 'Partial';
      if (s.feeStatus && s.feeStatus !== 'Paid') return s.feeStatus;
      return 'Pending';
    })(),
    status: s.status || 'Active',
    gender: s.gender || 'Male',
    dob: s.dob || '',
    bloodGroup: s.bloodGroup || 'O+',
    address: s.address || '',
    city: s.city || '',
    state: s.state || 'Tamil Nadu',
    pinCode: s.pinCode || '',
    batch: (s.batch || (s.courseDurationFrom && s.courseDurationTo ? `${s.courseDurationFrom}-${s.courseDurationTo}` : '2022-2026')).replace('–', '-').trim(),
    section: s.section || 'A',
    cgpa: (s.cgpa && s.cgpa !== '8.0' && s.cgpa !== '8') ? s.cgpa : '',
    rank: s.rank || '',
    fatherName: s.fatherName || '',
    nationality: s.nationality || 'Indian',
    caste: s.caste || s.casteCommunity || '',
    religion: s.religion || 'Hindu',
    nationalityReligion: s.nationalityReligion || `${s.nationality || 'INDIAN'} & ${s.religion || 'HINDU'}`,
    casteCommunity: s.casteCommunity || s.caste || '',
    dateOfAdmission: s.dateOfAdmission || s.admissionDate || '',
    courseAdmitted: s.courseAdmitted || s.course || s.department || '',
    aadhaar: s.aadhaar || '',
    pan: s.pan || '',
    bankAccountNo: s.bankAccountNo || '',
    bankName: s.bankName || '',
    ifscCode: s.ifscCode || '',
    bankBranch: s.bankBranch || '',
    drivingLicense: s.drivingLicense || '',
    emisNumber: s.emisNumber || '',
    tenthMarks: s.tenthMarks || s.tenthPercentage ? `${s.tenthMarks || ''} (${s.tenthPercentage || ''}%)` : (s.doc10th || ''),
    tenthPercentage: s.tenthPercentage || '',
    tenthBoard: s.tenthBoard || '',
    twelfthMarks: s.twelfthMarks || s.twelfthPercentage ? `${s.twelfthMarks || ''} (${s.twelfthPercentage || ''}%)` : (s.doc12th || ''),
    twelfthPercentage: s.twelfthPercentage || '',
    twelfthBoard: s.twelfthBoard || '',
    donation: s.donation || 'Nil',
    motherName: s.motherName || '',
    fatherMobile: s.fatherMobile || s.parentMobile || '',
    parentOccupation: s.parentOccupation || '',
    emergencyContact: s.emergencyContact || ''
  };
}

export default function StudentsPage({ user, canViewFees = (user?.role === 'Accountant' || user?.role === 'Office Staff' || user?.role === 'Super Admin' || user?.isSuperAdmin), readOnly = false }) {
  const isReadOnlyMode = Boolean(readOnly);
  const isSuperAdmin = user?.role === 'Super Admin' || user?.isSuperAdmin;
  const [credentialModalStudent, setCredentialModalStudent] = useState(null);
  const [copiedStudentCred, setCopiedStudentCred] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState('All Departments');
  const [selectedYear, setSelectedYear] = useState('All Years');
  const [selectedSemester, setSelectedSemester] = useState('All Semesters');
  const [selectedBatch, setSelectedBatch] = useState('');
  const [selectedFeeStatus, setSelectedFeeStatus] = useState('All Statuses');
  const [selectedRows, setSelectedRows] = useState([]);
  const [showBulkSelection, setShowBulkSelection] = useState(false);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [showAddWizard, setShowAddWizard] = useState(false);
  const [showAddBatchModal, setShowAddBatchModal] = useState(false);
  const [newBatchName, setNewBatchName] = useState('');
  const [batchError, setBatchError] = useState('');
  const [isSavingBatch, setIsSavingBatch] = useState(false);
  const [showDeleteBatchModal, setShowDeleteBatchModal] = useState(false);
  const [batchToDelete, setBatchToDelete] = useState(null);
  const [deleteBatchError, setDeleteBatchError] = useState('');
  const [isDeletingBatch, setIsDeletingBatch] = useState(false);
  const [registeredBatches, setRegisteredBatches] = useState([]);
  const [showExportModal, setShowExportModal] = useState(false);
  const [selectedExportFields, setSelectedExportFields] = useState(['regNo', 'rollNo', 'name', 'aadhaar']);
  const [showExcelUploadModal, setShowExcelUploadModal] = useState(false);
  const [selectedStudentProfile, setSelectedStudentProfile] = useState(null);
  const [editingStudent, setEditingStudent] = useState(null);
  const [deleteModalStudent, setDeleteModalStudent] = useState(null);

  const [students, setStudents] = useState(() => {
    try {
      const cached = localStorage.getItem('vcas_students_cache');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) { }
    return [];
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const [departmentsList, setDepartmentsList] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem('vcas_departments_cache') || '[]');
      if (Array.isArray(cached) && cached.length > 0) return cached;
    } catch (_) { }
    return getKnownDepartments().map(name => ({ name, code: name.substring(0, 3).toUpperCase() }));
  });
  const [subjectsList, setSubjectsList] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem('vcas_subjects_cache') || '[]');
      if (Array.isArray(cached) && cached.length > 0) {
        return cached.filter(s => (s.code || '').toUpperCase().trim() !== 'CS101');
      }
    } catch (_) { }
    return [];
  });
  const [classesList, setClassesList] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState('All Subjects');

  useEffect(() => {
    // Listen for subject removals across the app
    const onSubjectRemoved = (ev) => {
      const removedCode = (ev?.detail?.code || '').toUpperCase().trim();
      if (removedCode) {
        setSubjectsList(prev => prev.filter(s => (s.code || '').toUpperCase().trim() !== removedCode));
        if (selectedSubject.toUpperCase().includes(removedCode)) {
          setSelectedSubject('All Subjects');
        }
      }
    };
    window.addEventListener('vcas_subject_removed', onSubjectRemoved);

    // 1. Fetch real departments
    fetch(`${API_BASE}/departments`)
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.data)) {
          setDepartmentsList(data.data);
        }
      })
      .catch(() => { });

    // 2. Fetch original real subjects
    fetch(`${API_BASE}/subjects`)
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.data)) {
          const valid = data.data.filter(s => (s.code || '').toUpperCase().trim() !== 'CS101');
          setSubjectsList(valid);
        }
      })
      .catch(() => { });

    // 3. Fetch real classes to enrich subject allocations
    fetch(`${API_BASE}/classes`)
      .then(res => res.json())
      .then(data => {
        const cls = data.classes || (Array.isArray(data.data) ? data.data : (Array.isArray(data) ? data : []));
        if (Array.isArray(cls)) {
          setClassesList(cls);
          setSubjectsList(prev => {
            const seenCodes = new Set(prev.map(s => (s.code || '').toUpperCase()));
            const newSubs = [...prev];
            cls.forEach(c => {
              const code = (c.code || c.classCode || '').toUpperCase().trim();
              if (code && code !== 'CS101' && !seenCodes.has(code)) {
                seenCodes.add(code);
                newSubs.push({
                  code,
                  name: c.name || c.className || code,
                  department: c.dept || c.department || ''
                });
              }
            });
            return newSubs;
          });
        }
      })
      .catch(() => { });

    return () => {
      window.removeEventListener('vcas_subject_removed', onSubjectRemoved);
    };
  }, []);

  // Toast notification helper
  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage('');
    }, 4000);
  };

  // Fetch student list from MongoDB Atlas and keep cache fresh
  const fetchStudents = async () => {
    setIsLoading(true);
    setErrorMessage('');
    try {
      const res = await fetch(`${API_BASE}/students`);
      const result = await res.json();
      if (res.ok && result.success) {
        const normalized = (result.data || []).map(normalizeStudent);
        setStudents(normalized);
        try {
          localStorage.setItem('vcas_students_cache', JSON.stringify(normalized));
        } catch (e) { }
      } else {
        console.error('Failed to fetch students:', result.message);
        setErrorMessage(result.message || 'Failed to fetch students from server');
      }
    } catch (err) {
      console.error('Error connecting to backend:', err);
      // Fallback to local cache if offline
      try {
        const cached = localStorage.getItem('vcas_students_cache');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setStudents(parsed);
          }
        }
      } catch (e) { }
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddBatch = async (event) => {
    event.preventDefault();
    const name = newBatchName.trim().replace(/[–—]/g, '-');
    if (!name) {
      setBatchError('Enter a batch name.');
      return;
    }

    setIsSavingBatch(true);
    setBatchError('');
    try {
      const response = await fetch(`${API_BASE}/batches`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name })
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to save batch.');
      }

      const savedName = result.data?.name || name;
      setRegisteredBatches(previous => (
        previous.some(batch => batch.toLowerCase() === savedName.toLowerCase())
          ? previous
          : [...previous, savedName]
      ));
      setNewBatchName('');
      setShowAddBatchModal(false);
      showToast(`Batch "${savedName}" added successfully.`);
    } catch (error) {
      setBatchError(error.message || 'Could not save batch. Please try again.');
    } finally {
      setIsSavingBatch(false);
    }
  };

  const handleDeleteBatch = async (batchName) => {
    const cleanName = String(batchName || '').trim().replace(/[–—]/g, '-');
    if (!cleanName) return;

    setIsDeletingBatch(true);
    setDeleteBatchError('');
    try {
      const response = await fetch(`${API_BASE}/batches/${encodeURIComponent(cleanName)}`, {
        method: 'DELETE'
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to delete batch.');
      }

      setRegisteredBatches(previous => previous.filter(
        batch => String(batch || '').replace(/[–—]/g, '-').trim().toLowerCase() !== cleanName.toLowerCase()
      ));
      if (selectedBatch.replace(/[–—]/g, '-').trim().toLowerCase() === cleanName.toLowerCase()) {
        setSelectedBatch('');
      }
      setBatchToDelete(null);
      showToast(`Batch "${cleanName}" deleted successfully.`);
    } catch (error) {
      setDeleteBatchError(error.message || 'Could not delete batch. Please try again.');
    } finally {
      setIsDeletingBatch(false);
    }
  };

  useEffect(() => {
    fetchStudents();
    fetch(`${API_BASE}/batches`)
      .then(res => res.json())
      .then(result => {
        if (result.success && Array.isArray(result.data)) {
          setRegisteredBatches(result.data);
        }
      })
      .catch(err => console.error('Failed to fetch batches:', err));
  }, []);

  // Ensure main scroll container is active and unlocked for students page, wizard, and profile views
  React.useEffect(() => {
    const scrollContainer = document.getElementById('main-content-scroll-container');
    document.body.style.overflow = 'unset';
    if (scrollContainer) {
      scrollContainer.style.overflow = 'auto';
    }
    return () => {
      document.body.style.overflow = 'unset';
      if (scrollContainer) {
        scrollContainer.style.overflow = 'auto';
      }
    };
  }, []);

  // Form state for adding new student
  const [newStudent, setNewStudent] = useState({
    name: '',
    sem: '1st Sem',
    department: 'Commerce',
    course: 'B.Com',
    phone: '',
    attendance: 85,
    feeStatus: 'Pending',
    status: 'Active'
  });

  // Keep batches registered before students alongside batches already in use.
  const uniqueBatches = useMemo(() => {
    const bSet = new Set();
    registeredBatches.forEach(batch => {
      const value = String(batch || '').replace(/[–—]/g, '-').trim();
      if (value) bSet.add(value);
    });
    students.forEach(s => {
      const b = (s.batch || '').replace(/[–—]/g, '-').trim();
      if (b) bSet.add(b);
    });
    return Array.from(bSet).sort().reverse();
  }, [students, registeredBatches]);

  // Always provide standard 3 years: 1st Year, 2nd Year, 3rd Year
  const uniqueYears = useMemo(() => {
    return ['1st Year', '2nd Year', '3rd Year'];
  }, []);

  // Standard 6 semesters (2 per year):
  // 1st Year -> 1st Sem, 2nd Sem
  // 2nd Year -> 3rd Sem, 4th Sem
  // 3rd Year -> 5th Sem, 6th Sem
  const availableSemesters = useMemo(() => {
    if (selectedYear === '1st Year') {
      return ['1st Sem', '2nd Sem'];
    }
    if (selectedYear === '2nd Year') {
      return ['3rd Sem', '4th Sem'];
    }
    if (selectedYear === '3rd Year') {
      return ['5th Sem', '6th Sem'];
    }
    return ['1st Sem', '2nd Sem', '3rd Sem', '4th Sem', '5th Sem', '6th Sem'];
  }, [selectedYear]);

  // When year changes, reset semester filter if current selection is not valid for that year
  const handleYearFilterChange = (newYear) => {
    setSelectedYear(newYear);
    if (selectedSemester && selectedSemester !== 'All Semesters') {
      const semNum = normalizeSemester(selectedSemester);
      if (newYear === '1st Year' && (semNum < 1 || semNum > 2)) setSelectedSemester('All Semesters');
      else if (newYear === '2nd Year' && (semNum < 3 || semNum > 4)) setSelectedSemester('All Semesters');
      else if (newYear === '3rd Year' && (semNum < 5 || semNum > 6)) setSelectedSemester('All Semesters');
    }
  };

  const normalizeFilterText = (value) => String(value ?? '').toLowerCase().replace(/[^a-z0-9&\s]/g, ' ').replace(/\s+/g, ' ').trim();

  const matchesDepartmentFilter = (student) => {
    if (!selectedDept || selectedDept === 'All Departments') return true;

    const filter = normalizeFilterText(selectedDept);
    const candidates = [
      student.department,
      student.course,
      student.courseAdmitted,
      student.dept,
      student.programme,
      student.specialization
    ].map(normalizeFilterText).filter(Boolean);

    if (!candidates.length) return false;

    return candidates.some(value => {
      if (!value || value === 'all') return false;
      if (value === filter) return true;
      if (value.includes(filter) || filter.includes(value)) return true;

      const filterWords = filter.split(' ').filter(Boolean);
      const valueWords = value.split(' ').filter(Boolean);

      if (filterWords.length > 1) {
        return filterWords.every(word => valueWords.includes(word) || value.includes(word));
      }

      return value.includes(filter) || filter.includes(value);
    });
  };

  // Filter students based on search, department, batch and dropdowns
  const filteredStudents = students.filter(student => {
    const term = (searchTerm || '').toLowerCase().trim();
    const matchesSearch = !term || (
      String(student.name || '').toLowerCase().includes(term) ||
      String(student.id || '').toLowerCase().includes(term) ||
      String(student.studentId || '').toLowerCase().includes(term) ||
      String(student.rollNo || '').toLowerCase().includes(term) ||
      String(student.regNo || student.registerNumber || '').toLowerCase().includes(term) ||
      String(student.admNo || '').toLowerCase().includes(term) ||
      String(student.email || '').toLowerCase().includes(term) ||
      String(student.phone || '').toLowerCase().includes(term) ||
      String(student.course || '').toLowerCase().includes(term) ||
      String(student.department || '').toLowerCase().includes(term)
    );

    const matchesDept = matchesDepartmentFilter(student);
    const matchesFee = !canViewFees || selectedFeeStatus === 'All Statuses' || student.feeStatus === selectedFeeStatus;

    const selYearNum = normalizeYear(selectedYear);
    const stuYearNum = normalizeYear(student.year) || Math.ceil(normalizeSemester(student.sem || student.semester) / 2) || 0;
    const matchesYear = selYearNum === 0 || stuYearNum === selYearNum;

    const selSemNum = normalizeSemester(selectedSemester);
    const stuSemNum = normalizeSemester(student.sem || student.semester);
    const matchesSemester = selSemNum === 0 || stuSemNum === selSemNum;

    const sBatch = (student.batch || '').replace('–', '-').trim().toLowerCase();
    const selBatch = (selectedBatch || '').replace('–', '-').trim().toLowerCase();
    const isAllBatches = !selBatch || selBatch === 'all' || selBatch === 'all batches';
    const matchesBatch = isAllBatches || sBatch === selBatch || sBatch.includes(selBatch);

    let matchesSubject = true;
    if (selectedSubject && selectedSubject !== 'All Subjects' && selectedSubject !== 'All Classes') {
      const targetSub = selectedSubject.toLowerCase().trim();
      // Match against student's enrolled subjects array if present
      const hasEnrolledSub = Array.isArray(student.subjects) && student.subjects.some(sub => {
        const code = (sub.code || sub).toLowerCase();
        const name = (sub.name || '').toLowerCase();
        return code.includes(targetSub) || name.includes(targetSub);
      });

      // Match against class enrolled students list
      const matchedClass = classesList.find(c =>
        (c.code || '').toLowerCase().trim() === targetSub ||
        (c.name || '').toLowerCase().trim() === targetSub
      );
      const inClassRoster = matchedClass && Array.isArray(matchedClass.students) && matchedClass.students.length > 0 && matchedClass.students.some(st =>
        (st.rollNo && (st.rollNo || '').toUpperCase() === (student.rollNo || '').toUpperCase()) ||
        (st.regNo && (st.regNo || '').toUpperCase() === (student.regNo || '').toUpperCase())
      );

      // Match if class department, year, semester align with student
      const matchesClassCriteria = matchedClass && Boolean(
        (!matchedClass.dept || matchesDepartmentFilter({ ...student, department: student.department || student.course }, matchedClass.dept)) &&
        (!matchedClass.year || stuYearNum === Number(matchedClass.year)) &&
        (!matchedClass.semester || stuSemNum === Number(matchedClass.semester)) &&
        (!matchedClass.section || !student.section || String(matchedClass.section).toUpperCase() === String(student.section).toUpperCase())
      );

      // Match against department or course association of subject doc
      const matchedSubDoc = subjectsList.find(s =>
        (s.code || '').toLowerCase().trim() === targetSub ||
        (s.name || '').toLowerCase().trim() === targetSub
      );
      const matchesDeptOfSub = matchedSubDoc?.department && (
        String(student.department || '').toLowerCase().includes(matchedSubDoc.department.toLowerCase()) ||
        String(student.course || student.courseAdmitted || '').toLowerCase().includes(matchedSubDoc.department.toLowerCase())
      );

      // Also check if target matches student's direct course / department text
      const matchesDirectCourse = String(student.course || '').toLowerCase().includes(targetSub) ||
        String(student.department || '').toLowerCase().includes(targetSub);

      matchesSubject = hasEnrolledSub || inClassRoster || matchesClassCriteria || matchesDeptOfSub || matchesDirectCourse;
    }

    return matchesSearch && matchesDept && matchesFee && matchesSubject && matchesBatch && matchesYear && matchesSemester;
  }).sort((a, b) => {
    const nameOrder = String(a.name || a.fullName || '').trim().localeCompare(
      String(b.name || b.fullName || '').trim(),
      undefined,
      { sensitivity: 'base' }
    );
    if (nameOrder !== 0) return nameOrder;
    return String(a.regNo || a.studentId || '').localeCompare(String(b.regNo || b.studentId || ''), undefined, { numeric: true, sensitivity: 'base' });
  });



  const selectedStudentItems = useMemo(() => {
    const selectedSet = new Set(selectedRows);
    return students.filter(student => selectedSet.has(getStudentIdentifier(student)));
  }, [students, selectedRows]);

  // Selection handlers
  const handleSelectAll = (e) => {
    const visibleIds = filteredStudents
      .map(student => getStudentIdentifier(student))
      .filter(Boolean);

    const shouldSelect = e.target.checked;
    setShowBulkSelection(shouldSelect);

    if (shouldSelect) {
      setSelectedRows(prev => Array.from(new Set([...prev, ...visibleIds])));
    } else {
      setSelectedRows(prev => prev.filter(id => !visibleIds.includes(id)));
    }
  };

  const handleSelectRow = (id) => {
    const normalizedId = String(id || '').trim();
    if (!normalizedId) return;

    if (selectedRows.includes(normalizedId)) {
      setSelectedRows(selectedRows.filter(rId => rId !== normalizedId));
    } else {
      setSelectedRows([...selectedRows, normalizedId]);
    }
  };

  const handleAddStudentSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await fetch(`${API_BASE}/students`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newStudent)
      });
      const result = await res.json();
      if (res.ok && result.success) {
        const created = normalizeStudent(result.data);
        setStudents(prev => [created, ...prev]);
        showToast(`Student "${created.name}" added successfully!`);
        setNewStudent({
          name: '',
          sem: '1st Sem',
          department: 'Commerce',
          course: 'B.Com',
          phone: '',
          attendance: 85,
          feeStatus: 'Pending',
          status: 'Active'
        });
      } else {
        alert(result.message || 'Failed to add student');
      }
    } catch (err) {
      console.error('Error adding student:', err);
      alert('Unable to connect to backend server.');
    } finally {
      setIsSaving(false);
    }
  };

  const getFeeBadgeClass = (feeStatus) => {
    switch (feeStatus) {
      case 'Paid': return 'bg-emerald-100 text-emerald-700 border border-emerald-200';
      case 'Pending': return 'bg-amber-100 text-amber-700 border border-amber-200';
      case 'Partial': return 'bg-blue-100 text-blue-700 border border-blue-200';
      case 'Overdue': return 'bg-rose-100 text-rose-700 border border-rose-200';
      default: return 'bg-slate-100 text-slate-700';
    }
  };

  const handleDownloadStudentCredentials = (student) => {
    const regNo = student.regNo || student.studentId || student.id;
    const loginId = regNo;
    const dobPw = student.dob || `${regNo.toLowerCase()}@2026`;

    downloadStructuredPdf({
      title: 'Official Student Slip & Credential Pass',
      meta: [
        ['Generated On', new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })],
        ['Issued By', 'Super Administrator'],
        ['Ref', `VCAS-SLIP-${regNo}`],
      ],
      highlightTitle: 'Portal Access Credentials (Restricted / Student Access)',
      highlightItems: [
        ['Register Number', regNo],
        ['Roll Number', student.rollNo || '—'],
        ['Login ID', loginId],
        ['Password (DOB)', dobPw],
      ],
      sections: [
        {
          title: '1. Academic Particulars',
          rows: [
            ['Student Name', student.name],
            ['Register Number', regNo],
            ['Roll Number', student.rollNo || '—'],
            ['Year of Study', student.year || '1st Year'],
            ['Course / Degree', student.course],
            ['Department', student.department],
            ['Current Semester', student.sem],
            ['Enrollment Status', student.status],
            ['Attendance Rate', `${student.attendance ?? 0}%`],
            ['Fee Clearance', student.feeStatus],
            ['Registered Mobile', student.phone],
          ],
        },
        {
          title: '2. Student Information & Statutory Particulars',
          rows: [
            ['Date of Birth', student.dob || '—'],
            ['Aadhaar Number', student.aadhaar || '—'],
            ['PAN Number', student.pan || '—'],
            ['EMIS Number', student.emisNumber || '—'],
            ['Driving License', student.drivingLicense || '—'],
            ['Nationality', student.nationality || 'Indian'],
            ['Caste & Community', student.caste || student.casteCommunity || '—'],
            ['Religion', student.religion || 'Hindu'],
            ['Course Admitted', student.courseAdmitted || student.course || '—'],
            ['Donation', student.donation || 'Nil'],
          ],
        },
        {
          title: '3. Academic Records',
          rows: [
            ['10th Std Record', student.tenthMarks || '—'],
            ['12th Std Record', student.twelfthMarks || '—'],
          ],
        },
        {
          title: '4. Bank Account Details',
          rows: [
            ['Bank Name', student.bankName || '—'],
            ['Account Number', student.bankAccountNo || '—'],
            ['IFSC Code', student.ifscCode || '—'],
            ['Branch', student.bankBranch || '—'],
          ],
        },
      ],
      signatures: ['Verified: Academic Cell', 'Super Administrator'],
      footerNote:
        'CONFIDENTIALITY NOTICE: This credential document is issued under the authorization of the Super Administrator. Unauthorized reproduction or distribution is strictly prohibited.',
      fileName: `Student_Slip_${regNo}_${student.name.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`,
    });
  };

  // Super Admin Exclusive: Print Student Credentials Slip
  const handlePrintStudentCredentials = (student) => {
    const regNo = student.regNo || student.studentId || student.id;
    const loginId = regNo;
    const dobPw = student.dob || `${regNo.toLowerCase()}@2026`;

    const printWindow = window.open('', '_blank', 'width=850,height=950');
    if (!printWindow) {
      alert('Please allow popups to print credential slips.');
      return;
    }
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Student Slip - ${student.name} (${regNo})</title>
        <style>
          @page { size: A4; margin: 15mm; }
          body { font-family: 'Segoe UI', Arial, sans-serif; margin: 0; padding: 20px; color: #0f172a; font-size: 12px; }
          .header { text-align: center; border-bottom: 2px solid #1e3a8a; padding-bottom: 12px; margin-bottom: 15px; }
          .header-brand { display: flex; align-items: center; justify-content: center; gap: 12px; margin-bottom: 6px; }
          .title { font-size: 18px; font-weight: 900; color: #0f1e3c; text-transform: uppercase; margin: 0; }
          .subtitle { font-size: 11px; color: #475569; font-weight: 600; margin: 2px 0 0 0; }
          .badge { display: inline-block; background: #eff6ff; color: #1e40af; font-size: 11px; padding: 3px 12px; border-radius: 9999px; font-weight: 800; margin-top: 6px; border: 1px solid #bfdbfe; }
          .meta-bar { display: flex; justify-content: space-between; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 14px; font-size: 11px; margin-bottom: 15px; font-weight: 600; }
          .cred-box { background: #faf5ff; border: 1px dashed #9333ea; border-radius: 8px; padding: 12px 16px; margin-bottom: 15px; }
          .cred-title { font-size: 11px; font-weight: 800; color: #7e22ce; margin-bottom: 8px; text-transform: uppercase; }
          .cred-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
          .cred-item span { color: #6b21a8; font-size: 9.5px; display: block; font-weight: 700; }
          .cred-item strong { color: #0f172a; font-family: monospace; font-size: 13px; }
          .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 15px; }
          .section { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #fff; }
          .section-title { font-size: 11px; font-weight: 800; text-transform: uppercase; color: #1e3a8a; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin-bottom: 8px; }
          table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
          td { padding: 4px 6px; vertical-align: top; }
          td.label { width: 40%; font-weight: 600; color: #64748b; }
          td.value { width: 60%; color: #0f172a; font-weight: 700; }
          .footer { margin-top: 25px; border-top: 1px dashed #cbd5e1; padding-top: 10px; font-size: 10px; color: #64748b; text-align: center; }
          .stamp-row { display: flex; justify-content: space-between; margin-top: 40px; padding: 0 30px; font-size: 11px; font-weight: 700; }
          @media print {
            body { padding: 0; }
            .no-print { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="header-brand">
            ${getCollegeLogoHtml(44)}
            <div>
              <div class="title">Vivekananda College of Arts & Science</div>
              <div class="subtitle">Affiliated with Manonmaniam Sundaranar University • Vellalankulam</div>
            </div>
          </div>
          <div class="badge">Official Student Slip & Academic Credentials Pass</div>
        </div>

        <div class="meta-bar">
          <div><strong>Generated:</strong> ${new Date().toLocaleString('en-IN')}</div>
          <div><strong>Authorized By:</strong> Super Administrator</div>
          <div><strong>Ref:</strong> VCAS-SLIP-${regNo}</div>
        </div>

        <!-- Credentials Passcode Bar -->
        <div class="cred-box">
          <div class="cred-title">Digital Portal Authentication Particulars</div>
          <div class="cred-grid">
            <div class="cred-item">
              <span>REGISTER NUMBER (REG NO)</span>
              <strong>${regNo}</strong>
            </div>
            <div class="cred-item">
              <span>ROLL NUMBER</span>
              <strong>${student.rollNo || '—'}</strong>
            </div>
            <div class="cred-item">
              <span>LOGIN ID</span>
              <strong>${loginId}</strong>
            </div>
            <div class="cred-item">
              <span>PASSWORD (DOB)</span>
              <strong>${dobPw}</strong>
            </div>
          </div>
        </div>

        <div class="grid-2">
          <!-- Academic Particulars -->
          <div class="section">
            <div class="section-title">1. Academic & Enrollment Details</div>
            <table>
              <tr><td class="label">Student Name</td><td class="value">${student.name}</td></tr>
              <tr><td class="label">Reg No</td><td class="value">${regNo}</td></tr>
              <tr><td class="label">Roll Number</td><td class="value">${student.rollNo || '—'}</td></tr>
              <tr><td class="label">Year of Study</td><td class="value">${student.year || '1st Year'}</td></tr>
              <tr><td class="label">Department</td><td class="value">${student.department}</td></tr>
              <tr><td class="label">Course / Degree</td><td class="value">${student.course} (${student.sem || 'N/A'})</td></tr>
              <tr><td class="label">Attendance Rate</td><td class="value">${student.attendance}%</td></tr>
              <tr><td class="label">Fee Clearance</td><td class="value">${student.feeStatus}</td></tr>
            </table>
          </div>

          <!-- Student Personal Information -->
          <div class="section">
            <div class="section-title">2. Student Personal Information</div>
            <table>
              <tr><td class="label">Date of Birth (DOB)</td><td class="value">${student.dob || '—'}</td></tr>
              <tr><td class="label">Aadhaar Number</td><td class="value">${student.aadhaar || '—'}</td></tr>
              <tr><td class="label">PAN Number</td><td class="value">${student.pan || '—'}</td></tr>
              <tr><td class="label">EMIS Number</td><td class="value">${student.emisNumber || '—'}</td></tr>
              <tr><td class="label">Driving License</td><td class="value">${student.drivingLicense || '—'}</td></tr>
              <tr><td class="label">Nationality</td><td class="value">${student.nationality || 'Indian'}</td></tr>
              <tr><td class="label">Religion / Caste</td><td class="value">${student.religion || 'Hindu'} / ${student.caste || student.casteCommunity || '—'}</td></tr>
              <tr><td class="label">Donation Status</td><td class="value">${student.donation || 'Nil'}</td></tr>
            </table>
          </div>
        </div>

        <div class="grid-2">
          <!-- Prior Qualifications -->
          <div class="section">
            <div class="section-title">3. Prior Qualifications & Contact</div>
            <table>
              <tr><td class="label">10th Std Marks</td><td class="value">${student.tenthMarks || '—'}</td></tr>
              <tr><td class="label">12th Std Marks</td><td class="value">${student.twelfthMarks || '—'}</td></tr>
              <tr><td class="label">Registered Mobile</td><td class="value">${student.phone}</td></tr>
              <tr><td class="label">Registered Email</td><td class="value">${student.email || '—'}</td></tr>
            </table>
          </div>

          <!-- Bank Account Details -->
          <div class="section">
            <div class="section-title">4. Student Bank Account Details</div>
            <table>
              <tr><td class="label">Bank Name</td><td class="value">${student.bankName || '—'}</td></tr>
              <tr><td class="label">Account Number</td><td class="value">${student.bankAccountNo || '—'}</td></tr>
              <tr><td class="label">IFSC Code</td><td class="value">${student.ifscCode || '—'}</td></tr>
              <tr><td class="label">Branch Name</td><td class="value">${student.bankBranch || '—'}</td></tr>
            </table>
          </div>
        </div>

        <div class="stamp-row">
          <div>Verified by Academic Section</div>
          <div>Authorized Signatory (Super Admin)</div>
        </div>

        <div class="footer">
          Official Student Slip issued under authorization of Super Admin. Valid for official verification and portal access.
        </div>
        <script>
          window.onload = function() { window.print(); }
        </script>
      </body>
      </html>
    `;
    printWindow.document.write(html);
    printWindow.document.close();
  };

  const EXPORT_COLUMNS_CONFIG = [
    { id: 'aadhaar', label: 'Aadhaar Number', group: 'Statutory / Identity', getVal: s => s.aadhaar || '' },
    { id: 'pan', label: 'PAN Card Number', group: 'Statutory / Identity', getVal: s => s.pan || '' },
    { id: 'emisNumber', label: 'EMIS Number', group: 'Statutory / Identity', getVal: s => s.emisNumber || '' },
    { id: 'drivingLicense', label: 'Driving License', group: 'Statutory / Identity', getVal: s => s.drivingLicense || '' },

    { id: 'regNo', label: 'Register Number (Reg No)', group: 'Basic Profile', getVal: s => s.regNo || s.id || '' },
    { id: 'rollNo', label: 'Roll Number', group: 'Basic Profile', getVal: s => s.rollNo || '' },
    { id: 'name', label: 'Student Full Name', group: 'Basic Profile', getVal: s => s.name || s.fullName || '' },
    { id: 'gender', label: 'Gender', group: 'Basic Profile', getVal: s => s.gender || 'Male' },
    { id: 'dob', label: 'Date of Birth (DOB / Password)', group: 'Basic Profile', getVal: s => s.dob || '' },
    { id: 'loginId', label: 'Portal Login ID', group: 'Basic Profile', getVal: s => s.loginId || s.regNo || s.id || '' },

    { id: 'course', label: 'Course Admitted', group: 'Academic Details', getVal: s => s.course || s.courseAdmitted || s.department || '' },
    { id: 'department', label: 'Department', group: 'Academic Details', getVal: s => s.department || '' },
    { id: 'batch', label: 'Batch (e.g. 2022-2026)', group: 'Academic Details', getVal: s => s.batch || '2022-2026' },
    { id: 'year', label: 'Academic Year', group: 'Academic Details', getVal: s => s.year || '1st Year' },
    { id: 'sem', label: 'Semester', group: 'Academic Details', getVal: s => s.sem || s.semester || '1st Sem' },
    { id: 'dateOfAdmission', label: 'Date of Admission', group: 'Academic Details', getVal: s => s.dateOfAdmission || '' },
    { id: 'status', label: 'Academic Status', group: 'Academic Details', getVal: s => s.status || 'Active' },
    { id: 'attendance', label: 'Attendance %', group: 'Academic Details', getVal: s => `${s.attendance !== undefined ? s.attendance : 85}%` },

    { id: 'bankName', label: 'Bank Name', group: 'Bank & Financials', getVal: s => s.bankName || '' },
    { id: 'bankAccountNo', label: 'Bank Account Number', group: 'Bank & Financials', getVal: s => s.bankAccountNo || '' },
    { id: 'ifscCode', label: 'IFSC Code', group: 'Bank & Financials', getVal: s => s.ifscCode || '' },
    { id: 'bankBranch', label: 'Bank Branch', group: 'Bank & Financials', getVal: s => s.bankBranch || '' },
    { id: 'feeStatus', label: 'Fee Clearance Status', group: 'Bank & Financials', getVal: s => s.feeStatus || 'Pending' },
    { id: 'donation', label: 'Donation / Quota', group: 'Bank & Financials', getVal: s => s.donation || 'Nil' },

    { id: 'fatherName', label: "Father's Name", group: 'Family & Contact', getVal: s => s.fatherName || '' },
    { id: 'motherName', label: "Mother's Name", group: 'Family & Contact', getVal: s => s.motherName || '' },
    { id: 'phone', label: 'Student Mobile / Phone', group: 'Family & Contact', getVal: s => s.phone || s.mobile || '' },
    { id: 'email', label: 'Email Address', group: 'Family & Contact', getVal: s => s.email || '' },
    { id: 'nationality', label: 'Nationality', group: 'Family & Contact', getVal: s => s.nationality || 'Indian' },
    { id: 'religion', label: 'Religion', group: 'Family & Contact', getVal: s => s.religion || 'Hindu' },
    { id: 'caste', label: 'Caste / Community', group: 'Family & Contact', getVal: s => s.caste || s.casteCommunity || '' },
    { id: 'address', label: 'Address', group: 'Family & Contact', getVal: s => s.address || '' },
    { id: 'tenthMarks', label: '10th Marks / Board', group: 'Academic Details', getVal: s => s.tenthMarks || '' },
    { id: 'twelfthMarks', label: '12th Marks / Board', group: 'Academic Details', getVal: s => s.twelfthMarks || '' },
  ];

  const handleExportFields = (fieldIds, customFileName) => {
    if (!fieldIds || fieldIds.length === 0) {
      showToast('Please select at least one field to export.');
      return;
    }
    const selectedCols = EXPORT_COLUMNS_CONFIG.filter(c => fieldIds.includes(c.id));
    const headers = selectedCols.map(c => `"${c.label}"`);
    const rows = filteredStudents.map(s => {
      return selectedCols.map(c => `"${String(c.getVal(s) || '').replace(/"/g, '""')}"`);
    });

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    const timestamp = new Date().toISOString().split('T')[0];
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${customFileName || 'VCAS_Student_Export'}_${timestamp}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`✓ Downloaded ${rows.length} student records (${selectedCols.length} fields)`);
  };

  const handleQuickExport = (presetKey) => {
    if (presetKey === 'aadhaar_only') {
      handleExportFields(['regNo', 'rollNo', 'name', 'aadhaar'], 'VCAS_Students_Aadhaar_Only');
    } else if (presetKey === 'pan_only') {
      handleExportFields(['regNo', 'rollNo', 'name', 'pan'], 'VCAS_Students_PAN_Only');
    } else if (presetKey === 'bank_only') {
      handleExportFields(['regNo', 'rollNo', 'name', 'bankName', 'bankAccountNo', 'ifscCode', 'bankBranch'], 'VCAS_Students_Bank_Accounts_Only');
    } else if (presetKey === 'fees_only') {
      handleExportFields(['regNo', 'rollNo', 'name', 'course', 'year', 'feeStatus', 'donation'], 'VCAS_Students_Fee_Status_Only');
    } else if (presetKey === 'credentials_only') {
      handleExportFields(['regNo', 'rollNo', 'name', 'loginId', 'dob'], 'VCAS_Students_Portal_Credentials_Only');
    } else if (presetKey === 'all') {
      handleExportFields(EXPORT_COLUMNS_CONFIG.map(c => c.id), 'VCAS_Student_Master_Registry');
    }
  };

  const handleExportAllStudentsCSV = () => {
    handleQuickExport('all');
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingStudent) return;
    setIsSaving(true);
    try {
      const targetId = editingStudent._originalId || editingStudent._id || editingStudent.studentId || editingStudent.id;
      const payload = {
        ...editingStudent,
        regNo: (editingStudent.regNo || editingStudent.registerNo || editingStudent.studentId || editingStudent.id || '').trim().toUpperCase(),
        rollNo: (editingStudent.rollNo || '').trim().toUpperCase(),
        year: editingStudent.year || '1st Year',
        sem: editingStudent.sem || editingStudent.semester || '1st Sem',
        semester: editingStudent.sem || editingStudent.semester || '1st Sem',
        batch: (editingStudent.batch || '').replace('–', '-').trim(),
        loginId: (editingStudent.loginId || editingStudent.regNo || editingStudent.studentId || '').trim().toUpperCase(),
        password: editingStudent.dob,
        studentId: editingStudent.regNo || editingStudent.studentId || editingStudent.id,
        id: editingStudent.regNo || editingStudent.studentId || editingStudent.id,
        name: (editingStudent.name || editingStudent.fullName || '').trim().toUpperCase(),
        gender: editingStudent.gender || 'Male',
        dob: editingStudent.dob || '',
        fatherName: (editingStudent.fatherName || '').trim().toUpperCase(),
        nationality: (editingStudent.nationality || 'INDIAN').trim().toUpperCase(),
        religion: (editingStudent.religion || 'HINDU').trim().toUpperCase(),
        caste: (editingStudent.caste || editingStudent.casteCommunity || '').trim().toUpperCase(),
        casteCommunity: (editingStudent.casteCommunity || editingStudent.caste || '').trim().toUpperCase(),
        nationalityReligion: (editingStudent.nationalityReligion || `${editingStudent.nationality || 'INDIAN'} & ${editingStudent.religion || 'HINDU'}`).trim().toUpperCase(),
        aadhaar: (editingStudent.aadhaar || '').trim(),
        pan: (editingStudent.pan || '').trim().toUpperCase(),
        bankAccountNo: (editingStudent.bankAccountNo || '').trim(),
        bankName: (editingStudent.bankName || '').trim(),
        ifscCode: (editingStudent.ifscCode || '').trim().toUpperCase(),
        bankBranch: (editingStudent.bankBranch || '').trim(),
        drivingLicense: (editingStudent.drivingLicense || '').trim().toUpperCase(),
        emisNumber: (editingStudent.emisNumber || '').trim(),
        tenthMarks: (editingStudent.tenthMarks || '').trim(),
        twelfthMarks: (editingStudent.twelfthMarks || '').trim(),
        donation: (editingStudent.donation || '').trim(),
        courseAdmitted: (editingStudent.courseAdmitted || editingStudent.course || editingStudent.department || '').trim().toUpperCase(),
        course: (editingStudent.course || editingStudent.courseAdmitted || editingStudent.department || '').trim().toUpperCase(),
        department: (editingStudent.department || editingStudent.courseAdmitted || editingStudent.course || '').trim().toUpperCase(),
        status: editingStudent.status || 'Active',
        attendance: Number(editingStudent.attendance || 100)
      };

      const res = await fetch(`${API_BASE}/students/${targetId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await res.json();
      if (res.ok && result.success) {
        const updated = normalizeStudent(result.data);
        const originalRef = editingStudent._originalId;
        const originalId = editingStudent._originalStudentId || editingStudent.id;

        setStudents(prev => {
          const next = prev.map(s => {
            if (
              (originalRef && (s._id === originalRef || s.studentId === originalRef || s.id === originalRef)) ||
              (s._id && updated._id && s._id === updated._id) ||
              (s.studentId && updated.studentId && s.studentId === updated.studentId) ||
              (s.id === originalId || s.id === updated.id)
            ) {
              return updated;
            }
            return s;
          });
          try {
            localStorage.setItem('vcas_students_cache', JSON.stringify(next));
          } catch (e) { }
          return next;
        });

        try {
          window.dispatchEvent(new Event('vcas_students_updated'));
        } catch (_) { }

        if (selectedStudentProfile) {
          setSelectedStudentProfile(updated);
        }
        setEditingStudent(null);
        showToast(`Student "${updated.name}" updated successfully!`);
      } else {
        alert(result.message || 'Failed to update student');
      }
    } catch (err) {
      console.error('Error updating student:', err);
      alert('Unable to connect to backend server. Make sure backend is running on port 5000.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteModalStudent) return;
    setIsSaving(true);
    try {
      const targetId = deleteModalStudent._id || deleteModalStudent.studentId || deleteModalStudent.id;
      const res = await fetch(`${API_BASE}/students/${targetId}`, {
        method: 'DELETE'
      });
      const result = await res.json();
      if (res.ok && result.success) {
        const deletedId = deleteModalStudent.id;
        const deletedMongoId = deleteModalStudent._id || deleteModalStudent.mongoId;
        const deletedRollNo = deleteModalStudent.rollNo;
        setStudents(prev => {
          const next = prev.filter(s => s.id !== deletedId && s._id !== deletedMongoId);
          try {
            localStorage.setItem('vcas_students_cache', JSON.stringify(next));
          } catch (e) { }
          return next;
        });
        // Also purge deleted student from fee caches so accountant side stays in sync
        try {
          const feeRecords = JSON.parse(localStorage.getItem('vcas_real_fee_records') || '[]');
          const updatedFeeRecords = feeRecords.filter(r =>
            r.id !== deletedId &&
            r.mongoId !== deletedMongoId &&
            r.rollNo !== deletedRollNo &&
            r.id !== deletedMongoId
          );
          localStorage.setItem('vcas_real_fee_records', JSON.stringify(updatedFeeRecords));
        } catch (e) { }
        try {
          const savedPayments = JSON.parse(localStorage.getItem('vcas_saved_fee_payments') || '{}');
          if (deletedId && savedPayments[deletedId]) delete savedPayments[deletedId];
          if (deletedRollNo && savedPayments[deletedRollNo]) delete savedPayments[deletedRollNo];
          localStorage.setItem('vcas_saved_fee_payments', JSON.stringify(savedPayments));
        } catch (e) { }
        try {
          window.dispatchEvent(new Event('vcas_students_updated'));
        } catch (_) { }
        showToast(`Student "${deleteModalStudent.name}" deleted successfully.`);
        setDeleteModalStudent(null);
      } else {
        alert(result.message || 'Failed to delete student');
      }
    } catch (err) {
      console.error('Error deleting student:', err);
      alert('Unable to connect to backend server.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleBulkDelete = async () => {
    if (!selectedStudentItems.length) return;
    if (!window.confirm(`Delete ${selectedStudentItems.length} selected student(s)? This action cannot be undone.`)) return;

    setIsBulkDeleting(true);
    try {
      const ids = selectedStudentItems
        .map(student => getStudentIdentifier(student))
        .filter(Boolean);

      const res = await fetch(`${API_BASE}/students/bulk-delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids })
      });
      const result = await res.json();

      if (!res.ok || !result.success) {
        throw new Error(result.message || 'Failed to delete selected students');
      }

      const validIds = new Set(ids);
      setStudents(prev => {
        const next = prev.filter(student => !validIds.has(getStudentIdentifier(student)));
        try {
          localStorage.setItem('vcas_students_cache', JSON.stringify(next));
        } catch (e) { }
        return next;
      });

      // Also purge deleted students from fee caches so accountant side stays in sync
      try {
        const feeRecords = JSON.parse(localStorage.getItem('vcas_real_fee_records') || '[]');
        const updatedFeeRecords = feeRecords.filter(r => !validIds.has(r.id) && !validIds.has(r.mongoId) && !validIds.has(r.rollNo));
        localStorage.setItem('vcas_real_fee_records', JSON.stringify(updatedFeeRecords));
      } catch (e) { }
      try {
        const savedPayments = JSON.parse(localStorage.getItem('vcas_saved_fee_payments') || '{}');
        validIds.forEach(id => { if (savedPayments[id]) delete savedPayments[id]; });
        localStorage.setItem('vcas_saved_fee_payments', JSON.stringify(savedPayments));
      } catch (e) { }

      setSelectedRows([]);
      setShowBulkSelection(false);
      setShowBulkDeleteModal(false);
      try {
        window.dispatchEvent(new Event('vcas_students_updated'));
      } catch (_) { }
      showToast(`${selectedStudentItems.length} student(s) deleted successfully.`);
    } catch (err) {
      console.error('Bulk delete failed:', err);
      alert(err.message || 'Unable to delete selected students.');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleCompleteWizard = async (newStudentData) => {
    // If student was already created by AddStudentWizard
    if (newStudentData && (newStudentData._id || newStudentData.regNo || newStudentData.id)) {
      const created = normalizeStudent(newStudentData);
      setStudents(prev => {
        const next = [created, ...prev.filter(s => s.regNo !== created.regNo && s._id !== created._id)];
        try {
          localStorage.setItem('vcas_students_cache', JSON.stringify(next));
        } catch (e) { }
        return next;
      });
      try {
        window.dispatchEvent(new Event('vcas_students_updated'));
      } catch (_) { }
      setShowAddWizard(false);
      showToast(`Student "${created.name}" registered successfully!`);
      fetchStudents();
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        name: (newStudentData.name || newStudentData.fullName || 'New Student').trim().toUpperCase(),
        regNo: (newStudentData.regNo || '').trim().toUpperCase(),
        rollNo: (newStudentData.rollNo || '').trim().toUpperCase(),
        year: newStudentData.year || '1st Year',
        loginId: (newStudentData.loginId || newStudentData.regNo || '').trim().toUpperCase(),
        password: newStudentData.dob || '',
        gender: newStudentData.gender || 'Male',
        dob: newStudentData.dob || '',
        fatherName: (newStudentData.fatherName || '').trim().toUpperCase(),
        nationalityReligion: (newStudentData.nationalityReligion || `${newStudentData.nationality || 'INDIAN'} & ${newStudentData.religion || 'HINDU'}`).trim().toUpperCase(),
        nationality: (newStudentData.nationality || 'INDIAN').trim().toUpperCase(),
        religion: (newStudentData.religion || 'HINDU').trim().toUpperCase(),
        caste: (newStudentData.caste || newStudentData.casteCommunity || '').trim().toUpperCase(),
        casteCommunity: (newStudentData.casteCommunity || newStudentData.caste || '').trim().toUpperCase(),
        aadhaar: (newStudentData.aadhaar || '').trim(),
        pan: (newStudentData.pan || '').trim().toUpperCase(),
        bankAccountNo: (newStudentData.bankAccountNo || '').trim(),
        bankName: (newStudentData.bankName || '').trim(),
        ifscCode: (newStudentData.ifscCode || '').trim().toUpperCase(),
        bankBranch: (newStudentData.bankBranch || '').trim(),
        drivingLicense: (newStudentData.drivingLicense || '').trim().toUpperCase(),
        emisNumber: (newStudentData.emisNumber || '').trim(),
        tenthMarks: (newStudentData.tenthMarks || '').trim(),
        twelfthMarks: (newStudentData.twelfthMarks || '').trim(),
        donation: (newStudentData.donation || '0').trim(),
        dateOfAdmission: newStudentData.dateOfAdmission || new Date().toISOString().split('T')[0],
        courseAdmitted: (newStudentData.courseAdmitted || newStudentData.course || newStudentData.department || '').trim().toUpperCase(),
        department: (newStudentData.courseAdmitted || newStudentData.department || '').trim(),
        course: (newStudentData.courseAdmitted || newStudentData.course || '').trim(),
        status: 'Active',
        attendance: 100,
        feeStatus: newStudentData.feeStatus || 'Pending'
      };

      const res = await fetch(`${API_BASE}/students`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await res.json();
      if (res.ok && result.success) {
        const created = normalizeStudent(result.data);
        setStudents(prev => {
          const next = [created, ...prev];
          try {
            localStorage.setItem('vcas_students_cache', JSON.stringify(next));
          } catch (e) { }
          return next;
        });
        try {
          window.dispatchEvent(new Event('vcas_students_updated'));
        } catch (_) { }
        setShowAddWizard(false);
        showToast(`Student "${created.name}" registered successfully!`);
      } else {
        alert(result.message || 'Failed to register student');
      }
    } catch (err) {
      console.error('Error creating student:', err);
      alert('Unable to connect to backend server.');
    } finally {
      setIsSaving(false);
    }
  };

  if (selectedStudentProfile) {
    return (
      <StudentProfileView
        student={selectedStudentProfile}
        onBack={() => setSelectedStudentProfile(null)}
        user={user}
        canViewFees={canViewFees}
        onDownloadCredentials={!isReadOnlyMode ? handleDownloadStudentCredentials : undefined}
        onPrintCredentials={!isReadOnlyMode ? handlePrintStudentCredentials : undefined}
        onEdit={!isReadOnlyMode ? (stu) => {
          setSelectedStudentProfile(null);
          setEditingStudent({
            ...stu,
            _originalId: stu._id || stu.studentId || stu.id,
            _originalStudentId: stu.studentId || stu.id,
            id: stu.studentId || stu.id,
            studentId: stu.studentId || stu.id,
            admNo: stu.admNo || stu.admissionNo || '',
            sem: stu.sem || stu.semester || '1st Sem'
          });
        } : undefined}
      />
    );
  }

  if (showAddWizard) {
    return (
      <AddStudentWizard
        user={user}
        onBack={() => setShowAddWizard(false)}
        onComplete={handleCompleteWizard}
        isSaving={isSaving}
      />
    );
  }

  return (
    <div className="space-y-6">

      {/* HEADER ROW */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-slate-900">Students</h1>
            {isSuperAdmin && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-700 border border-purple-200 shadow-2xs">
                <Key className="w-3.5 h-3.5" />
                <span>Super Admin Credentials Access</span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {students.length} total students enrolled {isSuperAdmin ? '• Credentials download authorized' : ''}
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {!isReadOnlyMode && (
            <>
              {isSuperAdmin && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleQuickExport('aadhaar_only')}
                    className="hidden lg:inline-flex px-3 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold rounded-xl text-xs border border-emerald-200 shadow-xs items-center gap-1.5 transition-all cursor-pointer"
                    title="Download Aadhaar numbers with student identification"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-600" />
                    <span>⚡ Aadhaar Only</span>
                  </button>
                  <button
                    onClick={() => setShowExportModal(true)}
                    className="px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs shadow-md shadow-purple-500/20 flex items-center gap-2 transition-all cursor-pointer"
                    title="Download specific individual fields or configure custom export"
                  >
                    <Download className="w-4 h-4 text-white" />
                    <span>Download / Export Fields</span>
                  </button>
                </div>
              )}
              <button
                onClick={() => setShowExcelUploadModal(true)}
                className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-md shadow-emerald-500/20 flex items-center gap-2 transition-all cursor-pointer"
                title="Directly upload Excel spreadsheet (.xlsx, .xls, .csv) with student records"
              >
                <FileSpreadsheet className="w-4 h-4 text-white" />
                <span>Upload Excel</span>
              </button>
              <button
                onClick={() => {
                  setBatchError('');
                  setShowAddBatchModal(true);
                }}
                className="px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs shadow-md shadow-purple-500/20 flex items-center gap-2 transition-all cursor-pointer"
              >
                <Layers className="w-4 h-4" />
                <span>Add Batch</span>
              </button>
              <button
                onClick={() => {
                  setDeleteBatchError('');
                  setBatchToDelete(null);
                  setShowDeleteBatchModal(true);
                }}
                className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold rounded-xl text-xs shadow-xs flex items-center gap-2 transition-all cursor-pointer"
                title="Delete an existing batch"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete Batch</span>
              </button>
              <button
                onClick={() => setShowAddWizard(true)}
                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-md shadow-blue-500/20 flex items-center gap-2 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Student
              </button>
            </>
          )}
          {isReadOnlyMode && (
            <span className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-100 text-slate-600 text-xs font-bold">
              <Eye className="w-4 h-4" />
              View Mode
            </span>
          )}
        </div>
      </div>

      {/* ERROR BANNER */}
      {errorMessage && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-center justify-between text-xs text-rose-700 font-medium">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            onClick={fetchStudents}
            className="px-3 py-1 bg-white border border-rose-200 rounded-lg font-bold text-rose-700 hover:bg-rose-100 cursor-pointer transition-all"
          >
            Retry Connection
          </button>
        </div>
      )}

      {/* COHORT & BATCH NAVIGATION TABS BAR */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 scrollbar-none">
          <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider flex items-center gap-1.5 mr-1 shrink-0">
            <Layers className="w-4 h-4 text-purple-600" />
            <span>Batches:</span>
          </span>
          <button
            type="button"
            onClick={() => setSelectedBatch('')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer shrink-0 ${!selectedBatch.trim() || selectedBatch.toLowerCase() === 'all' || selectedBatch.toLowerCase() === 'all batches'
              ? 'bg-purple-600 text-white shadow-sm shadow-purple-500/30'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
          >
            All Batches ({students.length})
          </button>
          {uniqueBatches.map(b => {
            const count = students.filter(s => (s.batch || '2022-2026').replace('–', '-').trim().toLowerCase() === b.toLowerCase()).length;
            const isSelected = selectedBatch.replace('–', '-').trim().toLowerCase() === b.toLowerCase();
            return (
              <div
                key={b}
                className={`inline-flex items-center rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 border ${isSelected
                  ? 'bg-purple-600 text-white border-purple-600 shadow-sm shadow-purple-500/30'
                  : 'bg-purple-50 hover:bg-purple-100 text-purple-800 border-purple-200/70'
                  }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedBatch(b)}
                  className="pl-3.5 pr-2 py-1.5 flex items-center gap-2 cursor-pointer"
                >
                  <span>Batch {b}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${isSelected ? 'bg-purple-800 text-white' : 'bg-purple-200 text-purple-900'
                    }`}>
                    {count}
                  </span>
                </button>
                {!isReadOnlyMode && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteBatchError('');
                      setBatchToDelete({ name: b, count });
                    }}
                    title={`Delete Batch ${b}`}
                    aria-label={`Delete Batch ${b}`}
                    className={`pr-2.5 pl-1 py-1.5 rounded-r-xl transition-colors cursor-pointer ${isSelected
                      ? 'text-purple-200 hover:text-white'
                      : 'text-purple-400 hover:text-rose-600'
                      }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* FILTER & SEARCH BAR CONTAINER */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">

          {/* Search Input - Prominent and Spacious */}
          <div className="relative flex-1 min-w-[280px] sm:min-w-[340px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by student name, roll no, register number, department..."
              className="w-full pl-10 pr-9 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-900 placeholder-slate-400 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none transition-all h-10"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 rounded-md"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filters Group */}
          <div className="flex flex-wrap items-center gap-2.5">
            {!isReadOnlyMode && isSuperAdmin && (
              <div className="flex items-center gap-2 mr-1">
                <label className="inline-flex items-center gap-2 px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-[11px] font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showBulkSelection || (filteredStudents.length > 0 && filteredStudents.every(student => selectedRows.includes(getStudentIdentifier(student))))}
                    onChange={handleSelectAll}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>{selectedRows.length > 0 ? `${selectedRows.length} Selected` : 'Select All'}</span>
                </label>
                {selectedRows.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRows([]);
                        setShowBulkSelection(false);
                      }}
                      className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl text-[11px] font-bold text-slate-700 cursor-pointer"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowBulkDeleteModal(true)}
                      className="px-2.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-[11px] font-bold shadow-md shadow-rose-500/20 cursor-pointer"
                    >
                      Delete Selected
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Batch Filter Input (Type Mode) */}
            <div className="relative flex items-center">
              <input
                type="text"
                list="batch-filter-datalist"
                value={selectedBatch}
                onChange={(e) => setSelectedBatch(e.target.value)}
                placeholder="Type Batch (e.g. 2022-2026)..."
                className="w-full sm:w-auto pl-3.5 pr-8 py-2 bg-purple-50/70 border border-purple-200 rounded-xl text-xs font-bold text-purple-950 placeholder:text-purple-400 placeholder:font-normal focus:bg-white focus:border-purple-500 focus:ring-2 focus:ring-purple-200 focus:outline-none transition-all h-10 min-w-[190px]"
              />
              <datalist id="batch-filter-datalist">
                {uniqueBatches.map(b => (
                  <option key={b} value={b}>Batch {b}</option>
                ))}
              </datalist>
              {selectedBatch && (
                <button
                  type="button"
                  onClick={() => setSelectedBatch('')}
                  className="absolute right-2.5 text-purple-400 hover:text-purple-700 p-0.5 rounded-md transition-colors cursor-pointer"
                  title="Clear batch filter"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Department Dropdown Filter */}
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer h-10"
            >
              <option value="All Departments">All Departments</option>
              {departmentsList.length > 0 ? (
                departmentsList.map(d => (
                  <option key={d._id || d.code} value={d.name}>{d.name}</option>
                ))
              ) : (
                <option value="Computer Science">Computer Science</option>
              )}
            </select>

            {/* Year Dropdown Filter (3 Years) */}
            <select
              value={selectedYear}
              onChange={(e) => handleYearFilterChange(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer h-10"
            >
              <option value="All Years">All Years</option>
              {uniqueYears.map(year => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>

            {/* Semesters Filter (6 Semesters - 2 per Year) */}
            <select
              value={selectedSemester}
              onChange={(e) => setSelectedSemester(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer h-10"
            >
              <option value="All Semesters">All Semesters</option>
              {availableSemesters.map(sem => (
                <option key={sem} value={sem}>{sem}</option>
              ))}
            </select>

            {/* Class / Subject Filter */}
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer h-10 min-w-[140px]"
            >
              <option value="All Subjects">All Classes</option>
              {classesList.length > 0 && (
                <optgroup label="Classes">
                  {classesList.map(c => (
                    <option key={c._id || c.code} value={c.code || c.name}>
                      {c.code} - {c.name || 'Class'} {c.year ? `(Yr ${c.year}${c.semester ? ` Sem ${c.semester}` : ''})` : ''}
                    </option>
                  ))}
                </optgroup>
              )}
              {subjectsList.filter(sub => (sub.code || '').toUpperCase().trim() !== 'CS101').length > 0 && (
                <optgroup label="Subjects">
                  {subjectsList
                    .filter(sub => (sub.code || '').toUpperCase().trim() !== 'CS101')
                    .map(sub => (
                      <option key={sub._id || sub.code} value={sub.code || sub.name}>
                        {sub.code ? `${sub.code} - ${sub.name}` : sub.name}
                      </option>
                    ))}
                </optgroup>
              )}
            </select>

            {/* Fee Statuses Filter (Accountant & Office Staff Only) */}
            {canViewFees && (
              <select
                value={selectedFeeStatus}
                onChange={(e) => setSelectedFeeStatus(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer h-10"
              >
                <option value="All Statuses">All Statuses</option>
                <option value="Paid">Paid</option>
                <option value="Pending">Pending</option>
                <option value="Partial">Partial</option>
                <option value="Overdue">Overdue</option>
              </select>
            )}
          </div>

        </div>
      </div>

      {/* BATCH-WISE SEPARATE DISPLAY / UNIFIED TABLE */}
      {(() => {
        // Row renderer helper
        const renderStudentRow = (student, idx) => {
          const studentId = getStudentIdentifier(student);
          const isSelected = !!studentId && selectedRows.includes(studentId);
          const showCheckboxes = showBulkSelection || selectedRows.length > 0;

          return (
            <tr key={student._id || student.id || student.rollNo || idx} className="hover:bg-slate-50/80 transition-colors">
              {showCheckboxes && (
                <td className="py-3.5 px-3 text-center w-12">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => handleSelectRow(studentId)}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    title={`Select ${student.name || 'student'}`}
                  />
                </td>
              )}

              <td className="py-3.5 px-3 text-center text-slate-500 font-bold tabular-nums">{idx + 1}</td>

              {/* Name & Reg No */}
              <td className="py-3.5 px-5 cursor-pointer whitespace-nowrap" onClick={() => setSelectedStudentProfile(student)}>
                <div className="flex items-center gap-2.5 group">
                  <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center border border-slate-200 shrink-0 overflow-hidden group-hover:bg-blue-100 group-hover:text-blue-600 transition-colors">
                    {student.photo ? (
                      <img
                        src={student.photo}
                        alt={`${student.name || student.fullName || 'Student'} photo`}
                        className="w-full h-full object-cover"
                        onError={(event) => { event.currentTarget.style.display = 'none'; }}
                      />
                    ) : (
                      (student.name || student.fullName || 'S').charAt(0)
                    )}
                  </div>
                  <div>
                    <p className="font-extrabold text-slate-900 leading-tight group-hover:text-blue-600 transition-colors uppercase">
                      {student.name || student.fullName}
                    </p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-[10px] text-blue-700 font-mono font-bold bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                        Reg No: {student.regNo || student.id}
                      </span>
                    </div>
                  </div>
                </div>
              </td>

              {/* Batch */}
              <td className="py-3.5 px-3 text-center whitespace-nowrap">
                <span className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 font-bold text-xs border border-purple-200 font-mono">
                  {student.batch || '2022-2026'}
                </span>
              </td>

              {/* Year */}
              <td className="py-3.5 px-3 text-center whitespace-nowrap">
                <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 font-bold text-[10px] border border-amber-200">
                  {student.year || '1st Year'}
                </span>
              </td>

              {/* Gender */}
              <td className="py-3.5 px-3 text-center whitespace-nowrap">
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[10px]">
                  {student.gender || 'MALE'}
                </span>
              </td>

              {/* Date of Birth */}
              <td className="py-3.5 px-3 text-center font-medium text-slate-700 whitespace-nowrap">
                {student.dob || '—'}
              </td>

              {/* Father's Name */}
              <td className="py-3.5 px-4 font-semibold text-slate-800 uppercase whitespace-nowrap">
                {student.fatherName || '—'}
              </td>

              {/* Roll Number */}
              <td className="py-3.5 px-3 text-center text-slate-700 font-mono font-bold whitespace-nowrap">
                {student.rollNo || '—'}
              </td>

              {/* Date of Admission */}
              <td className="py-3.5 px-3 text-center font-medium text-slate-700 whitespace-nowrap">
                {student.dateOfAdmission || '—'}
              </td>

              {/* Course in Which Admitted */}
              <td className="py-3.5 px-4 font-bold text-blue-700 whitespace-nowrap">
                {student.courseAdmitted || student.course || student.department || '—'}
              </td>

              {/* Status Badge */}
              <td className="py-3.5 px-3 text-center whitespace-nowrap">
                <span className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[10px] font-bold ${student.status === 'Active'
                  ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                  : 'bg-slate-100 text-slate-500 border border-slate-200'
                  }`}>
                  {student.status || 'Active'}
                </span>
              </td>

              {/* Student Slip (Super Admin only) */}
              {isSuperAdmin && (
                <td className="py-3.5 px-4 text-center whitespace-nowrap">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setCredentialModalStudent(student);
                    }}
                    title="Download & View Official Student Slip"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 transition-all shadow-2xs cursor-pointer"
                  >
                    <Key className="w-3.5 h-3.5 text-purple-600" />
                    <span>Student Slip</span>
                  </button>
                </td>
              )}

              {/* Action Buttons */}
              <td className="py-3.5 px-5 text-right whitespace-nowrap">
                <div className="flex items-center justify-end gap-1">
                  {!isReadOnlyMode && isSuperAdmin && (
                    <>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDownloadStudentCredentials(student);
                        }}
                        title="Download Student Credentials & Data"
                        className="p-1.5 text-purple-600 hover:text-purple-700 hover:bg-purple-50 rounded-lg transition-all"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePrintStudentCredentials(student);
                        }}
                        title="Print Student Credentials Slip"
                        className="p-1.5 text-purple-600 hover:text-purple-700 hover:bg-purple-50 rounded-lg transition-all"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => setSelectedStudentProfile(student)}
                    title="View Full Profile"
                    className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  {!isReadOnlyMode && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingStudent({
                          ...student,
                          _originalId: student._id || student.studentId || student.id,
                          _originalStudentId: student.studentId || student.id,
                          id: student.studentId || student.id,
                          studentId: student.studentId || student.id,
                          admNo: student.admNo || student.admissionNo || '',
                          sem: student.sem || student.semester || '1st Sem'
                        });
                      }}
                      title="Edit Student"
                      className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                  )}
                  {!isReadOnlyMode && (
                    <button
                      onClick={() => setDeleteModalStudent(student)}
                      title="Delete Student"
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </td>
            </tr>
          );
        };

        // Table renderer helper
        const renderTableCard = (studentList, batchTitle = null) => {
          return (
            <div key={batchTitle || 'unified-table'} className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
              {batchTitle && (
                <div className="bg-gradient-to-r from-purple-50/90 to-slate-50 border-b border-purple-100 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="w-2.5 h-2.5 rounded-full bg-purple-600"></span>
                    <span className="text-xs font-black uppercase text-purple-950 tracking-wider">
                      BATCH: {batchTitle}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-extrabold border border-purple-200">
                      {studentList.length} {studentList.length === 1 ? 'Student' : 'Students'} Enrolled
                    </span>
                  </div>
                  {(!selectedBatch.trim() || selectedBatch.toLowerCase() === 'all' || selectedBatch.toLowerCase() === 'all batches') && (
                    <button
                      type="button"
                      onClick={() => setSelectedBatch(batchTitle)}
                      className="text-xs font-bold text-blue-600 hover:text-blue-800 transition-colors flex items-center gap-1 cursor-pointer self-start sm:self-auto"
                    >
                      Filter Only Batch {batchTitle} →
                    </button>
                  )}
                </div>
              )}

              <div className="max-h-[calc(100dvh-220px)] min-h-[160px] overflow-auto [scrollbar-gutter:stable]">
                <table className="w-full text-left border-collapse min-w-[950px]">
                  <thead className="sticky top-0 z-10 bg-slate-50 shadow-[0_1px_0_0_#e2e8f0]">
                    <tr className="border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 whitespace-nowrap">
                      <th className="py-3.5 px-3 text-center">S. NO.</th>
                      <th className="py-3.5 px-5 text-left">STUDENT / REG NO</th>
                      <th className="py-3.5 px-3 text-center">BATCH</th>
                      <th className="py-3.5 px-3 text-center">YEAR</th>
                      <th className="py-3.5 px-3 text-center">GENDER</th>
                      <th className="py-3.5 px-3 text-center">DOB</th>
                      <th className="py-3.5 px-4 text-left">FATHER'S NAME</th>
                      <th className="py-3.5 px-3 text-center">ROLL NO</th>
                      <th className="py-3.5 px-3 text-center">ADM DATE</th>
                      <th className="py-3.5 px-4 text-left">COURSE ADMITTED</th>
                      <th className="py-3.5 px-3 text-center">STATUS</th>
                      {isSuperAdmin && <th className="py-3.5 px-4 text-center">STUDENT SLIP</th>}
                      <th className="py-3.5 px-5 text-right">ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs font-medium">
                    {studentList.length === 0 ? (
                      <tr>
                        <td colSpan={(!isReadOnlyMode && isSuperAdmin ? 1 : 0) + (isSuperAdmin ? 13 : 12)} className="py-10 text-center text-slate-400 font-normal">
                          No students found in this batch.
                        </td>
                      </tr>
                    ) : (
                      studentList.map(renderStudentRow)
                    )}
                  </tbody>
                </table>
              </div>

              {/* Card Footer */}
              <div className="px-6 py-3 bg-slate-50/50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
                <span className="font-medium">
                  {batchTitle ? `Showing ${studentList.length} students in Batch ${batchTitle}` : `Showing ${studentList.length} of ${students.length} students`}
                </span>
              </div>
            </div>
          );
        };

        if (isLoading) {
          return (
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-16 text-center">
              <div className="flex flex-col items-center justify-center gap-2.5">
                <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                <span className="text-xs font-semibold text-slate-600">Loading student records...</span>
              </div>
            </div>
          );
        }

        if (filteredStudents.length === 0) {
          return (
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-12 text-center text-slate-400 font-normal">
              No students match your filter criteria.
            </div>
          );
        }

        const isAllBatchesView = !selectedBatch.trim() || selectedBatch.toLowerCase() === 'all' || selectedBatch.toLowerCase() === 'all batches';
        return renderTableCard(
          filteredStudents,
          !isAllBatchesView ? selectedBatch : null
        );
      })()}

      {/* EDIT STUDENT MODAL (ALL FIELDS EDITABLE) */}
      {editingStudent && (
        <ModalPortal isOpen={Boolean(editingStudent)} onClose={() => setEditingStudent(null)}>
          <div className="bg-white rounded-3xl p-6 md:p-8 max-w-2xl w-full border border-slate-200 shadow-2xl space-y-6 my-auto max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Edit Student Profile</h3>
                <p className="text-xs text-slate-400 font-mono">Editing Record: {String(editingStudent.id || editingStudent.studentId || '')}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs max-h-[75vh] overflow-y-auto pr-1">

              {/* Reg No, Roll No, Year, Semester & Batch */}
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 bg-blue-50/50 p-3 rounded-2xl border border-blue-100">
                <div>
                  <label className="block font-black text-blue-900 mb-1">Register Number (Reg No) *</label>
                  <input
                    type="text"
                    required
                    value={editingStudent.regNo || editingStudent.registerNo || editingStudent.studentId || editingStudent.id || ''}
                    onChange={(e) => setEditingStudent({
                      ...editingStudent,
                      regNo: e.target.value.toUpperCase(),
                      loginId: e.target.value.toUpperCase(),
                      studentId: e.target.value.toUpperCase(),
                      id: e.target.value.toUpperCase()
                    })}
                    className="w-full px-3 py-2 bg-white border border-blue-300 rounded-xl text-blue-950 font-black uppercase font-mono focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Roll Number</label>
                  <input
                    type="text"
                    value={editingStudent.rollNo || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, rollNo: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 font-bold uppercase focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Year (1–3) *</label>
                  <select
                    value={editingStudent.year || '1st Year'}
                    onChange={(e) => {
                      const yr = e.target.value;
                      const yrNum = normalizeYear(yr);
                      let defaultSem = editingStudent.sem || '1st Sem';
                      if (yrNum === 1) defaultSem = '1st Sem';
                      else if (yrNum === 2) defaultSem = '3rd Sem';
                      else if (yrNum === 3) defaultSem = '5th Sem';
                      setEditingStudent({ ...editingStudent, year: yr, sem: defaultSem, semester: defaultSem });
                    }}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-bold text-slate-900 focus:outline-none"
                  >
                    <option value="1st Year">1st Year</option>
                    <option value="2nd Year">2nd Year</option>
                    <option value="3rd Year">3rd Year</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Semester (1–6) *</label>
                  <select
                    value={editingStudent.sem || editingStudent.semester || '1st Sem'}
                    onChange={(e) => setEditingStudent({ ...editingStudent, sem: e.target.value, semester: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-bold text-slate-900 focus:outline-none"
                  >
                    {(() => {
                      const yrNum = normalizeYear(editingStudent.year);
                      const sems = yrNum === 1 ? ['1st Sem', '2nd Sem'] :
                        yrNum === 2 ? ['3rd Sem', '4th Sem'] :
                          yrNum === 3 ? ['5th Sem', '6th Sem'] :
                            ['1st Sem', '2nd Sem', '3rd Sem', '4th Sem', '5th Sem', '6th Sem'];
                      return sems.map(s => <option key={s} value={s}>{s}</option>);
                    })()}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Batch (e.g. 2022-2026) *</label>
                  <input
                    type="text"
                    list="edit-batch-suggestions"
                    value={editingStudent.batch || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, batch: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-bold text-slate-900 focus:outline-none"
                    placeholder="2022-2026"
                  />
                  <datalist id="edit-batch-suggestions">
                    {uniqueBatches.map(b => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>
              </div>

              {/* Student Name */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Student Name *</label>
                <input
                  type="text"
                  required
                  value={editingStudent.name || editingStudent.fullName || ''}
                  onChange={(e) => setEditingStudent({ ...editingStudent, name: e.target.value.toUpperCase() })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold uppercase focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              {/* Student Photo */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Student Photo</label>
                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="w-16 h-16 rounded-full overflow-hidden border border-slate-200 bg-white flex items-center justify-center text-slate-500 font-bold shrink-0">
                    {editingStudent.photo ? (
                      <img src={editingStudent.photo} alt="Student preview" className="w-full h-full object-cover" />
                    ) : (
                      (editingStudent.name || editingStudent.fullName || 'S').charAt(0)
                    )}
                  </div>
                  <div className="flex-1">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (file.size > 5 * 1024 * 1024) {
                          alert('Photo must be 5 MB or smaller.');
                          e.target.value = '';
                          return;
                        }
                        const reader = new FileReader();
                        reader.onload = (event) => setEditingStudent(prev => ({ ...prev, photo: event.target.result }));
                        reader.onerror = () => alert('Could not read this photo. Please try another file.');
                        reader.readAsDataURL(file);
                        e.target.value = '';
                      }}
                      className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-600 file:px-3 file:py-2 file:font-bold file:text-white hover:file:bg-blue-700"
                    />
                    <p className="mt-1 text-[10px] text-slate-500">JPG, PNG or WebP · up to 5 MB</p>
                  </div>
                  {editingStudent.photo && (
                    <button
                      type="button"
                      onClick={() => setEditingStudent(prev => ({ ...prev, photo: '' }))}
                      className="rounded-lg px-2.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              {/* Gender & DOB (Password) */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Gender *</label>
                  <select
                    value={editingStudent.gender || 'Male'}
                    onChange={(e) => setEditingStudent({ ...editingStudent, gender: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 focus:bg-white focus:outline-none"
                  >
                    <option value="Male">MALE</option>
                    <option value="Female">FEMALE</option>
                    <option value="Transgender">TRANSGENDER</option>
                  </select>
                </div>
                <div>
                  <label className="block font-black text-emerald-800 mb-1">Date of Birth (Password) *</label>
                  <input
                    type="date"
                    value={editingStudent.dob || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, dob: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-emerald-50/50 border border-emerald-300 rounded-xl text-emerald-950 font-bold focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Father's Name & Course */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Father's Name</label>
                  <input
                    type="text"
                    value={editingStudent.fatherName || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, fatherName: e.target.value.toUpperCase() })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold uppercase focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Course Admitted *</label>
                  <input
                    type="text"
                    value={editingStudent.courseAdmitted || editingStudent.course || ''}
                    onChange={(e) => setEditingStudent({
                      ...editingStudent,
                      courseAdmitted: e.target.value.toUpperCase(),
                      course: e.target.value.toUpperCase()
                    })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold uppercase focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Department *</label>
                  <input
                    type="text"
                    list="edit-dept-suggestions"
                    value={editingStudent.department || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, department: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold uppercase focus:bg-white focus:outline-none"
                    placeholder="e.g. Commerce, Computer Science"
                  />
                  <datalist id="edit-dept-suggestions">
                    {Array.from(new Set(students.map(s => (s.department || '').trim()).filter(Boolean))).sort().map(d => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                </div>
              </div>

              {/* Nationality, Religion, Caste */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nationality</label>
                  <input
                    type="text"
                    value={editingStudent.nationality || 'INDIAN'}
                    onChange={(e) => setEditingStudent({ ...editingStudent, nationality: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold uppercase focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Religion</label>
                  <input
                    type="text"
                    value={editingStudent.religion || 'HINDU'}
                    onChange={(e) => setEditingStudent({ ...editingStudent, religion: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold uppercase focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Caste / Community</label>
                  <input
                    type="text"
                    value={editingStudent.caste || editingStudent.casteCommunity || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, caste: e.target.value.toUpperCase(), casteCommunity: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold uppercase focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Statutory Identifiers: Aadhaar, PAN, EMIS, DL */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Aadhaar</label>
                  <input
                    type="text"
                    value={editingStudent.aadhaar || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, aadhaar: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 font-mono text-xs focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">PAN Card</label>
                  <input
                    type="text"
                    value={editingStudent.pan || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, pan: e.target.value.toUpperCase() })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 font-mono text-xs focus:outline-none uppercase"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">EMIS Number</label>
                  <input
                    type="text"
                    value={editingStudent.emisNumber || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, emisNumber: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 font-mono text-xs focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Driving License</label>
                  <input
                    type="text"
                    value={editingStudent.drivingLicense || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, drivingLicense: e.target.value.toUpperCase() })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 font-mono text-xs focus:outline-none uppercase"
                  />
                </div>
              </div>

              {/* Bank Details */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-emerald-50/40 p-3 rounded-2xl border border-emerald-100">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bank Name</label>
                  <input
                    type="text"
                    value={editingStudent.bankName || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, bankName: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 text-xs focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Account No</label>
                  <input
                    type="text"
                    value={editingStudent.bankAccountNo || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, bankAccountNo: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 font-mono text-xs focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">IFSC Code</label>
                  <input
                    type="text"
                    value={editingStudent.ifscCode || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, ifscCode: e.target.value.toUpperCase() })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 font-mono text-xs focus:outline-none uppercase"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Branch</label>
                  <input
                    type="text"
                    value={editingStudent.bankBranch || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, bankBranch: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 text-xs focus:outline-none"
                  />
                </div>
              </div>

              {/* 10th, 12th Marks & Donation */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">10th Marks / Board</label>
                  <input
                    type="text"
                    value={editingStudent.tenthMarks || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, tenthMarks: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">12th Marks / Board</label>
                  <input
                    type="text"
                    value={editingStudent.twelfthMarks || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, twelfthMarks: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Donation (₹)</label>
                  <input
                    type="text"
                    value={editingStudent.donation || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, donation: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Date of Admission & Account Status */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Date of Admission</label>
                  <input
                    type="date"
                    value={editingStudent.dateOfAdmission || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, dateOfAdmission: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Account Status</label>
                  <select
                    value={editingStudent.status || 'Active'}
                    onChange={(e) => setEditingStudent({ ...editingStudent, status: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-800"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="flex-1 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex-1 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold rounded-xl shadow-md shadow-blue-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Changes</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* BULK DELETE CONFIRMATION MODAL */}
      {showBulkDeleteModal && (
        <ModalPortal isOpen={showBulkDeleteModal} onClose={() => setShowBulkDeleteModal(false)}>
          <div className="bg-white rounded-3xl p-6 md:p-8 max-w-md w-full border border-slate-200 shadow-2xl space-y-5 my-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0 border border-rose-200">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 leading-tight">Delete Selected Students</h3>
                <p className="text-xs text-slate-500 mt-1">
                  This will permanently remove <strong className="text-slate-900">{selectedStudentItems.length}</strong> selected student record(s).
                </p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs text-slate-600">
              <p>Selected students: {selectedStudentItems.map(student => student.name || student.regNo || student.id).join(', ') || 'None'}</p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={() => setShowBulkDeleteModal(false)}
                className="flex-1 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-all border border-slate-200 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isBulkDeleting || !selectedStudentItems.length}
                onClick={handleBulkDelete}
                className="flex-1 py-2.5 px-4 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs shadow-md shadow-rose-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {isBulkDeleting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Yes, Delete</span>
                )}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteModalStudent && (
        <ModalPortal isOpen={Boolean(deleteModalStudent)} onClose={() => setDeleteModalStudent(null)}>
          <div className="bg-white rounded-3xl p-6 md:p-8 max-w-md w-full border border-slate-200 shadow-2xl space-y-5 my-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0 border border-rose-200">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 leading-tight">Delete Student Record</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Are you sure you want to delete <strong className="text-slate-900">{deleteModalStudent.name}</strong> ({deleteModalStudent.id})?
                </p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs text-slate-600">
              <p>This action will permanently remove the student record.</p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setDeleteModalStudent(null)}
                className="flex-1 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-all border border-slate-200 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleConfirmDelete}
                className="flex-1 py-2.5 px-4 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs shadow-md shadow-rose-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Yes, Delete</span>
                )}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* SUPER ADMIN STUDENT CREDENTIAL MODAL */}
      {credentialModalStudent && (
        <ModalPortal isOpen={Boolean(credentialModalStudent)} onClose={() => setCredentialModalStudent(null)}>
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn" onClick={() => setCredentialModalStudent(null)}>
            <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden animate-scaleUp" onClick={(e) => e.stopPropagation()}>
              <div className="bg-gradient-to-r from-purple-700 to-indigo-700 text-white p-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center text-white">
                      <Key className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-extrabold">Student Credentials & Data Pass</h3>
                      <p className="text-xs text-purple-200">Super Administrator Exclusive Access</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setCredentialModalStudent(null)}
                    className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-4">
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5 font-mono text-xs">
                  <div className="flex justify-between border-b border-slate-200 pb-2">
                    <span className="text-slate-500 font-sans">Student Name:</span>
                    <span className="font-bold text-slate-900 font-sans">{credentialModalStudent.name}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-200 pb-2">
                    <span className="text-slate-500 font-sans">Register Number (Reg No):</span>
                    <span className="font-bold text-purple-700">{credentialModalStudent.regNo || credentialModalStudent.id}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-200 pb-2">
                    <span className="text-slate-500 font-sans">Roll Number:</span>
                    <span className="font-semibold text-slate-800">{credentialModalStudent.rollNo || '—'}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-200 pb-2">
                    <span className="text-slate-500 font-sans">Year:</span>
                    <span className="font-bold text-amber-700 font-sans">{credentialModalStudent.year || '1st Year'}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-200 pb-2">
                    <span className="text-slate-500 font-sans">Course & Department:</span>
                    <span className="font-medium text-slate-700 font-sans">{credentialModalStudent.course || credentialModalStudent.department}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-200 pb-2">
                    <span className="text-slate-500 font-sans">Login ID:</span>
                    <span className="font-bold text-slate-900">{credentialModalStudent.loginId || credentialModalStudent.regNo || credentialModalStudent.id}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-200 pb-2">
                    <span className="text-slate-500 font-sans">Password (Date of Birth):</span>
                    <span className="font-bold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded border border-emerald-300">
                      {credentialModalStudent.dob || '—'}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-slate-200 pb-2">
                    <span className="text-slate-500 font-sans">Aadhaar / PAN:</span>
                    <span className="text-slate-800 font-semibold">{credentialModalStudent.aadhaar || '—'} • {credentialModalStudent.pan || '—'}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-200 pb-2">
                    <span className="text-slate-500 font-sans">EMIS / Driving License:</span>
                    <span className="text-slate-800 font-semibold">{credentialModalStudent.emisNumber || '—'} • {credentialModalStudent.drivingLicense || '—'}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-200 pb-2">
                    <span className="text-slate-500 font-sans">Bank Account Details:</span>
                    <span className="text-slate-800 font-semibold">{credentialModalStudent.bankName || '—'} ({credentialModalStudent.bankAccountNo || '—'})</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-200 pb-2">
                    <span className="text-slate-500 font-sans">10th & 12th Records:</span>
                    <span className="text-slate-800 font-semibold">{credentialModalStudent.tenthMarks || '—'} • {credentialModalStudent.twelfthMarks || '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-sans">Nationality / Caste / Donation:</span>
                    <span className="text-slate-800 font-semibold font-sans">{credentialModalStudent.nationality || 'Indian'} • {credentialModalStudent.caste || '—'} • {credentialModalStudent.donation || 'Nil'}</span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  🛡️ <strong>Security Clearance:</strong> As Super Administrator, you have privilege to download student authentication and academic data slips.
                </p>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(
                        `VCAS Official Student Authentication Pass\n` +
                        `Student Name: ${credentialModalStudent.name}\n` +
                        `Register Number (Reg No): ${credentialModalStudent.regNo || credentialModalStudent.id}\n` +
                        `Roll Number: ${credentialModalStudent.rollNo || '—'}\n` +
                        `Year: ${credentialModalStudent.year || '1st Year'}\n` +
                        `Login ID: ${credentialModalStudent.loginId || credentialModalStudent.regNo || credentialModalStudent.id}\n` +
                        `Password (Date of Birth): ${credentialModalStudent.dob || '—'}\n` +
                        `Course: ${credentialModalStudent.course || credentialModalStudent.department || '—'}\n` +
                        `Portal URL: http://localhost:5173/login`
                      );
                      setCopiedStudentCred(true);
                      setTimeout(() => setCopiedStudentCred(false), 2000);
                    }}
                    className="px-4 py-2.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all flex items-center gap-1.5"
                  >
                    <Check className={`w-3.5 h-3.5 ${copiedStudentCred ? 'text-emerald-600' : 'hidden'}`} />
                    <span>{copiedStudentCred ? 'Copied!' : 'Copy Info'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      handlePrintStudentCredentials(credentialModalStudent);
                    }}
                    className="px-4 py-2.5 text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-xl transition-all flex items-center gap-1.5"
                  >
                    <Printer className="w-4 h-4 text-purple-600" />
                    <span>Print Slip</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      handleDownloadStudentCredentials(credentialModalStudent);
                      setCredentialModalStudent(null);
                    }}
                    className="px-5 py-2.5 text-xs font-extrabold text-white bg-purple-600 hover:bg-purple-700 rounded-xl shadow-md shadow-purple-500/20 transition-all flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Credential Slip</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* CUSTOM FIELD EXPORT MODAL */}
      {showExportModal && (
        <ModalPortal>
          <div className="fixed inset-0 z-[9999] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
            <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden my-auto">

              {/* Header */}
              <div className="p-5 sm:p-6 bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 text-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="w-11 h-11 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20">
                    <Download className="w-6 h-6 text-purple-300" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-black tracking-tight">Custom Student Field Download</h3>
                    <p className="text-xs text-purple-200">
                      Download specific fields separately (Aadhaar alone, PAN alone, Bank details, etc.)
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowExportModal(false)}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Body */}
              <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1 text-slate-800">

                {/* 1-Click Fast Presets */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-500">
                      ⚡ Instant 1-Click Field Downloads ({filteredStudents.length} Students)
                    </span>
                    <span className="text-[11px] font-semibold text-purple-600">Direct CSV Download</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        handleQuickExport('aadhaar_only');
                        setShowExportModal(false);
                      }}
                      className="p-3 rounded-2xl border-2 border-emerald-200 bg-emerald-50/60 hover:bg-emerald-100/80 text-left transition-all group cursor-pointer shadow-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-emerald-900">Aadhaar Only</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-200 text-emerald-800 font-bold">Govt ID</span>
                      </div>
                      <p className="text-[11px] text-emerald-700 mt-1">Reg No + Roll No + Name + Aadhaar</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleQuickExport('pan_only');
                        setShowExportModal(false);
                      }}
                      className="p-3 rounded-2xl border-2 border-blue-200 bg-blue-50/60 hover:bg-blue-100/80 text-left transition-all group cursor-pointer shadow-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-blue-900">PAN Only</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-200 text-blue-800 font-bold">Tax ID</span>
                      </div>
                      <p className="text-[11px] text-blue-700 mt-1">Reg No + Roll No + Name + PAN</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleQuickExport('bank_only');
                        setShowExportModal(false);
                      }}
                      className="p-3 rounded-2xl border-2 border-amber-200 bg-amber-50/60 hover:bg-amber-100/80 text-left transition-all group cursor-pointer shadow-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-amber-900">Bank Accounts</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-200 text-amber-800 font-bold">Finance</span>
                      </div>
                      <p className="text-[11px] text-amber-700 mt-1">Account No + IFSC + Bank + Branch</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleQuickExport('fees_only');
                        setShowExportModal(false);
                      }}
                      className="p-3 rounded-2xl border-2 border-purple-200 bg-purple-50/60 hover:bg-purple-100/80 text-left transition-all group cursor-pointer shadow-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-purple-900">Fee Status</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-purple-200 text-purple-800 font-bold">Accounts</span>
                      </div>
                      <p className="text-[11px] text-purple-700 mt-1">Paid / Pending Status + Donation</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleQuickExport('credentials_only');
                        setShowExportModal(false);
                      }}
                      className="p-3 rounded-2xl border-2 border-rose-200 bg-rose-50/60 hover:bg-rose-100/80 text-left transition-all group cursor-pointer shadow-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-rose-900">Portal Credentials</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-rose-200 text-rose-800 font-bold">Security</span>
                      </div>
                      <p className="text-[11px] text-rose-700 mt-1">Login ID + Default Password (DOB)</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleQuickExport('all');
                        setShowExportModal(false);
                      }}
                      className="p-3 rounded-2xl border-2 border-slate-300 bg-slate-100 hover:bg-slate-200 text-left transition-all group cursor-pointer shadow-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-slate-900">Full Master Sheet</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-300 text-slate-800 font-bold">All 33 Cols</span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1">Complete Student Master Registry</p>
                    </button>
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                    <div>
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-600">
                        Custom Field Selection ({selectedExportFields.length} Selected)
                      </h4>
                      <p className="text-[11px] text-slate-500">Pick any individual fields to include in your customized export.</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedExportFields(EXPORT_COLUMNS_CONFIG.map(c => c.id))}
                        className="px-2.5 py-1 text-[11px] font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 rounded-lg border border-purple-200 cursor-pointer"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedExportFields(['regNo', 'rollNo', 'name'])}
                        className="px-2.5 py-1 text-[11px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-200 cursor-pointer"
                      >
                        Reset to Basic
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedExportFields([])}
                        className="px-2.5 py-1 text-[11px] font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 cursor-pointer"
                      >
                        Clear All
                      </button>
                    </div>
                  </div>

                  {/* Groups */}
                  <div className="space-y-4">
                    {['Statutory / Identity', 'Basic Profile', 'Academic Details', 'Bank & Financials', 'Family & Contact'].map(groupName => {
                      const groupFields = EXPORT_COLUMNS_CONFIG.filter(c => c.group === groupName);
                      return (
                        <div key={groupName} className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
                          <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider block mb-2">
                            {groupName}
                          </span>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                            {groupFields.map(field => {
                              const isChecked = selectedExportFields.includes(field.id);
                              return (
                                <label
                                  key={field.id}
                                  className={`flex items-center gap-2 p-2 rounded-xl border text-xs cursor-pointer transition-all ${isChecked
                                    ? 'bg-purple-50 border-purple-300 text-purple-900 font-bold shadow-2xs'
                                    : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                                    }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setSelectedExportFields(prev => [...prev, field.id]);
                                      } else {
                                        setSelectedExportFields(prev => prev.filter(x => x !== field.id));
                                      }
                                    }}
                                    className="w-3.5 h-3.5 text-purple-600 rounded border-slate-300 focus:ring-purple-500"
                                  />
                                  <span className="truncate">{field.label}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

              </div>

              {/* Footer */}
              <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
                <span className="text-xs font-semibold text-slate-600">
                  Exporting <strong className="text-purple-700">{selectedExportFields.length}</strong> fields for <strong className="text-slate-900">{filteredStudents.length}</strong> students
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowExportModal(false)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-xl transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={selectedExportFields.length === 0}
                    onClick={() => {
                      handleExportFields(selectedExportFields, 'VCAS_Custom_Student_Export');
                      setShowExportModal(false);
                    }}
                    className="px-5 py-2.5 text-xs font-black text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50 rounded-xl shadow-md shadow-purple-500/20 transition-all flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Selected CSV</span>
                  </button>
                </div>
              </div>

            </div>
          </div>
        </ModalPortal>
      )}

      {showAddBatchModal && (
        <ModalPortal isOpen={showAddBatchModal} onClose={() => setShowAddBatchModal(false)}>
          <form onSubmit={handleAddBatch} className="bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 w-full max-w-md space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">Add Batch</h2>
                <p className="text-xs text-slate-500 mt-1">Create a batch now, then assign it while adding students.</p>
              </div>
              <button type="button" onClick={() => setShowAddBatchModal(false)} className="p-1 text-slate-400 hover:text-slate-700" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <label className="block text-xs font-bold text-slate-700">
              Batch name
              <input
                autoFocus
                type="text"
                value={newBatchName}
                onChange={event => setNewBatchName(event.target.value)}
                placeholder="e.g. 2025-2028"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-medium focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-100"
              />
            </label>
            {batchError && <p className="text-xs font-semibold text-rose-600">{batchError}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowAddBatchModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200">
                Cancel
              </button>
              <button type="submit" disabled={isSavingBatch} className="px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-bold hover:bg-purple-700 disabled:opacity-60">
                {isSavingBatch ? 'Saving...' : 'Save Batch'}
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* DELETE BATCH LIST MODAL */}
      {showDeleteBatchModal && (
        <ModalPortal isOpen={showDeleteBatchModal} onClose={() => { setShowDeleteBatchModal(false); setDeleteBatchError(''); }}>
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 w-full max-w-md space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <Trash2 className="w-5 h-5 text-rose-600" />
                  <span>Delete Batches</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1">Select an empty batch to delete. Batches with enrolled students cannot be deleted until students are reassigned.</p>
              </div>
              <button type="button" onClick={() => { setShowDeleteBatchModal(false); setDeleteBatchError(''); }} className="p-1 text-slate-400 hover:text-slate-700" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>

            {deleteBatchError && <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">{deleteBatchError}</p>}

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {uniqueBatches.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 font-medium">No batches found.</div>
              ) : (
                uniqueBatches.map(b => {
                  const count = students.filter(s => (s.batch || '2022-2026').replace('–', '-').trim().toLowerCase() === b.toLowerCase()).length;
                  return (
                    <div key={b} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                      <div>
                        <span className="font-bold text-slate-900">Batch {b}</span>
                        <span className="ml-2 text-[11px] font-semibold text-slate-500">({count} student{count === 1 ? '' : 's'})</span>
                      </div>
                      <button
                        type="button"
                        disabled={isDeletingBatch || count > 0}
                        onClick={() => {
                          setDeleteBatchError('');
                          setShowDeleteBatchModal(false);
                          setBatchToDelete({ name: b, count });
                        }}
                        title={count > 0 ? 'Reassign or remove students before deleting' : `Delete Batch ${b}`}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex justify-end pt-1">
              <button type="button" onClick={() => { setShowDeleteBatchModal(false); setDeleteBatchError(''); }} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 cursor-pointer">
                Close
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* CONFIRM SINGLE BATCH DELETION MODAL */}
      {batchToDelete && (
        <ModalPortal isOpen={Boolean(batchToDelete)} onClose={() => { setBatchToDelete(null); setDeleteBatchError(''); }}>
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 w-full max-w-md space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">Delete Batch</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Batch {batchToDelete.name}</p>
                </div>
              </div>
              <button type="button" onClick={() => { setBatchToDelete(null); setDeleteBatchError(''); }} className="p-1 text-slate-400 hover:text-slate-700" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>

            {batchToDelete.count > 0 ? (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold">
                Cannot delete <strong>Batch {batchToDelete.name}</strong> because <strong>{batchToDelete.count}</strong> student(s) are currently assigned to it. Please reassign or remove those students first.
              </div>
            ) : (
              <p className="text-xs text-slate-600 font-medium">
                Are you sure you want to permanently delete <strong>Batch {batchToDelete.name}</strong>?
              </p>
            )}

            {deleteBatchError && <p className="text-xs font-semibold text-rose-600">{deleteBatchError}</p>}

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => { setBatchToDelete(null); setDeleteBatchError(''); }} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 cursor-pointer">
                Cancel
              </button>
              {batchToDelete.count === 0 && (
                <button
                  type="button"
                  disabled={isDeletingBatch}
                  onClick={() => handleDeleteBatch(batchToDelete.name)}
                  className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                >
                  {isDeletingBatch ? 'Deleting...' : 'Delete Batch'}
                </button>
              )}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* BULK EXCEL UPLOAD MODAL FOR SUPER ADMIN */}
      <ExcelStudentUploadModal
        isOpen={showExcelUploadModal}
        onClose={() => setShowExcelUploadModal(false)}
        onSuccess={async () => {
          try {
            localStorage.removeItem('vcas_students_cache');
          } catch (_) { }
          setSelectedDept('All Departments');
          setSelectedBatch('');
          setSelectedSubject('All Subjects');
          setSelectedFeeStatus('All Statuses');
          setSearchTerm('');
          await fetchStudents();
          showToast('Student database successfully refreshed from Excel file!');
        }}
        departments={departmentsList}
      />

      {/* FLOATING SUCCESS TOAST NOTIFICATION */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-3.5 bg-slate-900 text-white rounded-2xl shadow-2xl border border-slate-700 animate-slideUp text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

    </div>
  );
}
