import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { API_BASE, BACKEND_URL } from '../apiConfig';
import { createPortal } from 'react-dom';
import {
  Printer,
  Plus,
  DollarSign,
  AlertCircle,
  TrendingUp,
  XCircle,
  Eye,
  CheckCircle2,
  Search,
  Filter,
  X,
  CreditCard,
  Calendar,
  User,
  BookOpen,
  Receipt,
  Download,
  ArrowLeft,
  Save,
  RotateCcw,
  Info,
  FileText,
  Trash2,
  FileSpreadsheet
} from 'lucide-react';
import ExamFeesManagement from './ExamFeesManagement';
import TuitionFeesManagement from './TuitionFeesManagement';
import TransportFeesManagement from './TransportFeesManagement';
import MiscellaneousFeesManagement from './MiscellaneousFeesManagement';
import ExcelFeeUploadModal from './ExcelFeeUploadModal';
import FeeStructureView, { getDepartmentFixedFee } from './FeeStructureView';
import { Building2 } from 'lucide-react';
import CollegeLogo, { getCollegeLogoHtml } from './CollegeLogo';
import { getStudentBatch, getStudentSemester, getSectionFeeAmounts, computeStudentFeeSummary, hasScholarship } from '../utils/studentFeeUtils';
import { normalizeMiscFeeItems, sumMiscFeeItems, pickMiscItems } from '../utils/miscFeeUtils';
import { A6_RECEIPT_PRINT_STYLES } from '../utils/receiptPrintStyles';
import {
  FEE_COMPONENT_CONFIG,
  seedSectionItems,
  upsertSectionItem,
  normalizeSectionItems,
  sumSectionItems,
  getSectionItems
} from '../utils/feeComponentUtils';

export default function FeeManagement({ defaultFeeType = 'All', user }) {
  const role = String(user?.role || user?.designation || '').trim().toLowerCase();
  const isSuperAdmin = user?.isSuperAdmin === true ||
    ['super admin', 'superadmin', 'super-admin', 'super administrator', 'superadministrator'].includes(role) ||
    role.includes('superadmin') ||
    role.includes('super admin');

  // Mode state: 'list' or 'form'
  const [viewMode, setViewMode] = useState('list');
  const [activeTab, setActiveTab] = useState('Exam Fees');

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [courseFilter, setCourseFilter] = useState('All');
  const [feeTypeFilter, setFeeTypeFilter] = useState('All');
  const [scholarshipFilter, setScholarshipFilter] = useState('All');
  const [yearFilter, setYearFilter] = useState('All');
  const [semFilter, setSemFilter] = useState('All');
  const [batchFilter, setBatchFilter] = useState('All');
  const [fromDateFilter, setFromDateFilter] = useState('');
  const [toDateFilter, setToDateFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('All');

  // Toast Notification
  const [toastMessage, setToastMessage] = useState(null);

  // Success Confirmation Card/Modal state
  const [savedSuccessData, setSavedSuccessData] = useState(null);

  // Modals state for List View
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [selectedStudentForPay, setSelectedStudentForPay] = useState(null);
  const [selectedStudentForView, setSelectedStudentForView] = useState(null);
  const [selectedReceiptStudent, setSelectedReceiptStudent] = useState(null);
  const [recordToDelete, setRecordToDelete] = useState(null);
  const [deleteTargetSection, setDeleteTargetSection] = useState('');
  const [showExcelFeeUploadModal, setShowExcelFeeUploadModal] = useState(false);

  // Blank initial form state for own typing
  const emptyEntryForm = {
    studentId: '',
    studentName: '',
    regNo: '',
    rollNo: '',
    course: '',
    department: '',
    year: 'I',
    sem: '1st Sem',
    batch: '',
    academicYear: '2025 - 2026',
    feeType: 'Exam Fees',
    miscFeeName: 'Lab Fees',
    examFeeName: '',
    transportFeeName: '',
    tuitionFeeName: '',
    routeStop: '',
    vehicleNo: '',
    driverName: '',
    dailyPetrol: '',
    mileage: '',
    amount: '',
    uniformFee: '0',
    bookFee: '0',
    dueDate: '',
    fine: '0',
    totalAmount: '',
    paidAmount: '',
    paymentMode: 'UPI',
    upiId: '',
    accountHolderName: '',
    paymentDate: new Date().toISOString().split('T')[0],
    receiptNo: '',
    referenceNo: '',
    balance: '0'
  };

  const [entryFormData, setEntryFormData] = useState(emptyEntryForm);
  const [adminDepartments, setAdminDepartments] = useState([]);
  const [miscFeeStructure, setMiscFeeStructure] = useState([]);
  const [editingFeeRecord, setEditingFeeRecord] = useState(null);
  const [editingRowId, setEditingRowId] = useState(null);
  const [inlineEditState, setInlineEditState] = useState({});

  // Fetch only admin-added departments
  useEffect(() => {
    fetch(`${API_BASE}/departments`)
      .then(r => r.json())
      .then(json => {
        if (json.success && Array.isArray(json.data) && json.data.length > 0) {
          setAdminDepartments(json.data);
        }
      })
      .catch(e => console.warn('Notice fetching admin departments in FeeManagement:', e));
  }, []);

  // Sync prop changes with active view/tab
  useEffect(() => {
    if (defaultFeeType && defaultFeeType !== 'All') {
      setViewMode('form');
      setActiveTab(defaultFeeType);
      setFeeTypeFilter(defaultFeeType);
      setEntryFormData(prev => ({
        ...emptyEntryForm,
        feeType: defaultFeeType
      }));
    } else {
      setViewMode('list');
      setFeeTypeFilter('All');
    }
  }, [defaultFeeType]);

  // Form state for Record Payment Modal (List View)
  const [payFormData, setPayFormData] = useState({
    studentId: '',
    amount: '',
    feeType: 'Exam Fees',
    paymentMethod: 'UPI / Online',
    receiptNo: '',
    referenceNo: '',
    remarks: ''
  });

  // Real student fee records populated directly from database (/api/students)
  // Shared sanitize function used by both initial load and refresh
  const sanitizeRecords = (records) => {
    if (!Array.isArray(records)) return [];
    return records.map(rec => {
      const deptFeeInfo = getDepartmentFixedFee(rec.department || rec.course);
      const fixedAnnualFee = deptFeeInfo.totalAnnualFee;
      const summary = computeStudentFeeSummary(rec, fixedAnnualFee);
      const breakdown = rec.feeBreakdown || {};
      const miscCleared = breakdown.misc && Number(breakdown.misc.paid || 0) === 0 && Number(breakdown.misc.total || 0) === 0;
      const nextAllMiscItems = miscCleared ? [] : rec.allMiscItems;
      const nextFeeBreakdown = {
        ...summary.breakdown,
        misc: {
          ...summary.breakdown.misc,
          items: miscCleared ? [] : (breakdown.misc?.items || [])
        }
      };
      return {
        ...rec,
        ...(nextAllMiscItems !== rec.allMiscItems ? { allMiscItems: nextAllMiscItems } : {}),
        feeBreakdown: nextFeeBreakdown,
        paidFee: summary.paid,
        paidFeeDisplay: `₹${summary.paid.toLocaleString('en-IN')}`,
        totalFee: summary.total,
        totalFeeDisplay: `₹${summary.total.toLocaleString('en-IN')}`,
        pendingFee: summary.pending,
        pendingFeeDisplay: summary.pending > 0 ? `₹${summary.pending.toLocaleString('en-IN')}` : '₹0',
        status: summary.status
      };
    }).sort((first, second) => {
      const getLatestPaymentTime = (record) => {
        const historyTime = (Array.isArray(record.paymentHistory) ? record.paymentHistory : [])
          .reduce((latest, payment) => Math.max(latest, Date.parse(payment?.paidAt || payment?.date || '') || 0), 0);
        return Math.max(
          historyTime,
          Date.parse(record.lastPaymentDate || record.paymentDate || record.date || '') || 0
        );
      };
      return getLatestPaymentTime(second) - getLatestPaymentTime(first);
    });
  };

  const [feeRecords, setFeeRecords] = useState(() => {
    try {
      const saved = localStorage.getItem('vcas_real_fee_records');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return sanitizeRecords(parsed);
      }
    } catch (e) { }
    return [];
  });

  // Fetch real students from database on mount and merge any locally saved fee records
  const [isRefreshingStudents, setIsRefreshingStudents] = useState(false);
  const studentFetchInFlight = useRef(false);
  const pendingRefreshRef = useRef(false);
  const mutationEpochRef = useRef(0);
  const isSavingPaymentRef = useRef(false);

  // Approved miscellaneous fee prices are needed to repair inflated item
  // amounts (e.g. Lab Fees stored as ₹12,500 instead of ₹2,500) before any
  // view, table or printed receipt renders them.
  useEffect(() => {
    const loadMiscFeeStructure = () => {
      fetch(`${API_BASE}/fee-structure/miscellaneous-fees`)
        .then(r => r.json())
        .then(json => {
          if (json.success && Array.isArray(json.data) && json.data.length > 0) {
            setMiscFeeStructure(json.data);
          }
        })
        .catch(e => console.warn('Notice fetching miscellaneous fee structure in FeeManagement:', e));
    };

    loadMiscFeeStructure();
    window.addEventListener('vcas_feestructure_updated', loadMiscFeeStructure);
    return () => window.removeEventListener('vcas_feestructure_updated', loadMiscFeeStructure);
  }, []);

  // Repair previously stored misc items whose assessed amount was inflated by a
  // value carried over from another fee tab. Returns the same array reference
  // when nothing changes, so this effect cannot loop.
  useEffect(() => {
    if (!miscFeeStructure.length || !feeRecords.length) return;

    setFeeRecords(prev => {
      let changed = false;
      const next = prev.map(rec => {
        const rawItems = (rec.allMiscItems && rec.allMiscItems.length > 0)
          ? rec.allMiscItems
          : (rec.feeBreakdown?.misc?.items || []);
        if (!Array.isArray(rawItems) || rawItems.length === 0) return rec;

        const items = normalizeMiscFeeItems(rawItems, miscFeeStructure);
        const itemsChanged = items.some(
          (item, idx) => Number(item?.amount ?? 0) !== Number(rawItems[idx]?.amount ?? 0)
        );
        if (!itemsChanged) return rec;

        const totals = sumMiscFeeItems(items);
        const prevMiscPaid = Number(rec.feeBreakdown?.misc?.paid || 0);
        const nextMiscPaid = Math.max(totals.paid, prevMiscPaid);
        const nextMiscTotal = Math.max(totals.total, nextMiscPaid);
        changed = true;
        return {
          ...rec,
          allMiscItems: items,
          feeBreakdown: {
            ...(rec.feeBreakdown || {}),
            misc: {
              ...(rec.feeBreakdown?.misc || {}),
              name: rec.feeBreakdown?.misc?.name || 'Miscellaneous Fees',
              items,
              total: nextMiscTotal,
              paid: nextMiscPaid,
              pending: Math.max(0, nextMiscTotal - nextMiscPaid)
            }
          }
        };
      });

      if (!changed) return prev;
      try {
        localStorage.setItem('vcas_real_fee_records', JSON.stringify(next));
      } catch (e) { }
      return next;
    });
  }, [miscFeeStructure, feeRecords]);

  const mapBackendStudentToFeeRecord = useCallback((st, idx = 0) => {
    const sid = (st.regNo || st.studentId || st.admNo || st.rollNo || `STU${idx + 1}`).toUpperCase();

    const rawYear = st.year || st.academicYearNum || (st.semester ? Math.ceil(Number(st.semester) / 2) : 1);
    const rawBatch = (st.batch || getStudentBatch(st) || st.academicYear || '').trim();
    const rawDept = st.department || st.course || 'Computer Science';
    const rawSem = getStudentSemester(st);

    const deptFeeInfo = getDepartmentFixedFee(rawDept || st.course);
    const fixedAnnualFee = deptFeeInfo.totalAnnualFee;

    const dbBreakdown = st.feeBreakdown || {};
    // IMPORTANT: Use ONLY section-specific breakdown fields for each head.
    // Never let a student's total paidFee bleed into an individual section's paid.
    const tPaid = Number(dbBreakdown.tuition?.paid || 0);
    const ePaid = Number(dbBreakdown.exam?.paid || 0);
    const trPaid = Number(dbBreakdown.transport?.paid || 0);
    const dbMiscCleared = Boolean(
      dbBreakdown.misc &&
      Number(dbBreakdown.misc.paid || 0) === 0 &&
      Number(dbBreakdown.misc.total || 0) === 0
    );
    const mPaid = dbMiscCleared ? 0 : Number(dbBreakdown.misc?.paid || 0);

    const rawTuitionItems = Array.isArray(dbBreakdown.tuition?.items)
      ? dbBreakdown.tuition.items.filter(Boolean)
      : [];
    const tuitionItems = rawTuitionItems.filter(item => {
      const name = String(item?.feeType || item?.name || '').trim();
      const paid = Math.max(0, Number(item?.paid || 0));
      const currentAmount = Math.max(0, Number(item?.amount ?? item?.total ?? 0));
      const isAnnualPlaceholder = paid <= 0 &&
        currentAmount >= fixedAnnualFee &&
        /^(tuition|tuition fees?|course fees?|annual fees?)$/i.test(name);
      return !isAnnualPlaceholder;
    });
    const rawTuitionName = String(dbBreakdown.tuition?.name || '').trim();
    const tuitionSectionName = !rawTuitionName ||
      /^(registration|semester\s*\d+|full\s*(academic\s*)?year|tuition|tuition fees?)\b/i.test(rawTuitionName)
      ? 'Tuition Fees'
      : rawTuitionName;

    const hasScholarship = Number(st.scholarshipAmount || 0) > 0 || Boolean(st.manualTotalEdit);
    const isFullScholarship = Number(st.scholarshipAmount || 0) > 0 &&
      Number(st.originalTuitionFee || fixedAnnualFee) > 0 &&
      Number(st.scholarshipAmount) >= Number(st.originalTuitionFee || fixedAnnualFee);
    const rawTTot = Number(dbBreakdown.tuition?.total || 0);
    const tTot = isFullScholarship
      ? Math.max(0, tPaid)
      : ((hasScholarship && rawTTot > 0)
        ? Math.max(rawTTot, tPaid)
        : (rawTTot === 25000 || rawTTot === 35000 || rawTTot <= 0 ? Math.max(fixedAnnualFee, tPaid) : Math.max(rawTTot, tPaid)));
    const eTot = ePaid > 0 ? Math.max(Number(dbBreakdown.exam?.total || 0), ePaid) : 0;
    const trTot = (trPaid > 0 || dbBreakdown.transport?.assigned)
      ? Math.max(Number(dbBreakdown.transport?.total || 0), trPaid)
      : 0;
    const mTot = (dbMiscCleared || mPaid <= 0)
      ? 0
      : Math.max(Number(dbBreakdown.misc?.total || 0), mPaid);

    const summary = computeStudentFeeSummary(
      {
        ...st,
        feeBreakdown: {
          tuition: {
            ...(dbBreakdown.tuition || {}),
            total: tTot,
            paid: tPaid,
            pending: Math.max(0, tTot - tPaid),
            name: tuitionSectionName,
            items: tuitionItems
          },
          exam: {
            ...(dbBreakdown.exam || {}),
            total: eTot,
            paid: ePaid,
            pending: Math.max(0, eTot - ePaid)
          },
          transport: {
            ...(dbBreakdown.transport || {}),
            total: trTot,
            paid: trPaid,
            pending: Math.max(0, trTot - trPaid),
            assigned: Boolean(dbBreakdown.transport?.assigned || trTot > 0 || trPaid > 0)
          },
          misc: {
            total: mTot,
            paid: mPaid,
            pending: Math.max(0, mTot - mPaid),
            name: dbBreakdown.misc?.name || 'Miscellaneous Fees',
            items: mPaid === 0 && mTot === 0
              ? []
              : pickMiscItems(st.allMiscItems, dbBreakdown.misc?.items)
          }
        }
      },
      fixedAnnualFee
    );

    const breakdown = summary.breakdown;
    if (!(Number(breakdown.tuition?.paid) > 0) &&
        Array.isArray(breakdown.tuition?.items) &&
        breakdown.tuition.items.length > 0) {
      breakdown.tuition = { ...breakdown.tuition, items: [] };
    }
    const totalFee = summary.total;
    const paid = summary.paid;
    const finalPending = summary.pending;
    const status = summary.status;

    return {
      id: sid,
      mongoId: String(st._id || st.id || `student_${idx}`),
      rollNo: st.rollNo,
      regNo: st.regNo || st.registerNumber || st.studentId || st.admNo || '',
      studentId: st.studentId,
      admNo: st.admNo,
      name: st.name || st.fullName || 'Student',
      avatar: (st.name || 'S').charAt(0).toUpperCase(),
      course: rawDept,
      department: rawDept,
      year: rawYear,
      sem: rawSem,
      semester: rawSem,
      batch: rawBatch,
      academicYear: st.academicYear || rawBatch,
      courseDurationFrom: st.courseDurationFrom,
      courseDurationTo: st.courseDurationTo,
      courseDurationYears: st.courseDurationYears,
      batchStartYear: st.batchStartYear,
      feeType: st.feeType || 'Tuition Fees',
      manualTotalEdit: Boolean(st.manualTotalEdit),
      baseAmount: Number(st.baseAmount) || 0,
      originalTuitionFee: Number(st.originalTuitionFee) || fixedAnnualFee,
      scholarshipMarks: Number(st.scholarshipMarks) || 0,
      scholarshipOthers: Number(st.scholarshipOthers) || 0,
      scholarshipAmount: Number(st.scholarshipAmount) || 0,
      hscMarks: st.hscMarks || '',
      feeDetails: st.feeDetails || null,
      uniformFee: Number(st.uniformFee) || 0,
      bookFee: Number(st.bookFee) || 0,
      fine: Number(st.fine) || 0,
      totalFee: totalFee,
      totalFeeDisplay: `₹${Number(totalFee).toLocaleString('en-IN')}`,
      paidFee: paid,
      paidFeeDisplay: `₹${Number(paid).toLocaleString('en-IN')}`,
      pendingFee: finalPending,
      pendingFeeDisplay: finalPending > 0 ? `₹${Number(finalPending).toLocaleString('en-IN')}` : '₹0',
      dueDate: st.dueDate || '',
      lastPaymentDate: st.lastPaymentDate || '',
      paymentHistory: Array.isArray(st.paymentHistory) ? st.paymentHistory : [],
      paymentMode: st.paymentMode || '',
      receiptNo: st.receiptNo || '',
      referenceNo: st.referenceNo || '',
      paymentRef: st.referenceNo || '',
      status: status,
      feeBreakdown: breakdown,
      allMiscItems: mPaid > 0 ? (breakdown.misc?.items || []) : [],
      phone: st.phone || st.mobile || 'N/A',
      email: st.email || `${sid.toLowerCase()}@vcas.edu`
    };
  }, []);

  const fetchStudentsForFees = useCallback(async () => {
    if (studentFetchInFlight.current) {
      pendingRefreshRef.current = true;
      return;
    }
    studentFetchInFlight.current = true;
    const startEpoch = mutationEpochRef.current;
    setIsRefreshingStudents(true);
    try {
      // Clean up any stale saved payments with known legacy corrupted totals (fix for 34k bug)
      try {
        const sp = JSON.parse(localStorage.getItem('vcas_saved_fee_payments') || '{}');
        let spChanged = false;
        Object.keys(sp).forEach(k => {
          if (sp[k].total === 34050 || sp[k].total === 35000 || sp[k].total === 25000 || sp[k].total === 34850) {
            delete sp[k].total;
            spChanged = true;
          }
        });
        if (spChanged) localStorage.setItem('vcas_saved_fee_payments', JSON.stringify(sp));
      } catch (e) { }

      const savedLocalRecords = (() => {
        try {
          const saved = localStorage.getItem('vcas_real_fee_records');
          if (!saved) return [];
          const parsed = JSON.parse(saved);
          return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
          return [];
        }
      })();

      const res = await fetch(`${API_BASE}/students`);
      if (!res.ok) {
        throw new Error(`Failed to load students (HTTP ${res.status}).`);
      }
      const json = await res.json();
      if (!json.success) {
        throw new Error(json.message || 'Failed to load students.');
      }

      // If a fee payment/edit started or completed while this GET was in flight,
      // discard this stale snapshot so it cannot overwrite newer payments in state.
      if (mutationEpochRef.current !== startEpoch) {
        pendingRefreshRef.current = true;
        return;
      }

      if (Array.isArray(json.data)) {
        const mapped = json.data.map((st, idx) => mapBackendStudentToFeeRecord(st, idx));

        // Enrich with local changes strictly for existing database students (no orphan additions!)
        // Only merge missing receipt/payment details if DB record is missing them
        const dbKeyMap = new Map();
        mapped.forEach(rec => {
          if (rec.mongoId) dbKeyMap.set(String(rec.mongoId).toLowerCase(), rec);
          if (rec.id) dbKeyMap.set(String(rec.id).toLowerCase(), rec);
          if (rec.rollNo) dbKeyMap.set(String(rec.rollNo).toLowerCase(), rec);
          if (rec.studentId) dbKeyMap.set(String(rec.studentId).toLowerCase(), rec);
        });

        const customLocalRecords = [];
        savedLocalRecords.forEach(savedRec => {
          const lookupKey = String(savedRec.mongoId || savedRec._id || savedRec.id || savedRec.rollNo || savedRec.studentId || '').toLowerCase();
          const existing = dbKeyMap.get(lookupKey);
          if (!existing) {
            if (savedRec.isCustomEntry && Number(savedRec.paidFee || 0) > 0) {
              customLocalRecords.push(savedRec);
            }
            return;
          }

          // MongoDB already contains this student's fee record, so it is the
          // source of truth. Only backfill metadata that is missing in the DB
          // (receipt / reference / date). Cached paid amounts must never
          // override the database, otherwise a stale local snapshot keeps
          // showing "Paid" after the payment was corrected or removed.
          if (!existing.receiptNo && savedRec.receiptNo) existing.receiptNo = savedRec.receiptNo;
          if (!existing.referenceNo && !existing.paymentRef && (savedRec.referenceNo || savedRec.paymentRef)) {
            existing.referenceNo = savedRec.referenceNo || savedRec.paymentRef;
            existing.paymentRef = existing.referenceNo;
          }
          if (!existing.paymentMode && savedRec.paymentMode) existing.paymentMode = savedRec.paymentMode;
          if (!existing.lastPaymentDate && savedRec.lastPaymentDate) existing.lastPaymentDate = savedRec.lastPaymentDate;
        });

        const finalRecords = sanitizeRecords([...customLocalRecords, ...mapped]);
        setFeeRecords(finalRecords);
        try {
          localStorage.setItem('vcas_real_fee_records', JSON.stringify(finalRecords));
        } catch (e) { }
        return;
      }

      if (Array.isArray(savedLocalRecords) && savedLocalRecords.length) {
        const sanitized = sanitizeRecords(savedLocalRecords);
        setFeeRecords(sanitized);
        try {
          localStorage.setItem('vcas_real_fee_records', JSON.stringify(sanitized));
        } catch (e) { }
      }
    } catch (err) {
      console.error('Failed to load students for fee management:', err);
      try {
        const saved = JSON.parse(localStorage.getItem('vcas_real_fee_records') || '[]');
        if (Array.isArray(saved) && saved.length > 0) {
          const sanitized = sanitizeRecords(saved);
          setFeeRecords(sanitized);
          localStorage.setItem('vcas_real_fee_records', JSON.stringify(sanitized));
        }
      } catch (e) { }
    } finally {
      setIsRefreshingStudents(false);
      studentFetchInFlight.current = false;
      if (pendingRefreshRef.current) {
        pendingRefreshRef.current = false;
        setTimeout(() => {
          fetchStudentsForFees();
        }, 0);
      }
    }
  }, [mapBackendStudentToFeeRecord]);

  useEffect(() => {
    fetchStudentsForFees();
    const handleSync = () => fetchStudentsForFees();
    window.addEventListener('vcas_students_updated', handleSync);
    window.addEventListener('storage', handleSync);
    window.addEventListener('focus', handleSync);
    const interval = setInterval(handleSync, 8000);
    return () => {
      window.removeEventListener('vcas_students_updated', handleSync);
      window.removeEventListener('storage', handleSync);
      window.removeEventListener('focus', handleSync);
      clearInterval(interval);
    };
  }, [fetchStudentsForFees]);

  // Compute live dashboard metrics strictly from real fee records
  const detailedFeeSummary = useMemo(() => {
    const summary = {
      tuitionPaid: 0,
      examPaid: 0,
      transportPaid: 0,
      miscPaid: 0,
      totalPaid: 0,
      totalPending: 0
    };

    feeRecords.forEach((rec) => {
      const feeType = String(rec.feeType || '').toLowerCase();
      const paid = Number(rec.paidFee) || 0;
      const pending = Number(rec.pendingFee) || 0;
      const total = Number(rec.totalFee) || paid + pending;

      summary.totalPaid += paid;
      summary.totalPending += Math.max(0, total - paid);

      const bd = rec.feeBreakdown || {};
      const tPaid = Number(bd.tuition?.paid ?? 0);
      const ePaid = Number(bd.exam?.paid ?? 0);
      const trPaid = Number(bd.transport?.paid ?? 0);
      const mPaid = Number(bd.misc?.paid ?? 0);

      if (tPaid > 0 || ePaid > 0 || trPaid > 0 || mPaid > 0) {
        summary.tuitionPaid += tPaid;
        summary.examPaid += ePaid;
        summary.transportPaid += trPaid;
        summary.miscPaid += mPaid;
      } else {
        if (feeType.includes('tuition')) {
          summary.tuitionPaid += paid;
        } else if (feeType.includes('exam')) {
          summary.examPaid += paid;
        } else if (feeType.includes('transport')) {
          summary.transportPaid += paid;
        } else if (feeType.includes('misc')) {
          summary.miscPaid += paid;
        } else {
          summary.tuitionPaid += paid;
        }
      }
    });

    return summary;
  }, [feeRecords]);

  const totalCollectionSum = useMemo(() => {
    return detailedFeeSummary.totalPaid;
  }, [detailedFeeSummary]);

  const pendingFeesSum = useMemo(() => {
    return detailedFeeSummary.totalPending;
  }, [detailedFeeSummary]);

  const overdueCount = useMemo(() => {
    return feeRecords.filter(r => r.status === 'Pending' || r.pendingFee > 0).length;
  }, [feeRecords]);

  const todayCollectionSum = useMemo(() => {
    const todayISO = new Date().toISOString().split('T')[0];
    const todayLocal = new Date().toLocaleDateString('en-CA');
    return feeRecords.reduce((acc, curr) => {
      const pDate = String(curr.lastPaymentDate || curr.paymentDate || '').slice(0, 10);
      if (pDate === todayISO || pDate === todayLocal) {
        return acc + (Number(curr.paidFee) || 0);
      }
      return acc;
    }, 0);
  }, [feeRecords]);

  const formatINR = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`;

  const getFeeState = (record) => {
    const deptFeeInfo = getDepartmentFixedFee(record?.department || record?.course);
    const fixedAnnualFee = deptFeeInfo.totalAnnualFee;
    const summary = computeStudentFeeSummary(record, fixedAnnualFee);
    return { total: summary.total, paid: summary.paid, pending: summary.pending };
  };

  const formatCurrencyL = (val) => {
    if (!val || val === 0) return '₹0';
    if (val >= 100000) return `₹${(val / 100000).toFixed(1)}L`;
    if (val >= 1000) return `₹${(val / 1000).toFixed(0)}K`;
    return `₹${val}`;
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleTabSwitch = (tabName) => {
    setActiveTab(tabName);
    // Every fee head has its own payment amount. Clearing the monetary fields
    // prevents a tuition/exam amount from being carried into another tab and
    // booked against the wrong fee (e.g. ₹10,000 tuition + ₹2,500 lab = ₹12,500).
    setEntryFormData(prev => ({
      ...prev,
      feeType: tabName,
      amount: '',
      uniformFee: '0',
      bookFee: '0',
      fine: '0',
      totalAmount: '',
      paidAmount: '',
      balance: '0',
      receiptNo: '',
      referenceNo: '',
      examFeeName: '',
      transportFeeName: '',
      tuitionFeeName: '',
      miscFeeName: tabName === 'Miscellaneous Fees'
        ? (prev.miscFeeName || 'Lab Fees')
        : prev.miscFeeName
    }));
  };

  const syncSavedPaymentsCache = (record, payloadOrNull) => {
    try {
      const savedPayments = JSON.parse(localStorage.getItem('vcas_saved_fee_payments') || '{}');
      const lookupKeys = [
        record?.rollNo,
        record?.id,
        record?.mongoId,
        record?._id,
        record?.studentId,
        record?.regNo,
        record?.name
      ].filter(Boolean).map(k => String(k).trim().toLowerCase());

      let updatedAny = false;
      Object.keys(savedPayments).forEach(key => {
        if (!lookupKeys.includes(key.trim().toLowerCase())) return;
        if (payloadOrNull === null) {
          delete savedPayments[key];
          updatedAny = true;
          return;
        }
        savedPayments[key] = {
          ...savedPayments[key],
          ...payloadOrNull
        };
        updatedAny = true;
      });

      if (!updatedAny && payloadOrNull !== null) {
        const primaryKey = String(record?.rollNo || record?.id || record?.mongoId || record?.name || '').toUpperCase();
        if (primaryKey) {
          savedPayments[primaryKey] = payloadOrNull;
        }
      }
      localStorage.setItem('vcas_saved_fee_payments', JSON.stringify(savedPayments));
    } catch (err) {
      console.warn('Notice syncing local payment cache:', err);
    }
  };

  const handleUpdateMiscRecord = async (record, editedItems = []) => {
    if (!record) return;
    mutationEpochRef.current += 1;
    const cleanedItems = (editedItems || [])
      .map(it => {
        const feeType = String(it.feeType || it.name || 'Miscellaneous Fees').trim() || 'Miscellaneous Fees';
        const paid = Math.max(0, Number(it.paid || 0));
        const amount = Math.max(paid, Math.max(0, Number(it.amount ?? it.total ?? 0)));
        return {
          ...it,
          feeType,
          amount,
          paid,
          balance: Math.max(0, amount - paid),
          status: paid >= amount && amount > 0 ? 'Paid' : (paid > 0 ? 'Partial' : 'Pending')
        };
      })
      .filter(it => it.amount > 0 || it.paid > 0);

    const miscPaid = cleanedItems.reduce((sum, it) => sum + Number(it.paid || 0), 0);
    const miscTotal = cleanedItems.reduce((sum, it) => sum + Number(it.amount || 0), 0);
    const miscPending = Math.max(0, miscTotal - miscPaid);
    const finalMiscItems = miscPaid === 0 && miscTotal === 0 ? [] : cleanedItems;

    let lookupId = null;
    let backendPayload = null;
    let cachePayload = null;
    let cacheRecordRef = record;

    const updatedRecords = feeRecords.map(rec => {
      const isMatch =
        (rec.mongoId && record.mongoId && rec.mongoId === record.mongoId) ||
        (rec.id && record.id && rec.id === record.id) ||
        (rec.rollNo && record.rollNo && String(rec.rollNo).toLowerCase() === String(record.rollNo).toLowerCase());
      if (!isMatch) return rec;

      const prevBreakdown = rec.feeBreakdown || {};
      const nextBreakdown = {
        tuition: { total: 0, paid: 0, pending: 0, ...(prevBreakdown.tuition || {}) },
        exam: { total: 0, paid: 0, pending: 0, ...(prevBreakdown.exam || {}) },
        transport: { total: 0, paid: 0, pending: 0, ...(prevBreakdown.transport || {}) },
        misc: {
          total: miscTotal,
          paid: miscPaid,
          pending: miscPending,
          name: finalMiscItems[0]?.feeType || prevBreakdown.misc?.name || 'Miscellaneous Fees',
          items: finalMiscItems
        }
      };

      const deptFeeInfo = getDepartmentFixedFee(rec.department || rec.course);
      const fixedAnnualFee = deptFeeInfo.totalAnnualFee;
      const summary = computeStudentFeeSummary(
        { ...rec, manualTotalEdit: false, feeBreakdown: nextBreakdown },
        fixedAnnualFee
      );
      const calculatedPaid = summary.paid;
      const calculatedTotal = summary.total;
      const calculatedPending = summary.pending;
      const calculatedStatus = summary.status;

      const rawMongoId = rec.mongoId || rec._id;
      const validMongoId = rawMongoId && String(rawMongoId).match(/^[0-9a-fA-F]{24}$/) ? String(rawMongoId) : null;
      lookupId = validMongoId || rec.rollNo || rec.id || rec.name;
      cacheRecordRef = rec;

      const nextFeeType = miscPaid === 0 && String(rec.feeType || '').toLowerCase().includes('misc')
        ? 'Tuition Fees'
        : (rec.feeType || 'Tuition Fees');

      backendPayload = {
        feeType: nextFeeType,
        feeStatus: calculatedStatus,
        totalFee: calculatedTotal,
        paidFee: calculatedPaid,
        pendingFee: calculatedPending,
        feeBreakdown: nextBreakdown,
        allMiscItems: finalMiscItems
      };

      cachePayload = {
        total: calculatedTotal,
        paid: calculatedPaid,
        pending: calculatedPending,
        status: calculatedStatus,
        feeBreakdown: nextBreakdown,
        allMiscItems: finalMiscItems
      };

      return {
        ...rec,
        feeType: nextFeeType,
        paidFee: calculatedPaid,
        paidFeeDisplay: formatINR(calculatedPaid),
        totalFee: calculatedTotal,
        totalFeeDisplay: formatINR(calculatedTotal),
        pendingFee: calculatedPending,
        pendingFeeDisplay: calculatedPending > 0 ? formatINR(calculatedPending) : '₹0',
        status: calculatedStatus,
        feeBreakdown: nextBreakdown,
        allMiscItems: finalMiscItems
      };
    });

    if (!lookupId || !backendPayload || !cachePayload) {
      alert('Unable to identify the student record to update.');
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/students/${encodeURIComponent(lookupId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(backendPayload)
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        throw new Error(result.message || 'Failed to update miscellaneous fee record.');
      }
    } catch (err) {
      console.error('Error updating miscellaneous fee record:', err);
      alert(err.message || 'Unable to save miscellaneous fee changes. Please try again.');
      return;
    }

    syncSavedPaymentsCache(cacheRecordRef, cachePayload);
    setFeeRecords(updatedRecords);
    localStorage.setItem('vcas_real_fee_records', JSON.stringify(updatedRecords));
    window.dispatchEvent(new Event('vcas_students_updated'));
    window.dispatchEvent(new Event('storage'));
    showToast('Miscellaneous fee record updated successfully');
  };

  const handleEditFeeRecord = (row) => {
    if (!row) return;

    const rowId = row.mongoId || row._id || row.id || row.rollNo || row.name;
    const deptFeeInfo = getDepartmentFixedFee(row.department || row.course);
    const summary = computeStudentFeeSummary(row, deptFeeInfo.totalAnnualFee);
    const breakdownSum =
      summary.breakdown.tuition.total +
      summary.breakdown.exam.total +
      summary.breakdown.transport.total +
      summary.breakdown.misc.total;

    setEditingRowId(rowId);
    setInlineEditState({
      rowId,
      name: row.name || '',
      id: row.id || row.rollNo || '',
      regNo: row.regNo || row.registerNumber || row.studentId || row.rollNo || row.id || '',
      course: row.course || '',
      department: row.department || row.course || '',
      feeType: row.feeType || 'Tuition Fees',
      tuition: summary.breakdown.tuition.paid,
      exam: summary.breakdown.exam.paid,
      transport: summary.breakdown.transport.paid,
      misc: summary.breakdown.misc.paid,
      baseTuitionTotal: summary.breakdown.tuition.total,
      examTotal: summary.breakdown.exam.total,
      transportTotal: summary.breakdown.transport.total,
      miscTotal: summary.breakdown.misc.total,
      isTotalManuallyEdited: Boolean(row.manualTotalEdit && summary.total !== breakdownSum),
      totalFee: summary.total,
      paidFee: summary.paid,
      pendingFee: summary.pending,
      dueDate: row.dueDate || '',
      status: summary.status
    });
  };

  const handleInlineEditChange = (field, value) => {
    setInlineEditState(prev => {
      const next = { ...prev, [field]: value };
      if (['tuition', 'exam', 'transport', 'misc'].includes(field)) {
        const nextPaid =
          (Number(next.tuition) || 0) +
          (Number(next.exam) || 0) +
          (Number(next.transport) || 0) +
          (Number(next.misc) || 0);
        next.paidFee = nextPaid;

        if (!next.isTotalManuallyEdited) {
          const tuitionTotal = Math.max(Number(next.baseTuitionTotal) || 0, Number(next.tuition) || 0);
          if (field === 'exam') {
            next.examTotal = Number(next.exam) > 0 ? Math.max(Number(next.examTotal) || 0, Number(next.exam)) : 0;
          } else if (field === 'transport') {
            next.transportTotal = Number(next.transport) > 0 ? Math.max(Number(next.transportTotal) || 0, Number(next.transport)) : 0;
          } else if (field === 'misc') {
            next.miscTotal = Number(next.misc) > 0 ? Math.max(Number(next.miscTotal) || 0, Number(next.misc)) : 0;
          }
          next.totalFee = tuitionTotal + (Number(next.examTotal) || 0) + (Number(next.transportTotal) || 0) + (Number(next.miscTotal) || 0);
        }

        const tot = Number(next.totalFee) || 0;
        next.pendingFee = Math.max(0, tot - nextPaid);
        next.status = tot > 0 && nextPaid >= tot ? 'Paid' : (nextPaid > 0 ? 'Partial' : 'Pending');
      } else if (field === 'paidFee' || field === 'totalFee') {
        if (field === 'totalFee') {
          next.isTotalManuallyEdited = true;
        }
        const nextPaid = Number(next.paidFee) || 0;
        if (field === 'paidFee' && nextPaid === 0) {
          next.tuition = 0;
          next.exam = 0;
          next.transport = 0;
          next.misc = 0;
          if (!next.isTotalManuallyEdited) {
            next.examTotal = 0;
            next.transportTotal = 0;
            next.miscTotal = 0;
            next.totalFee = Number(next.baseTuitionTotal) || 0;
          }
        }
        const tot = Number(next.totalFee) || 0;
        next.pendingFee = Math.max(0, tot - nextPaid);
        next.status = tot > 0 && nextPaid >= tot ? 'Paid' : (nextPaid > 0 ? 'Partial' : 'Pending');
      }
      return next;
    });
  };

  const handleInlineEditSave = async () => {
    if (!inlineEditState.rowId) return;
    mutationEpochRef.current += 1;

    const targetRowId = inlineEditState.rowId;
    let savedLookupId = null;
    let savedPayloadForBackend = null;
    let savedPayloadForCache = null;

    const updatedRecords = feeRecords.map(rec => {
      const recKey = rec.mongoId || rec._id || rec.id || rec.rollNo || rec.name;
      if (recKey !== targetRowId) return rec;

      const tuitionPaid = Number(inlineEditState.tuition || 0);
      const examPaid = Number(inlineEditState.exam || 0);
      const transportPaid = Number(inlineEditState.transport || 0);
      const miscPaid = Number(inlineEditState.misc || 0);
      const secPaid = tuitionPaid + examPaid + transportPaid + miscPaid;

      const deptFeeInfo = getDepartmentFixedFee(inlineEditState.department || rec.department || inlineEditState.course || rec.course);
      const fixedAnnualFee = deptFeeInfo.totalAnnualFee;

      const explicitPaid = inlineEditState.paidFee !== undefined && inlineEditState.paidFee !== '' ? Number(inlineEditState.paidFee) : secPaid;
      const effectiveTuitionPaid = explicitPaid === 0 ? 0 : tuitionPaid;
      const effectiveExamPaid = explicitPaid === 0 ? 0 : examPaid;
      const effectiveTransportPaid = explicitPaid === 0 ? 0 : transportPaid;
      const effectiveMiscPaid = explicitPaid === 0 ? 0 : miscPaid;
      let explicitTotal = inlineEditState.totalFee !== undefined && inlineEditState.totalFee !== '' ? Number(inlineEditState.totalFee) : fixedAnnualFee;
      if (explicitTotal < explicitPaid) explicitTotal = explicitPaid;
      const explicitPending = Math.max(0, explicitTotal - explicitPaid);

      const rawStatus = String(inlineEditState.status || '').toLowerCase();
      // Status is derived from the money actually recorded. Selecting "Paid"
      // in the dropdown cannot mark a student paid when no amount was collected.
      const amountStatus = explicitTotal > 0 && explicitPaid >= explicitTotal
        ? 'Paid'
        : (explicitPaid > 0 ? 'Partial' : 'Pending');
      const nextStatus = rawStatus === 'overdue' ? 'Overdue' : amountStatus;

      // Keep allMiscItems in sync with the edited misc paid amount
      const rawExistingMiscItems = Array.isArray(rec.allMiscItems) && rec.allMiscItems.length > 0
        ? rec.allMiscItems
        : (Array.isArray(rec.feeBreakdown?.misc?.items) ? rec.feeBreakdown.misc.items : []);
      let existingMiscItems = [];
      if (effectiveMiscPaid > 0 && rawExistingMiscItems.length > 0) {
        const prevItemsPaid = rawExistingMiscItems.reduce((s, it) => s + Number(it?.paid ?? 0), 0);
        if (effectiveMiscPaid === prevItemsPaid) {
          existingMiscItems = rawExistingMiscItems;
        } else if (rawExistingMiscItems.length === 1) {
          const it = rawExistingMiscItems[0];
          const amt = Math.max(Number(it?.amount ?? it?.total ?? 0), effectiveMiscPaid);
          existingMiscItems = [{
            ...it,
            amount: amt,
            paid: effectiveMiscPaid,
            balance: Math.max(0, amt - effectiveMiscPaid),
            status: effectiveMiscPaid >= amt && amt > 0 ? 'Paid' : 'Partial'
          }];
        } else {
          let remaining = effectiveMiscPaid;
          existingMiscItems = rawExistingMiscItems.reduce((acc, it, idx) => {
            if (remaining <= 0) return acc;
            const cap = Number(it?.amount ?? it?.total ?? it?.paid ?? 0);
            const isLast = idx === rawExistingMiscItems.length - 1;
            const itemPaid = isLast ? remaining : Math.min(remaining, cap > 0 ? cap : remaining);
            remaining = Math.max(0, remaining - itemPaid);
            const itemTotal = Math.max(cap, itemPaid);
            acc.push({
              ...it,
              amount: itemTotal,
              paid: itemPaid,
              balance: Math.max(0, itemTotal - itemPaid),
              status: itemPaid >= itemTotal && itemTotal > 0 ? 'Paid' : 'Partial'
            });
            return acc;
          }, []);
        }
      }

      const examSectionTotal = effectiveExamPaid === 0 ? 0 : Math.max(Number(rec.feeBreakdown?.exam?.total || 0), effectiveExamPaid);
      const transportSectionTotal = effectiveTransportPaid === 0 ? 0 : Math.max(Number(rec.feeBreakdown?.transport?.total || 0), effectiveTransportPaid);
      const miscSectionTotal = effectiveMiscPaid === 0
        ? 0
        : Math.max(
          Number(rec.feeBreakdown?.misc?.total || 0),
          existingMiscItems.reduce((sum, item) => sum + Number(item?.amount ?? item?.total ?? item?.paid ?? 0), 0),
          effectiveMiscPaid
        );
      const otherSectionTotal = examSectionTotal + transportSectionTotal + miscSectionTotal;
      const isManualTotal = Boolean(inlineEditState.isTotalManuallyEdited);
      const baseTuitionTotal = Math.max(Number(rec.feeBreakdown?.tuition?.total || 0), fixedAnnualFee, effectiveTuitionPaid);
      const tuitionSectionTotal = isManualTotal
        ? Math.max(effectiveTuitionPaid, explicitTotal - otherSectionTotal)
        : baseTuitionTotal;

      const nextBreakdown = {
        tuition: {
          ...(rec.feeBreakdown?.tuition || {}),
          total: tuitionSectionTotal,
          paid: effectiveTuitionPaid,
          pending: Math.max(0, tuitionSectionTotal - effectiveTuitionPaid),
          // Keep tuition line items in step with the edited paid amount. Without
          // this, an earlier component (e.g. "Registration Fee ₹13,000 paid")
          // stayed on screen after the paid fee was cleared back to ₹0.
          items: reconcileSectionItems(
            rec.feeBreakdown?.tuition?.items,
            rec.feeBreakdown?.tuition?.name || rec.tuitionFeeName || 'Tuition Fees',
            effectiveTuitionPaid,
            tuitionSectionTotal
          )
        },
        exam: {
          ...(rec.feeBreakdown?.exam || {}),
          total: examSectionTotal,
          paid: effectiveExamPaid,
          pending: Math.max(0, examSectionTotal - effectiveExamPaid),
          items: reconcileSectionItems(
            rec.feeBreakdown?.exam?.items,
            rec.feeBreakdown?.exam?.name || 'Exam Fees',
            effectiveExamPaid,
            examSectionTotal
          )
        },
        transport: {
          ...(rec.feeBreakdown?.transport || {}),
          total: transportSectionTotal,
          paid: effectiveTransportPaid,
          pending: Math.max(0, transportSectionTotal - effectiveTransportPaid),
          items: reconcileSectionItems(
            rec.feeBreakdown?.transport?.items,
            rec.feeBreakdown?.transport?.name || 'Transport Fees',
            effectiveTransportPaid,
            transportSectionTotal
          )
        },
        misc: {
          total: miscSectionTotal,
          paid: effectiveMiscPaid,
          pending: Math.max(0, miscSectionTotal - effectiveMiscPaid),
          name: rec.feeBreakdown?.misc?.name || 'Miscellaneous Fees',
          items: existingMiscItems
        }
      };

      const rawMongoId = rec.mongoId || rec._id;
      const validMongoId = rawMongoId && String(rawMongoId).match(/^[0-9a-fA-F]{24}$/) ? String(rawMongoId) : null;
      const nextRegNo = inlineEditState.regNo || rec.regNo || rec.registerNumber || rec.studentId || rec.admNo || rec.rollNo || rec.id;
      const nextId = inlineEditState.id || rec.id || nextRegNo;
      const nextName = inlineEditState.name || rec.name;
      const nextCourse = inlineEditState.course || rec.course || rec.department || 'UG Program';
      const nextDept = inlineEditState.department || rec.department || rec.course || 'UG Program';
      const nextFeeType = inlineEditState.feeType || rec.feeType || 'Tuition Fees';
      const nextDueDate = inlineEditState.dueDate !== undefined ? inlineEditState.dueDate : (rec.dueDate || '');

      savedLookupId = validMongoId || nextRegNo || nextId || nextName;
      savedPayloadForBackend = {
        name: nextName,
        regNo: nextRegNo,
        course: nextCourse,
        department: nextDept,
        feeType: nextFeeType,
        dueDate: nextDueDate,
        feeStatus: nextStatus,
        totalFee: explicitTotal,
        manualTotalEdit: isManualTotal,
        paidFee: explicitPaid,
        pendingFee: explicitPending,
        feeBreakdown: nextBreakdown,
        allMiscItems: existingMiscItems,
        lastPaymentDate: new Date().toISOString().split('T')[0]
      };

      savedPayloadForCache = {
        rollNo: rec.rollNo || '',
        id: nextId,
        mongoId: validMongoId,
        name: nextName,
        regNo: nextRegNo,
        total: explicitTotal,
        paid: explicitPaid,
        pending: explicitPending,
        status: nextStatus,
        manualTotalEdit: isManualTotal,
        feeBreakdown: nextBreakdown,
        allMiscItems: existingMiscItems
      };

      return {
        ...rec,
        name: nextName,
        regNo: nextRegNo,
        id: nextId,
        course: nextCourse,
        department: nextDept,
        feeType: nextFeeType,
        paidFee: explicitPaid,
        paidFeeDisplay: formatINR(explicitPaid),
        totalFee: explicitTotal,
        totalFeeDisplay: formatINR(explicitTotal),
        pendingFee: explicitPending,
        pendingFeeDisplay: explicitPending > 0 ? formatINR(explicitPending) : '₹0',
        dueDate: nextDueDate,
        status: nextStatus,
        feeBreakdown: nextBreakdown,
        allMiscItems: existingMiscItems,
        manualPaidEdit: explicitPaid !== secPaid,
        manualTotalEdit: isManualTotal
      };
    });

    if (!savedLookupId || !savedPayloadForBackend || !savedPayloadForCache) {
      alert('Unable to identify the student record to update.');
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/students/${encodeURIComponent(savedLookupId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(savedPayloadForBackend)
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        throw new Error(result.message || 'Failed to update the student fee record.');
      }
    } catch (err) {
      console.error('Error saving student fee record:', err);
      alert(err.message || 'Unable to save the student fee record. Please try again.');
      return;
    }

    // Update the local payment cache only after the database confirms the edit.
    if (savedPayloadForCache) {
      syncSavedPaymentsCache(savedPayloadForCache, {
        total: savedPayloadForCache.total,
        paid: savedPayloadForCache.paid,
        pending: savedPayloadForCache.pending,
        status: savedPayloadForCache.status,
        feeBreakdown: savedPayloadForCache.feeBreakdown,
        allMiscItems: savedPayloadForCache.allMiscItems
      });
    }

    setFeeRecords(updatedRecords);
    localStorage.setItem('vcas_real_fee_records', JSON.stringify(updatedRecords));
    setEditingRowId(null);
    setInlineEditState({});
    window.dispatchEvent(new Event('vcas_students_updated'));
    window.dispatchEvent(new Event('storage'));

    showToast('Student fee record updated successfully');
  };

  // Delete fee collection record
  const handleDeleteFeeRecord = (row) => {
    // Fee-module tabs delete only their own section; the master list clears the
    // whole fee record for that student.
    setDeleteTargetSection(viewMode === 'form' ? activeTab : 'ALL');
    setRecordToDelete(row);
  };

  const confirmDeleteRecord = async () => {
    if (!recordToDelete) return;
    mutationEpochRef.current += 1;
    const targetId = recordToDelete._id || recordToDelete.id || recordToDelete.rollNo;
    const targetName = recordToDelete.name || recordToDelete.studentName || 'Student';

    const isSameRecord = (r) => {
      if (!r) return false;
      const matchId = (r._id && r._id === targetId) || (r.id && r.id === targetId) || (r.rollNo && r.rollNo === targetId);
      const matchMongo = (r.mongoId && recordToDelete.mongoId && r.mongoId === recordToDelete.mongoId);
      return matchId || matchMongo;
    };

    // Resolve which fee section is being deleted (or ALL from the master list)
    const sectionLabel = String(deleteTargetSection || recordToDelete.feeType || 'Tuition Fees');
    const deleteAll = sectionLabel === 'ALL';
    const feeKey = deleteAll ? 'all'
      : sectionLabel.toLowerCase().includes('exam') ? 'exam'
        : sectionLabel.toLowerCase().includes('transport') ? 'transport'
          : sectionLabel.toLowerCase().includes('misc') ? 'misc'
            : 'tuition';

    const sourceRecord = feeRecords.find(isSameRecord) || recordToDelete;
    const sourceBreakdown = sourceRecord.feeBreakdown || {};
    const remainingPaymentHistory = deleteAll
      ? []
      : (Array.isArray(sourceRecord.paymentHistory) ? sourceRecord.paymentHistory : []).filter(payment => {
        const type = String(payment?.feeKey || payment?.feeType || '').toLowerCase();
        const paymentFeeKey = type.includes('exam') ? 'exam'
          : type.includes('transport') ? 'transport'
            : type.includes('misc') ? 'misc'
              : (type.includes('tuition') || type.includes('semester') || type.includes('registration')) ? 'tuition'
                : '';
        return paymentFeeKey !== feeKey;
      });
    const latestRemainingPayment = remainingPaymentHistory
      .slice()
      .sort((first, second) =>
        (new Date(second.date || '').getTime() || 0) - (new Date(first.date || '').getTime() || 0)
      )[0];

    // Clear the deleted section(s) in the stored breakdown. Other fee sections
    // must survive so their records do not disappear along with this one.
    const nextBreakdown = {
      tuition: { total: 0, paid: 0, pending: 0, ...(sourceBreakdown.tuition || {}) },
      exam: { total: 0, paid: 0, pending: 0, ...(sourceBreakdown.exam || {}) },
      transport: { total: 0, paid: 0, pending: 0, ...(sourceBreakdown.transport || {}) },
      misc: { total: 0, paid: 0, pending: 0, name: 'Miscellaneous Fees', ...(sourceBreakdown.misc || {}) }
    };
    if (deleteAll) {
      nextBreakdown.tuition = { total: 0, paid: 0, pending: 0 };
      nextBreakdown.exam = { total: 0, paid: 0, pending: 0 };
      nextBreakdown.transport = { total: 0, paid: 0, pending: 0 };
      nextBreakdown.misc = { total: 0, paid: 0, pending: 0, name: 'Miscellaneous Fees', items: [] };
    } else if (feeKey === 'misc') {
      nextBreakdown.misc = { total: 0, paid: 0, pending: 0, name: 'Miscellaneous Fees', items: [] };
    } else {
      nextBreakdown[feeKey] = { total: 0, paid: 0, pending: 0 };
    }

    const deptFeeInfo = getDepartmentFixedFee(sourceRecord.department || sourceRecord.course);
    const fixedAnnualFee = deptFeeInfo.totalAnnualFee;
    const summary = computeStudentFeeSummary(
      { ...sourceRecord, manualTotalEdit: false, feeBreakdown: nextBreakdown },
      fixedAnnualFee
    );
    const remainingPaid = summary.paid;
    const nextTotal = summary.total;
    const nextPending = summary.pending;
    const nextStatus = summary.status;

    // 1. Update (not remove) the student's record so the deleted section stays deleted
    const updatedRecords = feeRecords.map(rec => {
      if (!isSameRecord(rec)) return rec;
      return {
        ...rec,
        feeType: feeKey === 'all' || feeKey === 'misc' ? 'Tuition Fees' : (rec.feeType || 'Tuition Fees'),
        allMiscItems: feeKey === 'all' || feeKey === 'misc' ? [] : (rec.allMiscItems || []),
        paidFee: remainingPaid,
        paidFeeDisplay: `₹${remainingPaid.toLocaleString('en-IN')}`,
        totalFee: nextTotal,
        totalFeeDisplay: `₹${nextTotal.toLocaleString('en-IN')}`,
        pendingFee: nextPending,
        pendingFeeDisplay: nextPending > 0 ? `₹${nextPending.toLocaleString('en-IN')}` : '₹0',
        status: nextStatus,
        receiptNo: latestRemainingPayment?.receiptNo || '',
        referenceNo: latestRemainingPayment?.referenceNo || '',
        paymentRef: latestRemainingPayment?.referenceNo || '',
        lastPaymentDate: latestRemainingPayment?.date || '',
        paymentHistory: remainingPaymentHistory,
        feeBreakdown: nextBreakdown
      };
    });

    setFeeRecords(updatedRecords);
    localStorage.setItem('vcas_real_fee_records', JSON.stringify(updatedRecords));

    // 2. Keep the local payment cache in sync, otherwise it re-hydrates the deleted record on refresh
    syncSavedPaymentsCache(
      { ...sourceRecord, ...recordToDelete },
      (deleteAll || remainingPaid <= 0)
        ? null
        : {
          total: nextTotal,
          paid: remainingPaid,
          pending: nextPending,
          status: nextStatus,
          feeBreakdown: nextBreakdown,
          allMiscItems: feeKey === 'all' || feeKey === 'misc' ? [] : (sourceRecord.allMiscItems || []),
          paymentHistory: remainingPaymentHistory,
          lastPaymentDate: latestRemainingPayment?.date || '',
          receiptNo: latestRemainingPayment?.receiptNo || '',
          referenceNo: latestRemainingPayment?.referenceNo || ''
        }
    );

    // 3. Persist the cleared section to the database so a refresh cannot bring it back
    try {
      const rawLookup = sourceRecord.mongoId || recordToDelete.mongoId || recordToDelete.id || recordToDelete.rollNo;
      const studentLookupId = rawLookup && !String(rawLookup).startsWith('student_')
        ? rawLookup
        : (sourceRecord.rollNo || recordToDelete.rollNo || sourceRecord.id || recordToDelete.id);
      if (studentLookupId) {
        const response = await fetch(`${API_BASE}/students/${encodeURIComponent(studentLookupId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            feeType: feeKey === 'all' || feeKey === 'misc' ? 'Tuition Fees' : (sourceRecord.feeType || 'Tuition Fees'),
            feeStatus: nextStatus,
            totalFee: nextTotal,
            paidFee: remainingPaid,
            pendingFee: nextPending,
            feeBreakdown: nextBreakdown,
            paymentHistory: remainingPaymentHistory,
            allMiscItems: feeKey === 'all' || feeKey === 'misc' ? [] : (sourceRecord.allMiscItems || []),
            ...(deleteAll ? { baseAmount: 0 } : {}),
            referenceNo: latestRemainingPayment?.referenceNo || '',
            receiptNo: latestRemainingPayment?.receiptNo || '',
            lastPaymentDate: latestRemainingPayment?.date || ''
          })
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || 'Failed to remove the fee payment.');
        }
      }
    } catch (err) {
      console.error('Failed to remove the fee payment from the database:', err);
      await fetchStudentsForFees();
      alert(err.message || 'Unable to remove the fee payment. Please try again.');
      return;
    }

    try {
      window.dispatchEvent(new Event('vcas_students_updated'));
    } catch (err) { }

    setRecordToDelete(null);
    setDeleteTargetSection('');
    showToast(`Fee collection record for ${targetName} deleted successfully.`);
  };

  // Form Submission -> Persists entry to feeRecords, localStorage & MongoDB backend, then Triggers Confirmation Modal
  // Builds the separate line items for the Exam / Transport / Tuition section.
  // Legacy sections that only have total/paid are seeded as one opening item so
  // a new component (e.g. Arrear) is added on top instead of replacing it.
  const buildSectionItemsForPayment = (rec, feeKey, componentName, totalAmount, paidAmount, payDate, receiptNo, dueDate = '', paidAt = '') => {
    if (!['exam', 'transport', 'tuition'].includes(feeKey)) return null;
    const section = rec?.feeBreakdown?.[feeKey] || {};
    const label = FEE_COMPONENT_CONFIG[feeKey]?.sectionLabel || 'Fees';
    let seeded;
    if (feeKey === 'tuition') {
      // Tuition items are individual components (Registration Fee, Semester 1
      // Fee, ...). The section total is the whole annual fee, so seeding it as
      // an item duplicates every component and inflates the assessed total.
      seeded = normalizeSectionItems(section?.items);
      const itemizedPaid = seeded.reduce((sum, item) => sum + Number(item.paid || 0), 0);
      const unitemizedPaid = Math.max(0, Number(section?.paid || 0) - itemizedPaid);
      if (unitemizedPaid > 0) {
        seeded = upsertSectionItem(seeded, {
          feeType: 'Previously recorded tuition payments',
          total: unitemizedPaid,
          paid: unitemizedPaid
        });
      }
    } else {
      seeded = seedSectionItems(section, label);
    }
    return upsertSectionItem(seeded, {
      feeType: componentName || label,
      total: totalAmount,
      paid: paidAmount,
      date: payDate,
      dueDate: dueDate || section?.dueDate || (feeKey === 'tuition' ? rec?.dueDate || '' : ''),
      paidAt,
      receiptNo
    });
  };

  // Reconciles a section's line items with an inline-edited paid amount while
  // keeping the component names the accountant selected.
  const reconcileSectionItems = (rawItems, sectionName, targetPaid, sectionTotal) => {
    const paidTarget = Math.max(0, Number(targetPaid) || 0);
    const totalTarget = Math.max(Number(sectionTotal) || 0, paidTarget);
    const label = sectionName || 'Fee Component';
    const items = Array.isArray(rawItems) ? rawItems.filter(Boolean) : [];

    if (paidTarget <= 0) return [];

    if (items.length === 0) {
      return [{
        feeType: label,
        amount: totalTarget,
        paid: paidTarget,
        balance: Math.max(0, totalTarget - paidTarget),
        status: paidTarget >= totalTarget && totalTarget > 0 ? 'Paid' : 'Partial'
      }];
    }

    const prevPaid = items.reduce((sum, it) => sum + Number(it?.paid ?? 0), 0);
    if (Math.abs(prevPaid - paidTarget) < 0.01) return items;

    if (items.length === 1) {
      const it = items[0];
      const baseAmount = Number(it?.amount ?? it?.total ?? 0);
      // Never grow the assessed fee to match the collected amount.
      const amount = baseAmount > 0 ? baseAmount : paidTarget;
      return [{
        ...it,
        feeType: it?.feeType || label,
        amount,
        paid: paidTarget,
        balance: Math.max(0, amount - paidTarget),
        status: paidTarget >= amount && amount > 0 ? 'Paid' : 'Partial'
      }];
    }

    let remaining = paidTarget;
    return items.map((it, idx) => {
      const cap = Number(it?.amount ?? it?.total ?? 0);
      const isLast = idx === items.length - 1;
      const itemPaid = remaining <= 0 ? 0 : (isLast ? remaining : Math.min(remaining, cap > 0 ? cap : remaining));
      remaining = Math.max(0, remaining - itemPaid);
      // Keep the component's assessed fee; do not let collected money inflate it.
      const amount = cap > 0 ? cap : itemPaid;
      return {
        ...it,
        feeType: it?.feeType || label,
        amount,
        paid: itemPaid,
        balance: Math.max(0, amount - itemPaid),
        status: itemPaid >= amount && amount > 0 ? 'Paid' : (itemPaid > 0 ? 'Partial' : 'Pending')
      };
    });
  };

  const handleSaveEntrySubmit = async (e) => {
    e.preventDefault();
    if (isSavingPaymentRef.current) return;
    isSavingPaymentRef.current = true;
    mutationEpochRef.current += 1;
    try {
    const activeFeeType = activeTab && ['Tuition Fees', 'Exam Fees', 'Transport Fees', 'Miscellaneous Fees'].includes(activeTab)
      ? activeTab
      : (entryFormData.feeType || 'Tuition Fees');
    const feeTypeName = activeFeeType;
    const feeKey = feeTypeName.toLowerCase().includes('exam') ? 'exam' : feeTypeName.toLowerCase().includes('transport') ? 'transport' : feeTypeName.toLowerCase().includes('misc') ? 'misc' : 'tuition';
    const baseAmount = parseFloat(entryFormData.amount || entryFormData.totalAmount) || 0;
    const uniformFee = parseFloat(entryFormData.uniformFee) || 0;
    const bookFee = parseFloat(entryFormData.bookFee) || 0;
    const fineAmount = parseFloat(entryFormData.fine) || 0;
    const totalAmount = baseAmount + uniformFee + bookFee + fineAmount;
    const paidAmount = entryFormData.paidAmount !== undefined && entryFormData.paidAmount !== ''
      ? parseFloat(entryFormData.paidAmount) || 0
      : 0; // Never auto-mark as paid: only a collected amount counts
    const pendingAmount = Math.max(0, totalAmount - paidAmount);
    const feeStatus = paidAmount > 0 && pendingAmount === 0 ? 'Paid' : (paidAmount > 0 ? 'Partial' : 'Pending');
    setEntryFormData(prev => ({ ...prev, feeType: feeTypeName }));
    const regNo = (entryFormData.regNo || entryFormData.rollNo || '').trim();
    const rollNo = regNo;
    const studentName = (entryFormData.studentName || '').trim();
    const selectedMongoId = String(entryFormData.studentMongoId || entryFormData.studentKey || '').trim();
    const department = entryFormData.department || entryFormData.course || 'UG Program';
    const course = entryFormData.course || department;
    const hasRealPayment = Number(paidAmount) > 0 || Boolean((entryFormData.receiptNo || '').trim()) || Boolean((entryFormData.referenceNo || '').trim());
    const finalReceiptNo = (entryFormData.receiptNo || '').trim();
    const txnRef = (entryFormData.referenceNo || '').trim();
    const payDate = entryFormData.paymentDate || new Date().toISOString().split('T')[0];
    const paidAt = new Date().toISOString();
    const sectionComponentName = feeKey === 'exam'
      ? (entryFormData.examFeeName || 'Exam Fees')
      : feeKey === 'transport'
        ? (entryFormData.transportFeeName || entryFormData.routeStop || 'Transport Fees')
        : feeKey === 'tuition'
          ? (entryFormData.tuitionFeeName || 'Tuition Fees')
          : (entryFormData.miscFeeName || 'Miscellaneous Fees');
    const paymentHistoryEntry = paidAmount > 0 ? {
      amount: paidAmount,
      date: payDate,
      paidAt,
      feeKey,
      feeType: sectionComponentName || feeTypeName,
      paymentMode: entryFormData.paymentMode || 'Online / UPI',
      receiptNo: finalReceiptNo,
      referenceNo: txnRef
    } : null;

    if (editingFeeRecord) {
      let editedStudentRecord = null;
      const nextRecords = feeRecords.map(rec => {
        const matchesEditRecord = rec.id === editingFeeRecord.id || rec.rollNo === editingFeeRecord.rollNo || rec.mongoId === editingFeeRecord.mongoId;
        if (!matchesEditRecord) return rec;

        let updatedMiscItems = [...pickMiscItems(rec.allMiscItems, rec.feeBreakdown?.misc?.items)];
        if (feeKey === 'misc') {
          const mItemName = entryFormData.miscFeeName || 'Miscellaneous Fees';
          const existingItemIdx = updatedMiscItems.findIndex(it => (it.feeType || it.name || '').toLowerCase() === mItemName.toLowerCase());
          if (existingItemIdx >= 0) {
            const prevIt = updatedMiscItems[existingItemIdx];
            const nextPaid = Number(prevIt.paid || 0) + Number(paidAmount || 0);
            // Keep the approved assessed price. If a previously stored amount was
            // inflated (e.g. ₹12,500 lab instead of ₹2,500) but the excess was
            // never paid, the incoming form total repairs it.
            const prevPaid = Number(prevIt.paid || 0);
            const incomingTotal = Number(totalAmount || 0);
            const nextTot = prevPaid <= incomingTotal
              ? incomingTotal
              : Math.max(Number(prevIt.amount || prevIt.total || 0), nextPaid);
            updatedMiscItems[existingItemIdx] = {
              ...prevIt,
              feeType: mItemName,
              amount: nextTot,
              paid: nextPaid,
              balance: Math.max(0, nextTot - nextPaid),
              status: nextTot > 0 && nextPaid >= nextTot ? 'Paid' : (nextPaid > 0 ? 'Partial' : 'Pending'),
              date: payDate,
              receiptNo: finalReceiptNo || prevIt.receiptNo
            };
          } else {
            const prevTotalRecorded = updatedMiscItems.reduce((s, it) => s + Number(it.paid || 0), 0);
            const prevMiscPaid = Number(rec.feeBreakdown?.misc?.paid || 0);
            if (prevMiscPaid > prevTotalRecorded) {
              const diffPaid = prevMiscPaid - prevTotalRecorded;
              const prevName = rec.feeBreakdown?.misc?.name || rec.miscFeeName || 'Other Miscellaneous Fees';
              updatedMiscItems.push({
                feeType: prevName !== mItemName ? prevName : 'Other Miscellaneous Fees',
                amount: diffPaid,
                paid: diffPaid,
                balance: 0,
                status: 'Paid'
              });
            }
            updatedMiscItems.push({
              feeType: mItemName,
              amount: totalAmount || paidAmount,
              paid: paidAmount,
              balance: Math.max(0, (totalAmount || paidAmount) - paidAmount),
              status: paidAmount >= totalAmount && totalAmount > 0 ? 'Paid' : (paidAmount > 0 ? 'Partial' : 'Pending'),
              date: payDate,
              receiptNo: finalReceiptNo
            });
          }
        }

        const deptFeeInfo = getDepartmentFixedFee(department || course || rec.department || rec.course);
        const fixedAnnualFee = deptFeeInfo.totalAnnualFee;

        const prevBreakdown = rec.feeBreakdown || {};
        const updatedSectionItems = buildSectionItemsForPayment(
          rec,
          feeKey,
          sectionComponentName,
          totalAmount,
          paidAmount,
          payDate,
          finalReceiptNo,
          entryFormData.dueDate || '',
          paidAt
        );
        const activeSummary = updatedSectionItems ? sumSectionItems(updatedSectionItems) : null;

        const buildSection = (key) => {
          const prevSection = prevBreakdown[key] || {};
          const prevTotal = Number(prevSection.total || 0);
          const prevPaid = Number(prevSection.paid || 0);
          if (feeKey !== key) {
            return {
              ...prevSection,
              total: prevTotal,
              paid: prevPaid,
              pending: Math.max(0, prevTotal - prevPaid)
            };
          }
          const nextPaid = activeSummary
            ? Math.max(prevPaid + paidAmount, activeSummary.paid)
            : prevPaid + paidAmount;
          const nextTotal = key === 'tuition'
            ? Math.max(prevTotal, fixedAnnualFee, totalAmount, activeSummary?.total || 0, nextPaid)
            : Math.max(prevTotal, totalAmount, activeSummary?.total || 0, nextPaid);
          return {
            ...prevSection,
            total: nextTotal,
            paid: nextPaid,
            pending: Math.max(0, nextTotal - nextPaid),
            lastPaymentDate: payDate,
            ...(key === 'tuition' && feeKey === 'tuition' && entryFormData.tuitionScholarshipId && entryFormData.tuitionScholarshipId !== 'none'
              ? {
                  scholarshipApplied: true,
                  scholarshipId: entryFormData.tuitionScholarshipId,
                  scholarshipLabel: entryFormData.tuitionScholarshipLabel || '',
                  scholarshipPercent: entryFormData.tuitionScholarshipPercent
                }
              : {}),
            ...(entryFormData.dueDate ? { dueDate: entryFormData.dueDate } : {}),
            ...(activeSummary ? { items: updatedSectionItems, name: key === 'tuition' ? 'Tuition Fees' : sectionComponentName } : {})
          };
        };

        const nextBreakdown = {
          tuition: buildSection('tuition'),
          exam: buildSection('exam'),
          transport: buildSection('transport'),
          misc: {
            ...(prevBreakdown.misc || {}),
            total: feeKey === 'misc' ? (updatedMiscItems.length > 0 ? updatedMiscItems.reduce((s, it) => s + Number(it.amount || it.total || it.paid || 0), 0) : Math.max(totalAmount, (Number(prevBreakdown.misc?.paid || 0) + paidAmount))) : Number(prevBreakdown.misc?.total || 0),
            paid: feeKey === 'misc' ? (updatedMiscItems.length > 0 ? updatedMiscItems.reduce((s, it) => s + Number(it.paid || 0), 0) : (Number(prevBreakdown.misc?.paid || 0) + paidAmount)) : Number(prevBreakdown.misc?.paid || 0),
            pending: 0,
            name: feeKey === 'misc' ? (entryFormData.miscFeeName || 'Miscellaneous Fees') : (prevBreakdown.misc?.name || 'Miscellaneous Fees'),
            items: updatedMiscItems
          }
        };

        const summary = computeStudentFeeSummary(
          { ...rec, manualTotalEdit: false, feeBreakdown: nextBreakdown },
          fixedAnnualFee
        );
        const resolvedBreakdown = summary.breakdown;
        const calculatedPaid = summary.paid;
        const calculatedTotal = summary.total;
        const calculatedPending = summary.pending;
        const calculatedStatus = summary.status;

        const updated = {
          ...rec,
          name: studentName || rec.name,
          id: regNo || rec.id,
          regNo: regNo || rec.regNo || rec.id,
          course,
          department,
          year: entryFormData.year || rec.year || 'I',
          sem: entryFormData.sem || rec.sem || rec.semester || '1st Sem',
          batch: entryFormData.batch || rec.batch || '2026-2027',
          academicYear: entryFormData.academicYear || rec.academicYear || '2025 - 2026',
          feeType: feeTypeName,
          manualTotalEdit: false,
          baseAmount: feeKey === 'tuition' ? baseAmount : (Number(rec.baseAmount) || 0),
          uniformFee: feeKey === 'tuition' ? uniformFee : (Number(rec.uniformFee) || 0),
          bookFee: feeKey === 'tuition' ? bookFee : (Number(rec.bookFee) || 0),
          fine: feeKey === 'tuition' ? fineAmount : (Number(rec.fine) || 0),
          routeStop: entryFormData.routeStop || rec.routeStop || '',
          vehicleNo: entryFormData.vehicleNo || rec.vehicleNo || '',
          driverName: entryFormData.driverName || rec.driverName || '',
          dailyPetrol: entryFormData.dailyPetrol || rec.dailyPetrol || '',
          mileage: entryFormData.mileage || rec.mileage || '',
          totalFee: calculatedTotal,
          paidFee: calculatedPaid,
          pendingFee: calculatedPending,
          paidFeeDisplay: `₹${Number(calculatedPaid).toLocaleString('en-IN')}`,
          pendingFeeDisplay: calculatedPending === 0 ? '₹0' : `₹${Number(calculatedPending).toLocaleString('en-IN')}`,
          totalFeeDisplay: `₹${Number(calculatedTotal).toLocaleString('en-IN')}`,
          status: calculatedStatus,
          dueDate: entryFormData.dueDate || rec.dueDate || '',
          lastPaymentDate: payDate,
          paymentMode: entryFormData.paymentMode || rec.paymentMode || 'Online / UPI',
          receiptNo: finalReceiptNo,
          paymentRef: txnRef,
          referenceNo: txnRef,
          feeBreakdown: resolvedBreakdown,
          allMiscItems: updatedMiscItems,
          paymentHistory: paymentHistoryEntry
            ? [...(Array.isArray(rec.paymentHistory) ? rec.paymentHistory : []), paymentHistoryEntry]
            : (Array.isArray(rec.paymentHistory) ? rec.paymentHistory : [])
        };
        editedStudentRecord = updated;
        return updated;
      });

      if (!editedStudentRecord) {
        alert('Unable to identify the student record to update.');
        return;
      }

      try {
        const studentLookupId = (editingFeeRecord?.mongoId && editingFeeRecord.mongoId.match(/^[0-9a-fA-F]{24}$/))
          ? editingFeeRecord.mongoId
        : (editingFeeRecord?.regNo || editingFeeRecord?.rollNo || regNo || editingFeeRecord?.id || studentName);
        if (studentLookupId) {
          const response = await fetch(`${API_BASE}/students/${encodeURIComponent(studentLookupId)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              feeStatus: editedStudentRecord.status,
              totalFee: editedStudentRecord.totalFee,
              paidFee: editedStudentRecord.paidFee,
              pendingFee: editedStudentRecord.pendingFee,
              feeBreakdown: editedStudentRecord.feeBreakdown,
              allMiscItems: editedStudentRecord.allMiscItems || [],
              paymentHistory: editedStudentRecord.paymentHistory || [],
              lastPaymentDate: payDate,
              dueDate: editedStudentRecord.dueDate || '',
              paymentMode: entryFormData.paymentMode || 'Online / UPI',
              referenceNo: txnRef,
              receiptNo: finalReceiptNo,
              regNo: editedStudentRecord.regNo,
              year: editedStudentRecord.year,
              sem: editedStudentRecord.sem,
              feeType: feeTypeName,
              baseAmount: baseAmount,
              uniformFee: uniformFee,
              bookFee: bookFee,
              fine: fineAmount
            })
          });
          const result = await response.json();
          if (!response.ok || !result.success) {
            throw new Error(result.message || 'Failed to save the edited fee record.');
          }
        } else {
          throw new Error('Unable to identify the student record to update.');
        }
      } catch (apiErr) {
        console.error('Error saving edited fee record:', apiErr);
        await fetchStudentsForFees();
        alert(apiErr.message || 'Unable to save the edited fee record. Please try again.');
        return;
      }

      const orderedRecords = editedStudentRecord
        ? [editedStudentRecord, ...nextRecords.filter(record => record !== editedStudentRecord)]
        : nextRecords;
      setFeeRecords(orderedRecords);
      localStorage.setItem('vcas_real_fee_records', JSON.stringify(orderedRecords));
      setEditingFeeRecord(null);
      setViewMode('list');
      setFeeTypeFilter('All');
      setActiveTab('Exam Fees');
      window.dispatchEvent(new Event('vcas_students_updated'));
      window.dispatchEvent(new Event('storage'));
      showToast(`${feeTypeName} updated successfully`);
      return;
    }

    // Find and update the exact matching student record, or prepend new fee entry
    let matched = false;
    let targetMongoId = null;
    let matchedRecord = null;
    const findTargetRecord = () => {
      if (selectedMongoId) {
        const byMongo = feeRecords.find(rec =>
          (rec.mongoId && String(rec.mongoId) === selectedMongoId) ||
          (rec._id && String(rec._id) === selectedMongoId)
        );
        if (byMongo) return byMongo;
      }
      if (rollNo) {
        const lowerRoll = rollNo.toLowerCase();
        const byIdentifier = feeRecords.find(rec =>
          String(rec.rollNo || '').trim().toLowerCase() === lowerRoll ||
          String(rec.regNo || '').trim().toLowerCase() === lowerRoll ||
          String(rec.studentId || '').trim().toLowerCase() === lowerRoll ||
          String(rec.admNo || '').trim().toLowerCase() === lowerRoll ||
          String(rec.id || '').trim().toLowerCase() === lowerRoll
        );
        if (byIdentifier) return byIdentifier;
      }
      if (studentName) {
        const lowerName = studentName.toLowerCase();
        return feeRecords.find(rec => String(rec.name || '').trim().toLowerCase() === lowerName) || null;
      }
      return null;
    };
    const targetRecordRef = findTargetRecord();

    const nextRecords = feeRecords.map(rec => {
      if (targetRecordRef && rec === targetRecordRef) {
        matched = true;
        targetMongoId = rec.mongoId;
        let updatedMiscItems = [...pickMiscItems(rec.allMiscItems, rec.feeBreakdown?.misc?.items)];
        if (feeKey === 'misc') {
          const mItemName = entryFormData.miscFeeName || 'Miscellaneous Fees';
          const existingItemIdx = updatedMiscItems.findIndex(it => (it.feeType || it.name || '').toLowerCase() === mItemName.toLowerCase());
          if (existingItemIdx >= 0) {
            const prevIt = updatedMiscItems[existingItemIdx];
            const nextPaid = Number(prevIt.paid || 0) + Number(paidAmount || 0);
            // Keep the approved assessed price. If a previously stored amount was
            // inflated (e.g. ₹12,500 lab instead of ₹2,500) but the excess was
            // never paid, the incoming form total repairs it.
            const prevPaid = Number(prevIt.paid || 0);
            const incomingTotal = Number(totalAmount || 0);
            const nextTot = prevPaid <= incomingTotal
              ? incomingTotal
              : Math.max(Number(prevIt.amount || prevIt.total || 0), nextPaid);
            updatedMiscItems[existingItemIdx] = {
              ...prevIt,
              feeType: mItemName,
              amount: nextTot,
              paid: nextPaid,
              balance: Math.max(0, nextTot - nextPaid),
              status: nextTot > 0 && nextPaid >= nextTot ? 'Paid' : (nextPaid > 0 ? 'Partial' : 'Pending'),
              date: payDate,
              receiptNo: finalReceiptNo || prevIt.receiptNo
            };
          } else {
            const prevTotalRecorded = updatedMiscItems.reduce((s, it) => s + Number(it.paid || 0), 0);
            const prevMiscPaid = Number(rec.feeBreakdown?.misc?.paid || 0);
            if (prevMiscPaid > prevTotalRecorded) {
              const diffPaid = prevMiscPaid - prevTotalRecorded;
              const prevName = rec.feeBreakdown?.misc?.name || rec.miscFeeName || 'Other Miscellaneous Fees';
              updatedMiscItems.push({
                feeType: prevName !== mItemName ? prevName : 'Other Miscellaneous Fees',
                amount: diffPaid,
                paid: diffPaid,
                balance: 0,
                status: 'Paid'
              });
            }
            updatedMiscItems.push({
              feeType: mItemName,
              amount: totalAmount || paidAmount,
              paid: paidAmount,
              balance: Math.max(0, (totalAmount || paidAmount) - paidAmount),
              status: paidAmount >= totalAmount && totalAmount > 0 ? 'Paid' : (paidAmount > 0 ? 'Partial' : 'Pending'),
              date: payDate,
              receiptNo: finalReceiptNo
            });
          }
        }

        const deptFeeInfo = getDepartmentFixedFee(rec.department || entryFormData.department || rec.course || entryFormData.course);
        const fixedAnnualFee = deptFeeInfo.totalAnnualFee;

        const prevBreakdown = rec.feeBreakdown || {
          tuition: { total: fixedAnnualFee, paid: 0, pending: fixedAnnualFee },
          exam: { total: 0, paid: 0, pending: 0 },
          transport: { total: 0, paid: 0, pending: 0 },
          misc: { total: 0, paid: 0, pending: 0, name: 'Miscellaneous Fees' }
        };
        const updatedSectionItems = buildSectionItemsForPayment(
          rec,
          feeKey,
          sectionComponentName,
          totalAmount,
          paidAmount,
          payDate,
          finalReceiptNo,
          entryFormData.dueDate || '',
          paidAt
        );
        const activeSummary = updatedSectionItems ? sumSectionItems(updatedSectionItems) : null;

        const buildSection = (key) => {
          const prevSection = prevBreakdown[key] || {};
          const prevTotal = Number(prevSection.total || 0);
          const prevPaid = Number(prevSection.paid || 0);
          if (feeKey !== key) {
            return {
              ...prevSection,
              total: prevTotal,
              paid: prevPaid,
              pending: Math.max(0, prevTotal - prevPaid)
            };
          }
          const nextPaid = activeSummary
            ? Math.max(prevPaid + paidAmount, activeSummary.paid)
            : prevPaid + paidAmount;
          const nextTotal = key === 'tuition'
            ? Math.max(prevTotal, fixedAnnualFee, totalAmount, activeSummary?.total || 0, nextPaid)
            : Math.max(prevTotal, totalAmount, activeSummary?.total || 0, nextPaid);
          return {
            ...prevSection,
            total: nextTotal,
            paid: nextPaid,
            pending: Math.max(0, nextTotal - nextPaid),
            lastPaymentDate: payDate,
            ...(entryFormData.dueDate ? { dueDate: entryFormData.dueDate } : {}),
            ...(activeSummary ? { items: updatedSectionItems, name: key === 'tuition' ? 'Tuition Fees' : sectionComponentName } : {})
          };
        };

        const nextBreakdown = {
          tuition: buildSection('tuition'),
          exam: buildSection('exam'),
          transport: buildSection('transport'),
          misc: buildSection('misc')
        };

        if (feeKey === 'misc' && updatedMiscItems.length > 0) {
          const miscItemTotal = updatedMiscItems.reduce((s, it) => s + Number(it.amount ?? it.total ?? it.paid ?? 0), 0);
          const miscItemPaid = updatedMiscItems.reduce((s, it) => s + Number(it.paid ?? 0), 0);
          const resolvedMiscTotal = Math.max(miscItemTotal, miscItemPaid);
          nextBreakdown.misc = {
            ...nextBreakdown.misc,
            total: resolvedMiscTotal,
            paid: miscItemPaid,
            pending: Math.max(0, resolvedMiscTotal - miscItemPaid),
            name: entryFormData.miscFeeName || prevBreakdown.misc?.name || 'Miscellaneous Fees',
            items: updatedMiscItems
          };
        } else if (feeKey === 'misc') {
          nextBreakdown.misc = {
            ...nextBreakdown.misc,
            name: entryFormData.miscFeeName || prevBreakdown.misc?.name || 'Miscellaneous Fees',
            items: updatedMiscItems
          };
        }

        const summary = computeStudentFeeSummary(
          { ...rec, manualTotalEdit: false, feeBreakdown: nextBreakdown },
          fixedAnnualFee
        );
        const resolvedBreakdown = summary.breakdown;
        const newPaid = summary.paid;
        const newTotal = summary.total;
        const newPending = summary.pending;
        const newStatus = summary.status;

        const updated = {
          ...rec,
          regNo: regNo || rec.regNo || rec.id,
          year: entryFormData.year || rec.year || 'I',
          sem: entryFormData.sem || rec.sem || rec.semester || '1st Sem',
          feeType: feeTypeName,
          manualTotalEdit: false,
          department: entryFormData.department || entryFormData.course || rec.department || rec.course || '—',
          course: entryFormData.course || rec.course || rec.department || 'UG Program',
          baseAmount: feeKey === 'tuition' ? baseAmount : (Number(rec.baseAmount) || 0),
          uniformFee: feeKey === 'tuition' ? uniformFee : (Number(rec.uniformFee) || 0),
          bookFee: feeKey === 'tuition' ? bookFee : (Number(rec.bookFee) || 0),
          fine: feeKey === 'tuition' ? fineAmount : (Number(rec.fine) || 0),
          routeStop: entryFormData.routeStop || rec.routeStop || '',
          vehicleNo: entryFormData.vehicleNo || rec.vehicleNo || '',
          driverName: entryFormData.driverName || rec.driverName || '',
          dailyPetrol: entryFormData.dailyPetrol || rec.dailyPetrol || '',
          mileage: entryFormData.mileage || rec.mileage || '',
          paidFee: newPaid,
          paidFeeDisplay: newPaid >= 1000 ? `₹${(newPaid / 1000).toFixed(0)}K` : `₹${newPaid}`,
          totalFee: newTotal,
          pendingFee: newPending,
          pendingFeeDisplay: newPending === 0 ? '-' : (newPending >= 1000 ? `₹${(newPending / 1000).toFixed(0)}K` : `₹${newPending}`),
          status: newStatus,
          dueDate: entryFormData.dueDate || rec.dueDate || '',
          lastPaymentDate: payDate,
          paymentMode: entryFormData.paymentMode || rec.paymentMode || 'Online / UPI',
          receiptNo: finalReceiptNo,
          paymentRef: txnRef,
          referenceNo: txnRef,
          feeBreakdown: resolvedBreakdown,
          allMiscItems: updatedMiscItems,
          paymentHistory: paymentHistoryEntry
            ? [...(Array.isArray(rec.paymentHistory) ? rec.paymentHistory : []), paymentHistoryEntry]
            : (Array.isArray(rec.paymentHistory) ? rec.paymentHistory : [])
        };
        matchedRecord = updated;
        return updated;
      }
      return rec;
    });

    let finalRecords = nextRecords;
    if (matched && matchedRecord) {
      finalRecords = [matchedRecord, ...nextRecords.filter(r => r !== matchedRecord)];
    } else {
      const mItemName = entryFormData.miscFeeName || 'Miscellaneous Fees';
      const initialMiscItems = feeKey === 'misc' ? [{
        feeType: mItemName,
        amount: totalAmount || paidAmount,
        paid: paidAmount,
        balance: Math.max(0, (totalAmount || paidAmount) - paidAmount),
        status: paidAmount >= totalAmount && totalAmount > 0 ? 'Paid' : (paidAmount > 0 ? 'Partial' : 'Pending'),
        date: payDate,
        receiptNo: finalReceiptNo
      }] : [];
      const initialComponentItems = feeKey !== 'misc'
        ? buildSectionItemsForPayment({ feeBreakdown: {} }, feeKey, sectionComponentName, totalAmount, paidAmount, payDate, finalReceiptNo, entryFormData.dueDate || '', paidAt) || []
        : [];
      const newRec = {
        id: regNo || `STU${Date.now().toString().slice(-4)}`,
        isCustomEntry: true,
        name: studentName || 'Student',
        regNo: regNo || 'STU001',
        rollNo: '',
        course,
        department: department,
        year: entryFormData.year || 'I',
        sem: entryFormData.sem || '1st Sem',
        batch: entryFormData.batch || '2026-2027',
        academicYear: entryFormData.academicYear || '2025 - 2026',
        feeType: feeTypeName,
        routeStop: entryFormData.routeStop || '',
        vehicleNo: entryFormData.vehicleNo || '',
        driverName: entryFormData.driverName || '',
        dailyPetrol: entryFormData.dailyPetrol || '',
        mileage: entryFormData.mileage || '',
        baseAmount: baseAmount,
        uniformFee: uniformFee,
        bookFee: bookFee,
        fine: fineAmount,
        totalFee: totalAmount,
        paidFee: paidAmount,
        pendingFee: pendingAmount,
        paidFeeDisplay: paidAmount >= 1000 ? `₹${(paidAmount / 1000).toFixed(0)}K` : `₹${paidAmount}`,
        pendingFeeDisplay: pendingAmount === 0 ? '-' : (pendingAmount >= 1000 ? `₹${(pendingAmount / 1000).toFixed(0)}K` : `₹${pendingAmount}`),
        status: feeStatus,
        dueDate: entryFormData.dueDate || '',
        lastPaymentDate: payDate,
        paymentMode: entryFormData.paymentMode || 'Online / UPI',
        upiId: entryFormData.upiId || '',
        accountHolderName: entryFormData.accountHolderName || '',
        receiptNo: finalReceiptNo,
        paymentRef: txnRef,
        referenceNo: txnRef,
        feeBreakdown: {
          tuition: {
            total: feeKey === 'tuition' ? totalAmount : 0,
            paid: feeKey === 'tuition' ? paidAmount : 0,
            pending: feeKey === 'tuition' ? pendingAmount : 0,
            ...(feeKey === 'tuition' && entryFormData.tuitionScholarshipId && entryFormData.tuitionScholarshipId !== 'none'
              ? {
                  scholarshipApplied: true,
                  scholarshipId: entryFormData.tuitionScholarshipId,
                  scholarshipLabel: entryFormData.tuitionScholarshipLabel || '',
                  scholarshipPercent: entryFormData.tuitionScholarshipPercent
                }
              : {}),
            ...(feeKey === 'tuition' ? { name: sectionComponentName, items: initialComponentItems } : {})
          },
          exam: {
            total: feeKey === 'exam' ? totalAmount : 0,
            paid: feeKey === 'exam' ? paidAmount : 0,
            pending: feeKey === 'exam' ? pendingAmount : 0,
            ...(feeKey === 'exam' ? { name: sectionComponentName, items: initialComponentItems } : {})
          },
          transport: {
            total: feeKey === 'transport' ? totalAmount : 0,
            paid: feeKey === 'transport' ? paidAmount : 0,
            pending: feeKey === 'transport' ? pendingAmount : 0,
            ...(feeKey === 'transport' ? { name: sectionComponentName, items: initialComponentItems } : {})
          },
          misc: { total: feeKey === 'misc' ? totalAmount : 0, paid: feeKey === 'misc' ? paidAmount : 0, pending: feeKey === 'misc' ? pendingAmount : 0, name: mItemName, items: initialMiscItems }
        },
        allMiscItems: initialMiscItems
      };
      finalRecords = [newRec, ...nextRecords];
      matchedRecord = newRec;
    }

    setFeeRecords(finalRecords);
    setEditingFeeRecord(null);

    // Save to localStorage
    try {
      localStorage.setItem('vcas_real_fee_records', JSON.stringify(finalRecords));
      const savedPayments = JSON.parse(localStorage.getItem('vcas_saved_fee_payments') || '{}');
      const effectiveRecord = matchedRecord || finalRecords[0];
      const effectiveBreakdown = effectiveRecord?.feeBreakdown || nextBreakdown;
      const effectivePaid = Number(effectiveRecord?.paidFee ?? newPaid);
      const effectiveTotal = Number(effectiveRecord?.totalFee ?? newTotal);
      const effectivePending = Number(effectiveRecord?.pendingFee ?? newPending);
      const effectiveStatus = effectiveRecord?.status || newStatus;

      const paymentEntry = {
        paid: effectivePaid,
        pending: effectivePending,
        total: effectiveTotal,
        status: effectiveStatus,
        date: payDate,
        lastPaymentDate: payDate,
        receiptNo: finalReceiptNo,
        referenceNo: txnRef,
        feeType: feeTypeName,
        feeBreakdown: effectiveBreakdown,
        allMiscItems: effectiveRecord?.allMiscItems || []
      };

      const keysToSync = [
        rollNo,
        studentName,
        effectiveRecord?.id,
        effectiveRecord?.rollNo,
        effectiveRecord?.studentId,
        effectiveRecord?.regNo,
        effectiveRecord?.mongoId,
        targetMongoId
      ].filter(Boolean);

      keysToSync.forEach(k => {
        savedPayments[k] = paymentEntry;
        savedPayments[String(k).toUpperCase()] = paymentEntry;
      });

      localStorage.setItem('vcas_saved_fee_payments', JSON.stringify(savedPayments));
    } catch (err) {
      console.error('Failed to save to localStorage:', err);
    }

    // Persist to backend MongoDB atomically via POST /api/students/:id/fee-payment
    // so previous category payments in the database can never be overwritten by stale state.
    try {
      const candidateLookupId =
        (selectedMongoId && selectedMongoId.match(/^[0-9a-fA-F]{24}$/) ? selectedMongoId : null) ||
        (targetMongoId && String(targetMongoId).match(/^[0-9a-fA-F]{24}$/) ? targetMongoId : null) ||
        (matchedRecord && !matchedRecord.isCustomEntry
          ? (regNo || matchedRecord.regNo || matchedRecord.rollNo || matchedRecord.studentId || matchedRecord.id || studentName)
          : null);
      if (candidateLookupId) {
        const deptFeeInfo = getDepartmentFixedFee(department || course);
        const fixedAnnualFee = deptFeeInfo.totalAnnualFee;
        const payRes = await fetch(`${API_BASE}/students/${encodeURIComponent(candidateLookupId)}/fee-payment`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            feeKey,
            feeType: feeTypeName,
            componentName: sectionComponentName,
            assessedAmount: totalAmount,
            paidAmount,
            payDate,
            paidAt,
            dueDate: entryFormData.dueDate || '',
            paymentMode: entryFormData.paymentMode || 'Online / UPI',
            referenceNo: txnRef,
            receiptNo: finalReceiptNo,
            regNo,
            fixedAnnualFee,
            department,
            course,
            year: entryFormData.year || '',
            sem: entryFormData.sem || '',
            batch: entryFormData.batch || '',
            academicYear: entryFormData.academicYear || '',
            baseAmount,
            uniformFee,
            bookFee,
            fine: fineAmount,
            routeStop: entryFormData.routeStop || '',
            vehicleNo: entryFormData.vehicleNo || '',
            driverName: entryFormData.driverName || '',
            dailyPetrol: entryFormData.dailyPetrol || '',
            mileage: entryFormData.mileage || '',
            tuitionScholarshipId: entryFormData.tuitionScholarshipId || '',
            tuitionScholarshipLabel: entryFormData.tuitionScholarshipLabel || '',
            tuitionScholarshipPercent: entryFormData.tuitionScholarshipPercent
          })
        });
        const payResult = await payRes.json();
        if (!payRes.ok || !payResult.success) {
          throw new Error(payResult.message || 'Failed to save the fee collection.');
        }

        if (payResult.data) {
          const serverRecord = mapBackendStudentToFeeRecord(payResult.data, 0);
          matchedRecord = serverRecord;
          const mergedRecords = [
            serverRecord,
            ...finalRecords.filter(r =>
              r !== targetRecordRef &&
              !(r.mongoId && serverRecord.mongoId && r.mongoId === serverRecord.mongoId)
            )
          ];
          finalRecords = mergedRecords;
          setFeeRecords(mergedRecords);
          try {
            localStorage.setItem('vcas_real_fee_records', JSON.stringify(mergedRecords));
            syncSavedPaymentsCache(serverRecord, {
              total: serverRecord.totalFee,
              paid: serverRecord.paidFee,
              pending: serverRecord.pendingFee,
              status: serverRecord.status,
              date: payDate,
              lastPaymentDate: payDate,
              receiptNo: finalReceiptNo || serverRecord.receiptNo,
              referenceNo: txnRef || serverRecord.referenceNo,
              feeType: feeTypeName,
              feeBreakdown: serverRecord.feeBreakdown,
              allMiscItems: serverRecord.allMiscItems || [],
              paymentHistory: serverRecord.paymentHistory || []
            });
          } catch (_) {}
        }
        window.dispatchEvent(new Event('vcas_students_updated'));
        window.dispatchEvent(new Event('storage'));
      }
    } catch (apiErr) {
      console.error('Error saving fee collection:', apiErr);
      await fetchStudentsForFees();
      alert(apiErr.message || 'Unable to save the fee collection. Please try again.');
      return;
    }

    const recordForReceipt = matchedRecord || finalRecords[0] || {
      name: studentName,
      studentName: studentName,
      regNo,
      rollNo,
      year: entryFormData.year || 'I',
      sem: entryFormData.sem || '1st Sem',
      course,
      department,
      feeType: feeTypeName,
      totalFee: totalAmount,
      paidFee: paidAmount,
      pendingFee: pendingAmount,
      paymentMode: entryFormData.paymentMode || 'UPI',
      referenceNo: txnRef,
      receiptNo: finalReceiptNo,
      lastPaymentDate: payDate,
      paymentHistory: paymentHistoryEntry ? [paymentHistoryEntry] : [],
      feeBreakdown: {
        tuition: {
          total: feeKey === 'tuition' ? totalAmount : 0,
          paid: feeKey === 'tuition' ? paidAmount : 0,
          pending: feeKey === 'tuition' ? pendingAmount : 0,
          ...(feeKey === 'tuition' ? { name: sectionComponentName, items: initialComponentItems } : {})
        },
        exam: {
          total: feeKey === 'exam' ? totalAmount : 0,
          paid: feeKey === 'exam' ? paidAmount : 0,
          pending: feeKey === 'exam' ? pendingAmount : 0,
          ...(feeKey === 'exam' ? { name: sectionComponentName, items: initialComponentItems } : {})
        },
        transport: {
          total: feeKey === 'transport' ? totalAmount : 0,
          paid: feeKey === 'transport' ? paidAmount : 0,
          pending: feeKey === 'transport' ? pendingAmount : 0,
          ...(feeKey === 'transport' ? { name: sectionComponentName, items: initialComponentItems } : {})
        },
        misc: {
          total: feeKey === 'misc' ? totalAmount : 0,
          paid: feeKey === 'misc' ? paidAmount : 0,
          pending: feeKey === 'misc' ? pendingAmount : 0,
          name: entryFormData.miscFeeName || 'Miscellaneous Fees',
          items: initialMiscItems
        }
      }
    };

    const formattedAmount = `₹${paidAmount.toLocaleString('en-IN')}`;
    const displayCategoryName = feeTypeName === 'Miscellaneous Fees' && entryFormData.miscFeeName ? `Miscellaneous (${entryFormData.miscFeeName})` : feeTypeName;
    setSavedSuccessData({
      ...recordForReceipt,
      message: `${displayCategoryName} collection of ${formattedAmount} saved successfully!`,
      studentName: studentName || 'Student',
      regNo: regNo || 'STU001',
      rollNo: rollNo || 'STU001',
      course,
      feeType: displayCategoryName,
      amount: formattedAmount,
      balance: `₹${pendingAmount.toLocaleString('en-IN')}`,
      date: payDate,
      referenceNo: txnRef,
      receiptNo: finalReceiptNo,
      paymentMode: entryFormData.paymentMode || 'Online',
      _feeKey: feeKey,
      _activeTab: feeTypeName
    });

    // Reset form for next entry (preserve feeType/tab)
    setEntryFormData({
      ...emptyEntryForm,
      feeType: feeTypeName,
      miscFeeName: entryFormData.miscFeeName || 'Lab Fees',
      tuitionFeeName: feeKey === 'tuition' ? sectionComponentName : '',
      amount: feeKey === 'tuition' ? String(baseAmount) : '',
      totalAmount: feeKey === 'tuition' ? String(baseAmount) : '',
      paymentDate: new Date().toISOString().split('T')[0]
    });
    } finally {
      isSavingPaymentRef.current = false;
    }
  };

  const handleOpenPayModal = (student) => {
    setSelectedStudentForPay(student);
    const deptFeeInfo = getDepartmentFixedFee(student?.department || student?.course);
    const summary = student
      ? computeStudentFeeSummary(student, deptFeeInfo.totalAnnualFee)
      : { pending: 0, breakdown: { tuition: { pending: 0 } } };
    const defaultTuitionDue = summary.breakdown?.tuition?.pending > 0
      ? summary.breakdown.tuition.pending
      : summary.pending;
    setPayFormData({
      studentId: student ? student.id : '',
      amount: defaultTuitionDue > 0 ? defaultTuitionDue : '',
      feeType: 'Tuition Fees',
      paymentMethod: student?.paymentMode || 'UPI / Online',
      receiptNo: '',
      referenceNo: '',
      remarks: ''
    });
    setShowRecordModal(true);
  };

  const handleRecordPaymentSubmit = async (e) => {
    e.preventDefault();
    if (isSavingPaymentRef.current) return;
    const targetStudentId = selectedStudentForPay ? selectedStudentForPay.id : payFormData.studentId;
    const amountNum = parseFloat(payFormData.amount) || 0;

    if (!targetStudentId || amountNum <= 0) {
      alert('Please select a valid student and enter payment amount.');
      return;
    }

    isSavingPaymentRef.current = true;
    mutationEpochRef.current += 1;
    try {
    const existingStudent = (selectedStudentForPay && feeRecords.find(rec =>
      (selectedStudentForPay.mongoId && rec.mongoId && rec.mongoId === selectedStudentForPay.mongoId) ||
      rec.id === targetStudentId
    )) || feeRecords.find(rec => rec.id === targetStudentId) || null;
    const today = new Date().toISOString().split('T')[0];
    const paidAt = new Date().toISOString();
    const finalReceiptNo = (payFormData.receiptNo || '').trim();
    const finalRefNo = (payFormData.referenceNo || '').trim();

    const paymentSaveRequests = [];
    const serverUpdatedMap = new Map();
    const nextRecords = feeRecords.map(rec => {
      const isTarget = existingStudent ? rec === existingStudent : rec.id === targetStudentId;
      if (isTarget) {
        const deptFeeInfo = getDepartmentFixedFee(rec.department || existingStudent?.department || rec.course);
        const fixedAnnualFee = deptFeeInfo.totalAnnualFee;
        const payType = payFormData.feeType || 'Tuition Fees';
        const feeKey = payType.toLowerCase().includes('exam') ? 'exam' : payType.toLowerCase().includes('transport') ? 'transport' : payType.toLowerCase().includes('misc') ? 'misc' : 'tuition';
        const paymentHistory = [
          ...(Array.isArray(rec.paymentHistory) ? rec.paymentHistory : []),
          {
            amount: amountNum,
            date: today,
            paidAt,
            feeKey,
            feeType: payType,
            paymentMode: payFormData.paymentMethod || rec.paymentMode || 'UPI / Online',
            receiptNo: finalReceiptNo,
            referenceNo: finalRefNo
          }
        ];

        const nextBreakdown = {
          ...(rec.feeBreakdown || {
            tuition: { total: fixedAnnualFee, paid: 0, pending: fixedAnnualFee },
            exam: { total: 0, paid: 0, pending: 0 },
            transport: { total: 0, paid: 0, pending: 0 },
            misc: { total: 0, paid: 0, pending: 0 }
          })
        };
        const currentType = nextBreakdown[feeKey] || { total: 0, paid: 0, pending: 0 };
        const newTypePaid = Number(currentType.paid || 0) + amountNum;
        const targetTypeTotal = feeKey === 'tuition'
          ? Math.max(Number(currentType.total || 0) || fixedAnnualFee, newTypePaid)
          : Math.max(Number(currentType.total || 0), newTypePaid);
        nextBreakdown[feeKey] = {
          ...currentType,
          total: targetTypeTotal,
          paid: newTypePaid,
          pending: Math.max(0, targetTypeTotal - newTypePaid),
          lastPaymentDate: today
        };

        // Keep the itemised miscellaneous breakdown in sync when a generic
        // "Miscellaneous Fees" payment is recorded from this modal. Otherwise
        // the receipt shows stale item amounts while the total keeps growing.
        let nextMiscItems = null;
        if (feeKey === 'misc') {
          nextMiscItems = Array.isArray(rec.allMiscItems) && rec.allMiscItems.length > 0
            ? [...rec.allMiscItems]
            : (Array.isArray(rec.feeBreakdown?.misc?.items) ? [...rec.feeBreakdown.misc.items] : []);

          const otherName = 'Other Miscellaneous Fees';
          const otherIdx = nextMiscItems.findIndex(
            it => String(it.feeType || it.name || '').trim().toLowerCase() === otherName.toLowerCase()
          );
          if (otherIdx >= 0) {
            const prevIt = nextMiscItems[otherIdx];
            const nextPaid = Number(prevIt.paid || 0) + amountNum;
            const nextTot = Math.max(Number(prevIt.amount || prevIt.total || 0), nextPaid);
            nextMiscItems[otherIdx] = {
              ...prevIt,
              feeType: prevIt.feeType || otherName,
              amount: nextTot,
              paid: nextPaid,
              balance: Math.max(0, nextTot - nextPaid),
              status: nextTot > 0 && nextPaid >= nextTot ? 'Paid' : (nextPaid > 0 ? 'Partial' : 'Pending'),
              date: today,
              receiptNo: finalReceiptNo || prevIt.receiptNo
            };
          } else {
            nextMiscItems.push({
              feeType: otherName,
              amount: amountNum,
              paid: amountNum,
              balance: 0,
              status: 'Paid',
              date: today,
              receiptNo: finalReceiptNo
            });
          }

          const miscItemTotal = nextMiscItems.reduce((s, it) => s + Number(it.amount ?? it.total ?? it.paid ?? 0), 0);
          const miscItemPaid = nextMiscItems.reduce((s, it) => s + Number(it.paid ?? 0), 0);
          const resolvedMiscTotal = Math.max(miscItemTotal, miscItemPaid);
          nextBreakdown.misc = {
            ...nextBreakdown.misc,
            total: resolvedMiscTotal,
            paid: miscItemPaid,
            pending: Math.max(0, resolvedMiscTotal - miscItemPaid),
            items: nextMiscItems
          };
        }

        // Keep the Exam / Transport / Tuition line items in sync as well when a
        // payment is recorded from this modal, so receipts keep showing each
        // selected component separately.
        if (feeKey === 'tuition' || feeKey === 'exam' || feeKey === 'transport') {
          const label = FEE_COMPONENT_CONFIG[feeKey]?.sectionLabel || 'Fees';
          const prevSection = rec.feeBreakdown?.[feeKey] || {};
          const syncedItems = buildSectionItemsForPayment(
            rec,
            feeKey,
            prevSection.name || label,
            Number(currentType.total || 0),
            amountNum,
            today,
            finalReceiptNo
          ) || [];
          const itemSummary = sumSectionItems(syncedItems);
          const syncedPaid = Math.max(newTypePaid, itemSummary.paid);
          const sectionTotal = Math.max(
            Number(nextBreakdown[feeKey].total || 0),
            Number(currentType.total || 0),
            itemSummary.total
          );
          nextBreakdown[feeKey] = {
            ...nextBreakdown[feeKey],
            total: sectionTotal,
            paid: syncedPaid,
            pending: Math.max(0, sectionTotal - syncedPaid),
            name: feeKey === 'tuition' ? 'Tuition Fees' : (prevSection.name || label),
            items: syncedItems,
            lastPaymentDate: today
          };
        }

        const summary = computeStudentFeeSummary(
          { ...rec, manualTotalEdit: false, feeBreakdown: nextBreakdown },
          fixedAnnualFee
        );
        const resolvedBreakdown = summary.breakdown;
        const newPaid = summary.paid;
        const newTotal = summary.total;
        const newPending = summary.pending;
        const newStatus = summary.status;

        try {
          const savedPayments = JSON.parse(localStorage.getItem('vcas_saved_fee_payments') || '{}');
          const paymentRecord = {
            total: newTotal,
            paid: newPaid,
            pending: newPending,
            status: newStatus,
            date: today,
            receiptNo: finalReceiptNo,
            referenceNo: finalRefNo,
            paymentMode: payFormData.paymentMethod || rec.paymentMode || 'UPI / Online',
            department: rec.department || existingStudent?.department || '',
            feeType: payType,
            paymentHistory,
            feeBreakdown: resolvedBreakdown
          };
          [targetStudentId, rec.id, rec.rollNo, rec.studentId, rec.regNo, rec.mongoId].filter(Boolean).forEach(k => {
            savedPayments[k] = { ...(savedPayments[k] || {}), ...paymentRecord };
            savedPayments[String(k).toUpperCase()] = { ...(savedPayments[String(k).toUpperCase()] || {}), ...paymentRecord };
          });
          localStorage.setItem('vcas_saved_fee_payments', JSON.stringify(savedPayments));

          const lookupId = (rec.mongoId && String(rec.mongoId).match(/^[0-9a-fA-F]{24}$/))
            ? rec.mongoId
            : (rec.rollNo || rec.id || rec.studentId || rec.mongoId);
          if (lookupId && !rec.isCustomEntry) {
            const label = FEE_COMPONENT_CONFIG[feeKey]?.sectionLabel || (feeKey === 'misc' ? 'Other Miscellaneous Fees' : 'Tuition Fees');
            const prevSectionName = rec.feeBreakdown?.[feeKey]?.name;
            const componentName = feeKey === 'misc'
              ? 'Other Miscellaneous Fees'
              : (feeKey === 'tuition' ? 'Tuition Fees' : (prevSectionName || label));
            paymentSaveRequests.push((async () => {
              const response = await fetch(`${API_BASE}/students/${encodeURIComponent(lookupId)}/fee-payment`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  feeKey,
                  feeType: payType,
                  componentName,
                  assessedAmount: Number(currentType.total || 0),
                  paidAmount: amountNum,
                  payDate: today,
                  paidAt,
                  paymentMode: payFormData.paymentMethod || rec.paymentMode || 'UPI / Online',
                  referenceNo: finalRefNo,
                  receiptNo: finalReceiptNo,
                  fixedAnnualFee,
                  department: rec.department || existingStudent?.department || ''
                })
              });
              const result = await response.json();
              if (!response.ok || !result.success) {
                throw new Error(result.message || 'Failed to save the fee payment.');
              }
              if (result.data) {
                serverUpdatedMap.set(rec.id, mapBackendStudentToFeeRecord(result.data, 0));
              }
            })());
          }
        } catch (err) { }

        return {
          ...rec,
          department: rec.department || existingStudent?.department || '',
          feeType: payType,
          manualTotalEdit: false,
          paymentMode: payFormData.paymentMethod || rec.paymentMode || 'UPI / Online',
          paymentRef: finalRefNo,
          referenceNo: finalRefNo,
          receiptNo: finalReceiptNo,
          lastPaymentDate: today,
          totalFee: newTotal,
          totalFeeDisplay: `₹${newTotal.toLocaleString('en-IN')}`,
          paidFee: newPaid,
          paidFeeDisplay: `₹${newPaid.toLocaleString('en-IN')}`,
          pendingFee: newPending,
          pendingFeeDisplay: newPending === 0 ? '₹0' : `₹${newPending.toLocaleString('en-IN')}`,
          status: newStatus,
          feeBreakdown: resolvedBreakdown,
          paymentHistory,
          ...(nextMiscItems ? { allMiscItems: nextMiscItems } : {})
        };
      }
      return rec;
    });

    try {
      await Promise.all(paymentSaveRequests);
    } catch (err) {
      console.error('Error saving fee payment:', err);
      await fetchStudentsForFees();
      alert(err.message || 'Unable to save the fee payment. Please try again.');
      return;
    }

    const syncedRecords = nextRecords.map(rec => serverUpdatedMap.get(rec.id) || rec);
    setFeeRecords(syncedRecords);
    try {
      localStorage.setItem('vcas_real_fee_records', JSON.stringify(syncedRecords));
      window.dispatchEvent(new Event('vcas_students_updated'));
      window.dispatchEvent(new Event('storage'));
    } catch (e) { }

    const updatedRec = syncedRecords.find(r => r.id === targetStudentId);
    showToast(`Payment of ₹${amountNum.toLocaleString()} successfully recorded!`);
    setShowRecordModal(false);
    setSelectedStudentForPay(null);
    if (updatedRec) {
      setSelectedReceiptStudent(updatedRec);
    }
    } finally {
      isSavingPaymentRef.current = false;
    }
  };

  const handleDownloadReceipt = (studentRec) => {
    if (!studentRec) return;
    const printWin = window.open('', '_blank');
    if (!printWin) {
      alert('Please allow popups to download/print the official fee receipt bill.');
      return;
    }

    const hasRecordedPayment = Number(studentRec.paidFee) > 0 || Number(studentRec.totalFee) > 0;
    const receiptNo = String(studentRec.receiptNo || '').trim();
    const studentName = studentRec.studentName || studentRec.name || 'Student';
    const rollNo = studentRec.regNo || studentRec.registerNo || studentRec.studentId || studentRec.admNo || studentRec.rollNo || studentRec.id || '—';
    const dept = studentRec.department || studentRec.course || '—';
    const batch = studentRec.batch || studentRec.academicYear || '';
    const feeCategory = studentRec.feeType || 'Fee Collection';
    const deptFeeInfo = getDepartmentFixedFee(dept);
    const fixedAnnualFee = deptFeeInfo.totalAnnualFee;
    const summary = computeStudentFeeSummary(
      {
        ...studentRec,
        totalFee: Number(studentRec.totalFee ?? (studentRec.amount ? parseFloat(String(studentRec.amount).replace(/[^0-9.]/g, '')) : 0)) || 0,
        paidFee: Number(studentRec.paidFee ?? (studentRec.amount ? parseFloat(String(studentRec.amount).replace(/[^0-9.]/g, '')) : 0)) || 0
      },
      fixedAnnualFee
    );
    const breakdown = summary.breakdown;
    const displayTotalFee = summary.total;
    const effectivePaidFee = summary.paid;
    const payMode = studentRec.paymentMode || 'Online / UPI';
    const txnRef = String(studentRec.paymentRef || studentRec.referenceNo || studentRec.transactionRef || '').trim();
    const payDate = studentRec.date || studentRec.lastPaymentDate || new Date().toLocaleDateString('en-IN');
    const receiptHeadLabels = {
      tuition: 'Tuition Fees',
      exam: 'Exam Fees',
      transport: 'Transport Fees',
      misc: 'Miscellaneous Fees'
    };
    const breakdownRows = getFeeBreakdownEntries(studentRec, breakdown).flatMap(section =>
      buildItemizedReceiptRows(
        receiptHeadLabels[section.key] || section.label,
        section,
        section.items,
        { paidOnly: true }
      )
    );

    const metaItems = [
      ['Receipt No', receiptNo],
      ['Payment Date', payDate],
      ['Student Name', studentName],
      ['Reg No', rollNo],
      ['Department', dept],
      ['Academic Batch', batch],
      ['Due Date', studentRec.dueDate],
      ['Payment Mode', payMode],
      ['Transaction Ref', txnRef]
    ].filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '');

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Fee_Bill_Receipt_${receiptNo}_${rollNo}</title>
          <style>
            @page { size: A6; margin: 0; }
            * { box-sizing: border-box; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 6px; background: #fff; text-align: center; }
            .receipt-box { box-sizing: border-box; width: 100%; max-width: 93mm; min-height: 136mm; margin: 0 auto; border: 1.5px solid #0f172a; border-radius: 8px; padding: 10px; position: relative; display: flex; flex-direction: column; }
            .header { text-align: center; border-bottom: 1px dashed #cbd5e1; padding-bottom: 6px; margin-bottom: 8px; }
            .brand-name { font-size: 11px; font-weight: 900; color: #0f172a; text-transform: uppercase; letter-spacing: 0.2px; margin-top: 4px; }
            .affiliation { font-size: 7.5px; font-weight: 600; color: #475569; margin-top: 2px; }
            .badge { display: inline-block; background: #0f172a; color: #fff; font-size: 8px; font-weight: 800; padding: 2px 8px; border-radius: 9999px; margin-top: 5px; text-transform: uppercase; letter-spacing: 0.3px; }
            .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 8px; font-size: 8.5px; margin-bottom: 8px; background: #f8fafc; padding: 6px 8px; border-radius: 6px; border: 1px solid #e2e8f0; }
            .meta-item { display: flex; justify-content: space-between; gap: 4px; }
            .meta-item span { color: #64748b; font-weight: 600; }
            .meta-item strong { color: #0f172a; font-weight: 700; text-align: right; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 8px; font-size: 8.5px; }
            th { background: #0f172a; color: #fff; font-weight: 800; text-transform: uppercase; padding: 4px 5px; border: 1px solid #0f172a; text-align: left; font-size: 7.5px; }
            td { padding: 4px 5px; border: 1px solid #e2e8f0; color: #0f172a; }
            .total-row td { font-weight: 800; background: #f1f5f9; }
            .paid-row td { font-weight: 800; color: #047857; background: #ecfdf5; }
            .footer-sign { display: flex; justify-content: space-between; margin-top: auto; padding-top: 6px; }
            .sign-box { text-align: center; min-width: 85px; }
            .sign-line { border-top: 1px dashed #0f172a; margin-top: 16px; padding-top: 3px; font-size: 7.5px; font-weight: 700; color: #475569; }
            .note { font-size: 7px; color: #94a3b8; text-align: center; margin-top: 8px; font-style: italic; }
            @media print {
              html, body {
                width: 100%;
                margin: 0;
                padding: 4mm;
                text-align: center;
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
              }
              .receipt-box {
                width: 93mm;
                max-width: 100%;
                min-height: 140mm;
                margin: 0 auto;
                box-sizing: border-box;
                page-break-inside: avoid;
                font-size: 9px;
                border: 1.5px solid #000;
              }
            }
            ${A6_RECEIPT_PRINT_STYLES}
          </style>
        </head>
        <body>
          <div class="receipt-box">
            <div class="header">
              ${getCollegeLogoHtml(38)}
              <div class="brand-name">Vivekananda College of Arts & Science</div>
              <div class="affiliation">Affiliated with Manonmaniam Sundaranar University • Vellalankulam, Tamil Nadu</div>
              <div class="badge">Official Fee Payment Receipt & Billing Voucher</div>
            </div>

            <div class="meta-grid">
              ${metaItems.map(([label, value]) => `<div class="meta-item"><span>${label}:</span> <strong>${value}</strong></div>`).join('')}
            </div>

            <table>
              <thead>
                <tr>
                  <th style="width: 10%;">S.No</th>
                  <th>Fee Description / Particulars</th>
                  <th>Due Date</th>
                  <th style="text-align: right;">Assessed (₹)</th>
                  <th style="text-align: right;">Paid (₹)</th>
                  <th style="text-align: right;">Pending (₹)</th>
                </tr>
              </thead>
              <tbody>
                ${breakdownRows.map((row, index) => `
                  <tr>
                    <td style="text-align: center;">${index + 1}</td>
                    <td>
                      <strong>${row.label}</strong>
                      ${row.section && row.section !== row.label ? `<div style="font-size: 7.5px; color: #64748b; font-weight: 600;">${row.section}</div>` : ''}
                    </td>
                    <td>${row.dueDate || '—'}</td>
                    <td style="text-align: right;">₹${Number(row.total || 0).toLocaleString('en-IN')}</td>
                    <td style="text-align: right;">₹${Number(row.paid || 0).toLocaleString('en-IN')}</td>
                    <td style="text-align: right;">₹${Number(row.pending || 0).toLocaleString('en-IN')}</td>
                  </tr>
                `).join('')}
                <tr class="total-row">
                  <td colspan="3" style="text-align: right;">Total Fee Assessed:</td>
                  <td style="text-align: right;">₹${displayTotalFee.toLocaleString('en-IN')}</td>
                  <td style="text-align: right;">—</td>
                  <td style="text-align: right;">—</td>
                </tr>
                <tr class="paid-row">
                  <td colspan="4" style="text-align: right;">Total Amount Received / Paid:</td>
                  <td style="text-align: right;">₹${effectivePaidFee.toLocaleString('en-IN')}</td>
                  <td style="text-align: right;">—</td>
                </tr>
                <tr>
                  <td colspan="4" style="text-align: right;">Remaining Balance:</td>
                  <td style="text-align: right;">₹${Number(summary.pending || 0).toLocaleString('en-IN')}</td>
                  <td style="text-align: right;">—</td>
                </tr>
              </tbody>
            </table>

            <div class="footer-sign">
              <div class="sign-box">
                <div class="sign-line">Student Signature</div>
              </div>
              <div class="sign-box">
                <div style="font-size: 8px; font-weight: bold; color: #047857; margin-bottom: 2px;">✓ VERIFIED & RECORDED</div>
                <div class="sign-line">Accounts Officer / Cashier</div>
              </div>
            </div>

            <div class="note">
              Computer-generated official receipt issued by Vivekananda College of Arts & Science Finance System.
            </div>
          </div>
          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  const getFeeBreakdownEntries = (record, resolvedBreakdown = record?.feeBreakdown || {}) => {
    const breakdown = resolvedBreakdown;
    const makeSection = (key, fallbackLabel) => {
      const section = breakdown[key] || {};
      const items = getSectionItems(record, key);
      const paid = Number(section.paid || 0);
      const total = Math.max(Number(section.total || 0), paid);
      const latestItemDate = items
        .map(item => String(item.date || ''))
        .filter(Boolean)
        .sort()
        .pop();
      const lastPaymentDate = section.lastPaymentDate || latestItemDate || (paid > 0 ? record?.lastPaymentDate : '');
      // Show the actual fee category (e.g. Registration Fee, Semester 1 Fee)
      // instead of the generic section name whenever one is stored.
      const storedName = String(section.name || '').trim();
      const label = storedName && !/^(tuition|exam(ination)?|transport|miscellaneous)?\s*fees?$/i.test(storedName)
        ? storedName
        : fallbackLabel;
      return {
        key,
        label,
        total,
        paid,
        pending: Math.max(0, total - paid),
        dueDate: section.dueDate || (key === 'tuition' ? record?.dueDate : '') || '',
        date: lastPaymentDate,
        items
      };
    };
    const entries = [
      makeSection('tuition', 'Tuition Fees'),
      makeSection('exam', 'Exam Fees'),
      makeSection('transport', 'Transport Fees')
    ];
    const miscData = breakdown.misc || {};
    const miscPaid = Number(miscData.paid || 0);
    const miscTotal = Math.max(Number(miscData.total || 0), miscPaid);
    const miscLabel = miscData.name || record?.miscFeeName || 'Miscellaneous Fees';
    const miscItems = normalizeMiscFeeItems(
      (record?.allMiscItems && record.allMiscItems.length > 0)
        ? record.allMiscItems
        : (miscData.items && miscData.items.length > 0 ? miscData.items : []),
      miscFeeStructure
    );
    let miscDetailItems = miscItems;
    if (miscDetailItems.length === 0 && /id card|badge/i.test(miscLabel)) {
      const idPaid = Math.min(300, miscPaid);
      miscDetailItems = [{
        feeType: 'ID Card / Badge Fees',
        amount: 300,
        paid: idPaid
      }];
      if (miscPaid > idPaid) {
        miscDetailItems.push({
          feeType: 'Other Miscellaneous Fees',
          amount: Math.max(miscPaid - idPaid, miscTotal - 300),
          paid: miscPaid - idPaid
        });
      }
    }
    const miscSectionTotal = Math.max(
      miscTotal,
      miscDetailItems.reduce((sum, item) => sum + Number(item.amount ?? item.total ?? item.paid ?? 0), 0)
    );
    entries.push({
      key: 'misc',
      label: miscLabel,
      total: miscSectionTotal,
      paid: miscPaid,
      pending: Math.max(0, miscSectionTotal - miscPaid),
      date: miscData.lastPaymentDate || miscItems
        .map(item => String(item?.date || ''))
        .filter(Boolean)
        .sort()
        .pop() || (miscPaid > 0 ? record?.lastPaymentDate : ''),
      items: miscDetailItems
    });

    return entries;
  };

  const buildItemizedReceiptRows = (label, amounts, items = [], options = {}) => {
    // Receipts print only the components that were actually collected; any
    // component/head with nothing paid is left out (misc-receipt style).
    const paidOnly = options.paidOnly === true;
    const usableItems = paidOnly
      ? items.filter(item => Number(item.paid || 0) > 0)
      : items;

    if (usableItems.length === 0) {
      if (paidOnly && Number(amounts.paid || 0) <= 0) return [];
      return [{
        label,
        section: '',
        total: amounts.total,
        paid: amounts.paid,
        pending: amounts.pending,
        dueDate: amounts.dueDate || '—'
      }];
    }

    const itemTotal = usableItems.reduce(
      (sum, item) => sum + Number(item.amount ?? item.total ?? item.paid ?? 0),
      0
    );
    const itemPaid = usableItems.reduce((sum, item) => sum + Number(item.paid || 0), 0);
    const rows = usableItems.map(item => {
      const total = Number(item.amount ?? item.total ?? item.paid ?? 0);
      const paid = Number(item.paid || 0);
      return {
        label: item.feeType || item.name || label,
        section: label,
        total,
        paid,
        pending: Math.max(0, total - paid),
        dueDate: item.dueDate || amounts.dueDate || '—'
      };
    });
    const unitemizedTotal = Math.max(0, Number(amounts.total || 0) - itemTotal);
    const unitemizedPaid = Math.max(0, Number(amounts.paid || 0) - itemPaid);
    if (unitemizedTotal > 0 || unitemizedPaid > 0) {
      const total = Math.max(unitemizedTotal, unitemizedPaid);
      rows.push({
        label: `${label} (remaining balance)`,
        section: label,
        total,
        paid: unitemizedPaid,
        pending: Math.max(0, total - unitemizedPaid),
        dueDate: amounts.dueDate || '—'
      });
    }
    return rows;
  };

  const getLatestPaymentCategory = (record) => {
    const toTime = (val) => {
      const t = new Date(val || '').getTime();
      return Number.isFinite(t) ? t : 0;
    };
    const historyCategories = (Array.isArray(record?.paymentHistory) ? record.paymentHistory : [])
      .filter(payment => payment?.feeType)
      .map((payment, index) => ({
        feeType: payment.feeType,
        paidAtTime: toTime(payment.paidAt),
        dateTime: toTime(payment.date),
        index
      }));
    if (historyCategories.length > 0) {
      historyCategories.sort((first, second) =>
        (second.paidAtTime - first.paidAtTime) ||
        (second.dateTime - first.dateTime) ||
        (second.index - first.index)
      );
      return historyCategories[0].feeType;
    }

    const itemCategories = ['tuition', 'exam', 'transport', 'misc'].flatMap(sectionKey =>
      (Array.isArray(record?.feeBreakdown?.[sectionKey]?.items) ? record.feeBreakdown[sectionKey].items : [])
        .filter(item => Number(item?.paid || 0) > 0 && (item?.feeType || item?.name))
        .map((item, index) => ({
          feeType: item.feeType || item.name,
          paidAtTime: toTime(item.paidAt),
          dateTime: toTime(item.date),
          index
        }))
    );
    const latestCategory = itemCategories
      .sort((first, second) =>
        (second.paidAtTime - first.paidAtTime) ||
        (second.dateTime - first.dateTime) ||
        (second.index - first.index)
      )[0];
    return latestCategory?.feeType ||
      record?.tuitionFeeName ||
      record?.feeBreakdown?.tuition?.name ||
      record?.feeType ||
      'Fee Payment';
  };

  const availableBatches = useMemo(() => {
    const set = new Set();
    (feeRecords || []).forEach(r => {
      const b = String(r.batch || r.academicYear || '').trim().replace('–', '-');
      if (b && b !== 'All' && !b.toLowerCase().includes('batch')) {
        set.add(b);
      }
    });
    return Array.from(set).sort().reverse();
  }, [feeRecords]);

  // Filter students based on search, status, course, feeType, year, batch
  const filteredRecords = feeRecords.filter(rec => {
    if (!rec) return false;
    const term = (searchTerm || '').toLowerCase().trim();

    const matchesSearch = !term || (() => {
      const keywords = term.split(/\s+/).filter(Boolean);
      const name = String(rec.name || rec.studentName || rec.fullName || '').toLowerCase();
      const id = String(rec.id || '').toLowerCase();
      const rollNo = String(rec.rollNo || '').toLowerCase();
      const studentId = String(rec.studentId || '').toLowerCase();
      const regNo = String(rec.regNo || '').toLowerCase();
      const admNo = String(rec.admNo || '').toLowerCase();
      const umisNumber = String(rec.umisNumber || '').toLowerCase();
      const course = String(rec.course || '').toLowerCase();
      const department = String(rec.department || '').toLowerCase();
      const feeType = String(rec.feeType || '').toLowerCase();
      const miscFeeName = String(rec.miscFeeName || rec.feeBreakdown?.misc?.name || '').toLowerCase();
      const receiptNo = String(rec.receiptNo || '').toLowerCase();
      const refNo = String(rec.referenceNo || rec.paymentRef || '').toLowerCase();
      const paymentMode = String(rec.paymentMode || rec.paymentMethod || '').toLowerCase();
      const status = String(rec.status || '').toLowerCase();
      const batch = String(rec.batch || rec.academicYear || '').toLowerCase();
      const year = String(rec.year || '').toLowerCase();
      const sem = String(rec.sem || rec.semester || '').toLowerCase();
      const email = String(rec.email || '').toLowerCase();
      const phone = String(rec.phone || '').toLowerCase();

      // Amounts & Fee categories
      const paidAmt = String(rec.paidFee !== undefined ? rec.paidFee : '');
      const totalAmt = String(rec.totalFee !== undefined ? rec.totalFee : '');
      const pendingAmt = String(rec.pendingFee !== undefined ? rec.pendingFee : '');
      const miscPaid = String(rec.feeBreakdown?.misc?.paid || '');
      const tuitionPaid = String(rec.feeBreakdown?.tuition?.paid || '');
      const examPaid = String(rec.feeBreakdown?.exam?.paid || '');
      const transportPaid = String(rec.feeBreakdown?.transport?.paid || '');

      const categories = [
        Number(rec.feeBreakdown?.misc?.paid || 0) > 0 || feeType.includes('misc') ? 'misc miscellaneous' : '',
        Number(rec.feeBreakdown?.tuition?.paid || 0) > 0 || feeType.includes('tuition') ? 'tuition' : '',
        Number(rec.feeBreakdown?.exam?.paid || 0) > 0 || feeType.includes('exam') ? 'exam' : '',
        Number(rec.feeBreakdown?.transport?.paid || 0) > 0 || feeType.includes('transport') ? 'transport' : ''
      ].filter(Boolean).join(' ');

      const combinedText = [
        name, id, rollNo, studentId, regNo, admNo, umisNumber,
        course, department, feeType, miscFeeName, categories,
        receiptNo, refNo, paymentMode, status, batch, year, sem,
        email, phone, paidAmt, totalAmt, pendingAmt,
        miscPaid, tuitionPaid, examPaid, transportPaid
      ].join(' ');

      const cleanCombined = combinedText.replace(/[^a-z0-9]/g, '');

      return keywords.every(kw => {
        if (combinedText.includes(kw)) return true;
        const cleanKw = kw.replace(/[^a-z0-9]/g, '');
        if (cleanKw && cleanCombined.includes(cleanKw)) return true;
        return false;
      });
    })();

    let matchesStatus = true;
    if (statusFilter !== 'All') {
      const recStat = String(rec.status || '').toLowerCase();
      const fStat = statusFilter.toLowerCase();
      if (fStat === 'paid') {
        matchesStatus = recStat === 'paid';
      } else if (fStat === 'partial') {
        matchesStatus = recStat === 'partial';
      } else if (fStat === 'pending') {
        matchesStatus = recStat === 'pending' || recStat === 'unpaid';
      } else if (fStat === 'overdue') {
        matchesStatus = recStat === 'overdue' || recStat === 'pending';
      } else {
        matchesStatus = recStat === fStat;
      }
    }

    let matchesCourse = true;
    if (courseFilter !== 'All') {
      const cFilter = String(courseFilter || '').trim();
      const recCourse = String(rec.course || '').trim();
      const recDept = String(rec.department || '').trim();
      const normalizeText = (value = '') => String(value || '').trim().toLowerCase().replace(/[^a-z]/g, '');
      const matchesDepartmentValue = (actualValue, expectedValue) => {
        const actual = normalizeText(actualValue);
        const expected = normalizeText(expectedValue);
        if (!actual || !expected) return false;
        return actual === expected || actual.includes(expected) || expected.includes(actual);
      };

      matchesCourse = matchesDepartmentValue(recDept, cFilter) ||
        matchesDepartmentValue(recCourse, cFilter) ||
        matchesDepartmentValue(cFilter, recDept) ||
        matchesDepartmentValue(cFilter, recCourse);
    }

    let matchesFeeType = true;
    if (feeTypeFilter !== 'All') {
      const fType = feeTypeFilter.toLowerCase();
      if (fType.includes('tuition')) {
        matchesFeeType = String(rec.feeType || '').toLowerCase().includes('tuition') || Number(rec.feeBreakdown?.tuition?.paid || 0) > 0 || Number(rec.feeBreakdown?.tuition?.total || 0) > 0;
      } else if (fType.includes('exam')) {
        matchesFeeType = String(rec.feeType || '').toLowerCase().includes('exam') || Number(rec.feeBreakdown?.exam?.paid || 0) > 0 || Number(rec.feeBreakdown?.exam?.total || 0) > 0;
      } else if (fType.includes('transport')) {
        matchesFeeType = String(rec.feeType || '').toLowerCase().includes('transport') || Number(rec.feeBreakdown?.transport?.paid || 0) > 0 || Number(rec.feeBreakdown?.transport?.total || 0) > 0;
      } else if (fType.includes('misc')) {
        matchesFeeType = String(rec.feeType || '').toLowerCase().includes('misc') || Number(rec.feeBreakdown?.misc?.paid || 0) > 0 || Number(rec.feeBreakdown?.misc?.total || 0) > 0;
      } else {
        matchesFeeType = String(rec.feeType || '').toLowerCase() === fType;
      }
    }

    const scholarshipApplied = hasScholarship(rec);
    const matchesScholarship = scholarshipFilter === 'All' ||
      (scholarshipFilter === 'Applied' ? scholarshipApplied : !scholarshipApplied);

    let matchesYear = true;
    if (yearFilter !== 'All') {
      const romanMap = { 'i': '1', 'ii': '2', 'iii': '3', 'iv': '4' };
      const fYearNorm = romanMap[yearFilter.toLowerCase()] || yearFilter.replace(/\D/g, '') || yearFilter.toLowerCase();
      const recYearRaw = String(rec.year || '').toLowerCase();
      const recYearNorm = romanMap[recYearRaw] || recYearRaw.replace(/\D/g, '') || recYearRaw;
      matchesYear = recYearRaw === yearFilter.toLowerCase() ||
        (fYearNorm && recYearNorm && fYearNorm === recYearNorm) ||
        recYearRaw.includes(yearFilter.toLowerCase());
    }

    let matchesSem = true;
    if (semFilter !== 'All') {
      const parseSemNum = (v) => {
        if (!v) return 0;
        const s = String(v).toLowerCase().trim();
        const m = s.match(/(?:sem(?:ester)?\s*|[^\d]*)(\d+)/i);
        if (m && m[1]) return parseInt(m[1], 10);
        if (s.includes('vi') || s.includes('6')) return 6;
        if (s.includes('v') || s.includes('5')) return 5;
        if (s.includes('iv') || s.includes('4')) return 4;
        if (s.includes('iii') || s.includes('3')) return 3;
        if (s.includes('ii') || s.includes('2')) return 2;
        if (s.includes('i') || s.includes('1')) return 1;
        return 0;
      };
      const parseYearNum = (v) => {
        const s = String(v || '').toLowerCase().trim();
        if (s === 'iii' || s.includes('3') || s.startsWith('third')) return 3;
        if (s === 'ii' || s.includes('2') || s.startsWith('second')) return 2;
        if (s === 'i' || s.includes('1') || s.startsWith('first')) return 1;
        return 0;
      };
      const recSemNum = parseSemNum(rec.sem || rec.semester || (rec.year ? (parseYearNum(rec.year) * 2 - 1) : 1));
      matchesSem = recSemNum === parseSemNum(semFilter);
    }

    let matchesBatch = true;
    if (batchFilter !== 'All') {
      const bFilter = batchFilter.replace(/[^0-9]/g, '');
      const recBatch = String(rec.batch || rec.academicYear || '').replace(/[^0-9]/g, '');
      matchesBatch = !rec.batch || !bFilter || recBatch.includes(bFilter) || bFilter.includes(recBatch) || String(rec.batch || '').toLowerCase().includes(batchFilter.toLowerCase());
    }

    let matchesDate = true;
    if (fromDateFilter || toDateFilter) {
      const paymentDate = String(rec.lastPaymentDate || rec.paymentDate || rec.date || '').slice(0, 10);
      matchesDate = Boolean(paymentDate) &&
        (!fromDateFilter || paymentDate >= fromDateFilter) &&
        (!toDateFilter || paymentDate <= toDateFilter);
    }

    let matchesPayment = true;
    if (paymentFilter !== 'All') {
      const paymentMode = String(rec.paymentMode || rec.paymentMethod || rec.mode || '').toLowerCase();
      if (paymentFilter === 'GPay / UPI') {
        matchesPayment = paymentMode.includes('gpay') || paymentMode.includes('upi') || paymentMode.includes('google pay') || paymentMode.includes('phonepe') || paymentMode.includes('paytm') || paymentMode.includes('online');
      } else if (paymentFilter === 'Cash') {
        matchesPayment = paymentMode.includes('cash');
      } else if (paymentFilter === 'Bank') {
        matchesPayment = paymentMode.includes('bank') || paymentMode.includes('neft') || paymentMode.includes('challan');
      } else if (paymentFilter === 'Card') {
        matchesPayment = paymentMode.includes('card');
      } else {
        matchesPayment = paymentMode.includes(paymentFilter.toLowerCase());
      }
    }

    return matchesSearch && matchesStatus && matchesCourse && matchesFeeType && matchesScholarship && matchesYear && matchesSem && matchesBatch && matchesDate && matchesPayment;
  });

  const handleDownloadFeesCSV = () => {
    const headers = [
      'Payment Date', 'Student Name', 'Registration Number', 'Student ID', 'Year', 'Semester', 'Department',
      'Fee Type', 'Total Fee', 'Paid Fee', 'Pending Fee', 'Status',
      'Payment Mode', 'Receipt Number', 'Reference Number'
    ];
    const escapeCsvValue = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const rows = filteredRecords.map(record => [
      record.lastPaymentDate || record.paymentDate || record.date || '',
      record.name || record.studentName || '',
      record.regNo || record.registerNumber || record.studentId || record.rollNo || '',
      record.studentId || record.id || '',
      record.year || '',
      record.sem || record.semester || '',
      record.department || record.course || '',
      record.feeType || '',
      record.totalFee || 0,
      record.paidFee || 0,
      record.pendingFee || 0,
      record.status || '',
      record.paymentMode || record.paymentMethod || '',
      record.receiptNo || '',
      record.referenceNo || record.paymentRef || ''
    ]);
    const csv = '\uFEFF' + [headers, ...rows]
      .map(row => row.map(escapeCsvValue).join(','))
      .join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const rangeLabel = `${fromDateFilter || 'all'}_to_${toDateFilter || 'all'}`;
    link.href = url;
    link.download = `VCAS_Fees_${rangeLabel}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto w-full font-sans">

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3 animate-bounce">
          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* HEADER BAR */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {viewMode === 'form'
              ? (activeTab === 'Fee Structure' ? 'UG Fee Structure & Concessions' : `${activeTab} Management`)
              : 'Fee Management'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5 font-medium">
            {activeTab === 'Fee Structure' && viewMode === 'form'
              ? 'Approved fee schedules for 5 UG departments, registration, semester dues, and scholarship matrix'
              : 'Track and manage student fee collections, dues, and payment transactions'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Back to List Button */}
          {viewMode === 'form' && (
            <button
              onClick={() => {
                setViewMode('list');
                setFeeTypeFilter('All');
              }}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-xl shadow-xs transition-all cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-slate-500" />
              <span>Back to Records</span>
            </button>
          )}
          <button
            onClick={() => setShowExcelFeeUploadModal(true)}
            title="Import fees from Excel / CSV file or folder"
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-500/20 transition-all cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-white" />
            <span>Upload Excel</span>
          </button>
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <Printer className="w-4 h-4 text-slate-500" />
            <span>Print</span>
          </button>
          <button
            onClick={fetchStudentsForFees}
            disabled={isRefreshingStudents}
            title="Refresh student list from database"
            className="flex items-center gap-2 px-4 py-2 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-700 font-semibold text-xs rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <RotateCcw className={`w-4 h-4 ${isRefreshingStudents ? 'animate-spin' : ''}`} />
            <span>{isRefreshingStudents ? 'Refreshing...' : 'Refresh Students'}</span>
          </button>
        </div>
      </div>

      {/* FEE SECTIONS NAVIGATION TABS PILLS */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-1.5 shadow-2xs flex flex-wrap items-center gap-1.5">
        <button
          onClick={() => {
            setViewMode('form');
            setActiveTab('Fee Structure');
          }}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${viewMode === 'form' && activeTab === 'Fee Structure'
            ? 'bg-blue-600 text-white shadow-xs'
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
        >
          <Building2 className="w-4 h-4" />
          <span>UG Fee Structure (5 Depts)</span>
        </button>

        <button
          onClick={() => {
            setViewMode('list');
            setFeeTypeFilter('All');
          }}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${viewMode === 'list'
            ? 'bg-blue-600 text-white shadow-xs'
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>Collections & Records</span>
        </button>

        <button
          onClick={() => {
            setViewMode('form');
            setActiveTab('Tuition Fees');
          }}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${viewMode === 'form' && activeTab === 'Tuition Fees'
            ? 'bg-blue-600 text-white shadow-xs'
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Tuition Fees</span>
        </button>

        <button
          onClick={() => {
            handleTabSwitch('Exam Fees');
            setViewMode('form');
          }}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${viewMode === 'form' && activeTab === 'Exam Fees'
            ? 'bg-blue-600 text-white shadow-xs'
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
        >
          <FileText className="w-4 h-4" />
          <span>Exam Fees</span>
        </button>

        <button
          onClick={() => {
            handleTabSwitch('Transport Fees');
            setViewMode('form');
          }}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${viewMode === 'form' && activeTab === 'Transport Fees'
            ? 'bg-blue-600 text-white shadow-xs'
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
        >
          <Receipt className="w-4 h-4" />
          <span>Transport Fees</span>
        </button>

        <button
          onClick={() => {
            handleTabSwitch('Miscellaneous Fees');
            setViewMode('form');
          }}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${viewMode === 'form' && activeTab === 'Miscellaneous Fees'
            ? 'bg-blue-600 text-white shadow-xs'
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
        >
          <FileText className="w-4 h-4" />
          <span>Miscellaneous Fees</span>
        </button>
      </div>

      {/* RENDER FORM VIEW (WHEN VIEW MODE IS 'form' or FEE TAB IS CLICKED) */}
      {viewMode === 'form' ? (
        <div className="space-y-6">
          {activeTab === 'Fee Structure' ? (
            <FeeStructureView user={user} />
          ) : activeTab === 'Transport Fees' ? (
            <TransportFeesManagement
              entryFormData={entryFormData}
              setEntryFormData={setEntryFormData}
              handleSaveEntrySubmit={handleSaveEntrySubmit}
              studentOptions={feeRecords}
              recordsList={feeRecords}
              onDeleteRecord={handleDeleteFeeRecord}
              user={user}
            />
          ) : activeTab === 'Tuition Fees' ? (
            <TuitionFeesManagement
              entryFormData={entryFormData}
              setEntryFormData={setEntryFormData}
              handleSaveEntrySubmit={handleSaveEntrySubmit}
              studentOptions={feeRecords}
              recordsList={feeRecords}
              onDeleteRecord={handleDeleteFeeRecord}
            />
          ) : activeTab === 'Miscellaneous Fees' ? (
            <MiscellaneousFeesManagement
              entryFormData={entryFormData}
              setEntryFormData={setEntryFormData}
              handleSaveEntrySubmit={handleSaveEntrySubmit}
              studentOptions={feeRecords}
              recordsList={feeRecords}
              onDeleteRecord={handleDeleteFeeRecord}
              onUpdateMiscRecord={handleUpdateMiscRecord}
              user={user}
            />
          ) : (
            <ExamFeesManagement
              entryFormData={entryFormData}
              setEntryFormData={setEntryFormData}
              handleSaveEntrySubmit={handleSaveEntrySubmit}
              studentOptions={feeRecords}
              recordsList={feeRecords}
              onDeleteRecord={handleDeleteFeeRecord}
              user={user}
            />
          )}
        </div>
      ) : (
        /* RENDER MAIN LIST VIEW (TABLE & CARDS) */
        <div className="space-y-6">

          {isSuperAdmin && (
            <>
              {/* 4 SUMMARY STAT CARDS */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">

            {/* 1. TOTAL COLLECTION */}
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase mb-2">
                  TOTAL COLLECTION
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 leading-none">
                  {formatINR(totalCollectionSum)}
                </p>
                <p className="text-[11px] text-slate-400 mt-2 font-medium">
                  Across all fee heads
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 flex items-center justify-center font-black text-lg shrink-0">
                ₹
              </div>
            </div>

            {/* 2. PENDING FEES */}
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase mb-2">
                  PENDING FEES
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold text-amber-500 leading-none">
                  {formatINR(pendingFeesSum)}
                </p>
                <p className="text-[11px] text-amber-600/80 mt-2 font-medium">
                  Outstanding dues from students
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl border border-amber-300 bg-amber-50 text-amber-500 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
            </div>

            {/* 3. TODAY'S COLLECTION */}
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase mb-2">
                  TODAY'S COLLECTION
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold text-emerald-600 leading-none">
                  {formatINR(todayCollectionSum)}
                </p>
                <p className="text-[11px] text-emerald-600/80 mt-2 font-medium">
                  Recorded today ({new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })})
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>

            {/* 4. OVERDUE PAYMENTS */}
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase mb-2">
                  OVERDUE PAYMENTS
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold text-rose-600 leading-none">
                  {overdueCount}
                </p>
                <p className="text-[11px] text-rose-500 mt-2 font-medium">
                  Students with pending fees
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl border border-rose-300 bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <XCircle className="w-5 h-5" />
              </div>
            </div>

              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Tuition paid</div>
                  <div className="mt-2 text-xl font-extrabold text-slate-900">{formatINR(detailedFeeSummary.tuitionPaid)}</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Exam paid</div>
                  <div className="mt-2 text-xl font-extrabold text-slate-900">{formatINR(detailedFeeSummary.examPaid)}</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Transport paid</div>
                  <div className="mt-2 text-xl font-extrabold text-slate-900">{formatINR(detailedFeeSummary.transportPaid)}</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Other / Misc paid</div>
                  <div className="mt-2 text-xl font-extrabold text-slate-900">{formatINR(detailedFeeSummary.miscPaid)}</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs col-span-2 sm:col-span-1">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Total paid</div>
                  <div className="mt-2 text-xl font-extrabold text-emerald-600">{formatINR(detailedFeeSummary.totalPaid)}</div>
                </div>
              </div>
            </>
          )}

          {/* FILTER & SEARCH BAR */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
            {/* Search */}
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search student, course, ID, fee type, amount..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none transition-all"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                  title="Clear search"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
              {/* Fee Type Filter */}
              <div className="flex items-center gap-2">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-xs text-slate-500 font-medium">Fee Section:</span>
                <select
                  value={feeTypeFilter}
                  onChange={(e) => setFeeTypeFilter(e.target.value)}
                  aria-label="Filter students by fee section"
                  className="bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 py-1.5 px-3 focus:outline-none focus:border-blue-500 shadow-2xs cursor-pointer"
                >
                  <option value="All">All Fee Sections</option>
                  <option value="Tuition Fees">Tuition Fees</option>
                  <option value="Exam Fees">Exam Fees</option>
                  <option value="Transport Fees">Transport Fees</option>
                  <option value="Miscellaneous Fees">Miscellaneous Fees</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-medium">Status:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 py-1.5 px-3 focus:outline-none focus:border-blue-500"
                >
                  <option value="All">All Statuses</option>
                  <option value="Paid">Paid</option>
                  <option value="Partial">Partial</option>
                  <option value="Pending">Pending</option>
                  <option value="Overdue">Overdue</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-medium">Scholarship:</span>
                <select
                  value={scholarshipFilter}
                  onChange={(e) => setScholarshipFilter(e.target.value)}
                  aria-label="Filter students by scholarship application"
                  className="bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 py-1.5 px-3 focus:outline-none focus:border-blue-500"
                >
                  <option value="All">All</option>
                  <option value="Applied">Applied</option>
                  <option value="Not Applied">Not Applied</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-medium">Department:</span>
                <select
                  value={courseFilter}
                  onChange={(e) => setCourseFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 py-1.5 px-3 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="All">All Departments</option>
                  {adminDepartments.map(d => (
                    <option key={d._id || d.code || d.name} value={d.name}>
                      {d.name} {d.code ? `(${d.code})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-medium">Year:</span>
                <select
                  value={yearFilter}
                  onChange={(e) => setYearFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 py-1.5 px-3 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="All">All Years</option>
                  <option value="I">I Year</option>
                  <option value="II">II Year</option>
                  <option value="III">III Year</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-medium">Sem:</span>
                <select
                  value={semFilter}
                  onChange={(e) => setSemFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 py-1.5 px-3 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="All">All Semesters</option>
                  <option value="1">1st Sem</option>
                  <option value="2">2nd Sem</option>
                  <option value="3">3rd Sem</option>
                  <option value="4">4th Sem</option>
                  <option value="5">5th Sem</option>
                  <option value="6">6th Sem</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-medium">Batch:</span>
                <select
                  value={batchFilter}
                  onChange={(e) => setBatchFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 py-1.5 px-3 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="All">All Batches</option>
                  {availableBatches.map(b => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-xs text-slate-500 font-medium">From:</span>
                <input
                  type="date"
                  value={fromDateFilter}
                  max={toDateFilter || undefined}
                  onChange={(e) => setFromDateFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 py-1.5 px-2 focus:outline-none focus:border-blue-500 cursor-pointer"
                  aria-label="Filter fees from date"
                />
                <span className="text-xs text-slate-500 font-medium">To:</span>
                <input
                  type="date"
                  value={toDateFilter}
                  min={fromDateFilter || undefined}
                  onChange={(e) => setToDateFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 py-1.5 px-2 focus:outline-none focus:border-blue-500 cursor-pointer"
                  aria-label="Filter fees to date"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-medium">Mode:</span>
                <select
                  value={paymentFilter}
                  onChange={(e) => setPaymentFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 py-1.5 px-3 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="All">All Payment Modes</option>
                  <option value="GPay / UPI">GPay / UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Online">Online</option>
                  <option value="Bank">Bank</option>
                  <option value="Card">Card</option>
                </select>
              </div>

              {(searchTerm || feeTypeFilter !== 'All' || statusFilter !== 'All' || scholarshipFilter !== 'All' || courseFilter !== 'All' || yearFilter !== 'All' || semFilter !== 'All' || batchFilter !== 'All' || fromDateFilter || toDateFilter || paymentFilter !== 'All') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setFeeTypeFilter('All');
                    setStatusFilter('All');
                    setScholarshipFilter('All');
                    setCourseFilter('All');
                    setYearFilter('All');
                    setSemFilter('All');
                    setBatchFilter('All');
                    setFromDateFilter('');
                    setToDateFilter('');
                    setPaymentFilter('All');
                  }}
                  className="px-2.5 py-1.5 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                  title="Clear all active filters"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadFeesCSV}
                disabled={filteredRecords.length === 0}
                className="px-3 py-1.5 bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                title="Download the currently filtered fee records as CSV"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Fees</span>
              </button>
            </div>
          </div>

          {/* STUDENT FEES TABLE */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
            <div className="max-h-[70vh] overflow-auto">
              <table className="w-full min-w-[1100px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/50 text-[11px] font-bold text-slate-500 tracking-wider uppercase">
                    <th className="sticky top-0 z-10 bg-slate-50 py-3.5 px-5">STUDENT</th>
                    <th className="sticky top-0 z-10 bg-slate-50 py-3.5 px-5">COURSE</th>
                    <th className="sticky top-0 z-10 bg-slate-50 py-3.5 px-5">YEAR</th>
                    <th className="sticky top-0 z-10 bg-slate-50 py-3.5 px-5">SEM</th>
                    <th className="sticky top-0 z-10 bg-slate-50 py-3.5 px-5">TUITION</th>
                    <th className="sticky top-0 z-10 bg-slate-50 py-3.5 px-5">EXAM</th>
                    <th className="sticky top-0 z-10 bg-slate-50 py-3.5 px-5">TRANSPORT</th>
                    <th className="sticky top-0 z-10 bg-slate-50 py-3.5 px-5">MISCELLANEOUS</th>
                    <th className="sticky top-0 z-10 bg-slate-50 py-3.5 px-5">FEE TYPE</th>
                    <th className="sticky top-0 z-10 bg-slate-50 py-3.5 px-5">DUE DATE</th>
                    <th className="sticky top-0 z-10 bg-slate-50 py-3.5 px-5">STATUS</th>
                    <th className="sticky top-0 z-10 bg-slate-50 py-3.5 px-5 text-center">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
                  {filteredRecords.length > 0 ? (
                    filteredRecords.map((row, idx) => {
                      const rowKey = row.mongoId || row._id || `${row.id || row.rollNo || row.name || 'row'}-${idx}`;
                      const isEditing = editingRowId === rowKey;

                      return isEditing ? (
                        <tr key={rowKey} className="bg-amber-50/60">
                          <td colSpan="12" className="p-4">
                            <div className="rounded-2xl border border-amber-200 bg-white p-4 shadow-xs">
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3 mb-4">
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-slate-500 uppercase">Student Name</label>
                                  <input
                                    value={inlineEditState.name || ''}
                                    onChange={(e) => handleInlineEditChange('name', e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 bg-slate-50 focus:outline-none focus:border-blue-500"
                                    placeholder="Student name"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-slate-500 uppercase">Reg No</label>
                                  <input
                                    value={inlineEditState.regNo || ''}
                                    onChange={(e) => handleInlineEditChange('regNo', e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 bg-slate-50 focus:outline-none focus:border-blue-500"
                                    placeholder="Registration number"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-slate-500 uppercase">Course / Dept</label>
                                  <input
                                    value={inlineEditState.course || ''}
                                    onChange={(e) => handleInlineEditChange('course', e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 bg-slate-50 focus:outline-none focus:border-blue-500"
                                    placeholder="Course"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-slate-500 uppercase">Fee Type</label>
                                  <select
                                    value={inlineEditState.feeType || 'Tuition Fees'}
                                    onChange={(e) => handleInlineEditChange('feeType', e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 bg-slate-50 focus:outline-none focus:border-blue-500 cursor-pointer"
                                  >
                                    <option value="Tuition Fees">Tuition Fees</option>
                                    <option value="Exam Fees">Exam Fees</option>
                                    <option value="Transport Fees">Transport Fees</option>
                                    <option value="Miscellaneous Fees">Miscellaneous Fees</option>
                                  </select>
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-slate-500 uppercase">Tuition (₹)</label>
                                  <input
                                    type="number"
                                    value={inlineEditState.tuition || 0}
                                    onChange={(e) => handleInlineEditChange('tuition', Number(e.target.value))}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 bg-slate-50 focus:outline-none focus:border-blue-500"
                                    placeholder="Tuition"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-slate-500 uppercase">Exam (₹)</label>
                                  <input
                                    type="number"
                                    value={inlineEditState.exam || 0}
                                    onChange={(e) => handleInlineEditChange('exam', Number(e.target.value))}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 bg-slate-50 focus:outline-none focus:border-blue-500"
                                    placeholder="Exam"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-slate-500 uppercase">Transport (₹)</label>
                                  <input
                                    type="number"
                                    value={inlineEditState.transport || 0}
                                    onChange={(e) => handleInlineEditChange('transport', Number(e.target.value))}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 bg-slate-50 focus:outline-none focus:border-blue-500"
                                    placeholder="Transport"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-slate-500 uppercase">Misc (₹)</label>
                                  <input
                                    type="number"
                                    value={inlineEditState.misc || 0}
                                    onChange={(e) => handleInlineEditChange('misc', Number(e.target.value))}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 bg-slate-50 focus:outline-none focus:border-blue-500"
                                    placeholder="Misc"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-slate-500 uppercase">Total Fee (₹)</label>
                                  <input
                                    type="number"
                                    value={inlineEditState.totalFee !== undefined ? inlineEditState.totalFee : ((Number(inlineEditState.tuition) || 0) + (Number(inlineEditState.exam) || 0) + (Number(inlineEditState.transport) || 0) + (Number(inlineEditState.misc) || 0))}
                                    onChange={(e) => handleInlineEditChange('totalFee', Number(e.target.value))}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 bg-slate-50 focus:outline-none focus:border-blue-500"
                                    placeholder="Total Fee"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-slate-500 uppercase">Paid Fee (₹)</label>
                                  <input
                                    type="number"
                                    onWheel={(event) => event.currentTarget.blur()}
                                    value={inlineEditState.paidFee !== undefined ? inlineEditState.paidFee : ((Number(inlineEditState.tuition) || 0) + (Number(inlineEditState.exam) || 0) + (Number(inlineEditState.transport) || 0) + (Number(inlineEditState.misc) || 0))}
                                    onChange={(e) => handleInlineEditChange('paidFee', Number(e.target.value))}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 bg-slate-50 focus:outline-none focus:border-blue-500"
                                    placeholder="Paid Fee"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-slate-500 uppercase">Pending Fee (₹)</label>
                                  <input
                                    type="text"
                                    readOnly
                                    value={`₹${Math.max(0, (Number(inlineEditState.totalFee ?? ((Number(inlineEditState.tuition) || 0) + (Number(inlineEditState.exam) || 0) + (Number(inlineEditState.transport) || 0) + (Number(inlineEditState.misc) || 0))) - Number(inlineEditState.paidFee ?? ((Number(inlineEditState.tuition) || 0) + (Number(inlineEditState.exam) || 0) + (Number(inlineEditState.transport) || 0) + (Number(inlineEditState.misc) || 0))))).toLocaleString('en-IN')}`}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold text-rose-600 bg-rose-50/50 cursor-not-allowed"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-slate-500 uppercase">Due Date</label>
                                  <input
                                    type="date"
                                    value={inlineEditState.dueDate || ''}
                                    onChange={(e) => handleInlineEditChange('dueDate', e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 bg-slate-50 focus:outline-none focus:border-blue-500 cursor-pointer"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-slate-500 uppercase">Status</label>
                                  <select
                                    value={inlineEditState.status || 'Pending'}
                                    onChange={(e) => handleInlineEditChange('status', e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 bg-slate-50 focus:outline-none focus:border-blue-500 cursor-pointer"
                                  >
                                    <option value="Paid">✓ Paid</option>
                                    <option value="Pending">⏳ Pending</option>
                                    <option value="Overdue">Overdue</option>
                                  </select>
                                </div>
                              </div>
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingRowId(null)}
                                  className="px-3 py-2 text-[11px] font-bold border border-slate-200 rounded-xl text-slate-700 bg-white hover:bg-slate-100"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={handleInlineEditSave}
                                  className="px-3 py-2 text-[11px] font-bold rounded-xl text-white bg-blue-600 hover:bg-blue-700 shadow-sm"
                                >
                                  Save Update
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        <tr key={rowKey} className="hover:bg-slate-50/80 transition-all">
                          {/* Student Info */}
                          <td className="py-4 px-5">
                            <button
                              type="button"
                              onClick={() => setSelectedStudentForView(row)}
                              aria-label={`View fee details for ${row.name}`}
                              className="flex items-center gap-3 text-left rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                            >
                              <div className="w-9 h-9 rounded-full bg-slate-200/90 text-slate-600 font-bold flex items-center justify-center text-xs shrink-0 border border-slate-300/50">
                                {row.avatar}
                              </div>
                              <div>
                                <p className="font-bold text-blue-700 leading-tight hover:underline">{row.name}</p>
                                <p className="text-[11px] text-slate-400 font-medium">{row.regNo || row.registerNumber || row.studentId || row.id}</p>
                              </div>
                            </button>
                          </td>

                          {/* Course */}
                          <td className="py-4 px-5 text-slate-800 font-medium">
                            {row.course}
                          </td>

                          <td className="py-4 px-5 text-slate-700">{row.year || '—'}</td>
                          <td className="py-4 px-5 text-slate-700">{row.sem || row.semester || '—'}</td>

                          {/* Tuition */}
                          <td className="py-4 px-5 font-bold text-amber-600">
                            {(() => {
                              const tuitionItems = getSectionItems(row, 'tuition')
                                .filter(item => Number(item.amount || 0) > 0 || Number(item.paid || 0) > 0);
                              const tuitionAmounts = getSectionFeeAmounts(row, 'tuition');
                              return (
                                <div className="space-y-1">
                                  <div>{formatINR(tuitionAmounts.paid)}</div>
                                  {tuitionItems.length > 0 ? tuitionItems.map((item, itemIndex) => (
                                    <div key={`${item.feeType || 'tuition'}-${itemIndex}`} className="text-[10px] font-medium text-slate-500">
                                      {item.feeType || 'Tuition'}: {formatINR(Number(item.paid || 0))} paid
                                      {Number(item.amount || 0) > Number(item.paid || 0) &&
                                        ` · ${formatINR(Number(item.amount || 0) - Number(item.paid || 0))} pending`}
                                    </div>
                                  )) : (
                                    <div className="text-[10px] font-medium text-slate-500">
                                      {row.tuitionFeeName || row.feeBreakdown?.tuition?.name || 'Tuition Fees'}
                                    </div>
                                  )}
                                  {tuitionAmounts.pending > 0 && (
                                    <div className="text-[10px] font-bold text-rose-600">
                                      Remaining: {formatINR(tuitionAmounts.pending)}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </td>

                          {/* Exam */}
                          <td className="py-4 px-5 font-bold text-violet-600">
                            {(() => {
                              const examItems = getSectionItems(row, 'exam')
                                .filter(item => Number(item.amount || 0) > 0 || Number(item.paid || 0) > 0);
                              return (
                                <div className="space-y-1">
                                  <div>{formatINR(Number(row.feeBreakdown?.exam?.paid || 0))}</div>
                                  {examItems.length > 0 ? examItems.map((item, itemIndex) => (
                                    <div key={`${item.feeType || 'exam'}-${itemIndex}`} className="text-[10px] font-medium text-slate-500">
                                      {item.feeType || 'Exam'}: {formatINR(Number(item.paid || 0))} paid
                                      {Number(item.amount || 0) > Number(item.paid || 0) &&
                                        ` · ${formatINR(Number(item.amount || 0) - Number(item.paid || 0))} pending`}
                                    </div>
                                  )) : (
                                    <div className="text-[10px] font-medium text-slate-500">
                                      {row.feeBreakdown?.exam?.name || 'Exam Fees'}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </td>

                          {/* Transport */}
                          <td className="py-4 px-5 font-bold text-emerald-600">
                            {(() => {
                              const transportItems = getSectionItems(row, 'transport')
                                .filter(item => Number(item.amount || 0) > 0 || Number(item.paid || 0) > 0);
                              return (
                                <div className="space-y-1">
                                  <div>{formatINR(Number(row.feeBreakdown?.transport?.paid || 0))}</div>
                                  {transportItems.length > 0 ? transportItems.map((item, itemIndex) => (
                                    <div key={`${item.feeType || 'transport'}-${itemIndex}`} className="text-[10px] font-medium text-slate-500">
                                      {item.feeType || 'Transport'}: {formatINR(Number(item.paid || 0))} paid
                                      {Number(item.amount || 0) > Number(item.paid || 0) &&
                                        ` · ${formatINR(Number(item.amount || 0) - Number(item.paid || 0))} pending`}
                                    </div>
                                  )) : (
                                    <div className="text-[10px] font-medium text-slate-500">
                                      {row.feeBreakdown?.transport?.name || 'Transport Fees'}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </td>

                          {/* Miscellaneous */}
                          {(() => {
                            const miscBreakdown = row.feeBreakdown?.misc || {};
                            const miscTotal = Number(miscBreakdown.paid || 0);
                            const miscCleared = miscBreakdown.paid !== undefined && miscTotal === 0 && Number(miscBreakdown.total || 0) === 0;
                            const miscItems = miscCleared ? [] : normalizeMiscFeeItems(
                              (row.allMiscItems && row.allMiscItems.length > 0)
                                ? row.allMiscItems
                                : (miscBreakdown.items && miscBreakdown.items.length > 0 ? miscBreakdown.items : []),
                              miscFeeStructure
                            );
                            const tooltipLines = miscItems.length > 0
                              ? miscItems.map(it => `${it.feeType || it.name || 'Misc'}: ₹${Number(it.paid ?? it.amount ?? 0).toLocaleString('en-IN')}`).join('\n')
                              : (miscBreakdown.name && miscBreakdown.name !== 'Miscellaneous Fees'
                                ? `${miscBreakdown.name}: ₹${miscTotal.toLocaleString('en-IN')}`
                                : 'Miscellaneous Fees');
                            return (
                              <td className="py-4 px-5 font-bold text-teal-600" title={tooltipLines}>
                                {miscItems.length > 0 ? (
                                  <div className="space-y-0.5">
                                    {miscItems.map((it, i) => (
                                      <div key={i} className="text-[10px] font-semibold text-teal-700 leading-tight">
                                        <span className="text-slate-500 font-normal">{it.feeType || it.name || 'Misc'}:</span>{' '}
                                        {formatINR(Number(it.paid ?? it.amount ?? 0))}
                                      </div>
                                    ))}
                                    {miscItems.length > 1 && (
                                      <div className="text-[10px] font-bold text-teal-600 border-t border-teal-100 pt-0.5">
                                        Total: {formatINR(miscTotal)}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  formatINR(miscTotal)
                                )}
                              </td>
                            );
                          })()}

                          {/* Fee Type */}
                          <td className="py-4 px-5">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 select-none">
                              {row.feeType}
                            </span>
                          </td>

                          {/* Due Date */}
                          <td className="py-4 px-5 text-slate-500 font-medium">
                            {row.dueDate || '-'}
                          </td>

                          {/* Status Pill */}
                          <td className="py-4 px-5">
                            <button
                              type="button"
                              onClick={() => handleOpenPayModal(row)}
                              title="Record a payment"
                              className="cursor-pointer transition-transform active:scale-95"
                            >
                              {getFeeState(row).total > 0 && getFeeState(row).pending === 0 && getFeeState(row).paid > 0 ? (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-600 border border-emerald-200 hover:bg-emerald-100">
                                  ✓ Paid
                                </span>
                              ) : getFeeState(row).paid > 0 ? (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-bold bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100">
                                  ⚡ Partial
                                </span>
                              ) : row.status === 'Overdue' ? (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-bold bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100">
                                  Overdue
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-bold bg-amber-50 text-amber-600 border border-amber-200 hover:bg-amber-100">
                                  ⏳ Pending
                                </span>
                              )}
                            </button>
                          </td>

                          {/* Actions */}
                          <td className="py-4 px-5">
                            <div className="flex items-center justify-center gap-3 text-slate-400">
                              <button
                                onClick={() => setSelectedStudentForView(row)}
                                title="View Fee Details"
                                className="hover:text-slate-700 transition-colors p-1"
                              >
                                <Eye className="w-4 h-4" />
                              </button>

                              <button
                                onClick={() => handleEditFeeRecord(row)}
                                title="Edit Fee Record"
                                className="px-2.5 py-1 text-[11px] font-semibold border border-amber-200 text-amber-700 rounded-md hover:bg-amber-50 transition-all shadow-2xs"
                              >
                                Edit
                              </button>

                              <button
                                onClick={() => {
                                  handleOpenPayModal(row);
                                }}
                                className="px-2.5 py-1 text-[11px] font-semibold border border-slate-200 text-slate-700 rounded-md hover:bg-slate-100 transition-all shadow-2xs"
                              >
                                Pay
                              </button>

                              <button
                                onClick={() => handleDownloadReceipt(row)}
                                title="Download Official Bill (PDF/Print)"
                                className="hover:text-blue-600 text-slate-500 transition-colors p-1 cursor-pointer"
                              >
                                <Download className="w-4 h-4" />
                              </button>

                              <button
                                onClick={() => setSelectedReceiptStudent(row)}
                                title="View & Print Receipt"
                                className="hover:text-slate-700 transition-colors p-1 cursor-pointer"
                              >
                                <Printer className="w-4 h-4" />
                              </button>

                              <button
                                onClick={() => handleDeleteFeeRecord(row)}
                                title="Delete Fee Collection Record"
                                className="hover:text-rose-600 text-rose-500 hover:bg-rose-50 p-1 rounded-lg transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan="12" className="py-8 text-center text-slate-400 text-xs font-medium">
                        No fee records found matching your filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* SAVE ENTRY SUCCESS CONFIRMATION MODAL WITH PRINT & OK BUTTONS */}
      {savedSuccessData && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-white rounded-3xl p-8 sm:p-10 max-w-xl w-full border border-slate-200 shadow-2xl space-y-7 text-center transform transition-all">

            {/* Success Checkmark Circle Icon */}
            <div className="w-20 h-20 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200 shadow-sm">
              <CheckCircle2 className="w-11 h-11" />
            </div>

            {/* Requested Exact Title Text */}
            <div className="space-y-2">
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
                {savedSuccessData.message}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 font-medium">
                The fee payment entry has been successfully recorded.
              </p>
            </div>

            {/* Detailed Transaction Summary Card */}
            <div className="bg-slate-50 p-5 sm:p-6 rounded-2xl border border-slate-200/80 space-y-3 text-xs sm:text-sm text-left">
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Student:</span>
                <span className="font-bold text-slate-900">{savedSuccessData.studentName}</span>
              </div>
              {(savedSuccessData.regNo || savedSuccessData.rollNo) && (
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Reg No:</span>
                  <span className="font-bold text-slate-800">{savedSuccessData.regNo || savedSuccessData.rollNo}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Course:</span>
                <span className="font-bold text-slate-800">{savedSuccessData.course}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Fee Category:</span>
                <span className="font-bold text-blue-600">{savedSuccessData.feeType}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Amount Saved:</span>
                <span className="font-extrabold text-emerald-600 text-base">{savedSuccessData.amount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Date:</span>
                <span className="font-bold text-slate-800">{savedSuccessData.date}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Payment Mode:</span>
                <span className="font-semibold text-slate-700">{savedSuccessData.paymentMode}</span>
              </div>
              {savedSuccessData.referenceNo && (
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Reference No:</span>
                  <span className="font-mono font-medium text-slate-700">{savedSuccessData.referenceNo}</span>
                </div>
              )}
            </div>

            {/* 3 BUTTONS: DOWNLOAD BILL, PRINT AND OK */}
            <div className="flex items-center gap-3 pt-2">
              {/* Download Bill Button */}
              <button
                type="button"
                onClick={() => handleDownloadReceipt(savedSuccessData)}
                className="flex-1 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl text-xs sm:text-sm transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download Bill</span>
              </button>

              {/* Print Button */}
              <button
                type="button"
                onClick={() => handleDownloadReceipt(savedSuccessData)}
                className="flex-1 py-3 px-4 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold rounded-2xl text-xs sm:text-sm transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-slate-600" />
                <span>Print Bill</span>
              </button>

              {/* OK Button */}
              <button
                type="button"
                onClick={() => {
                  const isMisc = savedSuccessData?._feeKey === 'misc';
                  setSavedSuccessData(null);
                  setEntryFormData({
                    ...emptyEntryForm,
                    feeType: isMisc ? 'Miscellaneous Fees' : emptyEntryForm.feeType,
                    paymentDate: new Date().toISOString().split('T')[0]
                  });
                  if (isMisc) {
                    setActiveTab('Miscellaneous Fees');
                    setViewMode('form');
                  } else {
                    setViewMode('list');
                  }
                }}
                className="py-3 px-5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl text-xs sm:text-sm transition-all shadow-lg shadow-blue-500/25 cursor-pointer"
              >
                Done
              </button>
            </div>

          </div>
        </div>,
        document.body
      )}

      {/* MODAL 1: RECORD / PAY PAYMENT MODAL */}
      {showRecordModal && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md animate-fadeIn">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full border border-slate-200 shadow-2xl space-y-6">

            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 leading-tight">
                  {selectedStudentForPay ? `Record Payment – ${selectedStudentForPay.name}` : 'Record Fee Payment'}
                </h3>
                <p className="text-xs text-slate-500 mt-1">Submit student transaction details</p>
              </div>
              <button
                onClick={() => setShowRecordModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRecordPaymentSubmit} className="space-y-4 text-xs font-medium">

              {/* Select Student if none pre-selected */}
              {!selectedStudentForPay && (
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Select Student</label>
                  <select
                    value={payFormData.studentId}
                    onChange={(e) => {
                      const st = feeRecords.find(r => r.id === e.target.value);
                      setPayFormData(prev => ({
                        ...prev,
                        studentId: e.target.value,
                        amount: st && st.pendingFee > 0 ? st.pendingFee : ''
                      }));
                    }}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:border-blue-500"
                    required
                  >
                    <option value="">Select a student...</option>
                    {feeRecords.map((rec, idx) => (
                      <option key={rec.mongoId || rec._id || `${rec.id || 'rec'}-${idx}`} value={rec.id}>
                        {rec.name} ({rec.id}) - Pending: {rec.pendingFeeDisplay}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Fee Type Dropdown */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">Fee Category / Type</label>
                <select
                  value={payFormData.feeType}
                  onChange={(e) => setPayFormData({ ...payFormData, feeType: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-bold focus:bg-white focus:border-blue-500"
                >
                  <option value="Tuition Fees">Tuition Fees</option>
                  <option value="Exam Fees">Exam Fees</option>
                  <option value="Transport Fees">Transport Fees</option>
                  <option value="Miscellaneous Fees">Miscellaneous Fees</option>
                </select>
              </div>

              {/* Amount */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">Payment Amount (₹)</label>
                <input
                  type="number"
                  onWheel={(event) => event.currentTarget.blur()}
                  placeholder="Enter amount (e.g. 50000)"
                  value={payFormData.amount}
                  onChange={(e) => setPayFormData({ ...payFormData, amount: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:border-blue-500 text-sm font-semibold"
                  required
                />
              </div>

              {/* Payment Mode & Ref No */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Payment Mode</label>
                  <select
                    value={payFormData.paymentMethod}
                    onChange={(e) => setPayFormData({ ...payFormData, paymentMethod: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:border-blue-500"
                  >
                    <option value="UPI / Online">UPI / Online</option>
                    <option value="Bank Transfer">Bank Transfer / NEFT</option>
                    <option value="Cash">Cash</option>
                    <option value="Cheque">Cheque</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Transaction Ref No. <span className="text-slate-400 font-normal">(optional)</span></label>
                  <input
                    type="text"
                    placeholder="Enter transaction / UPI ref number"
                    value={payFormData.referenceNo}
                    onChange={(e) => setPayFormData({ ...payFormData, referenceNo: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Receipt No. <span className="text-slate-400 font-normal">(optional — leave blank to skip)</span></label>
                <input
                  type="text"
                  placeholder="e.g. REC-2026-001 (leave blank if not issued)"
                  value={payFormData.receiptNo}
                  onChange={(e) => setPayFormData({ ...payFormData, receiptNo: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:border-blue-500"
                />
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowRecordModal(false)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-md shadow-blue-500/20"
                >
                  Confirm Payment
                </button>
              </div>

            </form>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL 2: VIEW STUDENT FEE DETAILS */}
      {selectedStudentForView && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md animate-fadeIn">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-3xl max-h-[90vh] overflow-y-auto w-full border border-slate-200 shadow-2xl space-y-6">

            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-600 font-bold flex items-center justify-center">
                  {selectedStudentForView.avatar}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 leading-tight">{selectedStudentForView.name}</h3>
                  <p className="text-xs text-slate-500">{selectedStudentForView.id} • {selectedStudentForView.course}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedStudentForView(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(() => {
              const deptFeeInfo = getDepartmentFixedFee(selectedStudentForView.department || selectedStudentForView.course);
              const fixedAnnualFee = deptFeeInfo.totalAnnualFee;
              const summary = computeStudentFeeSummary(selectedStudentForView, fixedAnnualFee);
              const breakdownEntries = getFeeBreakdownEntries(selectedStudentForView, summary.breakdown);
              const effectivePaidFee = summary.paid;
              const toPaymentTime = (val) => {
                const t = new Date(val || '').getTime();
                return Number.isFinite(t) ? t : 0;
              };
              const paymentHistory = (Array.isArray(selectedStudentForView.paymentHistory)
                ? selectedStudentForView.paymentHistory
                : []
              ).filter(Boolean).map((payment, idx) => ({ payment, idx })).sort((a, b) => {
                const paidAtDiff = toPaymentTime(b.payment.paidAt) - toPaymentTime(a.payment.paidAt);
                if (paidAtDiff !== 0) return paidAtDiff;
                const firstTime = toPaymentTime(a.payment.date);
                const secondTime = toPaymentTime(b.payment.date);
                if (secondTime !== firstTime) return secondTime - firstTime;
                const dateCmp = String(b.payment.date || '').localeCompare(String(a.payment.date || ''), undefined, { numeric: true });
                return dateCmp !== 0 ? dateCmp : (b.idx - a.idx);
              }).map(entry => entry.payment);
              const getPaymentSectionKey = payment => {
                const feeType = String(payment.feeKey || payment.feeType || '').toLowerCase();
                if (feeType.includes('exam')) return 'exam';
                if (feeType.includes('transport')) return 'transport';
                if (feeType.includes('misc')) return 'misc';
                if (
                  feeType.includes('tuition') ||
                  feeType.includes('semester') ||
                  feeType.includes('registration') ||
                  feeType.includes('course fee') ||
                  feeType.includes('annual') ||
                  feeType.includes('admission')
                ) return 'tuition';
                return '';
              };
              // Older edits/clears left payment-history rows behind even though
              // the section's paid amount no longer includes them. Show only the
              // most recent payments that add up to what is actually recorded as
              // paid, so a ₹15,000 balance never lists ₹57,000 of old receipts.
              const reconcileSectionPayments = (payments, paidAmount) => {
                const target = Math.max(0, Number(paidAmount) || 0);
                if (target <= 0) return { payments: [], unaccounted: 0 };
                const ordered = payments
                  .map((payment, index) => ({ payment, index }))
                  .sort((a, b) => {
                    const paidAtDiff = toPaymentTime(b.payment.paidAt) - toPaymentTime(a.payment.paidAt);
                    if (paidAtDiff !== 0) return paidAtDiff;
                    const aTime = toPaymentTime(a.payment.date);
                    const bTime = toPaymentTime(b.payment.date);
                    return (bTime - aTime) || (a.index - b.index);
                  })
                  .map(entry => entry.payment);
                let remaining = target;
                const visible = [];
                ordered.forEach(payment => {
                  if (remaining <= 0.01) return;
                  const amount = Number(payment.amount ?? payment.paidAmount ?? payment.paid ?? 0);
                  if (amount <= 0 || amount > remaining + 0.01) return;
                  visible.push(payment);
                  remaining = Math.max(0, remaining - amount);
                });
                return { payments: visible, unaccounted: remaining };
              };
              const sectionPaymentMap = new Map();
              breakdownEntries.forEach(section => {
                const sectionPayments = paymentHistory.filter(payment => getPaymentSectionKey(payment) === section.key);
                sectionPaymentMap.set(section.key, reconcileSectionPayments(sectionPayments, section.paid));
              });
              const reconciledPaymentSet = new Set();
              sectionPaymentMap.forEach(entry => entry.payments.forEach(payment => reconciledPaymentSet.add(payment)));
              const visiblePaymentHistory = paymentHistory.filter(payment => {
                const key = getPaymentSectionKey(payment);
                return !key || reconciledPaymentSet.has(payment);
              });
              return (
                <div className="space-y-3 text-xs">
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Latest payment category:</span>
                    <span className="font-extrabold text-blue-600">
                      {getLatestPaymentCategory(selectedStudentForView)}
                    </span>
                  </div>

                  <div className="space-y-3">
                    <div className="text-[10px] uppercase tracking-[0.14em] text-slate-500 font-bold">Fee details by section</div>
                    {breakdownEntries.map(section => {
                      const { payments: sectionPayments, unaccounted } =
                        sectionPaymentMap.get(section.key) || { payments: [], unaccounted: 0 };
                      return (
                      <div key={section.key} className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-3">
                        <div className="font-bold text-slate-800">{section.label}</div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          <div>
                            <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">Total</div>
                            <div className="mt-1 font-bold text-slate-900">₹{Number(section.total || 0).toLocaleString('en-IN')}</div>
                          </div>
                          <div>
                            <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">Paid</div>
                            <div className="mt-1 font-bold text-emerald-700">₹{Number(section.paid || 0).toLocaleString('en-IN')}</div>
                            <div className="mt-1 space-y-0.5 text-[9px] text-emerald-700">
                              {sectionPayments.map((payment, index) => (
                                <div key={`${payment.date || 'payment'}-${index}`}>
                                  ₹{Number(payment.amount ?? payment.paidAmount ?? payment.paid ?? 0).toLocaleString('en-IN')} on {payment.date || 'Date unavailable'}
                                </div>
                              ))}
                              {section.paid > 0 && unaccounted > 0.01 && (
                                <div>
                                  {sectionPayments.length === 0
                                    ? 'Payment date details unavailable'
                                    : `₹${Number(unaccounted).toLocaleString('en-IN')} recorded (details unavailable)`}
                                </div>
                              )}
                            </div>
                          </div>
                          <div>
                            <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">{section.key === 'tuition' ? 'Pending / Remaining Balance' : 'Pending'}</div>
                            <div className="mt-1 font-bold text-rose-600">₹{Number(section.pending || 0).toLocaleString('en-IN')}</div>
                          </div>
                          <div>
                            <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">Due Date</div>
                            <div className="mt-1 font-semibold text-slate-700">{section.dueDate || 'N/A'}</div>
                          </div>
                          <div>
                            <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">Last payment date</div>
                            <div className="mt-1 font-semibold text-slate-700">{section.date || 'N/A'}</div>
                          </div>
                        </div>
                        {section.items.length > 0 && (
                          <div className="border-t border-slate-200 pt-2 space-y-2">
                            <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">Fee items</div>
                            {section.items.map((item, index) => {
                              const itemTotal = Number(item.amount ?? item.total ?? item.paid ?? 0);
                              const itemPaid = Number(item.paid || 0);
                              return (
                                <div key={`${item.feeType || item.name || section.key}-${index}`} className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-[10px]">
                                  <span className="font-semibold text-slate-700">{item.feeType || item.name || section.label}</span>
                                  <span className="text-slate-600">Total: ₹{itemTotal.toLocaleString('en-IN')}</span>
                                  <span className="text-emerald-700">Paid: ₹{itemPaid.toLocaleString('en-IN')}</span>
                                  <span className="text-rose-600">Pending: ₹{Math.max(0, itemTotal - itemPaid).toLocaleString('en-IN')}</span>
                                  <span className="text-slate-500">Due: {item.dueDate || section.dueDate || 'N/A'}</span>
                                  <span className="text-slate-500">Paid on: {item.date || section.date || 'N/A'}</span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                    })}
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[10px] uppercase tracking-[0.14em] text-slate-500 font-bold">Payment History</div>
                      <span className="text-[10px] text-slate-500">{visiblePaymentHistory.length} payment{visiblePaymentHistory.length === 1 ? '' : 's'}</span>
                    </div>
                    {visiblePaymentHistory.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[560px] text-left text-[10px]">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500">
                              <th className="py-2 pr-3 font-bold">Date</th>
                              <th className="py-2 pr-3 font-bold">Fee Type</th>
                              <th className="py-2 pr-3 text-right font-bold">Amount Paid</th>
                              <th className="py-2 pr-3 font-bold">Payment Mode</th>
                              <th className="py-2 font-bold">Receipt / Reference</th>
                            </tr>
                          </thead>
                          <tbody>
                            {visiblePaymentHistory.map((payment, index) => (
                              <tr key={`${payment.date || 'payment'}-${payment.receiptNo || index}`} className="border-b border-slate-100 last:border-0">
                                <td className="py-2 pr-3 text-slate-700">{payment.date || 'N/A'}</td>
                                <td className="py-2 pr-3 text-slate-700">{payment.feeType || 'Fee Payment'}</td>
                                <td className="py-2 pr-3 text-right font-bold text-emerald-700">
                                  ₹{Number(payment.amount ?? payment.paidAmount ?? payment.paid ?? 0).toLocaleString('en-IN')}
                                </td>
                                <td className="py-2 pr-3 text-slate-600">{payment.paymentMode || '—'}</td>
                                <td className="py-2 text-slate-600">{payment.receiptNo || payment.referenceNo || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500">No payment history recorded yet.</p>
                    )}
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                    <div className="border-t border-slate-200 pt-2 mt-2 flex items-center justify-between gap-3 text-[11px]">
                      <span className="text-slate-700 font-bold">Total Paid</span>
                      <span className="text-emerald-600 font-extrabold">₹{effectivePaidFee.toLocaleString('en-IN')}</span>
                    </div>
                  </div>

                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Amount Paid:</span>
                    <span className="font-extrabold text-emerald-600">₹{effectivePaidFee.toLocaleString('en-IN')}</span>
                  </div>
                  {Number(selectedStudentForView.scholarshipAmount || 0) > 0 && (
                    <div className="flex justify-between py-2 border-b border-slate-100">
                      <span className="text-slate-500 font-medium">Scholarship Applied:</span>
                      <span className="font-bold text-indigo-700">
                        ₹{Number(selectedStudentForView.scholarshipAmount).toLocaleString('en-IN')}
                        {selectedStudentForView.hscMarks ? ` (HSC: ${selectedStudentForView.hscMarks})` : ''}
                      </span>
                    </div>
                  )}
                  {selectedStudentForView.receiptNo && (
                    <div className="flex justify-between py-2 border-b border-slate-100">
                      <span className="text-slate-500 font-medium">Bill / Receipt No:</span>
                      <span className="font-mono font-bold text-slate-800">{selectedStudentForView.receiptNo}</span>
                    </div>
                  )}
                  {selectedStudentForView.feeDetails && (
                    <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-2.5 space-y-1.5 text-[11px]">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700">Installment Details</div>
                      {[
                        { label: 'Registration', d: selectedStudentForView.feeDetails.registration },
                        { label: selectedStudentForView.feeDetails.semOdd?.label || 'Odd Sem', d: selectedStudentForView.feeDetails.semOdd },
                        { label: selectedStudentForView.feeDetails.semEven?.label || 'Even Sem', d: selectedStudentForView.feeDetails.semEven },
                        { label: selectedStudentForView.feeDetails.busOdd?.label || 'Bus 1', d: selectedStudentForView.feeDetails.busOdd },
                        { label: selectedStudentForView.feeDetails.busEven?.label || 'Bus 2', d: selectedStudentForView.feeDetails.busEven }
                      ].filter(x => x.d && (Number(x.d.toBePaid) > 0 || Number(x.d.paid) > 0)).map((item, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2">
                          <span className="text-slate-600 font-medium">
                            {item.label}{item.d.billNo ? ` (#${item.d.billNo})` : ''}
                          </span>
                          <span className="font-bold text-slate-800">
                            ₹{Number(item.d.paid || 0).toLocaleString('en-IN')} / ₹{Number(item.d.toBePaid || 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {selectedStudentForView.driverName && (
                    <div className="flex justify-between py-2 border-b border-slate-100">
                      <span className="text-slate-500 font-medium">Driver Name:</span>
                      <span className="font-bold text-slate-800">{selectedStudentForView.driverName}</span>
                    </div>
                  )}
                  {selectedStudentForView.dailyPetrol && (
                    <div className="flex justify-between py-2 border-b border-slate-100">
                      <span className="text-slate-500 font-medium">Daily Petrol:</span>
                      <span className="font-bold text-emerald-700">{selectedStudentForView.dailyPetrol}</span>
                    </div>
                  )}
                  {selectedStudentForView.mileage && (
                    <div className="flex justify-between py-2 border-b border-slate-100">
                      <span className="text-slate-500 font-medium">Mileage:</span>
                      <span className="font-bold text-blue-700">{selectedStudentForView.mileage}</span>
                    </div>
                  )}
                  <div className="flex justify-between py-2">
                    <span className="text-slate-500 font-medium">Status:</span>
                    <span className="font-bold text-slate-800">{selectedStudentForView.status}</span>
                  </div>
                </div>
              );
            })()}

            <div className="pt-2">
              <button
                onClick={() => setSelectedStudentForView(null)}
                className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl text-xs transition-all"
              >
                Close Details
              </button>
            </div>

          </div>
        </div>,
        document.body
      )}

      {/* MODAL 3: PRINT RECEIPT PREVIEW */}
      {selectedReceiptStudent && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md animate-fadeIn">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full border border-slate-200 shadow-2xl space-y-6 max-h-[calc(100dvh-2rem)] flex flex-col">

            <div className="flex items-center justify-between border-b border-slate-100 pb-4 shrink-0">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-blue-600" />
                <h3 className="text-lg font-bold text-slate-900">Fee Payment Receipt</h3>
              </div>
              <button
                onClick={() => setSelectedReceiptStudent(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Printable Receipt Card */}
            <div className="p-5 border border-slate-200 bg-slate-50 rounded-2xl space-y-4 text-xs overflow-y-auto min-h-0 flex-1">
              <div className="text-center border-b border-slate-200 pb-3">
                <h2 className="font-extrabold text-sm text-slate-900 uppercase">VIVEKANANDA COLLEGE OF ARTS AND SCIENCE</h2>
                <p className="text-[11px] text-slate-600 font-bold">Vellalankulam</p>
                <p className="text-[10px] text-slate-500 mt-0.5">Official Fee Receipt</p>
                <p className="text-[10px] text-slate-400 mt-1">Receipt #: REC-2024-00{(selectedReceiptStudent.regNo || selectedReceiptStudent.studentId || selectedReceiptStudent.id || '').slice(-3)}</p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-slate-700">
                <div><span className="font-bold">Student Name:</span> {selectedReceiptStudent.name}</div>
                <div><span className="font-bold">Reg No:</span> {selectedReceiptStudent.regNo || selectedReceiptStudent.studentId || selectedReceiptStudent.admNo || selectedReceiptStudent.rollNo || selectedReceiptStudent.id}</div>
                <div><span className="font-bold">Course:</span> {selectedReceiptStudent.course}</div>
                <div>
                  <span className="font-bold">Latest Payment Category:</span>{' '}
                  {getLatestPaymentCategory(selectedReceiptStudent)}
                </div>
                {selectedReceiptStudent.driverName && (
                  <div><span className="font-bold">Driver:</span> {selectedReceiptStudent.driverName}</div>
                )}
                {selectedReceiptStudent.dailyPetrol && (
                  <div><span className="font-bold">Daily Petrol:</span> {selectedReceiptStudent.dailyPetrol}</div>
                )}
                {selectedReceiptStudent.mileage && (
                  <div><span className="font-bold">Mileage:</span> {selectedReceiptStudent.mileage}</div>
                )}
                <div><span className="font-bold">Date:</span> {new Date().toLocaleDateString()}</div>
              </div>

              <div className="border-t border-b border-slate-200 py-3 space-y-1">
                {(() => {
                  const rMisc = selectedReceiptStudent.feeBreakdown?.misc || {};
                  const rMiscPaid = Number(rMisc.paid || 0);
                  const rMiscCleared = rMisc.paid !== undefined && rMiscPaid === 0 && Number(rMisc.total || 0) === 0;
                  const rMiscName = rMisc.name || selectedReceiptStudent.miscFeeName || 'Miscellaneous Fees';
                  const rMiscItems = rMiscCleared ? [] : normalizeMiscFeeItems(
                    (selectedReceiptStudent.allMiscItems && selectedReceiptStudent.allMiscItems.length > 0)
                      ? selectedReceiptStudent.allMiscItems
                      : (rMisc.items && rMisc.items.length > 0 ? rMisc.items : []),
                    miscFeeStructure
                  );

                  const sectionRows = [];
                  const pushSectionPreview = (sectionKey, label) => {
                    const sectionAmounts = getSectionFeeAmounts(selectedReceiptStudent, sectionKey);
                    const items = getSectionItems(selectedReceiptStudent, sectionKey)
                      .filter(item => Number(item.amount) > 0 || Number(item.paid) > 0);
                    const dueDate = selectedReceiptStudent.feeBreakdown?.[sectionKey]?.dueDate ||
                      (sectionKey === 'tuition' ? selectedReceiptStudent.dueDate : '') || '—';
                    sectionRows.push(...buildItemizedReceiptRows(
                      label,
                      { ...sectionAmounts, dueDate },
                      items
                    ).map(row => [row.label, row.total, row.paid, row.pending, row.dueDate]));
                  };
                  const sectionCategoryLabel = (key, fallback) => {
                    const stored = String(selectedReceiptStudent.feeBreakdown?.[key]?.name || '').trim();
                    return stored && !/^(tuition|exam(ination)?|transport|miscellaneous)?\s*fees?$/i.test(stored)
                      ? stored
                      : fallback;
                  };
                  pushSectionPreview('tuition', sectionCategoryLabel('tuition', 'Tuition Fees'));
                  pushSectionPreview('exam', sectionCategoryLabel('exam', 'Exam Fees'));
                  pushSectionPreview('transport', sectionCategoryLabel('transport', 'Transport Fees'));

                  if (rMiscItems && rMiscItems.length > 0) {
                    sectionRows.push(...buildItemizedReceiptRows(
                      rMiscName,
                      {
                        total: Number(rMisc.total || 0),
                        paid: rMiscPaid,
                        pending: Math.max(0, Number(rMisc.total || 0) - rMiscPaid),
                        dueDate: '—'
                      },
                      rMiscItems
                    ).map(row => [row.label, row.total, row.paid, row.pending, row.dueDate]));
                  } else if (rMiscName.toLowerCase().includes('id card') || rMiscName.toLowerCase().includes('badge')) {
                    const idPaid = Math.min(300, rMiscPaid);
                    sectionRows.push(['ID Card / Badge Fees', 300, idPaid, Math.max(0, 300 - idPaid), '—']);
                    if (rMiscPaid > idPaid) {
                      sectionRows.push(['Other Miscellaneous Fees', rMiscPaid - idPaid, rMiscPaid - idPaid, 0, '—']);
                    }
                  } else {
                    const miscTotal = Number(rMisc.total || 0);
                    sectionRows.push(...buildItemizedReceiptRows(
                      rMiscName,
                      {
                        total: miscTotal,
                        paid: rMiscPaid,
                        pending: Math.max(0, miscTotal - rMiscPaid),
                        dueDate: '—'
                      }
                    ).map(row => [row.label, row.total, row.paid, row.pending, row.dueDate]));
                  }

                  return sectionRows.map(([label, total, paid, pending, dueDate]) => (
                    <div key={label} className="grid grid-cols-2 gap-x-3 gap-y-0.5 border-b border-slate-100 py-1 text-slate-700 last:border-0">
                      <span className="font-medium">{label}</span>
                      <span className="text-right text-slate-500">Due date: {dueDate}</span>
                      <span className="text-[10px] text-slate-500">
                        Assessed ₹{Number(total || 0).toLocaleString('en-IN')} · Paid ₹{Number(paid || 0).toLocaleString('en-IN')} · Pending ₹{Number(pending || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ));
                })()}
                <div className="flex justify-between">
                  <span>Total Course Fee:</span>
                  <span className="font-bold">₹{selectedReceiptStudent.totalFee.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-emerald-600 font-bold">
                  <span>Amount Paid:</span>
                  <span>₹{selectedReceiptStudent.paidFee.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-rose-500 font-bold">
                  <span>Remaining Balance:</span>
                  <span>₹{selectedReceiptStudent.pendingFee.toLocaleString()}</span>
                </div>
              </div>

              <div className="text-center text-[10px] text-slate-400 italic">
                This is a computer-generated receipt and requires no physical signature.
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <button
                onClick={() => setSelectedReceiptStudent(null)}
                className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs cursor-pointer"
              >
                Close
              </button>
              <button
                onClick={() => handleDownloadReceipt(selectedReceiptStudent)}
                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-md flex items-center justify-center gap-1.5 cursor-pointer transition-all"
              >
                <Download className="w-4 h-4" />
                <span>Download Bill</span>
              </button>
              <button
                onClick={() => handleDownloadReceipt(selectedReceiptStudent)}
                className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-md flex items-center justify-center gap-1.5 cursor-pointer transition-all"
              >
                <Printer className="w-4 h-4" />
                <span>Print Bill</span>
              </button>
            </div>

          </div>
        </div>,
        document.body
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {recordToDelete && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md animate-fadeIn">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-sm w-full border border-slate-200 shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Delete Fee Record?</h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Are you sure you want to delete the fee collection record for{' '}
                <strong className="text-slate-800">{recordToDelete.name || recordToDelete.studentName}</strong> ({recordToDelete.regNo || recordToDelete.registerNumber || recordToDelete.rollNo || recordToDelete.id})? This will remove the record from collections.
              </p>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRecordToDelete(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteRecord}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs rounded-xl shadow-md cursor-pointer"
              >
                Delete Record
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* BULK FEE EXCEL / FOLDER IMPORT MODAL */}
      <ExcelFeeUploadModal
        isOpen={showExcelFeeUploadModal}
        onClose={() => setShowExcelFeeUploadModal(false)}
        onSuccess={(resData) => {
          try {
            localStorage.removeItem('vcas_real_fee_records');
            localStorage.removeItem('vcas_saved_fee_payments');
          } catch (_) {}
          window.dispatchEvent(new Event('vcas_students_updated'));
          showToast(
            `Imported fees: ${resData?.updatedCount || 0} updated, ${resData?.createdCount || 0} created!`
          );
        }}
      />

    </div>
  );
}
