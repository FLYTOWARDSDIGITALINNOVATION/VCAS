import React, { useState, useEffect, useMemo } from 'react';
import { API_BASE, BACKEND_URL } from '../apiConfig';
import { useStudentBatches, mergeBatches } from '../utils/useStudentBatches';
import {
  Building2,
  Award,
  CheckCircle2,
  Printer,
  Calculator,
  FileText,
  GraduationCap,
  Sparkles,
  HeartHandshake,
  ShieldCheck,
  HelpCircle,
  IndianRupee,
  Layers,
  ArrowRight,
  Edit3,
  Save,
  RotateCcw,
  RefreshCw,
  AlertCircle,
  X,
  Clock,
  UserCheck,
  Plus,
  Trash2
} from 'lucide-react';
import ModalPortal from './ModalPortal';

export const PROGRAM_SEMESTERS = [
  { num: 1, roman: 'I', key: 'sem1Fee' },
  { num: 2, roman: 'II', key: 'sem2Fee' },
  { num: 3, roman: 'III', key: 'sem3Fee' },
  { num: 4, roman: 'IV', key: 'sem4Fee' },
  { num: 5, roman: 'V', key: 'sem5Fee' },
  { num: 6, roman: 'VI', key: 'sem6Fee' }
];

export const getClusterSemFee = (cluster = {}, semesterNum = 1) => {
  const key = `sem${semesterNum}Fee`;
  const fallback = semesterNum % 2 === 1
    ? Number(cluster?.sem1Fee ?? 10000)
    : Number(cluster?.sem2Fee ?? 10000);
  const val = cluster?.[key];
  return val !== undefined && val !== null && val !== '' ? Number(val) || 0 : fallback;
};

export const getClusterProgramTotal = (cluster = {}) => {
  const enroll1 = Number(cluster?.enroll1Fee ?? 0) || 0;
  const enroll2 = Number(cluster?.enroll2Fee ?? 0) || 0;
  const reg = Number(cluster?.registrationFee ?? 0) || 0;
  return enroll1 + enroll2 + reg + PROGRAM_SEMESTERS.reduce((sum, s) => sum + getClusterSemFee(cluster, s.num), 0);
};

export const UG_FEE_STRUCTURE = [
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

export const normalizeDepartmentCodeKey = (deptOrCourse) => {
  const norm = String(deptOrCourse || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!norm) return 'B.Com';
  if (norm === 'bba' || norm === 'm' || norm.includes('businessadministration') || norm.includes('management')) {
    return 'BBA';
  }
  if (norm === 'cfs' || norm === 'cafs' || norm.includes('criminology') || norm.includes('forensic')) {
    return 'CFS';
  }
  if (norm === 'cs' || norm === 'bsccs' || norm.includes('computerscience')) {
    return 'CS';
  }
  if (norm === 'ai' || norm === 'bscai' || norm.includes('artificialintelligence')) {
    return 'AI';
  }
  if (norm === 'bm' || norm === 'bscmb' || norm.includes('microbiology')) {
    return 'BM';
  }
  if (norm === 'be' || norm === 'bscpe' || norm === 'bpe' || norm.includes('physicaleducation')) {
    return 'BE';
  }
  if (norm === 'bcom' || norm === 'c' || norm.includes('commerce')) {
    return 'B.Com';
  }
  return String(deptOrCourse || '').trim().toUpperCase();
};

export const getDepartmentFixedFee = (deptOrCourse) => {
  const departmentCode = normalizeDepartmentCodeKey(deptOrCourse);
  const found = UG_FEE_STRUCTURE.find(fee => fee.departments.includes(departmentCode));
  if (found) return found;
  if (departmentCode === 'BM' || departmentCode === 'BE') {
    return {
      cluster: departmentCode,
      departments: [departmentCode],
      deptNames: [departmentCode === 'BM' ? 'B.Sc Microbiology (BM)' : 'B.Sc Physical Education (BE)'],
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
      totalProgramFee: 68000
    };
  }
  return UG_FEE_STRUCTURE[0];
};

const SCHOLARSHIP_TEMPLATES = [
  {
    id: 'marks_550',
    criteria: 'Marks > 550',
    detail: 'Outstanding Merit (Score > 550 / 600)',
    discountPercent: 100,
    sem1: 0,
    sem2: 0,
    sem1Display: '₹0 (Free)',
    sem2Display: '₹0 (Free)',
    savings: 60000,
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
    savings: 45000,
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
    savings: 30000,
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
    savings: 15000,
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
    savings: 15000,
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
    savings: 15000,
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
const formatScholarshipAmount = amount =>
  amount === null ? 'Discretionary' : `₹${Number(amount).toLocaleString('en-IN')}`;

export const SCHOLARSHIP_SLABS = SCHOLARSHIP_TEMPLATES.map(template => {
  const slab = { ...template };
  SCHOLARSHIP_SEMESTERS.forEach(semester => {
    const sourceSemester = semester % 2 === 1 ? 1 : 2;
    const amount = template[`sem${sourceSemester}`] ?? null;
    slab[`sem${semester}`] = amount;
    slab[`sem${semester}Display`] = amount === null
      ? template[`sem${sourceSemester}Display`] || 'Discretionary'
      : formatScholarshipAmount(amount);
  });
  return slab;
});

export const DEFAULT_MISC_FEES = [
  { feeType: 'Lab Fees', amount: 2500 },
  { feeType: 'Library Fees', amount: 1000 },
  { feeType: 'Sports & Culturals Fees', amount: 1500 },
  { feeType: 'Special Amenities Fees', amount: 1200 },
  { feeType: 'ID Card / Badge Fees', amount: 300 },
  { feeType: 'Registration / Admission Fees', amount: 2000 },
  { feeType: 'Certificate / Verification Fees', amount: 500 },
  { feeType: 'Seminar & Workshop Fees', amount: 800 },
  { feeType: 'Hostel Maintenance Fees', amount: 5000 },
  { feeType: 'Other / Custom Fees', amount: 1000 }
];

export default function FeeStructureView({ user }) {
  // Identify current logged in user & role
  const currentUser = user || (() => {
    try {
      return JSON.parse(sessionStorage.getItem('vcas_user') || '{}');
    } catch {
      return {};
    }
  })();

  const effectiveRole = (
    currentUser?.role ||
    currentUser?.designation ||
    currentUser?.name ||
    'Super Admin'
  )
    .toString()
    .trim();
  const normalizedRole = effectiveRole.toLowerCase();
  const isSuperAdminRole = currentUser?.isSuperAdmin === true ||
    String(currentUser?.email || '').toLowerCase() === 'superadmin@vcas.edu' ||
    ['super admin', 'superadmin', 'super-admin', 'super administrator', 'superadministrator'].includes(normalizedRole) ||
    normalizedRole.includes('superadmin') ||
    normalizedRole.includes('super admin') ||
    normalizedRole.includes('administrator') ||
    normalizedRole.includes('managing director') ||
    normalizedRole === 'md';
  const canEdit = isSuperAdminRole;
  const userRole = effectiveRole;

  // Live Synchronized Fee Structure State
  const [clusters, setClusters] = useState(UG_FEE_STRUCTURE);
  const [scholarships, setScholarships] = useState(SCHOLARSHIP_SLABS);
  const [miscFees, setMiscFees] = useState(DEFAULT_MISC_FEES);
  const [academicYear, setAcademicYear] = useState('2025–2026');
  const [lastUpdateMeta, setLastUpdateMeta] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [adminDepartments, setAdminDepartments] = useState([]);

  // Edit Fee Structure Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editClusters, setEditClusters] = useState([]);
  const [editScholarships, setEditScholarships] = useState([]);
  const [editMiscFees, setEditMiscFees] = useState([]);
  const [editAcademicYear, setEditAcademicYear] = useState('2025–2026');
  const [feedbackToast, setFeedbackToast] = useState(null);

  // Fetch real-time fee structure from backend API
  const fetchFeeStructure = async () => {
    try {
      setIsLoading(true);
      const res = await fetch(`${API_BASE}/fee-structure`);
      const json = await res.json();
      if (json.success && json.data) {
        if (Array.isArray(json.data.clusters) && json.data.clusters.length > 0) {
          setClusters(json.data.clusters);
        }
        if (Array.isArray(json.data.scholarships) && json.data.scholarships.length > 0) {
          setScholarships(json.data.scholarships);
        }
        if (Array.isArray(json.data.miscellaneousFees) && json.data.miscellaneousFees.length > 0) {
          setMiscFees(json.data.miscellaneousFees);
        }
        if (json.data.academicYear) {
          setAcademicYear(json.data.academicYear);
        }
        if (json.data.lastUpdatedBy || json.data.lastUpdatedRole) {
          setLastUpdateMeta({
            by: json.data.lastUpdatedBy,
            role: json.data.lastUpdatedRole,
            at: json.data.lastUpdatedAt
          });
        }
      }
    } catch (err) {
      console.warn('Fee structure API connection notice:', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch only admin-added departments from /api/departments
  const fetchAdminDepartments = async () => {
    try {
      const res = await fetch(`${API_BASE}/departments`);
      const json = await res.json();
      if (json.success && Array.isArray(json.data) && json.data.length > 0) {
        setAdminDepartments(json.data);
        setCalcDept(prev => {
          const match = json.data.find(d =>
            (d.code && d.code.toLowerCase() === prev?.toLowerCase()) ||
            (d.name && d.name.toLowerCase() === prev?.toLowerCase())
          );
          return match ? (match.code || match.name) : (json.data[0].code || json.data[0].name);
        });
      }
    } catch (err) {
      console.warn('Notice fetching admin departments:', err);
    }
  };

  useEffect(() => {
    fetchFeeStructure();
    fetchAdminDepartments();
    const handleSync = () => {
      fetchFeeStructure();
      fetchAdminDepartments();
    };
    window.addEventListener('vcas_feestructure_updated', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('vcas_feestructure_updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  // Open Edit Modal with cloned state for all authorized finance/admin roles
  const handleOpenEdit = () => {
    if (!canEdit) {
      alert('Access Restricted: only the Super Admin can edit the Fee Structure and Scholarship matrix.');
      return;
    }
    setEditClusters(JSON.parse(JSON.stringify(clusters)));
    setEditScholarships(JSON.parse(JSON.stringify(scholarships)));
    setEditMiscFees(JSON.parse(JSON.stringify(miscFees.length > 0 ? miscFees : DEFAULT_MISC_FEES)));
    setEditAcademicYear(academicYear);
    setIsEditModalOpen(true);
  };

  const handleAddModalMiscRow = () => {
    setEditMiscFees(prev => [
      ...prev,
      { feeType: '', amount: 0 }
    ]);
  };

  const handleEditModalMiscChange = (index, field, value) => {
    setEditMiscFees(prev => {
      const copy = [...prev];
      copy[index] = {
        ...copy[index],
        [field]: field === 'amount' ? (value === '' ? '' : Math.max(0, parseFloat(value) || 0)) : value
      };
      return copy;
    });
  };

  const handleDeleteModalMiscRow = (index) => {
    setEditMiscFees(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleAddScholarshipRow = () => {
    const id = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const scholarship = {
      id,
      criteria: '',
      detail: '',
      discountPercent: null,
      savings: 'Variable',
      badgeColor: 'bg-blue-50 text-blue-700 border-blue-200'
    };
    SCHOLARSHIP_SEMESTERS.forEach(semester => {
      scholarship[`sem${semester}`] = null;
      scholarship[`sem${semester}Display`] = 'Discretionary';
    });
    setEditScholarships(prev => [...prev, scholarship]);
  };

  const handleEditScholarshipChange = (index, field, value) => {
    setEditScholarships(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const handleDeleteScholarshipRow = index => {
    setEditScholarships(prev => prev.filter((_, idx) => idx !== index));
  };

  // Save changes to backend so Super Admin, Office Staff, and Accountant all see it instantly
  const handleSaveFeeStructure = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const payload = {
        clusters: editClusters,
        scholarships: editScholarships.map(slab => {
          const normalized = {
            ...slab,
            criteria: String(slab.criteria || '').trim(),
            detail: String(slab.detail || '').trim()
          };
          const numericSavings = String(normalized.savings ?? '').replace(/[,₹\s]/g, '');
          normalized.savings = numericSavings !== '' && !Number.isNaN(Number(numericSavings))
            ? Number(numericSavings)
            : (String(normalized.savings || '').trim() || 'Variable');
          SCHOLARSHIP_SEMESTERS.forEach(semester => {
            const field = `sem${semester}`;
            normalized[field] = normalized[field] === '' || normalized[field] == null
              ? null
              : Math.max(0, Number(normalized[field]) || 0);
            normalized[`${field}Display`] = formatScholarshipAmount(normalized[field]);
          });
          return normalized;
        }),
        miscellaneousFees: editMiscFees,
        academicYear: editAcademicYear,
        updatedBy: currentUser?.name || userRole,
        updatedRole: userRole
      };

      const res = await fetch(`${API_BASE}/fee-structure`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (data.success && data.data) {
        setClusters(data.data.clusters);
        setScholarships(data.data.scholarships);
        if (Array.isArray(data.data.miscellaneousFees)) {
          setMiscFees(data.data.miscellaneousFees);
        }
        setAcademicYear(data.data.academicYear);
        setLastUpdateMeta({
          by: data.data.lastUpdatedBy,
          role: data.data.lastUpdatedRole,
          at: data.data.lastUpdatedAt
        });
        setIsEditModalOpen(false);

        // Broadcast sync event to all portals/tabs
        window.dispatchEvent(new Event('vcas_feestructure_updated'));
        localStorage.setItem('vcas_feestructure_sync', Date.now().toString());

        setFeedbackToast(`Fee structure updated & synchronized across Super Admin, Office, and Accounts!`);
        setTimeout(() => setFeedbackToast(null), 4500);
      } else {
        alert(data.message || 'Failed to update fee structure.');
      }
    } catch (err) {
      alert('Error updating fee structure: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // Reset to default matrix
  const handleResetToDefault = async () => {
    if (!window.confirm('Reset fee structure to official institutional defaults?')) return;
    setIsSaving(true);
    try {
      const res = await fetch(`${API_BASE}/fee-structure/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resetBy: currentUser?.name || userRole,
          resetRole: userRole
        })
      });
      const data = await res.json();
      if (data.success && data.data) {
        setClusters(data.data.clusters);
        setScholarships(data.data.scholarships);
        if (Array.isArray(data.data.miscellaneousFees)) {
          setMiscFees(data.data.miscellaneousFees);
        }
        setAcademicYear(data.data.academicYear);
        setLastUpdateMeta({
          by: data.data.lastUpdatedBy,
          role: data.data.lastUpdatedRole,
          at: data.data.lastUpdatedAt
        });
        setIsEditModalOpen(false);
        window.dispatchEvent(new Event('vcas_feestructure_updated'));
        localStorage.setItem('vcas_feestructure_sync', Date.now().toString());
        setFeedbackToast('Fee structure reset to institutional standard defaults!');
        setTimeout(() => setFeedbackToast(null), 4500);
      }
    } catch (err) {
      alert('Reset error: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // Calculator state
  const [calcDept, setCalcDept] = useState('B.Com');
  const [calcSemester, setCalcSemester] = useState(1);
  const [calcBatch, setCalcBatch] = useState('2026-2027');
  const studentBatches = useStudentBatches();
  const batchOptions = useMemo(
    () => mergeBatches(studentBatches, [calcBatch]),
    [studentBatches, calcBatch]
  );
  const [calcScholarship, setCalcScholarship] = useState('none');
  const [specialAmount, setSpecialAmount] = useState(5000);
  const [calcPeriod, setCalcPeriod] = useState('year');

  // Keep the selected batch aligned with the batches that actually exist.
  useEffect(() => {
    if (batchOptions.length > 0 && !batchOptions.includes(calcBatch)) {
      setCalcBatch(batchOptions[0]);
    }
  }, [batchOptions, calcBatch]);

  // Lookups based on live synced clusters and admin departments
  const calculatorDeptKey = normalizeDepartmentCodeKey(calcDept);
  const currentCluster = clusters.find(cluster =>
    normalizeDepartmentCodeKey(cluster.cluster) === calculatorDeptKey ||
    cluster.departments?.some(department =>
      normalizeDepartmentCodeKey(department) === calculatorDeptKey
    )
  ) || getDepartmentFixedFee(calcDept);
  const enroll1Fee = Number(currentCluster.enroll1Fee ?? currentCluster.enrollmentFee ?? 0);
  const enroll2Fee = Number(currentCluster.enroll2Fee ?? 0);
  const registrationFee = Number(currentCluster.registrationFee ?? 7000);
  const currentSlab = scholarships.find(s => s.id === calcScholarship);
  const selectedSemester = Number(calcSemester);
  const yearFirstSemester = Math.floor((selectedSemester - 1) / 2) * 2 + 1;
  const activeSemesters = calcPeriod === 'year'
    ? [yearFirstSemester, yearFirstSemester + 1]
    : [selectedSemester];
  const isSpecialScholar = calcScholarship === 'special_scholar';
  const baseFeeForSemester = semester => getClusterSemFee(currentCluster, semester);
  const scholarshipLabel = currentSlab
    ? (isSpecialScholar
      ? 'Special Scholar Grant'
      : `${currentSlab.discountPercent ?? 0}% Scholarship (${currentSlab.criteria})`)
    : 'No Concession (Standard)';
  const customGrant = isSpecialScholar
    ? Math.min(
      activeSemesters.reduce((sum, semester) => sum + baseFeeForSemester(semester), 0),
      Math.max(0, Number(specialAmount) || 0)
    )
    : 0;
  const perSemesterGrant = activeSemesters.length ? customGrant / activeSemesters.length : 0;
  const semesterAmounts = activeSemesters.map(semester => {
    const base = baseFeeForSemester(semester);
    const configuredAmount = currentSlab?.[`sem${semester}`];
    let payable = base;
    if (isSpecialScholar) {
      payable = Math.max(0, base - perSemesterGrant);
    } else if (configuredAmount !== null && configuredAmount !== undefined && configuredAmount !== '') {
      payable = Math.min(base, Math.max(0, Number(configuredAmount) || 0));
    } else if (currentSlab?.discountPercent !== null && currentSlab?.discountPercent !== undefined) {
      payable = Math.max(0, base * (1 - Number(currentSlab.discountPercent) / 100));
    }
    return { semester, base, payable };
  });
  const totalSavings = semesterAmounts.reduce((sum, item) => sum + item.base - item.payable, 0);
  const periodEnroll1 = activeSemesters.includes(1) ? enroll1Fee : 0;
  const periodEnroll2 = activeSemesters.includes(1) ? enroll2Fee : 0;
  const periodReg = activeSemesters.includes(1) ? registrationFee : 0;
  const periodTotalPayable = periodEnroll1 + periodEnroll2 + periodReg + semesterAmounts.reduce((sum, item) => sum + item.payable, 0);
  const periodLabel = calcPeriod === 'year'
    ? `Academic Year ${yearFirstSemester}-${yearFirstSemester + 1}`
    : `Semester ${selectedSemester}`;

  const handlePrintStructureSlip = () => {
    const printWin = window.open('', '_blank', 'width=800,height=900');
    if (!printWin) {
      alert('Please allow popups to print fee quotation.');
      return;
    }
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>VCAS UG Fee Structure & Concession Quotation</title>
        <style>
          @page { size: A6; margin: 10mm; }
          body { font-family: 'Segoe UI', Arial, sans-serif; margin: 35px; color: #1e293b; }
          .header { text-align: center; border-bottom: 2px solid #2563eb; padding-bottom: 18px; margin-bottom: 20px; }
          .title { font-size: 20px; font-weight: bold; color: #1e3a8a; text-transform: uppercase; margin: 0; }
          .sub { font-size: 13px; color: #475569; margin-top: 4px; }
          .badge { display: inline-block; background: #eff6ff; color: #1d4ed8; font-size: 11px; padding: 4px 12px; border-radius: 9999px; font-weight: 700; margin-top: 8px; border: 1px solid #bfdbfe; }
          .sec-title { font-size: 13px; font-weight: bold; color: #2563eb; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; padding-bottom: 5px; margin: 20px 0 12px 0; }
          table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-bottom: 15px; }
          th { background: #f8fafc; text-align: left; padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 700; }
          td { padding: 8px 10px; border: 1px solid #e2e8f0; }
          .total-row { background: #f0fdf4; font-weight: bold; color: #166534; }
          .quote-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 15px; margin-top: 15px; }
          .quote-row { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px dashed #cbd5e1; font-size: 13px; }
          .net-row { display: flex; justify-content: space-between; padding: 10px 0 0 0; font-size: 16px; font-weight: bold; color: #1e3a8a; }
          .stamp-row { display: flex; justify-content: space-between; margin-top: 50px; font-size: 12px; font-weight: 600; padding: 0 20px; }
          .footer { margin-top: 35px; border-top: 1px solid #cbd5e1; padding-top: 12px; font-size: 11px; color: #64748b; text-align: center; }
          @media print { body { margin: 20px; } }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="title">Vivekananda College of Arts and Science</div>
          <div class="sub">Affiliated with Manonmaniam Sundaranar University • Vellalankulam</div>
          <div class="badge">Official UG Fee Structure & Scholarship Quotation (${academicYear})</div>
        </div>

        <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:15px; background:#f1f5f9; padding:8px 12px; border-radius:6px;">
          <div><strong>Candidate Department:</strong> ${calcDept}</div>
          <div><strong>Period:</strong> ${periodLabel}</div>
          <div><strong>Generated:</strong> ${new Date().toLocaleDateString('en-IN')}</div>
        </div>

        <div class="sec-title">Fee Breakdown Quotation</div>
        <div class="quote-box">
          <div class="quote-row">
            <span>Enrollment Fee 1</span>
            <strong>₹${periodEnroll1.toLocaleString()}</strong>
          </div>
          <div class="quote-row">
            <span>Enrollment Fee 2</span>
            <strong>₹${periodEnroll2.toLocaleString()}</strong>
          </div>
          <div class="quote-row">
            <span>Registration Fee</span>
            <strong>₹${periodReg.toLocaleString()}</strong>
          </div>
          ${semesterAmounts.map(item => `
            <div class="quote-row">
              <span>Semester ${item.semester} Tuition Fee (Base ₹${item.base.toLocaleString()})</span>
              <strong>₹${item.payable.toLocaleString()}</strong>
            </div>
          `).join('')}
          <div class="quote-row" style="color: #166534;">
            <span>Scholarship / Concession Applied (${scholarshipLabel})</span>
            <strong>- ₹${totalSavings.toLocaleString()}</strong>
          </div>
          <div class="net-row">
            <span>Net Student Payable Amount:</span>
            <span>₹${periodTotalPayable.toLocaleString()}</span>
          </div>
        </div>

        <div class="sec-title">Approved UG Institutional Fee Matrix (6 Semesters)</div>
        <table>
          <thead>
            <tr>
              <th>Department</th>
              <th>Enrollment Fee 1</th>
              <th>Enrollment Fee 2</th>
              <th>Registration Fee</th>
              ${PROGRAM_SEMESTERS.map(s => `<th>Sem ${s.roman}</th>`).join('')}
              <th>Yr 1 Annual</th>
              <th>6-Sem Total</th>
            </tr>
          </thead>
          <tbody>
            ${clusters.map(c => `
              <tr>
                <td><strong>${(c.departments || [c.cluster]).join(', ')}</strong></td>
                <td>₹${Number(c.enroll1Fee || c.enrollmentFee || 0).toLocaleString()}</td>
                <td>₹${Number(c.enroll2Fee || 0).toLocaleString()}</td>
                <td>₹${Number(c.registrationFee || 0).toLocaleString()}</td>
                ${PROGRAM_SEMESTERS.map(s => `<td>₹${getClusterSemFee(c, s.num).toLocaleString()}</td>`).join('')}
                <td><strong>₹${Number(c.totalAnnualFee || 0).toLocaleString()}</strong></td>
                <td><strong>₹${getClusterProgramTotal(c).toLocaleString()}</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="sec-title">Approved Merit & Welfare Scholarship Slab</div>
        <table>
          <thead>
            <tr>
              <th>Category</th>
              <th>Discount %</th>
              ${SCHOLARSHIP_SEMESTERS.map(semester => `<th>Sem ${semester} Fee</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${scholarships.map(s => `
              <tr>
                <td>${s.criteria}</td>
                <td>${s.discountPercent !== null ? s.discountPercent + '%' : 'Custom'}</td>
                ${SCHOLARSHIP_SEMESTERS.map(semester => `<td>${s[`sem${semester}Display`] || formatScholarshipAmount(s[`sem${semester}`] ?? null)}</td>`).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="sec-title">Academic Assessment Structure</div>
        <p style="font-size:11.5px; color:#475569; margin:0;">
          <strong>Examinations:</strong> Continuous Internal Assessment 1 (Internal I) • Continuous Internal Assessment 2 (Internal II) • Model Examination<br/>
          <strong>Evaluation Components:</strong> Assignment Submission • Seminar Presentation • Term Project
        </p>

        <div class="stamp-row">
          <div>Prepared by Accounts Section</div>
          <div>Approved by Principal / Management</div>
        </div>

        <div class="footer">
          This document is generated by Vivekananda College Accounts & Admissions System. Valid for academic year ${academicYear}.
        </div>

        <script>
          window.onload = function() { window.print(); }
        </script>
      </body>
      </html>
    `;
    printWin.document.write(html);
    printWin.document.close();
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Toast Notification */}
      {feedbackToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 border border-slate-700 animate-fadeIn">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-xs font-bold">{feedbackToast}</span>
        </div>
      )}

      {/* 1. TOP HERO HEADER */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 text-white rounded-3xl p-6 sm:p-8 shadow-xl border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
        <div className="space-y-2 z-10">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-blue-200 text-xs font-bold border border-white/10 backdrop-blur-xs">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Official Institutional Matrix ({academicYear})</span>
            </div>

            {/* Cross-role synchronization status badge */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-bold border border-emerald-500/30">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span>Synchronized: Super Admin ⇄ Office ⇄ Accounts</span>
            </div>

            {lastUpdateMeta && (
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-800/80 text-slate-300 text-[10px] font-medium border border-slate-700">
                <Clock className="w-3 h-3 text-slate-400" />
                <span>Updated by {lastUpdateMeta.role} ({lastUpdateMeta.by})</span>
              </div>
            )}
          </div>

          <h2 className="text-xl sm:text-2xl md:text-3xl font-black tracking-tight text-white">
            UG Fee Structure & Scholarship Slabs
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
            Standardised fee schedule for all college departments. Official updates managed by Administrator. Accountant and Office Staff have read-only viewing and receipt generation access.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 z-10 shrink-0">
          {canEdit && (
            <button
              onClick={handleOpenEdit}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white font-extrabold text-xs shadow-md shadow-blue-600/30 transition-all cursor-pointer border border-blue-400/30"
              title="Edit fee amounts for all departments and scholarships (Admin only)"
            >
              <Edit3 className="w-4 h-4 text-white" />
              <span>Edit Fee Structure</span>
            </button>
          )}

          <button
            onClick={handlePrintStructureSlip}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-extrabold text-xs shadow-md transition-all cursor-pointer"
          >
            <Printer className="w-4 h-4 text-blue-600" />
            <span>Print Official Structure</span>
          </button>
        </div>

        {/* Subtle geometric circles */}
        <div className="absolute -right-10 -bottom-10 w-64 h-64 bg-blue-500/10 rounded-full blur-2xl pointer-events-none"></div>
      </div>

      {/* 2. UG DEPARTMENTS MATRIX CARDS */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-blue-600" />
              <span>UG Departments Fee Schedule (6 Semesters)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">Approved enrollment, registration, and semester I–VI fee distribution</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-slate-400 bg-slate-100 px-3 py-1 rounded-full border border-slate-200">
              {clusters.length} UG Programs
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {clusters.map((cluster, i) => {
            const programTotal = getClusterProgramTotal(cluster);
            return (
              <div
                key={i}
                className={`bg-white rounded-3xl border ${cluster.borderColor || 'border-slate-200'} p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between`}
              >
                <div className="space-y-4">
                  {/* Cluster Header */}
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      {cluster.cluster}
                    </span>
                    <span className="px-3 py-1 rounded-xl text-xs font-extrabold text-blue-700 bg-blue-50 border border-blue-200">
                      ₹{Number(cluster.totalAnnualFee).toLocaleString()} / Year
                    </span>
                  </div>

                  {/* Department Names Pills */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {(cluster.departments || [cluster.cluster]).map(dept => (
                      <span
                        key={dept}
                        className="px-3 py-1.5 rounded-xl font-extrabold text-xs bg-slate-900 text-white shadow-2xs"
                      >
                        {dept}
                      </span>
                    ))}
                  </div>
                  <div className="text-xs text-slate-500 space-y-1">
                    {(cluster.deptNames || []).map((n, idx) => (
                      <p key={idx}>• {n}</p>
                    ))}
                  </div>

                  {/* Enrollment, registration, and semester fee breakdown */}
                  <div className="space-y-2.5 pt-3 border-t border-slate-100 text-center">
                    <div className="p-2.5 rounded-2xl bg-blue-50/70 border border-blue-100 flex items-center justify-between px-4">
                      <span className="text-[10px] font-bold text-blue-700 uppercase">Enrollment Fee 1</span>
                      <span className="text-sm font-extrabold text-slate-900 font-mono">₹{Number(cluster.enroll1Fee ?? cluster.enrollmentFee ?? 0).toLocaleString()}</span>
                    </div>
                    <div className="p-2.5 rounded-2xl bg-indigo-50/70 border border-indigo-100 flex items-center justify-between px-4">
                      <span className="text-[10px] font-bold text-indigo-700 uppercase">Enrollment Fee 2</span>
                      <span className="text-sm font-extrabold text-slate-900 font-mono">₹{Number(cluster.enroll2Fee || 0).toLocaleString()}</span>
                    </div>
                    <div className="p-2.5 rounded-2xl bg-violet-50/70 border border-violet-100 flex items-center justify-between px-4">
                      <span className="text-[10px] font-bold text-indigo-700 uppercase">Registration Fee</span>
                      <span className="text-sm font-extrabold text-slate-900 font-mono">₹{Number(cluster.registrationFee || 0).toLocaleString()}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {PROGRAM_SEMESTERS.map(sem => (
                        <div key={sem.num} className="p-2.5 rounded-2xl bg-slate-50 border border-slate-100">
                          <span className="text-[10px] font-bold text-slate-400 uppercase block mb-0.5">Sem {sem.roman}</span>
                          <span className="text-xs font-extrabold text-slate-900 font-mono">
                            ₹{getClusterSemFee(cluster, sem.num).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Total Card Footer */}
                <div className="mt-5 pt-4 border-t border-slate-100 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600">Year I Payable:</span>
                    <span className="text-base font-black text-slate-900 font-mono">₹{Number(cluster.totalAnnualFee || 0).toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-500">Total 6-Sem Program Fee:</span>
                    <span className="font-extrabold text-indigo-700 font-mono">₹{programTotal.toLocaleString()}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. MERIT & WELFARE SCHOLARSHIP SLABS TABLE */}
      <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-5">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-500" />
              <span>Official Institutional Scholarship & Concession Matrix</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Approved tuition fee concessions per semester based on score and social category
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            {canEdit && (
              <button
                type="button"
                onClick={handleOpenEdit}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold rounded-xl border border-amber-200 transition-all cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Scholarship Matrix</span>
              </button>
            )}
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
              Governing Council Approved
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4 rounded-l-xl">Eligibility Criteria</th>
                <th className="py-3 px-4">Scholarship Detail</th>
                <th className="py-3 px-4 text-center">Discount %</th>
                {SCHOLARSHIP_SEMESTERS.map(semester => (
                  <th key={semester} className="py-3 px-4 text-right">Sem {semester} Fee</th>
                ))}
                <th className="py-3 px-4 text-right rounded-r-xl">Annual Savings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scholarships.map((slab) => (
                <tr key={slab.id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="py-3.5 px-4 font-bold text-slate-900">
                    <span className={`inline-block px-2.5 py-1 rounded-lg text-xs font-extrabold border ${slab.badgeColor || 'bg-blue-50 text-blue-700 border-blue-200'}`}>
                      {slab.criteria}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 font-medium">
                    {slab.detail}
                  </td>
                  <td className="py-3.5 px-4 text-center font-bold text-slate-900">
                    <span className="bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg">
                      {slab.discountPercent !== null ? `${slab.discountPercent}%` : 'Custom (?)'}
                    </span>
                  </td>
                  {SCHOLARSHIP_SEMESTERS.map(semester => (
                    <td key={semester} className="py-3.5 px-4 text-right font-mono font-bold text-slate-800">
                      {slab[`sem${semester}Display`] || formatScholarshipAmount(slab[`sem${semester}`] ?? null)}
                    </td>
                  ))}
                  <td className="py-3.5 px-4 text-right font-mono font-black text-emerald-600">
                    {typeof slab.savings === 'number' ? `₹${slab.savings.toLocaleString()}` : slab.savings}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. APPROVED MISCELLANEOUS FEES SCHEDULE */}
      <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-cyan-50 border border-cyan-200 text-cyan-600 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 leading-tight">
                Approved Miscellaneous Fees Schedule
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Standard institutional rate card for Lab, Library, Sports and Special Amenities. Auto-fills on Accountant portal.
              </p>
            </div>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={handleOpenEdit}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold rounded-xl border border-blue-200 transition-all cursor-pointer self-start sm:self-auto"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Configure Rates (Super Admin)</span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto border border-slate-100 rounded-2xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200 uppercase text-[11px] tracking-wider">
                <th className="py-3 px-4 w-14 text-center">#</th>
                <th className="py-3 px-4">Fee Category / Description</th>
                <th className="py-3 px-4 text-right">Approved Price Amount (₹)</th>
                <th className="py-3 px-4 text-center">Accountant Auto-fill</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {miscFees.map((fee, idx) => (
                <tr key={idx} className="hover:bg-cyan-50/20 transition-colors">
                  <td className="py-3 px-4 text-center font-mono text-slate-500 font-bold">{idx + 1}</td>
                  <td className="py-3 px-4 font-bold text-slate-900">{fee.feeType}</td>
                  <td className="py-3 px-4 text-right font-mono font-black text-cyan-700 text-sm">
                    ₹{Number(fee.amount).toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      ✓ Auto-fills on Accountant side
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. INTERACTIVE FEE & CONCESSION CALCULATOR */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">

        {/* Left 2 Cols: Calculator Controls */}
        <div className="lg:col-span-2 bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center shrink-0">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 leading-tight">
                Interactive Fee & Concession Calculator
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">Select department and eligible quota to determine net student dues</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            {/* Department Selection */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5">
                Department {adminDepartments.length > 0 ? `(${adminDepartments.length})` : ''}
              </label>
              <select
                value={calcDept}
                onChange={(e) => setCalcDept(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold focus:bg-white focus:border-blue-500 focus:outline-none shadow-2xs cursor-pointer"
              >
                {adminDepartments.length > 0 ? (
                  adminDepartments.map((dept) => {
                    const label = dept.name + (dept.code ? ` (${dept.code})` : '');
                    const value = dept.code || dept.name;
                    return (
                      <option key={dept._id || value} value={value}>
                        {label}
                      </option>
                    );
                  })
                ) : (
                  <option value={calcDept}>{calcDept}</option>
                )}
              </select>
            </div>

            {/* Semester Selection */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5">Semester</label>
              <select
                value={calcSemester}
                onChange={(e) => setCalcSemester(Number(e.target.value))}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold focus:bg-white focus:border-blue-500 focus:outline-none shadow-2xs cursor-pointer"
              >
                {SCHOLARSHIP_SEMESTERS.map(semester => (
                  <option key={semester} value={semester}>Semester {semester}</option>
                ))}
              </select>
            </div>

            {/* Batch Filter */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5">Batch</label>
              <select
                value={calcBatch}
                onChange={(e) => setCalcBatch(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold focus:bg-white focus:border-blue-500 focus:outline-none shadow-2xs cursor-pointer"
              >
                {batchOptions.map(batch => (
                  <option key={batch} value={batch}>{batch.replace('-', ' – ')}</option>
                ))}
              </select>
            </div>

            {/* Scholarship Category Selection */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5">
                Scholarship / Concession Category
              </label>
              <select
                value={calcScholarship}
                onChange={(e) => setCalcScholarship(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold focus:bg-white focus:border-blue-500 focus:outline-none shadow-2xs cursor-pointer"
              >
                <option value="none">No Scholarship (Standard Full Fee)</option>
                {scholarships.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.criteria} ({s.discountPercent !== null ? `${s.discountPercent}%` : 'Discretionary'})
                  </option>
                ))}
              </select>
            </div>

            {/* Payment Period */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5">
                Payment Period
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'year', label: 'Full Year' },
                  { id: 'semester', label: `Semester ${selectedSemester}` }
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setCalcPeriod(p.id)}
                    className={`py-2 px-3 rounded-xl font-extrabold text-xs transition-all ${calcPeriod === p.id
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Special scholarship amount input if selected */}
            {isSpecialScholar && (
              <div>
                <label className="block text-slate-700 font-bold mb-1.5">
                  Special Scholar Grant (₹)
                </label>
                <input
                  type="number"
                  value={specialAmount}
                  onChange={(e) => setSpecialAmount(e.target.value)}
                  placeholder="5000"
                  className="w-full p-2.5 bg-white border border-purple-300 rounded-xl text-purple-900 font-bold focus:border-purple-600 focus:outline-none shadow-2xs"
                />
              </div>
            )}
          </div>
        </div>

        {/* Right 1 Col: Live Quotation Summary Card */}
        <div className="bg-gradient-to-b from-blue-50/70 to-indigo-50/70 border border-blue-200 rounded-3xl p-6 shadow-xs space-y-5">
          <div className="border-b border-blue-200 pb-3">
            <span className="text-[10px] font-black uppercase text-blue-600 tracking-wider">Fee Assessment</span>
            <h4 className="text-base font-extrabold text-slate-900 mt-0.5">{calcDept} Program</h4>
            <p className="text-[11px] text-slate-500 font-medium">{scholarshipLabel}</p>
          </div>

          <div className="space-y-2.5 text-xs">
            {periodEnroll1 > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Enrollment Fee 1:</span>
                <span className="font-bold text-slate-900 font-mono">₹{periodEnroll1.toLocaleString()}</span>
              </div>
            )}
            {periodEnroll2 > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Enrollment Fee 2:</span>
                <span className="font-bold text-slate-900 font-mono">₹{periodEnroll2.toLocaleString()}</span>
              </div>
            )}
            {periodReg > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Registration Fee:</span>
                <span className="font-bold text-slate-900 font-mono">₹{periodReg.toLocaleString()}</span>
              </div>
            )}
            {semesterAmounts.map(item => (
              <div key={item.semester} className="flex justify-between text-slate-600">
                <span>Semester {item.semester} Fee:</span>
                <span className="font-bold text-slate-900 font-mono">₹{item.payable.toLocaleString()}</span>
              </div>
            ))}

            {totalSavings > 0 && (
              <div className="flex justify-between text-emerald-700 font-semibold bg-emerald-50 p-2.5 rounded-xl border border-emerald-200">
                <span>Scholarship Concession:</span>
                <span className="font-mono font-bold">- ₹{totalSavings.toLocaleString()}</span>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-blue-200">
            <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
              Net Payable ({periodLabel}):
            </span>
            <div className="flex items-center justify-between">
              <span className="text-2xl font-black text-blue-900 font-mono">
                ₹{periodTotalPayable.toLocaleString()}
              </span>
              <button
                onClick={handlePrintStructureSlip}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
              >
                Get Slip
              </button>
            </div>
          </div>
        </div>

      </div>

      {/* 5. ACADEMIC EVALUATION COMPONENTS */}
      <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-xs space-y-5">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <FileText className="w-5 h-5 text-indigo-600" />
            <span>Academic Evaluation Structure</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Internal assessments and grading parameters applicable to all enrolled UG candidates
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-slate-900">1. Internal Examination I</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-700">Mid-Term</span>
            </div>
            <p className="text-slate-500 leading-relaxed text-[11px]">
              Continuous assessment covering initial 2 modules of syllabus.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-slate-900">2. Internal Examination II</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-700">Pre-Final</span>
            </div>
            <p className="text-slate-500 leading-relaxed text-[11px]">
              Advanced continuous assessment covering extended syllabus and practical applications.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-slate-900">3. Model Examination</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-100 text-indigo-700">Model Exam</span>
            </div>
            <p className="text-slate-500 leading-relaxed text-[11px]">
              Comprehensive full-syllabus simulation before university end-semester boards.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-amber-900">4. Assignment Submissions</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-200 text-amber-800">Assignment</span>
            </div>
            <p className="text-slate-600 leading-relaxed text-[11px]">
              Case studies, analytical problem sets, and periodic topic writeups assessed per subject.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-rose-50/60 border border-rose-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-rose-900">5. Seminar Presentation</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-200 text-rose-800">Seminar</span>
            </div>
            <p className="text-slate-600 leading-relaxed text-[11px]">
              Oral technical delivery, slide deck evaluation, and peer discussion sessions.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-teal-50/60 border border-teal-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-teal-900">6. Project Work / Viva</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-200 text-teal-800">Project</span>
            </div>
            <p className="text-slate-600 leading-relaxed text-[11px]">
              Capstone department projects, software development prototypes, or empirical commerce studies.
            </p>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SYNCHRONIZED EDIT FEE STRUCTURE MODAL */}
      {/* ========================================================================= */}
      {isEditModalOpen && (
        <ModalPortal isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)}>
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl p-6 sm:p-8 max-w-3xl w-full max-h-[90vh] overflow-y-auto space-y-6 animate-in zoom-in-95 my-auto" onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-200">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-lg flex items-center gap-2">
                    Edit Institutional Fee Structure
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold border border-emerald-200">
                      Syncs across Super Admin, Office & Accounts
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Modifying as: <strong className="text-slate-800">{userRole}</strong> ({currentUser?.name || 'Staff User'})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveFeeStructure} className="space-y-6">
              {/* Academic Year Field */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-0.5">Academic Session Year</label>
                  <p className="text-[11px] text-slate-500">Current active fee regulation cycle</p>
                </div>
                <input
                  type="text"
                  value={editAcademicYear}
                  onChange={(e) => setEditAcademicYear(e.target.value)}
                  className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-900 max-w-xs focus:outline-none focus:border-blue-600"
                  placeholder="2025–2026"
                />
              </div>

              {/* UG Clusters Fees */}
              <div className="space-y-4">
                <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-blue-600" />
                  <span>1. Undergraduate Department Cluster Schedules</span>
                </h4>

                <div className="grid grid-cols-1 gap-4">
                  {editClusters.map((cluster, cIdx) => {
                    const enroll1 = Number(cluster.enroll1Fee ?? cluster.enrollmentFee) || 0;
                    const enroll2 = Number(cluster.enroll2Fee) || 0;
                    const reg = Number(cluster.registrationFee) || 0;
                    const s1 = getClusterSemFee(cluster, 1);
                    const s2 = getClusterSemFee(cluster, 2);
                    const totalAnnual = enroll1 + enroll2 + reg + s1 + s2;
                    const totalProgram = getClusterProgramTotal(cluster);

                    const updateClusterFee = (field, rawValue) => {
                      const val = Math.max(0, Number(rawValue) || 0);
                      setEditClusters(prev => {
                        const copy = [...prev];
                        const updated = { ...copy[cIdx], [field]: val };
                        const nextEnroll1 = Number(updated.enroll1Fee) || 0;
                        const nextEnroll2 = Number(updated.enroll2Fee) || 0;
                        const nextReg = Number(updated.registrationFee) || 0;
                        const nextS1 = getClusterSemFee(updated, 1);
                        const nextS2 = getClusterSemFee(updated, 2);
                        updated.totalAnnualFee = nextEnroll1 + nextEnroll2 + nextReg + nextS1 + nextS2;
                        updated.totalProgramFee = getClusterProgramTotal(updated);
                        copy[cIdx] = updated;
                        return copy;
                      });
                    };

                    return (
                      <div key={cIdx} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="text-xs font-black text-slate-900">{cluster.cluster}</span>
                            <span className="ml-2 text-[11px] text-slate-500">({(cluster.departments || [cluster.cluster]).join(', ')})</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-extrabold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200 font-mono">
                              Yr 1: ₹{totalAnnual.toLocaleString()} / Year
                            </span>
                            <span className="text-xs font-extrabold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-200 font-mono">
                              6 Sems: ₹{totalProgram.toLocaleString()}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">Enrollment Fee 1 (₹)</label>
                            <input
                              type="number"
                              min={0}
                              value={cluster.enroll1Fee ?? cluster.enrollmentFee ?? 0}
                              onChange={(e) => updateClusterFee('enroll1Fee', e.target.value)}
                              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">Enrollment Fee 2 (₹)</label>
                            <input
                              type="number"
                              min={0}
                              value={cluster.enroll2Fee ?? 0}
                              onChange={(e) => updateClusterFee('enroll2Fee', e.target.value)}
                              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">Registration Fee (₹)</label>
                            <input
                              type="number"
                              min={0}
                              value={cluster.registrationFee ?? 0}
                              onChange={(e) => updateClusterFee('registrationFee', e.target.value)}
                              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600 font-mono"
                            />
                          </div>

                          {PROGRAM_SEMESTERS.map(sem => (
                            <div key={sem.key}>
                              <label className="block text-[11px] font-bold text-slate-600 mb-1">Semester {sem.roman} Fee (₹)</label>
                              <input
                                type="number"
                                min={0}
                                value={cluster[sem.key] ?? getClusterSemFee(cluster, sem.num)}
                                onChange={(e) => updateClusterFee(sem.key, e.target.value)}
                                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600 font-mono"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Scholarship Slabs */}
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                    <Award className="w-4 h-4 text-amber-500" />
                    <span>2. Merit & Welfare Scholarship Discount Slabs</span>
                  </h4>
                  <button
                    type="button"
                    onClick={handleAddScholarshipRow}
                    className="flex items-center gap-1.5 px-3 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-lg text-xs font-bold transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Scholarship</span>
                  </button>
                </div>

                <p className="text-[11px] text-slate-500">
                  Edit eligibility, discount, and payable amounts for each semester. Changes apply across departments.
                </p>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full min-w-[1200px] text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-600 text-[10px] uppercase">
                        <th className="p-2 text-left">Eligibility Criteria</th>
                        <th className="p-2 text-left">Scholarship Detail</th>
                        <th className="p-2 text-left">Discount %</th>
                        {SCHOLARSHIP_SEMESTERS.map(semester => (
                          <th key={semester} className="p-2 text-left">Sem {semester} Payable (₹)</th>
                        ))}
                        <th className="p-2 text-left">Annual Savings</th>
                        <th className="p-2 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {editScholarships.map((slab, sIdx) => (
                        <tr key={slab.id} className="bg-white">
                          <td className="p-2 min-w-44">
                            <input
                              type="text"
                              value={slab.criteria}
                              onChange={e => handleEditScholarshipChange(sIdx, 'criteria', e.target.value)}
                              placeholder="e.g. Marks > 550"
                              className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1 font-bold text-slate-900"
                              aria-label="Scholarship eligibility criteria"
                              required
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={slab.detail || ''}
                              onChange={e => handleEditScholarshipChange(sIdx, 'detail', e.target.value)}
                              placeholder="Describe the concession"
                              className="w-48 bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-900"
                              aria-label="Scholarship detail"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step="any"
                              value={slab.discountPercent ?? ''}
                              onChange={e => handleEditScholarshipChange(
                                sIdx,
                                'discountPercent',
                                e.target.value === '' ? null : Number(e.target.value)
                              )}
                              className="w-16 bg-white border border-slate-200 rounded-lg px-2 py-1 font-bold text-slate-900 text-center"
                              aria-label={`${slab.criteria || 'Scholarship'} discount percent`}
                            />
                          </td>
                          {SCHOLARSHIP_SEMESTERS.map(semester => {
                            const field = `sem${semester}`;
                            const amount = slab[field];
                            return (
                              <td key={semester} className="p-2">
                                <input
                                  type="number"
                                  min={0}
                                  value={amount ?? ''}
                                  placeholder="Custom"
                                  onChange={e => {
                                    const value = e.target.value === '' ? null : Math.max(0, Number(e.target.value));
                                    setEditScholarships(prev => {
                                      const copy = [...prev];
                                      copy[sIdx] = {
                                        ...copy[sIdx],
                                        [field]: value,
                                        [`${field}Display`]: formatScholarshipAmount(value)
                                      };
                                      return copy;
                                    });
                                  }}
                                  className="w-24 bg-white border border-slate-200 rounded-lg px-2 py-1 font-mono font-bold text-slate-900"
                                  aria-label={`${slab.criteria} semester ${semester} payable amount`}
                                />
                              </td>
                            );
                          })}
                          <td className="p-2">
                            <input
                              type="text"
                              value={slab.savings ?? ''}
                              onChange={e => handleEditScholarshipChange(sIdx, 'savings', e.target.value)}
                              placeholder="e.g. 30000 or Variable"
                              className="w-28 bg-white border border-slate-200 rounded-lg px-2 py-1 font-mono font-bold text-slate-900"
                              aria-label={`${slab.criteria || 'Scholarship'} annual savings`}
                            />
                          </td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleDeleteScholarshipRow(sIdx)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Delete scholarship"
                              aria-label={`Delete ${slab.criteria || 'scholarship'}`}
                            >
                              <Trash2 className="w-4 h-4 text-rose-500" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 3. Approved Miscellaneous Fees Rows & Columns */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                    <Layers className="w-4 h-4 text-cyan-600" />
                    <span>3. Miscellaneous Fee Types & Price Amounts</span>
                  </h4>
                  <button
                    type="button"
                    onClick={handleAddModalMiscRow}
                    className="flex items-center gap-1.5 px-3 py-1 bg-cyan-50 hover:bg-cyan-100 text-cyan-700 border border-cyan-200 rounded-lg text-xs font-bold transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Add Fee Row Below</span>
                  </button>
                </div>

                <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 text-[11px] uppercase">
                        <th className="p-2.5 w-10 text-center">#</th>
                        <th className="p-2.5">Fee Type</th>
                        <th className="p-2.5 w-44">Price Amount (₹)</th>
                        <th className="p-2.5 w-16 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {editMiscFees.map((mFee, mIdx) => (
                        <tr key={mIdx} className="hover:bg-slate-50/50">
                          <td className="p-2.5 text-center font-bold text-slate-400 font-mono">{mIdx + 1}</td>
                          <td className="p-2.5">
                            <input
                              type="text"
                              value={mFee.feeType}
                              onChange={(e) => handleEditModalMiscChange(mIdx, 'feeType', e.target.value)}
                              placeholder="e.g. Lab Fees, Library Fees..."
                              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold focus:bg-white focus:border-cyan-500 focus:outline-none"
                              required
                            />
                          </td>
                          <td className="p-2.5">
                            <div className="relative">
                              <span className="absolute left-2.5 top-2 text-slate-400 font-bold">₹</span>
                              <input
                                type="number"
                                min="0"
                                value={mFee.amount}
                                onChange={(e) => handleEditModalMiscChange(mIdx, 'amount', e.target.value)}
                                className="w-full pl-6 pr-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-black focus:bg-white focus:border-cyan-500 focus:outline-none font-mono"
                                required
                              />
                            </div>
                          </td>
                          <td className="p-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => handleDeleteModalMiscRow(mIdx)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Delete row"
                            >
                              <Trash2 className="w-4 h-4 text-rose-500" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleResetToDefault}
                  disabled={isSaving}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-50"
                >
                  <RotateCcw className="w-4 h-4 text-slate-500" />
                  <span>Reset to Defaults</span>
                </button>

                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(false)}
                    className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="flex-1 sm:flex-initial px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-black text-xs shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>{isSaving ? 'Syncing Across Roles...' : 'Save & Sync Changes'}</span>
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
