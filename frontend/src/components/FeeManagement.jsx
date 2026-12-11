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
import { getStudentBatch, computeStudentFeeSummary } from '../utils/studentFeeUtils';
import { normalizeMiscFeeItems, sumMiscFeeItems, pickMiscItems } from '../utils/miscFeeUtils';

export default function FeeManagement({ defaultFeeType = 'All', user }) {
  // Mode state: 'list' or 'form'
  const [viewMode, setViewMode] = useState('list');
  const [activeTab, setActiveTab] = useState('Exam Fees');

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [courseFilter, setCourseFilter] = useState('All');
  const [feeTypeFilter, setFeeTypeFilter] = useState('All');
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
    rollNo: '',
    course: '',
    department: '',
    year: 'I',
    batch: '',
    academicYear: '2025 - 2026',
    feeType: 'Exam Fees',
    miscFeeName: 'Lab Fees',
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

  const fetchStudentsForFees = useCallback(async () => {
    if (studentFetchInFlight.current) return;
    studentFetchInFlight.current = true;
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

      if (Array.isArray(json.data)) {
        const mapped = json.data.map((st, idx) => {
          const sid = (st.rollNo || st.studentId || st.admNo || `STU${idx + 1}`).toUpperCase();

          const rawYear = st.year || st.academicYearNum || (st.semester ? Math.ceil(Number(st.semester) / 2) : 1);
          const rawBatch = (st.batch || getStudentBatch(st) || st.academicYear || '').trim();
          const rawDept = st.department || st.course || 'Computer Science';
          const rawSem = st.sem || st.semester || (rawYear === 1 ? '1st Sem' : rawYear === 2 ? '3rd Sem' : '5th Sem');

          const deptFeeInfo = getDepartmentFixedFee(rawDept || st.course);
          const fixedAnnualFee = deptFeeInfo.totalAnnualFee;

          const dbBreakdown = st.feeBreakdown || {};
          const directPaidDB = Number(st.paidFee) || 0;
          // MongoDB is the single source of truth for recorded payments.
          // Browser caches (vcas_real_fee_records / vcas_saved_fee_payments)
          // used to be merged here with Math.max, which kept resurrecting
          // stale "paid" amounts even after the database was corrected, so
          // unpaid students continued to show as Paid.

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
                  total: tTot,
                  paid: tPaid,
                  pending: Math.max(0, tTot - tPaid)
                },
                exam: {
                  total: eTot,
                  paid: ePaid,
                  pending: Math.max(0, eTot - ePaid)
                },
                transport: {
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
          const totalFee = summary.total;
          const paid = summary.paid;
          const finalPending = summary.pending;
          const status = summary.status;

          return {
            id: sid,
            mongoId: String(st._id || st.id || `student_${idx}`),
            rollNo: st.rollNo,
            regNo: st.regNo,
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
        });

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
    }
  }, []);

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
      rollNo: row.rollNo || row.id || '',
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
          total: tuitionSectionTotal,
          paid: effectiveTuitionPaid,
          pending: Math.max(0, tuitionSectionTotal - effectiveTuitionPaid)
        },
        exam: {
          total: examSectionTotal,
          paid: effectiveExamPaid,
          pending: Math.max(0, examSectionTotal - effectiveExamPaid)
        },
        transport: {
          total: transportSectionTotal,
          paid: effectiveTransportPaid,
          pending: Math.max(0, transportSectionTotal - effectiveTransportPaid)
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
      const nextRollNo = inlineEditState.rollNo || rec.rollNo || inlineEditState.id || rec.id;
      const nextId = inlineEditState.id || rec.id || nextRollNo;
      const nextName = inlineEditState.name || rec.name;
      const nextCourse = inlineEditState.course || rec.course || rec.department || 'UG Program';
      const nextDept = inlineEditState.department || rec.department || rec.course || 'UG Program';
      const nextFeeType = inlineEditState.feeType || rec.feeType || 'Tuition Fees';
      const nextDueDate = inlineEditState.dueDate !== undefined ? inlineEditState.dueDate : (rec.dueDate || '');

      savedLookupId = validMongoId || nextRollNo || nextId || nextName;
      savedPayloadForBackend = {
        name: nextName,
        rollNo: nextRollNo,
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
        rollNo: nextRollNo,
        id: nextId,
        mongoId: validMongoId,
        name: nextName,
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
        id: nextId,
        rollNo: nextRollNo,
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
        receiptNo: '',
        referenceNo: '',
        paymentRef: '',
        lastPaymentDate: '',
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
          allMiscItems: feeKey === 'all' || feeKey === 'misc' ? [] : (sourceRecord.allMiscItems || [])
        }
    );

    // 3. Persist the cleared section to the database so a refresh cannot bring it back
    try {
      const rawLookup = sourceRecord.mongoId || recordToDelete.mongoId || recordToDelete.id || recordToDelete.rollNo;
      const studentLookupId = rawLookup && !String(rawLookup).startsWith('student_')
        ? rawLookup
        : (sourceRecord.rollNo || recordToDelete.rollNo || sourceRecord.id || recordToDelete.id);
      if (studentLookupId) {
        await fetch(`${API_BASE}/students/${encodeURIComponent(studentLookupId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            feeType: feeKey === 'all' || feeKey === 'misc' ? 'Tuition Fees' : (sourceRecord.feeType || 'Tuition Fees'),
            feeStatus: nextStatus,
            totalFee: nextTotal,
            paidFee: remainingPaid,
            pendingFee: nextPending,
            feeBreakdown: nextBreakdown,
            allMiscItems: feeKey === 'all' || feeKey === 'misc' ? [] : (sourceRecord.allMiscItems || []),
            ...(deleteAll ? { baseAmount: 0 } : {}),
            referenceNo: '',
            lastPaymentDate: ''
          })
        });
      }
    } catch (err) {
      console.warn('Notice resetting student fee in DB on record deletion:', err);
    }

    try {
      window.dispatchEvent(new Event('vcas_students_updated'));
    } catch (err) { }

    setRecordToDelete(null);
    setDeleteTargetSection('');
    showToast(`Fee collection record for ${targetName} deleted successfully.`);
  };

  // Form Submission -> Persists entry to feeRecords, localStorage & MongoDB backend, then Triggers Confirmation Modal
  const handleSaveEntrySubmit = async (e) => {
    e.preventDefault();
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
    const activeFeeType = activeTab && ['Tuition Fees', 'Exam Fees', 'Transport Fees', 'Miscellaneous Fees'].includes(activeTab)
      ? activeTab
      : (entryFormData.feeType || 'Tuition Fees');
    const feeTypeName = activeFeeType;
    setEntryFormData(prev => ({ ...prev, feeType: feeTypeName }));
    const rollNo = (entryFormData.rollNo || '').trim();
    const studentName = (entryFormData.studentName || '').trim();
    const department = entryFormData.department || entryFormData.course || 'UG Program';
    const course = entryFormData.course || department;
    const hasRealPayment = Number(paidAmount) > 0 || Boolean((entryFormData.receiptNo || '').trim()) || Boolean((entryFormData.referenceNo || '').trim());
    const finalReceiptNo = (entryFormData.receiptNo || '').trim();
    const txnRef = (entryFormData.referenceNo || '').trim();
    const payDate = entryFormData.paymentDate || entryFormData.dueDate || new Date().toISOString().split('T')[0];
    const feeKey = feeTypeName.toLowerCase().includes('exam') ? 'exam' : feeTypeName.toLowerCase().includes('transport') ? 'transport' : feeTypeName.toLowerCase().includes('misc') ? 'misc' : 'tuition';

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

        const nextBreakdown = {
          tuition: {
            total: feeKey === 'tuition'
              ? Math.max(Number(rec.feeBreakdown?.tuition?.total || 0), fixedAnnualFee, totalAmount, (Number(rec.feeBreakdown?.tuition?.paid || 0) + paidAmount))
              : Math.max(Number(rec.feeBreakdown?.tuition?.total || 0), fixedAnnualFee, Number(rec.feeBreakdown?.tuition?.paid || 0)),
            paid: feeKey === 'tuition' ? (Number(rec.feeBreakdown?.tuition?.paid || 0) + paidAmount) : Number(rec.feeBreakdown?.tuition?.paid || 0),
            pending: 0
          },
          exam: {
            total: feeKey === 'exam' ? Math.max(totalAmount, (Number(rec.feeBreakdown?.exam?.paid || 0) + paidAmount)) : Number(rec.feeBreakdown?.exam?.total || 0),
            paid: feeKey === 'exam' ? (Number(rec.feeBreakdown?.exam?.paid || 0) + paidAmount) : Number(rec.feeBreakdown?.exam?.paid || 0),
            pending: 0
          },
          transport: {
            total: feeKey === 'transport' ? Math.max(totalAmount, (Number(rec.feeBreakdown?.transport?.paid || 0) + paidAmount)) : Number(rec.feeBreakdown?.transport?.total || 0),
            paid: feeKey === 'transport' ? (Number(rec.feeBreakdown?.transport?.paid || 0) + paidAmount) : Number(rec.feeBreakdown?.transport?.paid || 0),
            pending: 0
          },
          misc: {
            total: feeKey === 'misc' ? (updatedMiscItems.length > 0 ? updatedMiscItems.reduce((s, it) => s + Number(it.amount || it.total || it.paid || 0), 0) : Math.max(totalAmount, (Number(rec.feeBreakdown?.misc?.paid || 0) + paidAmount))) : Number(rec.feeBreakdown?.misc?.total || 0),
            paid: feeKey === 'misc' ? (updatedMiscItems.length > 0 ? updatedMiscItems.reduce((s, it) => s + Number(it.paid || 0), 0) : (Number(rec.feeBreakdown?.misc?.paid || 0) + paidAmount)) : Number(rec.feeBreakdown?.misc?.paid || 0),
            pending: 0,
            name: feeKey === 'misc' ? (entryFormData.miscFeeName || 'Miscellaneous Fees') : (rec.feeBreakdown?.misc?.name || 'Miscellaneous Fees'),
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
          id: rollNo || rec.id,
          rollNo: rollNo || rec.rollNo || rec.id,
          course,
          department,
          year: entryFormData.year || rec.year || 'I',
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
          allMiscItems: updatedMiscItems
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
          : (editingFeeRecord?.rollNo || rollNo || editingFeeRecord?.id || studentName);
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
              lastPaymentDate: payDate,
              dueDate: editedStudentRecord.dueDate || '',
              paymentMode: entryFormData.paymentMode || 'Online / UPI',
              referenceNo: txnRef,
              receiptNo: finalReceiptNo,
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

      setFeeRecords(nextRecords);
      localStorage.setItem('vcas_real_fee_records', JSON.stringify(nextRecords));
      setEditingFeeRecord(null);
      setViewMode('list');
      setFeeTypeFilter('All');
      setActiveTab('Exam Fees');
      window.dispatchEvent(new Event('vcas_students_updated'));
      window.dispatchEvent(new Event('storage'));
      showToast(`${feeTypeName} updated successfully`);
      return;
    }

    // Find and update existing student record, or prepend new fee entry
    let matched = false;
    let targetMongoId = null;
    let matchedRecord = null;

    const nextRecords = feeRecords.map(rec => {
      const matchRoll = rollNo && (
        String(rec.rollNo || '').toLowerCase() === rollNo.toLowerCase() ||
        String(rec.id || '').toLowerCase() === rollNo.toLowerCase()
      );
      const matchName = studentName && String(rec.name || '').toLowerCase() === studentName.toLowerCase();

      if (matchRoll || matchName) {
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

        const nextBreakdown = {
          ...(rec.feeBreakdown || {
            tuition: { total: fixedAnnualFee, paid: 0, pending: fixedAnnualFee },
            exam: { total: 0, paid: 0, pending: 0 },
            transport: { total: 0, paid: 0, pending: 0 },
            misc: { total: 0, paid: 0, pending: 0, name: 'Miscellaneous Fees' }
          })
        };
        const currentType = nextBreakdown[feeKey] || { total: 0, paid: 0, pending: 0 };
        if (feeKey === 'misc' && updatedMiscItems.length > 0) {
          const miscItemTotal = updatedMiscItems.reduce((s, it) => s + Number(it.amount ?? it.total ?? it.paid ?? 0), 0);
          const miscItemPaid = updatedMiscItems.reduce((s, it) => s + Number(it.paid ?? 0), 0);
          const resolvedMiscTotal = Math.max(miscItemTotal, miscItemPaid);
          nextBreakdown.misc = {
            total: resolvedMiscTotal,
            paid: miscItemPaid,
            pending: Math.max(0, resolvedMiscTotal - miscItemPaid),
            name: entryFormData.miscFeeName || currentType.name || 'Miscellaneous Fees',
            items: updatedMiscItems
          };
        } else {
          const newTypePaid = Number(currentType.paid || 0) + Number(paidAmount || 0);
          const newTypeTotal = feeKey === 'tuition'
            ? Math.max(Number(currentType.total || 0), fixedAnnualFee, Number(totalAmount || 0), newTypePaid)
            : Math.max(Number(currentType.total || 0), Number(totalAmount || 0), newTypePaid);
          nextBreakdown[feeKey] = {
            total: newTypeTotal,
            paid: newTypePaid,
            pending: Math.max(0, newTypeTotal - newTypePaid),
            name: feeKey === 'misc' ? (entryFormData.miscFeeName || currentType.name || 'Miscellaneous Fees') : currentType.name,
            items: feeKey === 'misc' ? updatedMiscItems : (currentType.items || [])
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
          allMiscItems: updatedMiscItems
        };
        matchedRecord = updated;
        return updated;
      }
      return rec;
    });

    let finalRecords = nextRecords;
    if (matched) {
      const updatedItem = nextRecords.find(r =>
        (rollNo && (String(r.rollNo || '').toLowerCase() === rollNo.toLowerCase() || String(r.id || '').toLowerCase() === rollNo.toLowerCase())) ||
        (studentName && String(r.name || '').toLowerCase() === studentName.toLowerCase())
      );
      if (updatedItem) {
        finalRecords = [updatedItem, ...nextRecords.filter(r => r !== updatedItem)];
      }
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
      const newRec = {
        id: rollNo || `STU${Date.now().toString().slice(-4)}`,
        isCustomEntry: true,
        name: studentName || 'Student',
        rollNo: rollNo || 'STU001',
        course,
        department: department,
        year: entryFormData.year || 'I',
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
          tuition: { total: feeKey === 'tuition' ? totalAmount : 0, paid: feeKey === 'tuition' ? paidAmount : 0, pending: feeKey === 'tuition' ? pendingAmount : 0 },
          exam: { total: feeKey === 'exam' ? totalAmount : 0, paid: feeKey === 'exam' ? paidAmount : 0, pending: feeKey === 'exam' ? pendingAmount : 0 },
          transport: { total: feeKey === 'transport' ? totalAmount : 0, paid: feeKey === 'transport' ? paidAmount : 0, pending: feeKey === 'transport' ? pendingAmount : 0 },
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

    // Persist to backend MongoDB via PUT /api/students/:id
    try {
      const studentLookupId = matchedRecord && !matchedRecord.isCustomEntry
        ? ((targetMongoId && targetMongoId.match(/^[0-9a-fA-F]{24}$/))
          ? targetMongoId
          : (rollNo || matchedRecord.rollNo || matchedRecord.id || studentName))
        : null;
      if (studentLookupId) {
        const studentBreakdown = {
          tuition: { total: 0, paid: 0, pending: 0 },
          exam: { total: 0, paid: 0, pending: 0 },
          transport: { total: 0, paid: 0, pending: 0 },
          misc: { total: 0, paid: 0, pending: 0, name: entryFormData.miscFeeName || 'Miscellaneous Fees' }
        };

        const currentBreakdown = (matchedRecord && matchedRecord.feeBreakdown) || (finalRecords[0] && finalRecords[0].feeBreakdown) || studentBreakdown;
        studentBreakdown.tuition = { ...(studentBreakdown.tuition), ...(currentBreakdown.tuition || {}) };
        studentBreakdown.exam = { ...(studentBreakdown.exam), ...(currentBreakdown.exam || {}) };
        studentBreakdown.transport = { ...(studentBreakdown.transport), ...(currentBreakdown.transport || {}) };
        studentBreakdown.misc = { ...(studentBreakdown.misc), ...(currentBreakdown.misc || {}) };

        // currentBreakdown already contains this payment (the in-memory record
        // was updated above), so do not add paidAmount a second time here.
        const currentType = studentBreakdown[feeKey] || { total: 0, paid: 0, pending: 0 };
        const deptFeeInfo = getDepartmentFixedFee(department || course);
        const fixedAnnualFee = deptFeeInfo.totalAnnualFee;
        const resolvedStudentTypePaid = Number(currentType.paid || 0);
        const resolvedStudentTypeTotal = feeKey === 'tuition'
          ? Math.max(Number(currentType.total || 0), fixedAnnualFee, Number(totalAmount || 0), resolvedStudentTypePaid)
          : Math.max(Number(currentType.total || 0), Number(totalAmount || 0), resolvedStudentTypePaid);
        studentBreakdown[feeKey] = {
          ...currentType,
          total: resolvedStudentTypeTotal,
          paid: resolvedStudentTypePaid,
          pending: Math.max(0, resolvedStudentTypeTotal - resolvedStudentTypePaid),
          name: feeKey === 'misc' ? (entryFormData.miscFeeName || currentType.name || 'Miscellaneous Fees') : currentType.name,
          ...(feeKey === 'misc' && Array.isArray(currentType.items) ? { items: currentType.items } : {})
        };

        const persistedSummary = computeStudentFeeSummary(
          { ...(matchedRecord || finalRecords[0]), manualTotalEdit: false, feeBreakdown: studentBreakdown },
          fixedAnnualFee
        );
        const persistedFeeTotal = persistedSummary.total;
        const persistedPaidAmount = persistedSummary.paid;
        const persistedPendingAmount = persistedSummary.pending;

        const putRes = await fetch(`${API_BASE}/students/${encodeURIComponent(studentLookupId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            feeStatus: persistedSummary.status,
            totalFee: persistedFeeTotal,
            manualTotalEdit: false,
            paidFee: persistedPaidAmount,
            pendingFee: persistedPendingAmount,
            feeBreakdown: persistedSummary.breakdown,
            allMiscItems: (matchedRecord || finalRecords[0])?.allMiscItems || [],
            lastPaymentDate: payDate,
            dueDate: matchedRecord?.dueDate ?? (entryFormData.dueDate || ''),
            paymentMode: entryFormData.paymentMode || 'Online / UPI',
            referenceNo: txnRef,
            receiptNo: finalReceiptNo,
            feeType: feeTypeName,
            baseAmount: feeKey === 'tuition' ? baseAmount : (Number(matchedRecord?.baseAmount) || 0),
            uniformFee: feeKey === 'tuition' ? uniformFee : (Number(matchedRecord?.uniformFee) || 0),
            bookFee: feeKey === 'tuition' ? bookFee : (Number(matchedRecord?.bookFee) || 0),
            fine: feeKey === 'tuition' ? fineAmount : (Number(matchedRecord?.fine) || 0)
          })
        });
        const putResult = await putRes.json();
        if (!putRes.ok || !putResult.success) {
          throw new Error(putResult.message || 'Failed to save the fee collection.');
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
      rollNo,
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
      feeBreakdown: {
        tuition: { total: feeKey === 'tuition' ? totalAmount : 0, paid: feeKey === 'tuition' ? paidAmount : 0, pending: feeKey === 'tuition' ? pendingAmount : 0 },
        exam: { total: feeKey === 'exam' ? totalAmount : 0, paid: feeKey === 'exam' ? paidAmount : 0, pending: feeKey === 'exam' ? pendingAmount : 0 },
        transport: { total: feeKey === 'transport' ? totalAmount : 0, paid: feeKey === 'transport' ? paidAmount : 0, pending: feeKey === 'transport' ? pendingAmount : 0 },
        misc: { total: feeKey === 'misc' ? totalAmount : 0, paid: feeKey === 'misc' ? paidAmount : 0, pending: feeKey === 'misc' ? pendingAmount : 0, name: entryFormData.miscFeeName || 'Miscellaneous Fees' }
      }
    };

    const formattedAmount = `₹${paidAmount.toLocaleString('en-IN')}`;
    const displayCategoryName = feeTypeName === 'Miscellaneous Fees' && entryFormData.miscFeeName ? `Miscellaneous (${entryFormData.miscFeeName})` : feeTypeName;
    setSavedSuccessData({
      ...recordForReceipt,
      message: `${displayCategoryName} collection of ${formattedAmount} saved successfully!`,
      studentName: studentName || 'Student',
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
      paymentDate: new Date().toISOString().split('T')[0]
    });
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
    const targetStudentId = selectedStudentForPay ? selectedStudentForPay.id : payFormData.studentId;
    const amountNum = parseFloat(payFormData.amount) || 0;

    if (!targetStudentId || amountNum <= 0) {
      alert('Please select a valid student and enter payment amount.');
      return;
    }

    const existingStudent = feeRecords.find(rec => rec.id === targetStudentId) || null;
    const today = new Date().toISOString().split('T')[0];
    const finalReceiptNo = (payFormData.receiptNo || '').trim();
    const finalRefNo = (payFormData.referenceNo || '').trim();

    const paymentSaveRequests = [];
    const nextRecords = feeRecords.map(rec => {
      if (rec.id === targetStudentId) {
        const deptFeeInfo = getDepartmentFixedFee(rec.department || existingStudent?.department || rec.course);
        const fixedAnnualFee = deptFeeInfo.totalAnnualFee;
        const payType = payFormData.feeType || 'Tuition Fees';
        const feeKey = payType.toLowerCase().includes('exam') ? 'exam' : payType.toLowerCase().includes('transport') ? 'transport' : payType.toLowerCase().includes('misc') ? 'misc' : 'tuition';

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
          pending: Math.max(0, targetTypeTotal - newTypePaid)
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
          if (lookupId) {
            paymentSaveRequests.push((async () => {
              const response = await fetch(`${API_BASE}/students/${encodeURIComponent(lookupId)}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                feeStatus: newStatus,
                totalFee: newTotal,
                manualTotalEdit: false,
                paidFee: newPaid,
                pendingFee: newPending,
                feeBreakdown: resolvedBreakdown,
                allMiscItems: nextMiscItems || rec.allMiscItems || [],
                lastPaymentDate: today,
                paymentMode: payFormData.paymentMethod || rec.paymentMode || 'UPI / Online',
                referenceNo: finalRefNo,
                receiptNo: finalReceiptNo,
                department: rec.department || existingStudent?.department || ''
              })
              });
              const result = await response.json();
              if (!response.ok || !result.success) {
                throw new Error(result.message || 'Failed to save the fee payment.');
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

    setFeeRecords(nextRecords);
    try {
      localStorage.setItem('vcas_real_fee_records', JSON.stringify(nextRecords));
      window.dispatchEvent(new Event('vcas_students_updated'));
      window.dispatchEvent(new Event('storage'));
    } catch (e) { }

    const updatedRec = nextRecords.find(r => r.id === targetStudentId);
    showToast(`Payment of ₹${amountNum.toLocaleString()} successfully recorded!`);
    setShowRecordModal(false);
    setSelectedStudentForPay(null);
    if (updatedRec) {
      setSelectedReceiptStudent(updatedRec);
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
    const rollNo = studentRec.rollNo || studentRec.id || '—';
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
    const tuiPaid = summary.breakdown.tuition.paid;
    const examPaid = summary.breakdown.exam.paid;
    const transPaid = summary.breakdown.transport.paid;
    const miscPaid = summary.breakdown.misc.paid;
    const displayTotalFee = summary.total;
    const effectivePaidFee = summary.paid;
    const pendingFee = summary.pending;
    const payMode = studentRec.paymentMode || 'Online / UPI';
    const txnRef = String(studentRec.paymentRef || studentRec.referenceNo || studentRec.transactionRef || '').trim();
    const payDate = studentRec.date || studentRec.lastPaymentDate || new Date().toLocaleDateString('en-IN');
    const statusLabel = effectivePaidFee > 0 && pendingFee <= 0 ? 'Fully Paid' : effectivePaidFee > 0 ? 'Partial / Pending' : 'Pending';
    const miscLabel = breakdown.misc?.name || studentRec.miscFeeName || 'Miscellaneous Fees';

    const breakdownRows = [
      ['Tuition Fees', tuiPaid],
      ['Exam Fees', examPaid],
      ['Transport Fees', transPaid]
    ];

    const miscItems = normalizeMiscFeeItems(
      (studentRec.allMiscItems && studentRec.allMiscItems.length > 0)
        ? studentRec.allMiscItems
        : (breakdown.misc?.items && breakdown.misc.items.length > 0 ? breakdown.misc.items : []),
      miscFeeStructure
    );

    if (miscItems.length > 0) {
      miscItems.forEach(it => {
        breakdownRows.push([it.feeType || it.name || 'Miscellaneous Fees', Number(it.paid ?? it.amount ?? 0)]);
      });
    } else if (miscLabel.toLowerCase().includes('id card') || miscLabel.toLowerCase().includes('badge')) {
      const idCardPaid = Math.min(300, miscPaid);
      breakdownRows.push(['ID Card / Badge Fees', idCardPaid]);
      if (miscPaid > idCardPaid) {
        breakdownRows.push(['Other Miscellaneous Fees', miscPaid - idCardPaid]);
      }
    } else {
      breakdownRows.push([miscLabel, miscPaid]);
    }

    const metaItems = [
      ['Receipt No', receiptNo],
      ['Payment Date', payDate],
      ['Student Name', studentName],
      ['Roll / Reg No', rollNo],
      ['Department', dept],
      ['Academic Batch', batch],
      ['Payment Mode', payMode],
      ['Transaction Ref', txnRef]
    ].filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '');

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Fee_Bill_Receipt_${receiptNo}_${rollNo}</title>
          <style>
            @page { size: A6 portrait; margin: 6mm; }
            * { box-sizing: border-box; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 6px; background: #fff; }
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
            .due-row td { font-weight: 800; color: #b91c1c; background: #fef2f2; }
            .footer-sign { display: flex; justify-content: space-between; margin-top: auto; padding-top: 6px; }
            .sign-box { text-align: center; min-width: 85px; }
            .sign-line { border-top: 1px dashed #0f172a; margin-top: 16px; padding-top: 3px; font-size: 7.5px; font-weight: 700; color: #475569; }
            .note { font-size: 7px; color: #94a3b8; text-align: center; margin-top: 8px; font-style: italic; }
            @media print {
              body { padding: 0; }
              .receipt-box { max-width: 100%; border: 1.5px solid #000; }
            }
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
                  <th style="text-align: right; width: 28%;">Amount (₹)</th>
                </tr>
              </thead>
              <tbody>
                ${breakdownRows.map(([label, value], index) => `
                  <tr>
                    <td style="text-align: center;">${index + 1}</td>
                    <td><strong>${label}</strong></td>
                    <td style="text-align: right;">₹${Number(value || 0).toLocaleString('en-IN')}</td>
                  </tr>
                `).join('')}
                <tr class="total-row">
                  <td colspan="2" style="text-align: right;">Total Fee Assessed:</td>
                  <td style="text-align: right;">₹${displayTotalFee.toLocaleString('en-IN')}</td>
                </tr>
                <tr class="paid-row">
                  <td colspan="2" style="text-align: right;">Total Amount Received / Paid:</td>
                  <td style="text-align: right;">₹${effectivePaidFee.toLocaleString('en-IN')}</td>
                </tr>
                <tr class="due-row">
                  <td colspan="2" style="text-align: right;">Balance Outstanding Dues:</td>
                  <td style="text-align: right;">₹${pendingFee.toLocaleString('en-IN')}</td>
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

  const getFeeBreakdownEntries = (record) => {
    const breakdown = record?.feeBreakdown || {};
    const entries = [
      { key: 'tuition', label: 'Tuition Fees', total: Number(breakdown.tuition?.total || 0), paid: Number(breakdown.tuition?.paid || 0), pending: Number(breakdown.tuition?.pending || 0) },
      { key: 'exam', label: 'Exam Fees', total: Number(breakdown.exam?.total || 0), paid: Number(breakdown.exam?.paid || 0), pending: Number(breakdown.exam?.pending || 0) },
      { key: 'transport', label: 'Transport Fees', total: Number(breakdown.transport?.total || 0), paid: Number(breakdown.transport?.paid || 0), pending: Number(breakdown.transport?.pending || 0) }
    ];

    const miscData = breakdown.misc || {};
    const miscPaid = Number(miscData.paid || 0);
    const miscTotal = Number(miscData.total || 0);
    const miscLabel = miscData.name || record?.miscFeeName || 'Miscellaneous Fees';
    const miscItems = normalizeMiscFeeItems(
      (record?.allMiscItems && record.allMiscItems.length > 0)
        ? record.allMiscItems
        : (miscData.items && miscData.items.length > 0 ? miscData.items : []),
      miscFeeStructure
    );

    if (miscItems.length > 0) {
      miscItems.forEach((it, idx) => {
        const iPaid = Number(it.paid ?? it.amount ?? 0);
        const iTotal = Number(it.amount ?? it.total ?? iPaid);
        entries.push({
          key: `misc_${idx}`,
          label: it.feeType || it.name || 'Miscellaneous Fees',
          total: iTotal,
          paid: iPaid,
          pending: Math.max(0, iTotal - iPaid)
        });
      });
    } else if (miscLabel.toLowerCase().includes('id card') || miscLabel.toLowerCase().includes('badge')) {
      const idPaid = Math.min(300, miscPaid);
      entries.push({
        key: 'misc_id',
        label: 'ID Card / Badge Fees',
        total: 300,
        paid: idPaid,
        pending: Math.max(0, 300 - idPaid)
      });
      if (miscPaid > idPaid) {
        const remPaid = miscPaid - idPaid;
        const remTot = Math.max(remPaid, miscTotal - 300);
        entries.push({
          key: 'misc_other',
          label: 'Other Miscellaneous Fees',
          total: remTot,
          paid: remPaid,
          pending: Math.max(0, remTot - remPaid)
        });
      }
    } else {
      entries.push({
        key: 'misc',
        label: miscLabel,
        total: miscTotal,
        paid: miscPaid,
        pending: Math.max(0, miscTotal - miscPaid)
      });
    }

    return entries;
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

    return matchesSearch && matchesStatus && matchesCourse && matchesFeeType && matchesYear && matchesSem && matchesBatch && matchesDate && matchesPayment;
  });

  const handleDownloadFeesCSV = () => {
    const headers = [
      'Payment Date', 'Student Name', 'Roll Number', 'Student ID', 'Department',
      'Fee Type', 'Total Fee', 'Paid Fee', 'Pending Fee', 'Status',
      'Payment Mode', 'Receipt Number', 'Reference Number'
    ];
    const escapeCsvValue = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const rows = filteredRecords.map(record => [
      record.lastPaymentDate || record.paymentDate || record.date || '',
      record.name || record.studentName || '',
      record.rollNo || '',
      record.studentId || record.id || '',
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
            />
          ) : activeTab === 'Tuition Fees' ? (
            <TuitionFeesManagement
              entryFormData={entryFormData}
              setEntryFormData={setEntryFormData}
              handleSaveEntrySubmit={handleSaveEntrySubmit}
              studentOptions={feeRecords}
              recordsList={feeRecords.filter(r =>
                Number(r.baseAmount) > 0 ||
                Number(r.paidFee) > 0 ||
                Number(r.feeBreakdown?.tuition?.paid) > 0 ||
                r.status === 'Paid' ||
                r.status === 'Partial' ||
                (r.receiptNo && String(r.receiptNo).trim() !== '') ||
                (r.referenceNo && String(r.referenceNo).trim() !== '') ||
                (r.paymentRef && String(r.paymentRef).trim() !== '') ||
                (r.lastPaymentDate && String(r.lastPaymentDate).trim() !== '')
              )}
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
            />
          )}
        </div>
      ) : (
        /* RENDER MAIN LIST VIEW (TABLE & CARDS) */
        <div className="space-y-6">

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
                <span className="text-xs text-slate-500 font-medium">Fee Type:</span>
                <select
                  value={feeTypeFilter}
                  onChange={(e) => setFeeTypeFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 py-1.5 px-3 focus:outline-none focus:border-blue-500 shadow-2xs cursor-pointer"
                >
                  <option value="All">All Fee Types</option>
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

              {(searchTerm || feeTypeFilter !== 'All' || statusFilter !== 'All' || courseFilter !== 'All' || yearFilter !== 'All' || semFilter !== 'All' || batchFilter !== 'All' || fromDateFilter || toDateFilter || paymentFilter !== 'All') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setFeeTypeFilter('All');
                    setStatusFilter('All');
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
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/50 text-[11px] font-bold text-slate-500 tracking-wider uppercase">
                    <th className="py-3.5 px-5">STUDENT</th>
                    <th className="py-3.5 px-5">COURSE</th>
                    <th className="py-3.5 px-5">TUITION</th>
                    <th className="py-3.5 px-5">EXAM</th>
                    <th className="py-3.5 px-5">TRANSPORT</th>
                    <th className="py-3.5 px-5">MISCELLANEOUS</th>
                    <th className="py-3.5 px-5">FEE TYPE</th>
                    <th className="py-3.5 px-5">TOTAL FEE</th>
                    <th className="py-3.5 px-5">PAID</th>
                    <th className="py-3.5 px-5">PENDING</th>
                    <th className="py-3.5 px-5">DUE DATE</th>
                    <th className="py-3.5 px-5">STATUS</th>
                    <th className="py-3.5 px-5 text-center">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
                  {filteredRecords.length > 0 ? (
                    filteredRecords.map((row, idx) => {
                      const rowKey = row.mongoId || row._id || `${row.id || row.rollNo || row.name || 'row'}-${idx}`;
                      const isEditing = editingRowId === rowKey;

                      return isEditing ? (
                        <tr key={rowKey} className="bg-amber-50/60">
                          <td colSpan="13" className="p-4">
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
                                  <label className="text-[10px] font-bold text-slate-500 uppercase">Roll No</label>
                                  <input
                                    value={inlineEditState.rollNo || ''}
                                    onChange={(e) => handleInlineEditChange('rollNo', e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 bg-slate-50 focus:outline-none focus:border-blue-500"
                                    placeholder="Roll no"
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
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-full bg-slate-200/90 text-slate-600 font-bold flex items-center justify-center text-xs shrink-0 border border-slate-300/50">
                                {row.avatar}
                              </div>
                              <div>
                                <p className="font-bold text-slate-900 leading-tight">{row.name}</p>
                                <p className="text-[11px] text-slate-400 font-medium">{row.id}</p>
                              </div>
                            </div>
                          </td>

                          {/* Course */}
                          <td className="py-4 px-5 text-slate-800 font-medium">
                            {row.course}
                          </td>

                          {/* Tuition */}
                          <td className="py-4 px-5 font-bold text-amber-600">
                            {formatINR(Number(row.feeBreakdown?.tuition?.paid || 0))}
                          </td>

                          {/* Exam */}
                          <td className="py-4 px-5 font-bold text-violet-600">
                            {formatINR(Number(row.feeBreakdown?.exam?.paid || 0))}
                          </td>

                          {/* Transport */}
                          <td className="py-4 px-5 font-bold text-emerald-600">
                            {formatINR(Number(row.feeBreakdown?.transport?.paid || 0))}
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

                          {/* Total Fee */}
                          <td className="py-4 px-5 font-bold text-slate-900">
                            {formatINR(getFeeState(row).total)}
                          </td>

                          {/* Paid */}
                          <td className="py-4 px-5 font-bold text-emerald-600">
                            {formatINR(getFeeState(row).paid)}
                          </td>

                          {/* Pending */}
                          <td className="py-4 px-5 font-bold text-rose-500">
                            {formatINR(getFeeState(row).pending)}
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
              {savedSuccessData.rollNo && (
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Roll No:</span>
                  <span className="font-bold text-slate-800">{savedSuccessData.rollNo}</span>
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
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full border border-slate-200 shadow-2xl space-y-6">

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
              const breakdownEntries = getFeeBreakdownEntries(selectedStudentForView);
              const deptFeeInfo = getDepartmentFixedFee(selectedStudentForView.department || selectedStudentForView.course);
              const fixedAnnualFee = deptFeeInfo.totalAnnualFee;
              const summary = computeStudentFeeSummary(selectedStudentForView, fixedAnnualFee);
              const effectivePaidFee = summary.paid;
              const effectiveTotalFee = summary.total;
              const effectivePendingFee = summary.pending;

              return (
                <div className="space-y-3 text-xs">
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Fee Type:</span>
                    <span className="font-extrabold text-blue-600">{selectedStudentForView.feeType}</span>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                    <div className="text-[10px] uppercase tracking-[0.14em] text-slate-500 font-bold">Fee breakdown</div>
                    {breakdownEntries.filter(section => Number(section.paid || 0) > 0 || Number(section.total || 0) > 0).map((section) => {
                      const isMiscItem = String(section.key || '').startsWith('misc_') || section.key === 'misc';
                      return (
                        <div key={section.key} className={`flex items-center justify-between gap-3 text-[11px] ${isMiscItem ? 'pl-2 border-l-2 border-teal-200' : ''}`}>
                          <span className={`font-medium ${isMiscItem ? 'text-teal-700' : 'text-slate-600'}`}>
                            {isMiscItem && <span className="text-teal-400 mr-1">↳</span>}
                            {section.label}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-slate-900 font-bold">₹{Number(section.paid || 0).toLocaleString('en-IN')}</span>
                            {Number(section.pending || 0) > 0 && (
                              <span className="text-[9px] text-rose-500 font-semibold bg-rose-50 border border-rose-200 rounded px-1">
                                ₹{Number(section.pending).toLocaleString('en-IN')} due
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    <div className="border-t border-slate-200 pt-2 mt-2 flex items-center justify-between gap-3 text-[11px]">
                      <span className="text-slate-700 font-bold">Total Paid</span>
                      <span className="text-emerald-600 font-extrabold">₹{effectivePaidFee.toLocaleString('en-IN')}</span>
                    </div>
                  </div>

                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Total Course Fee:</span>
                    <span className="font-extrabold text-slate-900">₹{effectiveTotalFee.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Amount Paid:</span>
                    <span className="font-extrabold text-emerald-600">₹{effectivePaidFee.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Pending Balance:</span>
                    <span className="font-extrabold text-rose-500">₹{effectivePendingFee.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Due Date:</span>
                    <span className="font-bold text-slate-800">{selectedStudentForView.dueDate || 'N/A'}</span>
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
                  {selectedStudentForView.lastPaymentDate && (
                    <div className="flex justify-between py-2 border-b border-slate-100">
                      <span className="text-slate-500 font-medium">Last Payment Date:</span>
                      <span className="font-bold text-slate-800">{selectedStudentForView.lastPaymentDate}</span>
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
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full border border-slate-200 shadow-2xl space-y-6">

            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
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
            <div className="p-5 border border-slate-200 bg-slate-50 rounded-2xl space-y-4 text-xs">
              <div className="text-center border-b border-slate-200 pb-3">
                <h2 className="font-extrabold text-sm text-slate-900 uppercase">VIVEKANANDA COLLEGE OF ARTS AND SCIENCE</h2>
                <p className="text-[11px] text-slate-600 font-bold">Vellalankulam</p>
                <p className="text-[10px] text-slate-500 mt-0.5">Official Fee Receipt</p>
                <p className="text-[10px] text-slate-400 mt-1">Receipt #: REC-2024-00{selectedReceiptStudent.id.slice(-3)}</p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-slate-700">
                <div><span className="font-bold">Student Name:</span> {selectedReceiptStudent.name}</div>
                <div><span className="font-bold">Student ID:</span> {selectedReceiptStudent.id}</div>
                <div><span className="font-bold">Course:</span> {selectedReceiptStudent.course}</div>
                <div><span className="font-bold">Fee Category:</span> {selectedReceiptStudent.feeType}</div>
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

                  const sectionRows = [
                    ['Tuition Fees', Number(selectedReceiptStudent.feeBreakdown?.tuition?.paid || 0)],
                    ['Exam Fees', Number(selectedReceiptStudent.feeBreakdown?.exam?.paid || 0)],
                    ['Transport Fees', Number(selectedReceiptStudent.feeBreakdown?.transport?.paid || 0)],
                  ];

                  if (rMiscItems && rMiscItems.length > 0) {
                    rMiscItems.forEach(it => {
                      sectionRows.push([it.feeType || it.name || 'Miscellaneous Fees', Number(it.paid ?? it.amount ?? 0)]);
                    });
                  } else if (rMiscName.toLowerCase().includes('id card') || rMiscName.toLowerCase().includes('badge')) {
                    const idPaid = Math.min(300, rMiscPaid);
                    sectionRows.push(['ID Card / Badge Fees', idPaid]);
                    if (rMiscPaid > idPaid) {
                      sectionRows.push(['Other Miscellaneous Fees', rMiscPaid - idPaid]);
                    }
                  } else {
                    sectionRows.push([rMiscName, rMiscPaid]);
                  }

                  return sectionRows.map(([label, value]) => (
                    <div key={label} className="flex justify-between text-slate-700">
                      <span>{label}:</span>
                      <span className="font-bold">₹{Number(value || 0).toLocaleString('en-IN')}</span>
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

            <div className="flex items-center gap-2 sm:gap-3">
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
                <strong className="text-slate-800">{recordToDelete.name || recordToDelete.studentName}</strong> ({recordToDelete.rollNo || recordToDelete.id})? This will remove the record from collections.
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
