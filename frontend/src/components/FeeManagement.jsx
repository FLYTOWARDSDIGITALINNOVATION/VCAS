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
  Trash2
} from 'lucide-react';
import ExamFeesManagement from './ExamFeesManagement';
import TuitionFeesManagement from './TuitionFeesManagement';
import TransportFeesManagement from './TransportFeesManagement';
import MiscellaneousFeesManagement from './MiscellaneousFeesManagement';
import FeeStructureView, { getDepartmentFixedFee } from './FeeStructureView';
import { Building2 } from 'lucide-react';
import CollegeLogo, { getCollegeLogoHtml } from './CollegeLogo';
import { getStudentBatch } from '../utils/studentFeeUtils';
import { normalizeMiscFeeItems, sumMiscFeeItems } from '../utils/miscFeeUtils';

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
  const [dateFilter, setDateFilter] = useState('');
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
  const [isSavingInlineEdit, setIsSavingInlineEdit] = useState(false);
  const feeMutationAtRef = useRef(0);
  const feeDeleteInFlightRef = useRef(false);
  const feeWriteInFlightRef = useRef(false);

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

  const calculateStudentFeeTotal = (record = {}, fixedAnnualFee = 0) => {
    const sections = record.feeBreakdown || {};
    const tuitionTotal = Math.max(Number(fixedAnnualFee) || 0, Number(sections.tuition?.total) || 0);
    const tuitionAddOns = ['uniformFee', 'bookFee', 'fine']
      .reduce((sum, field) => sum + Math.max(0, Number(record[field]) || 0), 0);
    const extraFeesTotal = ['exam', 'transport', 'misc']
      .reduce((sum, key) => sum + Math.max(0, Number(sections[key]?.total) || 0), 0);
    const stored = Number(record.totalFee) || 0;
    const knownLegacyTotal = [25000, 35000, 34050, 34850].includes(stored);
    const assessedTotal = Math.max(tuitionTotal, (Number(fixedAnnualFee) || 0) + tuitionAddOns) + extraFeesTotal;
    return Math.max(knownLegacyTotal ? 0 : stored, assessedTotal);
  };

  // Real student fee records populated directly from database (/api/students)
  // Shared sanitize function used by both initial load and refresh
  const sanitizeRecords = (records) => {
    if (!Array.isArray(records)) return [];
    return records.map(rec => {
      const deptFeeInfo = getDepartmentFixedFee(rec.department || rec.course);
      const fixedAnnualFee = deptFeeInfo.totalAnnualFee;
      const breakdown = rec.feeBreakdown || {};
      const tuitionPaid = Number(breakdown.tuition?.paid || 0);
      const examPaid = Number(breakdown.exam?.paid || 0);
      const transportPaid = Number(breakdown.transport?.paid || 0);
      const miscPaid = Number(breakdown.misc?.paid || 0);
      const sectionPaid = tuitionPaid + examPaid + transportPaid + miscPaid;
      const paid = rec.manualPaidEdit
        ? (Number(rec.paidFee) || 0)
        : (sectionPaid > 0 ? sectionPaid : (Number(rec.paidFee) || 0));

      const total = calculateStudentFeeTotal({ ...rec, paidFee: paid }, fixedAnnualFee);
      const pending = Math.max(0, total - paid);
      const status = total > 0 && pending === 0 ? 'Paid' : (paid > 0 ? 'Partial' : 'Pending');
      return {
        ...rec,
        paidFee: paid,
        paidFeeDisplay: `₹${paid.toLocaleString('en-IN')}`,
        totalFee: total,
        totalFeeDisplay: `₹${total.toLocaleString('en-IN')}`,
        pendingFee: pending,
        pendingFeeDisplay: pending > 0 ? `₹${pending.toLocaleString('en-IN')}` : '₹0',
        status: status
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
  // Keep the student directory separate from fee collections. Removing a fee
  // record must never remove that student from the fee entry dropdown.
  const [studentDirectory, setStudentDirectory] = useState(() => feeRecords.map(record => ({ ...record })));

  // Fetch real students from database on mount and merge any locally saved fee records
  const [isRefreshingStudents, setIsRefreshingStudents] = useState(false);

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
        const nextMiscTotal = totals.total > 0 ? totals.total : nextMiscPaid;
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
    setIsRefreshingStudents(true);
    const requestStartedAt = Date.now();
    try {
      // Clean up any stale saved payments with inflated totals (fix for 34k bug)
      try {
        const sp = JSON.parse(localStorage.getItem('vcas_saved_fee_payments') || '{}');
        let spChanged = false;
        Object.keys(sp).forEach(k => {
          if ([25000, 34050, 34850, 35000].includes(Number(sp[k].total))) {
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
      const json = await res.json();
      // Ignore reads that began before a fee write; otherwise a slow stale GET
      // can replace the just-saved latest payment in the table.
      if (feeWriteInFlightRef.current || (requestStartedAt <= feeMutationAtRef.current && feeMutationAtRef.current > 0)) return;

      if (json.success && Array.isArray(json.data)) {
        const savedPayments = JSON.parse(localStorage.getItem('vcas_saved_fee_payments') || '{}');
        let cachedStudents = [];
        try {
          const cached = JSON.parse(localStorage.getItem('vcas_students_cache') || '[]');
          if (Array.isArray(cached)) cachedStudents = cached;
        } catch (e) { }
        const apiStudentKeys = new Set(json.data.flatMap(st =>
          [st._id, st.id, st.regNo, st.studentId, st.rollNo, st.admNo]
            .filter(Boolean)
            .map(value => String(value).trim().toLowerCase())
        ));
        const directoryStudents = [
          ...json.data,
          ...savedLocalRecords.filter(st => st.customFeeStudent),
          ...cachedStudents.filter(st => ![
            st._id, st.id, st.regNo, st.studentId, st.rollNo, st.admNo
          ].filter(Boolean).some(value => apiStudentKeys.has(String(value).trim().toLowerCase())))
        ];
        setStudentDirectory(directoryStudents.map((st, idx) => {
          const id = (st.rollNo || st.studentId || st.admNo || `STU${idx + 1}`).toUpperCase();
          const department = st.department || st.course || '';
          const year = st.year || st.academicYearNum || (st.semester ? Math.ceil(Number(st.semester) / 2) : 'I');
          return {
            ...st,
            id,
            mongoId: String(st._id || st.mongoId || ''),
            name: st.name || st.fullName || 'Student',
            rollNo: st.rollNo || st.regNo || st.studentId || st.admNo || id,
            course: department,
            department,
            year,
            batch: st.batch || getStudentBatch(st) || st.academicYear || '',
            academicYear: st.academicYear || ''
          };
        }));
        const mapped = json.data.filter(st => !st.feeRecordDeleted).map((st, idx) => {
          const sid = (st.rollNo || st.studentId || st.admNo || `STU${idx + 1}`).toUpperCase();
          const savedEntry = savedPayments[sid] ||
            savedPayments[String(st.rollNo || '').toUpperCase()] ||
            savedPayments[String(st.rollNo || '')] ||
            savedPayments[String(st._id || '')] ||
            savedPayments[String(st.name || '')] ||
            savedPayments[String(st.name || '').toLowerCase()] ||
            {};
          const cachedPaymentUpdatedAt = Number(savedEntry.lastPaymentUpdatedAt || 0);
          const databasePaymentUpdatedAt = Number(st.lastPaymentUpdatedAt || 0);
          const cachedPaymentIsNewer = cachedPaymentUpdatedAt > databasePaymentUpdatedAt;
          const savedBreakdown = savedEntry.feeBreakdown || {};

          const rawYear = st.year || st.academicYearNum || (st.semester ? Math.ceil(Number(st.semester) / 2) : 1);
          const rawBatch = (st.batch || getStudentBatch(st) || st.academicYear || '').trim();
          const rawDept = st.department || st.course || 'Computer Science';
          const rawSem = st.sem || st.semester || (rawYear === 1 ? '1st Sem' : rawYear === 2 ? '3rd Sem' : '5th Sem');

          const deptFeeInfo = getDepartmentFixedFee(rawDept || st.course);
          const fixedAnnualFee = deptFeeInfo.totalAnnualFee;

          const dbBreakdown = st.feeBreakdown || {};
          const directPaidDB = Number(st.paidFee) || 0;

          // Merge section payments cumulatively from both MongoDB and local saved payments
          const tPaid = Math.max(Number(dbBreakdown.tuition?.paid || 0), Number(savedBreakdown.tuition?.paid || 0));
          const ePaid = Math.max(Number(dbBreakdown.exam?.paid || 0), Number(savedBreakdown.exam?.paid || 0));
          const trPaid = Math.max(Number(dbBreakdown.transport?.paid || 0), Number(savedBreakdown.transport?.paid || 0));
          const mPaid = Math.max(Number(dbBreakdown.misc?.paid || 0), Number(savedBreakdown.misc?.paid || 0));

          const rawTTot = Math.max(Number(dbBreakdown.tuition?.total || 0), Number(savedBreakdown.tuition?.total || 0));
          const tTot = rawTTot === 25000 || rawTTot === 35000 || rawTTot <= 0 ? fixedAnnualFee : rawTTot;
          const eStoredTotal = Math.max(Number(dbBreakdown.exam?.total || 0), Number(savedBreakdown.exam?.total || 0));
          const trStoredTotal = Math.max(Number(dbBreakdown.transport?.total || 0), Number(savedBreakdown.transport?.total || 0));
          const mStoredTotal = Math.max(Number(dbBreakdown.misc?.total || 0), Number(savedBreakdown.misc?.total || 0));
          const eTot = eStoredTotal > 0 ? eStoredTotal : ePaid;
          const trTot = trStoredTotal > 0 ? trStoredTotal : trPaid;
          const mTot = mStoredTotal > 0 ? mStoredTotal : mPaid;

          const breakdown = {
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
              pending: Math.max(0, trTot - trPaid)
            },
            misc: {
              total: mTot,
              paid: mPaid,
              pending: Math.max(0, mTot - mPaid),
              name: dbBreakdown.misc?.name || savedBreakdown.misc?.name || 'Miscellaneous Fees',
              items: st.allMiscItems || dbBreakdown.misc?.items || savedBreakdown.misc?.items || []
            }
          };

          const sectionPaid = tPaid + ePaid + trPaid + mPaid;
          const totalPaid = st.manualPaidEdit
            ? directPaidDB
            : Math.max(sectionPaid, directPaidDB, Number(savedEntry.paid || 0));

          const totalFee = calculateStudentFeeTotal({
            ...st,
            paidFee: totalPaid,
            feeBreakdown: breakdown
          }, fixedAnnualFee);

          const paid = totalPaid;
          const finalPending = Math.max(0, totalFee - paid);
          const status = (totalFee > 0 && finalPending === 0 && paid > 0)
            ? 'Paid'
            : (paid > 0 ? 'Partial' : (st.feeStatus && st.feeStatus !== 'Paid' ? st.feeStatus : 'Pending'));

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
            baseAmount: Number(st.baseAmount) || 0,
            uniformFee: Number(st.uniformFee) || 0,
            bookFee: Number(st.bookFee) || 0,
            fine: Number(st.fine) || 0,
            totalFee: totalFee,
            manualTotalEdit: Boolean(st.manualTotalEdit),
            manualPaidEdit: Boolean(st.manualPaidEdit),
            totalFeeDisplay: `₹${Number(totalFee).toLocaleString('en-IN')}`,
            paidFee: paid,
            // Older backend instances may return the schema default (0) even
            // when the current transaction is in the synced local payment cache.
            lastPaymentAmount: cachedPaymentIsNewer
              ? Number(savedEntry.lastPaymentAmount || 0)
              : (st.lastPaymentAmount !== undefined
                ? Number(st.lastPaymentAmount)
                : (savedEntry.lastPaymentAmount !== undefined ? Number(savedEntry.lastPaymentAmount) : null)),
            lastPaymentUpdatedAt: Math.max(cachedPaymentUpdatedAt, databasePaymentUpdatedAt) || null,
            paidFeeDisplay: `₹${Number(paid).toLocaleString('en-IN')}`,
            pendingFee: finalPending,
            pendingFeeDisplay: finalPending > 0 ? `₹${Number(finalPending).toLocaleString('en-IN')}` : '₹0',
            dueDate: st.dueDate || st.lastPaymentDate || '2026-11-30',
            lastPaymentDate: st.lastPaymentDate || '',
            paymentMode: st.paymentMode || '',
            receiptNo: st.receiptNo || '',
            referenceNo: st.referenceNo || '',
            paymentRef: st.referenceNo || '',
            status: status,
            feeBreakdown: breakdown,
            allMiscItems: st.allMiscItems || breakdown.misc?.items || [],
            phone: st.phone || st.mobile || 'N/A',
            email: st.email || `${sid.toLowerCase()}@vcas.edu`
          };
        });

        // Merge local snapshots for known students even when the backend has
        // temporarily omitted a fee-deleted student from its fee response.
        // The student still exists in the directory; a newly saved fee must
        // bring that fee record back instead of vanishing on the next refresh.
        const dbKeyMap = new Map();
        const knownStudentKeys = new Set(directoryStudents.flatMap(st =>
          [st._id, st.mongoId, st.id, st.regNo, st.studentId, st.rollNo, st.admNo]
            .filter(Boolean)
            .map(value => String(value).trim().toLowerCase())
        ));
        mapped.forEach(rec => {
          if (rec.mongoId) dbKeyMap.set(String(rec.mongoId).toLowerCase(), rec);
          if (rec.id) dbKeyMap.set(String(rec.id).toLowerCase(), rec);
          if (rec.rollNo) dbKeyMap.set(String(rec.rollNo).toLowerCase(), rec);
          if (rec.studentId) dbKeyMap.set(String(rec.studentId).toLowerCase(), rec);
        });

        savedLocalRecords.forEach(savedRec => {
              const lookupKeys = [savedRec.mongoId, savedRec._id, savedRec.id, savedRec.rollNo, savedRec.studentId, savedRec.regNo, savedRec.admNo]
                .filter(Boolean)
                .map(value => String(value).trim().toLowerCase());
              const existing = lookupKeys.map(key => dbKeyMap.get(key)).find(Boolean);
              if (!existing) {
                // Custom fee-only students and registered students with a
                // locally saved fee are retained. Registered records are
                // restored only when their identity still exists in the
                // student directory, so deleted students do not become orphans.
                if (savedRec.customFeeStudent || lookupKeys.some(key => knownStudentKeys.has(key))) {
                  const localCustomRecord = sanitizeRecords([savedRec])[0];
                  if (localCustomRecord) {
                    mapped.push(localCustomRecord);
                    [localCustomRecord.mongoId, localCustomRecord.id, localCustomRecord.rollNo, localCustomRecord.studentId]
                      .filter(Boolean)
                      .forEach(key => dbKeyMap.set(String(key).toLowerCase(), localCustomRecord));
                  }
                }
                return;
              }

              const recBreakdown = savedRec.feeBreakdown || existing.feeBreakdown || {};
              // Never let an older local snapshot reduce a payment already stored
              // in MongoDB. Paid amounts must always stay cumulative.
              const dbBreakdown = existing.feeBreakdown || {};
          const tPaid = Math.max(Number(recBreakdown.tuition?.paid || 0), Number(dbBreakdown.tuition?.paid || 0));
              const ePaid = Math.max(Number(recBreakdown.exam?.paid || 0), Number(dbBreakdown.exam?.paid || 0));
              const trPaid = Math.max(Number(recBreakdown.transport?.paid || 0), Number(dbBreakdown.transport?.paid || 0));
              const mPaid = Math.max(Number(recBreakdown.misc?.paid || 0), Number(dbBreakdown.misc?.paid || 0));
              const secPaid = tPaid + ePaid + trPaid + mPaid;
              const manualPaidEdit = Boolean(savedRec.manualPaidEdit || existing.manualPaidEdit);
              const paid = manualPaidEdit
                ? (Number(savedRec.paidFee ?? existing.paidFee) || 0)
                : Math.max(secPaid, Number(savedRec.paidFee) || 0, Number(existing.paidFee) || 0);
              // Only backfill missing fields if DB record does not have them
              if (!existing.receiptNo && savedRec.receiptNo) existing.receiptNo = savedRec.receiptNo;
              if (!existing.referenceNo && !existing.paymentRef && (savedRec.referenceNo || savedRec.paymentRef)) {
                existing.referenceNo = savedRec.referenceNo || savedRec.paymentRef;
                existing.paymentRef = existing.referenceNo;
              }
              if (!existing.paymentMode && savedRec.paymentMode) existing.paymentMode = savedRec.paymentMode;
              if (!existing.lastPaymentDate && savedRec.lastPaymentDate) existing.lastPaymentDate = savedRec.lastPaymentDate;
              if ((!existing.allMiscItems || existing.allMiscItems.length === 0) && Array.isArray(savedRec.allMiscItems) && savedRec.allMiscItems.length > 0) {
                existing.allMiscItems = savedRec.allMiscItems;
              }

          const deptFeeInfo = getDepartmentFixedFee(existing.department || existing.course);
          const fixedAnnualFee = deptFeeInfo.totalAnnualFee;
          const tot = calculateStudentFeeTotal({
            ...existing,
            totalFee: savedRec.totalFee ?? existing.totalFee,
            paidFee: paid,
            uniformFee: savedRec.uniformFee ?? existing.uniformFee,
            bookFee: savedRec.bookFee ?? existing.bookFee,
            fine: savedRec.fine ?? existing.fine,
            feeBreakdown: recBreakdown
          }, fixedAnnualFee);
          const pend = Math.max(0, tot - paid);

          existing.paidFee = paid;
          existing.manualPaidEdit = manualPaidEdit;
          existing.paidFeeDisplay = `₹${paid.toLocaleString('en-IN')}`;
          existing.totalFee = tot;
          existing.manualTotalEdit = Boolean(savedRec.manualTotalEdit || existing.manualTotalEdit);
          existing.totalFeeDisplay = `₹${tot.toLocaleString('en-IN')}`;
          existing.pendingFee = pend;
          existing.pendingFeeDisplay = pend > 0 ? `₹${pend.toLocaleString('en-IN')}` : '₹0';
          existing.status = (tot > 0 && pend === 0 && paid > 0) ? 'Paid' : (paid > 0 ? 'Partial' : 'Pending');
          existing.feeBreakdown = {
            tuition: { total: Number(recBreakdown.tuition?.total || fixedAnnualFee), paid: tPaid, pending: Math.max(0, Number(recBreakdown.tuition?.total || fixedAnnualFee) - tPaid) },
            exam: { total: Number(recBreakdown.exam?.total || 0), paid: ePaid, pending: Math.max(0, Number(recBreakdown.exam?.total || 0) - ePaid) },
            transport: { total: Number(recBreakdown.transport?.total || 0), paid: trPaid, pending: Math.max(0, Number(recBreakdown.transport?.total || 0) - trPaid) },
            misc: { total: Number(recBreakdown.misc?.total || 0), paid: mPaid, pending: Math.max(0, Number(recBreakdown.misc?.total || 0) - mPaid), name: recBreakdown.misc?.name || 'Miscellaneous Fees', items: savedRec.allMiscItems || recBreakdown.misc?.items || [] }
          };
          existing.allMiscItems = savedRec.allMiscItems || recBreakdown.misc?.items || existing.allMiscItems || [];
          if (savedRec.paymentMode) existing.paymentMode = savedRec.paymentMode;
          if (savedRec.lastPaymentAmount !== undefined) existing.lastPaymentAmount = Number(savedRec.lastPaymentAmount) || 0;
          if (savedRec.lastPaymentUpdatedAt !== undefined) existing.lastPaymentUpdatedAt = Number(savedRec.lastPaymentUpdatedAt) || 0;
          if (savedRec.receiptNo) existing.receiptNo = savedRec.receiptNo;
          if (savedRec.paymentRef || savedRec.referenceNo) existing.paymentRef = savedRec.paymentRef || savedRec.referenceNo;
          if (savedRec.lastPaymentDate) existing.lastPaymentDate = savedRec.lastPaymentDate;
        });

        const finalRecords = sanitizeRecords(mapped);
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
    const breakdown = record?.feeBreakdown || {};
    const tuitionPaid = Number(breakdown.tuition?.paid || 0);
    const examPaid = Number(breakdown.exam?.paid || 0);
    const transportPaid = Number(breakdown.transport?.paid || 0);
    const miscPaid = Number(breakdown.misc?.paid || 0);
    const paidBreakdown = tuitionPaid + examPaid + transportPaid + miscPaid;

    const paid = (record?.manualPaidEdit || paidBreakdown === 0)
      ? (Number(record?.paidFee) || 0)
      : paidBreakdown;
    const total = calculateStudentFeeTotal({ ...record, paidFee: paid }, fixedAnnualFee);
    const pending = Math.max(0, total - paid);

    return { total, paid, pending };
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

  const handleEditFeeRecord = (row) => {
    if (!row) return;

    // Mongo IDs distinguish records even when legacy roll numbers are duplicated.
    const rowId = row.mongoId || row._id || row.id || row.rollNo || row.name;
    const feeInfo = getFeeState(row);
    setEditingRowId(rowId);
    setInlineEditState({
      rowId,
      mongoId: row.mongoId || row._id || '',
      name: row.name || '',
      id: row.id || row.rollNo || '',
      rollNo: row.rollNo || row.id || '',
      course: row.course || '',
      department: row.department || row.course || '',
      feeType: row.feeType || 'Tuition Fees',
      tuition: Number(row.feeBreakdown?.tuition?.paid || 0),
      exam: Number(row.feeBreakdown?.exam?.paid || 0),
      transport: Number(row.feeBreakdown?.transport?.paid || 0),
      misc: Number(row.feeBreakdown?.misc?.paid || 0),
      totalFee: feeInfo.total,
      paidFee: feeInfo.paid,
      pendingFee: feeInfo.pending,
      dueDate: row.dueDate || '',
      status: (feeInfo.total > 0 && feeInfo.pending === 0 && feeInfo.paid > 0) ? 'Paid' : (feeInfo.paid > 0 ? 'Partial' : 'Pending')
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
        const tot = Number(next.totalFee) || 0;
        next.pendingFee = Math.max(0, tot - nextPaid);
        next.status = tot > 0 && nextPaid >= tot ? 'Paid' : (nextPaid > 0 ? 'Partial' : 'Pending');
      } else if (field === 'paidFee' || field === 'totalFee') {
        const nextPaid = Number(next.paidFee) || 0;
        const tot = Number(next.totalFee) || 0;
        next.pendingFee = Math.max(0, tot - nextPaid);
        next.status = tot > 0 && nextPaid >= tot ? 'Paid' : (nextPaid > 0 ? 'Partial' : 'Pending');
      }
      return next;
    });
  };

  const handleInlineEditSave = async () => {
    if (!inlineEditState.rowId || isSavingInlineEdit) return;
    setIsSavingInlineEdit(true);

    const targetRowId = inlineEditState.rowId;
    const targetMongoId = String(inlineEditState.mongoId || '');
    let savedLookupId = null;
    let savedPayloadForBackend = null;
    let savedPayloadForCache = null;
    let matchedRecord = false;

    const updatedRecords = feeRecords.map(rec => {
      const recMongoId = String(rec.mongoId || rec._id || '');
      const recIdentities = [rec.mongoId, rec._id, rec.id, rec.rollNo, rec.name]
        .filter(Boolean).map(value => String(value));
      const matchesTarget = targetMongoId
        ? (recMongoId === targetMongoId || recIdentities.includes(targetMongoId))
        : recIdentities.includes(String(targetRowId));
      if (!matchesTarget) return rec;
      matchedRecord = true;

      const tuitionPaid = Number(inlineEditState.tuition || 0);
      const examPaid = Number(inlineEditState.exam || 0);
      const transportPaid = Number(inlineEditState.transport || 0);
      const miscPaid = Number(inlineEditState.misc || 0);
      const secPaid = tuitionPaid + examPaid + transportPaid + miscPaid;

      const deptFeeInfo = getDepartmentFixedFee(inlineEditState.department || rec.department || inlineEditState.course || rec.course);
      const fixedAnnualFee = deptFeeInfo.totalAnnualFee;

      const explicitPaid = inlineEditState.paidFee !== undefined && inlineEditState.paidFee !== '' ? Number(inlineEditState.paidFee) : secPaid;
      let explicitTotal = inlineEditState.totalFee !== undefined && inlineEditState.totalFee !== '' ? Number(inlineEditState.totalFee) : fixedAnnualFee;
      if (explicitTotal < explicitPaid) explicitTotal = explicitPaid;
      const explicitPending = Math.max(0, explicitTotal - explicitPaid);

      const rawStatus = String(inlineEditState.status || '').toLowerCase();
      const nextStatus = explicitPending === 0 && explicitPaid > 0
        ? 'Paid'
        : rawStatus === 'overdue'
          ? 'Overdue'
          : explicitPaid > 0 ? 'Partial' : 'Pending';

      // Preserve existing allMiscItems so misc fee breakdown is not lost on edit
      const existingMiscItems = Array.isArray(rec.allMiscItems) && rec.allMiscItems.length > 0
        ? rec.allMiscItems
        : (Array.isArray(rec.feeBreakdown?.misc?.items) ? rec.feeBreakdown.misc.items : []);

      const nextBreakdown = {
        tuition: { total: Math.max(fixedAnnualFee, tuitionPaid), paid: tuitionPaid, pending: Math.max(0, fixedAnnualFee - tuitionPaid) },
        exam: { total: examPaid, paid: examPaid, pending: 0 },
        transport: { total: transportPaid, paid: transportPaid, pending: 0 },
        misc: {
          total: miscPaid,
          paid: miscPaid,
          pending: 0,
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
        paidFee: explicitPaid,
        pendingFee: explicitPending,
        manualTotalEdit: true,
        manualPaidEdit: explicitPaid !== secPaid,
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
        manualTotalEdit: true
      };
    });

    if (!matchedRecord || !savedPayloadForBackend || !savedLookupId) {
      showToast('Could not find this fee record. Refresh the list and try again.');
      setIsSavingInlineEdit(false);
      return;
    }

    // Persist first. Keep the editor open and the displayed values unchanged if
    // the server rejects the update or cannot find the student.
    try {
      const controller = new AbortController();
      // MongoDB may need up to its configured 45s socket timeout to respond.
      // Keep the browser request alive long enough for a valid write to finish.
      const timeoutId = setTimeout(() => controller.abort(), 60000);
      let response;
      let result;
      try {
        response = await fetch(`${API_BASE}/students/${encodeURIComponent(savedLookupId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(savedPayloadForBackend),
          signal: controller.signal
        });
        result = await response.json().catch(error => {
          if (error?.name === 'AbortError') throw error;
          return {};
        });
      } finally {
        clearTimeout(timeoutId);
      }
      if (!response.ok || result.success === false) {
        throw new Error(result.message || 'Could not save the fee update. Please try again.');
      }
      const persistedRecord = result.data;
      if (!persistedRecord ||
          Number(persistedRecord.totalFee) !== Number(savedPayloadForBackend.totalFee) ||
          Number(persistedRecord.paidFee) !== Number(savedPayloadForBackend.paidFee) ||
          Number(persistedRecord.pendingFee) !== Number(savedPayloadForBackend.pendingFee) ||
          String(persistedRecord.dueDate || '') !== String(savedPayloadForBackend.dueDate || '')) {
        throw new Error('The server did not confirm the updated fee details. Please retry.');
      }
      feeMutationAtRef.current = Date.now();
    } catch (err) {
      console.error('Failed to save fee edit:', err);
      showToast(err.name === 'AbortError'
        ? 'Fee update timed out after 60 seconds. Check the backend/database connection and verify the record before retrying.'
        : (err.message || 'Could not save the fee update. Please try again.'));
      setIsSavingInlineEdit(false);
      return;
    }

    // Update the local payment cache (all possible lookup keys) so a page-refresh does not revert changes
    if (savedPayloadForCache) {
      try {
        const savedPayments = JSON.parse(localStorage.getItem('vcas_saved_fee_payments') || '{}');
        const primaryKey = String(savedPayloadForCache.rollNo || savedPayloadForCache.id || savedPayloadForCache.mongoId || savedPayloadForCache.name || '').toUpperCase();
        const cacheKeys = [
          savedPayloadForCache.rollNo,
          savedPayloadForCache.id,
          savedPayloadForCache.mongoId,
          savedPayloadForCache.name,
          String(savedPayloadForCache.name || '').toLowerCase(),
          primaryKey
        ].filter(Boolean);
        let updatedAny = false;
        cacheKeys.forEach(k => {
          const upper = String(k).toUpperCase();
          if (savedPayments[k] || savedPayments[upper]) {
            const key = savedPayments[upper] ? upper : k;
            savedPayments[key] = {
              ...savedPayments[key],
              total: savedPayloadForCache.total,
              paid: savedPayloadForCache.paid,
              pending: savedPayloadForCache.pending,
              status: savedPayloadForCache.status,
              feeBreakdown: savedPayloadForCache.feeBreakdown,
              allMiscItems: savedPayloadForCache.allMiscItems,
              manualTotalEdit: true,
              manualPaidEdit: savedPayloadForCache.paid !== Object.values(savedPayloadForCache.feeBreakdown || {}).reduce((sum, section) => sum + Number(section?.paid || 0), 0)
            };
            updatedAny = true;
          }
        });
        if (!updatedAny && primaryKey) {
          savedPayments[primaryKey] = {
            total: savedPayloadForCache.total,
            paid: savedPayloadForCache.paid,
            pending: savedPayloadForCache.pending,
            status: savedPayloadForCache.status,
            feeBreakdown: savedPayloadForCache.feeBreakdown,
            allMiscItems: savedPayloadForCache.allMiscItems,
            manualTotalEdit: true,
            manualPaidEdit: savedPayloadForCache.paid !== Object.values(savedPayloadForCache.feeBreakdown || {}).reduce((sum, section) => sum + Number(section?.paid || 0), 0)
          };
        }
        localStorage.setItem('vcas_saved_fee_payments', JSON.stringify(savedPayments));
      } catch (err) {
        console.warn('Notice syncing local payment cache on inline edit:', err);
      }
    }

    setFeeRecords(updatedRecords);
    localStorage.setItem('vcas_real_fee_records', JSON.stringify(updatedRecords));
    setEditingRowId(null);
    setInlineEditState({});
    setIsSavingInlineEdit(false);
    window.dispatchEvent(new Event('vcas_students_updated'));

    showToast('Student fee record updated successfully');
  };

  // Delete fee collection record
  const handleDeleteFeeRecord = (row) => {
    // The confirmation dialog promises to remove the complete collection entry,
    // so every delete action must use the same full-record behavior.
    setDeleteTargetSection('ALL');
    setRecordToDelete(row);
  };

  const confirmDeleteRecord = async () => {
    if (!recordToDelete || feeDeleteInFlightRef.current) return;
    if (feeWriteInFlightRef.current) {
      showToast('A fee save is still in progress. Try deleting again in a moment.');
      return;
    }
    feeDeleteInFlightRef.current = true;
    const previousFeeRecords = feeRecords;
    const previousLocalFeeRecords = localStorage.getItem('vcas_real_fee_records');
    const previousSavedPayments = localStorage.getItem('vcas_saved_fee_payments');
    const targetMongoId = recordToDelete._id || recordToDelete.mongoId;
    const targetId = recordToDelete.id || recordToDelete.rollNo;
    const targetName = recordToDelete.name || recordToDelete.studentName || 'Student';

    const isSameRecord = (r) => {
      if (!r) return false;
      if (targetMongoId) return (r._id || r.mongoId) === targetMongoId;
      return Boolean(targetId && (r.id === targetId || r.rollNo === targetId));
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

    const remainingPaid = ['tuition', 'exam', 'transport', 'misc']
      .reduce((sum, key) => sum + Number(nextBreakdown[key]?.paid || 0), 0);

    const deptFeeInfo = getDepartmentFixedFee(sourceRecord.department || sourceRecord.course);
    const fixedAnnualFee = deptFeeInfo.totalAnnualFee;
    let nextTotal = Number(sourceRecord.totalFee);
    if (!nextTotal || isNaN(nextTotal) || nextTotal === 25000 || nextTotal === 35000 || nextTotal === 34050 || nextTotal === 34850) {
      nextTotal = fixedAnnualFee;
    }
    if (nextTotal < remainingPaid) nextTotal = remainingPaid;
    const nextPending = Math.max(0, nextTotal - remainingPaid);
    const nextStatus = nextTotal > 0 && nextPending === 0 ? 'Paid' : (remainingPaid > 0 ? 'Partial' : 'Pending');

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

    const visibleRecords = deleteAll ? updatedRecords.filter(rec => !isSameRecord(rec)) : updatedRecords;

    // 2. Keep the local payment cache in sync, otherwise it re-hydrates the deleted record on refresh
    try {
      const savedPayments = JSON.parse(localStorage.getItem('vcas_saved_fee_payments') || '{}');
      const lookupKeys = [
        recordToDelete.rollNo,
        recordToDelete.id,
        sourceRecord.rollNo,
        sourceRecord.id,
        sourceRecord.studentId,
        sourceRecord.regNo
      ].filter(Boolean).map(k => String(k).trim().toLowerCase());

      Object.keys(savedPayments).forEach(key => {
        if (!lookupKeys.includes(key.trim().toLowerCase())) return;
        if (deleteAll || remainingPaid <= 0) {
          delete savedPayments[key];
          return;
        }
        savedPayments[key] = {
          ...savedPayments[key],
          total: nextTotal,
          paid: remainingPaid,
          pending: nextPending,
          status: nextStatus,
          feeBreakdown: nextBreakdown
        };
      });
      localStorage.setItem('vcas_saved_fee_payments', JSON.stringify(savedPayments));
    } catch (err) {
      console.warn('Notice syncing local payment cache on record deletion:', err);
    }

    // Remove the selected collection from the UI immediately; restore the
    // previous state if the database write fails.
    setFeeRecords(visibleRecords);
    localStorage.setItem('vcas_real_fee_records', JSON.stringify(visibleRecords));
    feeMutationAtRef.current = Date.now();
    setRecordToDelete(null);
    setDeleteTargetSection('');

    // 3. Persist the cleared section to the database so a refresh cannot bring it back
    try {
      const studentLookupId = sourceRecord._id || sourceRecord.mongoId || recordToDelete._id || recordToDelete.mongoId || recordToDelete.id || recordToDelete.rollNo;
      if (!studentLookupId) throw new Error('Could not identify this student fee record. Refresh and try again.');
      if (!sourceRecord.customFeeStudent) {
        const response = await fetch(`${API_BASE}/students/${encodeURIComponent(studentLookupId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            feeStatus: nextStatus,
            totalFee: nextTotal,
            paidFee: remainingPaid,
            pendingFee: nextPending,
            feeBreakdown: nextBreakdown,
            feeRecordDeleted: deleteAll,
            referenceNo: '',
            lastPaymentDate: ''
          })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || result.success === false) {
          throw new Error(result.message || 'Could not delete the fee record. Please try again.');
        }
        if (deleteAll && result.data?.feeRecordDeleted !== true) {
          throw new Error('The server did not confirm deletion. Please refresh and try again.');
        }
      }
    } catch (err) {
      console.error('Failed to delete fee record:', err);
      setFeeRecords(previousFeeRecords);
      if (previousLocalFeeRecords === null) localStorage.removeItem('vcas_real_fee_records');
      else localStorage.setItem('vcas_real_fee_records', previousLocalFeeRecords);
      if (previousSavedPayments === null) localStorage.removeItem('vcas_saved_fee_payments');
      else localStorage.setItem('vcas_saved_fee_payments', previousSavedPayments);
      showToast(err.message || 'Could not delete the fee record. Please try again.');
      feeDeleteInFlightRef.current = false;
      return;
    }

    try {
      window.dispatchEvent(new Event('vcas_students_updated'));
    } catch (err) { }

    showToast(`Fee collection record for ${targetName} deleted successfully.`);
    feeDeleteInFlightRef.current = false;
  };

  // Form Submission -> Persists entry to feeRecords, localStorage & MongoDB backend, then Triggers Confirmation Modal
  const handleSaveEntrySubmit = async (e) => {
    e.preventDefault();
    if (feeDeleteInFlightRef.current || feeWriteInFlightRef.current) {
      showToast('The previous fee save is still processing. Wait for its result before submitting again.');
      return;
    }
    const previousFeeRecords = feeRecords;
    const previousLocalFeeRecords = localStorage.getItem('vcas_real_fee_records');
    const previousSavedPayments = localStorage.getItem('vcas_saved_fee_payments');
    const baseAmount = parseFloat(entryFormData.amount || entryFormData.totalAmount) || 0;
    const uniformFee = parseFloat(entryFormData.uniformFee) || 0;
    const bookFee = parseFloat(entryFormData.bookFee) || 0;
    const fineAmount = parseFloat(entryFormData.fine) || 0;
    const totalAmount = baseAmount + uniformFee + bookFee + fineAmount;
    // A blank paid amount means no collection was made. Keep the assessed fee
    // intact and record the full amount as pending.
    const paidAmount = entryFormData.paidAmount !== undefined && entryFormData.paidAmount !== ''
      ? parseFloat(entryFormData.paidAmount) || 0
      : 0;
    const pendingAmount = Math.max(0, totalAmount - paidAmount);
    const feeStatus = paidAmount > 0 && pendingAmount === 0 ? 'Paid' : (paidAmount > 0 ? 'Partial' : 'Pending');
    const activeFeeType = activeTab && ['Tuition Fees', 'Exam Fees', 'Transport Fees', 'Miscellaneous Fees'].includes(activeTab)
      ? activeTab
      : (entryFormData.feeType || 'Tuition Fees');
    const feeTypeName = activeFeeType;
    setEntryFormData(prev => ({ ...prev, feeType: feeTypeName }));
    const rollNo = (entryFormData.rollNo || '').trim();
    const studentName = (entryFormData.studentName || '').trim();
    const selectedMongoId = String(entryFormData.studentMongoId || '').trim();
    const department = entryFormData.department || entryFormData.course || 'UG Program';
    const course = entryFormData.course || department;
    const hasRealPayment = Number(paidAmount) > 0 || Boolean((entryFormData.receiptNo || '').trim()) || Boolean((entryFormData.referenceNo || '').trim());
    const finalReceiptNo = (entryFormData.receiptNo || '').trim();
    const txnRef = (entryFormData.referenceNo || '').trim();
    const payDate = entryFormData.paymentDate || entryFormData.dueDate || new Date().toISOString().split('T')[0];
    const paymentRecordedAt = Date.now();
    const feeKey = feeTypeName.toLowerCase().includes('exam') ? 'exam' : feeTypeName.toLowerCase().includes('transport') ? 'transport' : feeTypeName.toLowerCase().includes('misc') ? 'misc' : 'tuition';

    if (editingFeeRecord) {
      const nextRecords = feeRecords.map(rec => {
        const matchesEditRecord = rec.id === editingFeeRecord.id || rec.rollNo === editingFeeRecord.rollNo || rec.mongoId === editingFeeRecord.mongoId;
        if (!matchesEditRecord) return rec;

        let updatedMiscItems = Array.isArray(rec.allMiscItems) ? [...rec.allMiscItems] : (Array.isArray(rec.feeBreakdown?.misc?.items) ? [...rec.feeBreakdown.misc.items] : []);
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
              : Math.max(Number(prevIt.amount || prevIt.total || 0), incomingTotal);
            updatedMiscItems[existingItemIdx] = {
              ...prevIt,
              feeType: mItemName,
              amount: nextTot,
              paid: nextPaid,
              balance: Math.max(0, nextTot - nextPaid),
              status: nextPaid >= nextTot ? 'Paid' : 'Partial',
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

        const nextBreakdown = {
          tuition: {
            total: feeKey === 'tuition' ? Math.max(totalAmount, (Number(rec.feeBreakdown?.tuition?.paid || 0) + paidAmount)) : Number(rec.feeBreakdown?.tuition?.total || 0),
            paid: feeKey === 'tuition' ? (Number(rec.feeBreakdown?.tuition?.paid || 0) + paidAmount) : Number(rec.feeBreakdown?.tuition?.paid || 0),
            pending: feeKey === 'tuition' ? Math.max(0, (Math.max(totalAmount, (Number(rec.feeBreakdown?.tuition?.paid || 0) + paidAmount))) - ((Number(rec.feeBreakdown?.tuition?.paid || 0) + paidAmount))) : Number(rec.feeBreakdown?.tuition?.pending || 0)
          },
          exam: {
            total: feeKey === 'exam' ? Math.max(totalAmount, (Number(rec.feeBreakdown?.exam?.paid || 0) + paidAmount)) : Number(rec.feeBreakdown?.exam?.total || 0),
            paid: feeKey === 'exam' ? (Number(rec.feeBreakdown?.exam?.paid || 0) + paidAmount) : Number(rec.feeBreakdown?.exam?.paid || 0),
            pending: feeKey === 'exam' ? Math.max(0, (Math.max(totalAmount, (Number(rec.feeBreakdown?.exam?.paid || 0) + paidAmount))) - ((Number(rec.feeBreakdown?.exam?.paid || 0) + paidAmount))) : Number(rec.feeBreakdown?.exam?.pending || 0)
          },
          transport: {
            total: feeKey === 'transport' ? Math.max(totalAmount, (Number(rec.feeBreakdown?.transport?.paid || 0) + paidAmount)) : Number(rec.feeBreakdown?.transport?.total || 0),
            paid: feeKey === 'transport' ? (Number(rec.feeBreakdown?.transport?.paid || 0) + paidAmount) : Number(rec.feeBreakdown?.transport?.paid || 0),
            pending: feeKey === 'transport' ? Math.max(0, (Math.max(totalAmount, (Number(rec.feeBreakdown?.transport?.paid || 0) + paidAmount))) - ((Number(rec.feeBreakdown?.transport?.paid || 0) + paidAmount))) : Number(rec.feeBreakdown?.transport?.pending || 0)
          },
          misc: {
            total: feeKey === 'misc' ? (updatedMiscItems.length > 0 ? updatedMiscItems.reduce((s, it) => s + Number(it.amount || it.total || it.paid || 0), 0) : Math.max(totalAmount, (Number(rec.feeBreakdown?.misc?.paid || 0) + paidAmount))) : Number(rec.feeBreakdown?.misc?.total || 0),
            paid: feeKey === 'misc' ? (updatedMiscItems.length > 0 ? updatedMiscItems.reduce((s, it) => s + Number(it.paid || 0), 0) : (Number(rec.feeBreakdown?.misc?.paid || 0) + paidAmount)) : Number(rec.feeBreakdown?.misc?.paid || 0),
            pending: feeKey === 'misc' ? Math.max(0, (updatedMiscItems.reduce((s, it) => s + Number(it.amount || it.total || it.paid || 0), 0)) - (updatedMiscItems.reduce((s, it) => s + Number(it.paid || 0), 0))) : Number(rec.feeBreakdown?.misc?.pending || 0),
            name: feeKey === 'misc' ? (entryFormData.miscFeeName || 'Miscellaneous Fees') : (rec.feeBreakdown?.misc?.name || 'Miscellaneous Fees'),
            items: updatedMiscItems
          }
        };

        const deptFeeInfo = getDepartmentFixedFee(department || course || rec.department || rec.course);
        const fixedAnnualFee = deptFeeInfo.totalAnnualFee;

        const secTuitionPaid = Number(nextBreakdown.tuition?.paid || 0);
        const secExamPaid = Number(nextBreakdown.exam?.paid || 0);
        const secTransportPaid = Number(nextBreakdown.transport?.paid || 0);
        const secMiscPaid = Number(nextBreakdown.misc?.paid || 0);
        const calculatedPaid = secTuitionPaid + secExamPaid + secTransportPaid + secMiscPaid;

        const calculatedTotal = calculateStudentFeeTotal({
          ...rec,
          paidFee: calculatedPaid,
          uniformFee,
          bookFee,
          fine: fineAmount,
          feeBreakdown: nextBreakdown
        }, fixedAnnualFee);

        const calculatedPending = Math.max(0, calculatedTotal - calculatedPaid);
        const calculatedStatus = calculatedTotal > 0 && calculatedPending === 0 ? 'Paid' : (calculatedPaid > 0 ? 'Partial' : 'Pending');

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
          baseAmount: baseAmount,
          uniformFee: uniformFee,
          bookFee: bookFee,
          fine: fineAmount,
          routeStop: entryFormData.routeStop || rec.routeStop || '',
          vehicleNo: entryFormData.vehicleNo || rec.vehicleNo || '',
          driverName: entryFormData.driverName || rec.driverName || '',
          dailyPetrol: entryFormData.dailyPetrol || rec.dailyPetrol || '',
          mileage: entryFormData.mileage || rec.mileage || '',
          totalFee: calculatedTotal,
          paidFee: calculatedPaid,
          lastPaymentAmount: paidAmount,
          lastPaymentUpdatedAt: paymentRecordedAt,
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
          feeBreakdown: nextBreakdown,
          allMiscItems: updatedMiscItems
        };
        return updated;
      });

      setFeeRecords(nextRecords);
      localStorage.setItem('vcas_real_fee_records', JSON.stringify(nextRecords));
      setEditingFeeRecord(null);
      setViewMode('list');
      setFeeTypeFilter('All');
      setActiveTab('Exam Fees');
      showToast(`${feeTypeName} updated successfully`);

      const editedRecord = nextRecords.find(rec =>
        rec.id === editingFeeRecord.id ||
        rec.rollNo === editingFeeRecord.rollNo ||
        rec.mongoId === editingFeeRecord.mongoId
      );

      try {
        const studentLookupId = (editingFeeRecord?.mongoId && editingFeeRecord.mongoId.match(/^[0-9a-fA-F]{24}$/))
          ? editingFeeRecord.mongoId
          : (editingFeeRecord?.rollNo || rollNo || editingFeeRecord?.id || studentName);
        if (studentLookupId) {
          await fetch(`${API_BASE}/students/${studentLookupId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              feeStatus: calculatedStatus,
              totalFee: calculatedTotal,
              paidFee: calculatedPaid,
              lastPaymentAmount: paidAmount,
              lastPaymentUpdatedAt: paymentRecordedAt,
              pendingFee: calculatedPending,
              feeBreakdown: nextBreakdown,
              allMiscItems: (editedRecord || editingFeeRecord)?.allMiscItems || [],
              lastPaymentDate: payDate,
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
          window.dispatchEvent(new Event('vcas_students_updated'));
          window.dispatchEvent(new Event('storage'));
        }
      } catch (apiErr) {
        console.warn('Backend sync warning while editing fee record:', apiErr);
      }
      return;
    }

    // Find and update existing student record, or prepend new fee entry
    let matched = false;
    let targetMongoId = selectedMongoId || null;
    let matchedRecord = null;
    let matchedIdentity = false;

    // A student whose previous fee collection was deleted is intentionally
    // absent from feeRecords, but still exists in the student directory. Use
    // that student as the base record so the next fee entry is persisted back
    // to MongoDB and clears the feeRecordDeleted marker.
    let recordsToUpdate = feeRecords;
    const directoryStudent = studentDirectory.find(st => {
      const sameMongoId = selectedMongoId && String(st.mongoId || st._id || '').trim() === selectedMongoId;
      const sameRollNo = rollNo && [st.rollNo, st.id, st.studentId, st.regNo, st.admNo]
        .some(value => String(value || '').trim().toLowerCase() === rollNo.toLowerCase());
      const sameName = !rollNo && studentName && String(st.name || st.fullName || '').trim().toLowerCase() === studentName.toLowerCase();
      return sameMongoId || sameRollNo || sameName;
    });
    const alreadyInFeeRecords = selectedMongoId
      ? feeRecords.some(rec => String(rec.mongoId || rec._id || '').trim() === selectedMongoId)
      : feeRecords.some(rec => Boolean(rollNo && [rec.rollNo, rec.id, rec.studentId, rec.regNo]
        .some(value => String(value || '').trim().toLowerCase() === rollNo.toLowerCase())));
    if (directoryStudent && !alreadyInFeeRecords) {
      const directoryMongoId = selectedMongoId || String(directoryStudent.mongoId || directoryStudent._id || '').trim();
      if (directoryStudent) {
        const emptyBreakdown = {
          tuition: { total: 0, paid: 0, pending: 0 },
          exam: { total: 0, paid: 0, pending: 0 },
          transport: { total: 0, paid: 0, pending: 0 },
          misc: { total: 0, paid: 0, pending: 0, name: 'Miscellaneous Fees', items: [] }
        };
        recordsToUpdate = [{
          ...directoryStudent,
          id: directoryStudent.id || directoryStudent.rollNo || selectedMongoId,
          mongoId: directoryMongoId,
          rollNo: directoryStudent.rollNo || directoryStudent.id || '',
          name: directoryStudent.name || directoryStudent.fullName || studentName,
          feeBreakdown: directoryStudent.feeRecordDeleted
            ? emptyBreakdown
            : (directoryStudent.feeBreakdown || emptyBreakdown),
          allMiscItems: directoryStudent.feeRecordDeleted ? [] : (directoryStudent.allMiscItems || []),
          paidFee: directoryStudent.feeRecordDeleted ? 0 : Number(directoryStudent.paidFee || 0),
          feeRecordDeleted: false
        }, ...feeRecords];
        if (!targetMongoId) targetMongoId = directoryMongoId || null;
      }
    }

    const paymentStudent = recordsToUpdate.find(rec => {
      if (selectedMongoId) return String(rec.mongoId || rec._id || '').trim() === selectedMongoId;
      return Boolean(rollNo && [rec.rollNo, rec.id, rec.studentId, rec.regNo]
        .some(value => String(value || '').trim().toLowerCase() === rollNo.toLowerCase()));
    });
    if (paymentStudent && !paymentStudent.feeRecordDeleted) {
      const currentSection = paymentStudent.feeBreakdown?.[feeKey] || {};
      let previousPaid = Number(currentSection.paid) || 0;
      let previousTotal = Number(currentSection.total) || 0;

      if (feeKey === 'misc') {
        const miscItems = normalizeMiscFeeItems(
          paymentStudent.allMiscItems?.length ? paymentStudent.allMiscItems : currentSection.items,
          miscFeeStructure
        );
        const itemName = String(entryFormData.miscFeeName || 'Miscellaneous Fees').trim().toLowerCase();
        const matchedItem = miscItems.find(item => String(item?.feeType || item?.name || '').trim().toLowerCase() === itemName);
        const sectionNameMatches = String(currentSection.name || '').trim().toLowerCase() === itemName;
        previousPaid = Number(matchedItem?.paid ?? (sectionNameMatches ? currentSection.paid : 0)) || 0;
        previousTotal = Number(matchedItem?.amount ?? matchedItem?.total ?? (sectionNameMatches ? currentSection.total : 0)) || 0;
      }

    }

    const nextRecords = recordsToUpdate.map(rec => {
      const recordMongoId = String(rec.mongoId || rec._id || '').trim();
      const matchRoll = rollNo && (
        String(rec.rollNo || '').trim().toLowerCase() === rollNo.toLowerCase() ||
        String(rec.id || '').trim().toLowerCase() === rollNo.toLowerCase()
      );
      const matchName = !rollNo && studentName && String(rec.name || '').trim().toLowerCase() === studentName.toLowerCase();
      const matchesStudent = selectedMongoId
        ? recordMongoId === selectedMongoId
        : (matchRoll || matchName);

      if (matchesStudent && !matchedIdentity) {
        matchedIdentity = true;
        matched = true;
        targetMongoId = recordMongoId || targetMongoId;
        let updatedMiscItems = Array.isArray(rec.allMiscItems) ? [...rec.allMiscItems] : (Array.isArray(rec.feeBreakdown?.misc?.items) ? [...rec.feeBreakdown.misc.items] : []);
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
              : Math.max(Number(prevIt.amount || prevIt.total || 0), incomingTotal);
            updatedMiscItems[existingItemIdx] = {
              ...prevIt,
              feeType: mItemName,
              amount: nextTot,
              paid: nextPaid,
              balance: Math.max(0, nextTot - nextPaid),
              status: nextPaid >= nextTot ? 'Paid' : 'Partial',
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

        const nextBreakdown = {
          ...(rec.feeBreakdown || {
            tuition: { total: 0, paid: 0, pending: 0 },
            exam: { total: 0, paid: 0, pending: 0 },
            transport: { total: 0, paid: 0, pending: 0 },
            misc: { total: 0, paid: 0, pending: 0, name: 'Miscellaneous Fees' }
          })
        };
        const currentType = nextBreakdown[feeKey] || { total: 0, paid: 0, pending: 0 };
        const newTypeTotal = Math.max(Number(currentType.total || 0), Number(totalAmount || 0));
        const newTypePaid = Number(currentType.paid || 0) + Number(paidAmount || 0);
        const resolvedTypeTotal = feeKey === 'misc' && updatedMiscItems.length > 0
          ? updatedMiscItems.reduce((sum, item) => sum + Number(item.amount || item.total || item.paid || 0), 0)
          : newTypeTotal;
        nextBreakdown[feeKey] = {
          total: resolvedTypeTotal,
          paid: newTypePaid,
          pending: Math.max(0, resolvedTypeTotal - newTypePaid),
          name: feeKey === 'misc' ? (entryFormData.miscFeeName || currentType.name || 'Miscellaneous Fees') : currentType.name,
          items: feeKey === 'misc' ? updatedMiscItems : (currentType.items || [])
        };

        const deptFeeInfo = getDepartmentFixedFee(rec.department || entryFormData.department || rec.course || entryFormData.course);
        const fixedAnnualFee = deptFeeInfo.totalAnnualFee;

        const secTuitionPaid = Number(nextBreakdown.tuition?.paid || 0);
        const secExamPaid = Number(nextBreakdown.exam?.paid || 0);
        const secTransportPaid = Number(nextBreakdown.transport?.paid || 0);
        const secMiscPaid = Number(nextBreakdown.misc?.paid || 0);
        const newPaid = secTuitionPaid + secExamPaid + secTransportPaid + secMiscPaid;

        const newTotal = calculateStudentFeeTotal({
          ...rec,
          paidFee: newPaid,
          uniformFee,
          bookFee,
          fine: fineAmount,
          feeBreakdown: nextBreakdown
        }, fixedAnnualFee);

        const newPending = Math.max(0, newTotal - newPaid);
        const newStatus = newTotal > 0 && newPending === 0 ? 'Paid' : (newPaid > 0 ? 'Partial' : 'Pending');

        const updated = {
          ...rec,
          feeType: feeTypeName,
          department: entryFormData.department || entryFormData.course || rec.department || rec.course || '—',
          course: entryFormData.course || rec.course || rec.department || 'UG Program',
          baseAmount: baseAmount,
          uniformFee: uniformFee,
          bookFee: bookFee,
          fine: fineAmount,
          routeStop: entryFormData.routeStop || rec.routeStop || '',
          vehicleNo: entryFormData.vehicleNo || rec.vehicleNo || '',
          driverName: entryFormData.driverName || rec.driverName || '',
          dailyPetrol: entryFormData.dailyPetrol || rec.dailyPetrol || '',
          mileage: entryFormData.mileage || rec.mileage || '',
          paidFee: newPaid,
          lastPaymentAmount: paidAmount,
          lastPaymentUpdatedAt: paymentRecordedAt,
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
          feeBreakdown: nextBreakdown,
          allMiscItems: updatedMiscItems
        };
        matchedRecord = updated;
        return updated;
      }
      return rec;
    });

    let finalRecords = nextRecords;
    if (matched) {
      const updatedItem = matchedRecord;
      if (updatedItem) {
        finalRecords = [updatedItem, ...nextRecords.filter(r => r !== updatedItem)];
      }
    } else {
      const newRec = {
        id: rollNo || `STU${Date.now().toString().slice(-4)}`,
        customFeeStudent: !selectedMongoId,
        ...(selectedMongoId ? { mongoId: selectedMongoId } : {}),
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
        lastPaymentAmount: paidAmount,
        lastPaymentUpdatedAt: paymentRecordedAt,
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
          misc: { total: feeKey === 'misc' ? totalAmount : 0, paid: feeKey === 'misc' ? paidAmount : 0, pending: feeKey === 'misc' ? pendingAmount : 0, name: entryFormData.miscFeeName || 'Miscellaneous Fees' }
        }
      };
      const newStudentFixedFee = getDepartmentFixedFee(department || course).totalAnnualFee;
      const newStudentTotal = calculateStudentFeeTotal(newRec, newStudentFixedFee);
      const newStudentPending = Math.max(0, newStudentTotal - paidAmount);
      newRec.totalFee = newStudentTotal;
      newRec.totalFeeDisplay = formatINR(newStudentTotal);
      newRec.pendingFee = newStudentPending;
      newRec.pendingFeeDisplay = newStudentPending > 0 ? formatINR(newStudentPending) : '₹0';
      newRec.status = newStudentTotal > 0 && newStudentPending === 0 ? 'Paid' : (paidAmount > 0 ? 'Partial' : 'Pending');
      finalRecords = [newRec, ...nextRecords];
      matchedRecord = newRec;
    }

    // Mark the mutation before any async persistence so an in-flight older
    // students GET cannot overwrite this newly added fee.
    feeMutationAtRef.current = paymentRecordedAt;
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
        lastPaymentAmount: paidAmount,
        lastPaymentUpdatedAt: paymentRecordedAt,
        status: effectiveStatus,
        date: payDate,
        lastPaymentDate: payDate,
        receiptNo: finalReceiptNo,
        referenceNo: txnRef,
        feeType: feeTypeName,
        feeBreakdown: effectiveBreakdown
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
      const studentLookupId = (targetMongoId && targetMongoId.match(/^[0-9a-fA-F]{24}$/))
        ? targetMongoId
        : (rollNo || (matchedRecord && (matchedRecord.rollNo || matchedRecord.id)) || studentName || targetMongoId);
      if (matched && !studentLookupId) throw new Error('Could not identify this student. Refresh and try again.');
      if (matched && studentLookupId && !matchedRecord?.customFeeStudent) {
        feeWriteInFlightRef.current = true;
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
        const resolvedStudentTypeTotal = Math.max(
          Number(currentType.total || 0),
          Number(totalAmount || 0),
          Number(currentType.paid || 0)
        );
        const resolvedStudentTypePaid = Number(currentType.paid || 0);
        studentBreakdown[feeKey] = {
          ...currentType,
          total: resolvedStudentTypeTotal,
          paid: resolvedStudentTypePaid,
          pending: Math.max(0, resolvedStudentTypeTotal - resolvedStudentTypePaid),
          name: feeKey === 'misc' ? (entryFormData.miscFeeName || currentType.name || 'Miscellaneous Fees') : currentType.name,
          ...(feeKey === 'misc' && Array.isArray(currentType.items) ? { items: currentType.items } : {})
        };

        const deptFeeInfo = getDepartmentFixedFee(department || course);
        const fixedAnnualFee = deptFeeInfo.totalAnnualFee;
        const persistedPaidAmount = Number(matchedRecord?.paidFee ?? finalRecords[0]?.paidFee ?? paidAmount ?? 0);
        const persistedFeeTotal = calculateStudentFeeTotal({
          ...(matchedRecord || finalRecords[0] || {}),
          paidFee: persistedPaidAmount,
          feeBreakdown: studentBreakdown
        }, fixedAnnualFee);
        const persistedPendingAmount = Math.max(0, persistedFeeTotal - persistedPaidAmount);

        const controller = new AbortController();
        // Allow the backend's MongoDB socket timeout (45s) plus response time.
        const timeoutId = setTimeout(() => controller.abort(), 60000);
        let response;
        let result;
        try {
          response = await fetch(`${API_BASE}/students/${encodeURIComponent(studentLookupId)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
            feeStatus: persistedPendingAmount === 0 ? 'Paid' : (persistedPaidAmount > 0 ? 'Partial' : 'Pending'),
            totalFee: persistedFeeTotal,
            paidFee: persistedPaidAmount,
            lastPaymentAmount: paidAmount,
            lastPaymentUpdatedAt: paymentRecordedAt,
            pendingFee: persistedPendingAmount,
            feeBreakdown: studentBreakdown,
            allMiscItems: (matchedRecord || finalRecords[0])?.allMiscItems || [],
            lastPaymentDate: payDate,
            paymentMode: entryFormData.paymentMode || 'Online / UPI',
            referenceNo: txnRef,
            receiptNo: finalReceiptNo,
            feeType: feeTypeName,
            baseAmount: baseAmount,
            uniformFee: uniformFee,
            bookFee: bookFee,
              fine: fineAmount
            }),
            signal: controller.signal
          });
          result = await response.json().catch(error => {
            if (error?.name === 'AbortError') throw error;
            return {};
          });
        } finally {
          clearTimeout(timeoutId);
        }
        if (!response.ok || result.success === false) {
          throw new Error(result.message || 'The fee payment could not be saved to the server.');
        }
        if (matched && (
          Number(result.data?.lastPaymentAmount) !== Number(paidAmount) ||
          Number(result.data?.lastPaymentUpdatedAt) !== Number(paymentRecordedAt)
        )) {
          throw new Error('The server did not confirm this latest payment. Restart the backend and try again.');
        }
        feeWriteInFlightRef.current = false;
        feeMutationAtRef.current = Date.now();
        window.dispatchEvent(new Event('vcas_students_updated'));
        window.dispatchEvent(new Event('storage'));
      }
    } catch (apiErr) {
      feeWriteInFlightRef.current = false;
      console.error('Backend sync failed while saving fee payment:', apiErr);
      setFeeRecords(previousFeeRecords);
      if (previousLocalFeeRecords === null) localStorage.removeItem('vcas_real_fee_records');
      else localStorage.setItem('vcas_real_fee_records', previousLocalFeeRecords);
      if (previousSavedPayments === null) localStorage.removeItem('vcas_saved_fee_payments');
      else localStorage.setItem('vcas_saved_fee_payments', previousSavedPayments);
      setViewMode('form');
      setActiveTab(feeTypeName);
      setFeeTypeFilter(feeTypeName);
      showToast(apiErr.name === 'AbortError'
        ? 'Fee save timed out after 60 seconds. Check the backend/database connection and verify the record before retrying.'
        : (apiErr.message || 'Could not save the payment. Please try again.'));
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
    const feeInfo = student ? getFeeState(student) : { pending: 0 };
    setPayFormData({
      studentId: student ? student.id : '',
      amount: feeInfo.pending > 0 ? feeInfo.pending : '',
      feeType: 'Tuition Fees',
      paymentMethod: student?.paymentMode || 'UPI / Online',
      receiptNo: '',
      referenceNo: '',
      remarks: ''
    });
    setShowRecordModal(true);
  };

  const handleRecordPaymentSubmit = (e) => {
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
    const paymentRecordedAt = Date.now();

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
          ? (Number(currentType.total || 0) || fixedAnnualFee)
          : Math.max(Number(currentType.total || 0), feeKey === 'misc' ? Number(currentType.total || 0) : newTypePaid);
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
            const nextTot = Number(prevIt.amount || prevIt.total || amountNum) || 0;
            nextMiscItems[otherIdx] = {
              ...prevIt,
              feeType: prevIt.feeType || otherName,
              amount: nextTot,
              paid: nextPaid,
              balance: Math.max(0, nextTot - nextPaid),
              status: nextPaid >= nextTot ? 'Paid' : 'Partial',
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
          const miscItemPaid = nextMiscItems.reduce((s, it) => s + Number(it.paid ?? it.amount ?? 0), 0);
          const resolvedMiscTotal = miscItemTotal;
          nextBreakdown.misc = {
            ...nextBreakdown.misc,
            total: resolvedMiscTotal,
            paid: miscItemPaid,
            pending: Math.max(0, resolvedMiscTotal - miscItemPaid),
            items: nextMiscItems
          };
        }

        const secTuitionPaid = Number(nextBreakdown.tuition?.paid || 0);
        const secExamPaid = Number(nextBreakdown.exam?.paid || 0);
        const secTransportPaid = Number(nextBreakdown.transport?.paid || 0);
        const secMiscPaid = Number(nextBreakdown.misc?.paid || 0);
        const newPaid = secTuitionPaid + secExamPaid + secTransportPaid + secMiscPaid;

        const newTotal = calculateStudentFeeTotal({
          ...rec,
          paidFee: newPaid,
          feeBreakdown: nextBreakdown
        }, fixedAnnualFee);

        const newPending = Math.max(0, newTotal - newPaid);
        const newStatus = newTotal > 0 && newPending === 0 ? 'Paid' : (newPaid > 0 ? 'Partial' : 'Pending');

        try {
          const savedPayments = JSON.parse(localStorage.getItem('vcas_saved_fee_payments') || '{}');
          const paymentRecord = {
            total: newTotal,
            paid: newPaid,
            pending: newPending,
            lastPaymentAmount: amountNum,
            lastPaymentUpdatedAt: paymentRecordedAt,
            status: newStatus,
            date: today,
            receiptNo: finalReceiptNo,
            referenceNo: finalRefNo,
            paymentMode: payFormData.paymentMethod || rec.paymentMode || 'UPI / Online',
            department: rec.department || existingStudent?.department || '',
            feeType: payType,
            feeBreakdown: nextBreakdown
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
            fetch(`${API_BASE}/students/${lookupId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                feeStatus: newStatus,
                totalFee: newTotal,
                paidFee: newPaid,
                lastPaymentAmount: amountNum,
                lastPaymentUpdatedAt: paymentRecordedAt,
                pendingFee: newPending,
                feeBreakdown: nextBreakdown,
                allMiscItems: nextMiscItems || rec.allMiscItems || [],
                lastPaymentDate: today,
                paymentMode: payFormData.paymentMethod || rec.paymentMode || 'UPI / Online',
                referenceNo: finalRefNo,
                receiptNo: finalReceiptNo,
                department: rec.department || existingStudent?.department || ''
              })
            }).then(() => {
              window.dispatchEvent(new Event('vcas_students_updated'));
              window.dispatchEvent(new Event('storage'));
            }).catch(console.error);
          }
        } catch (err) { }

        return {
          ...rec,
          department: rec.department || existingStudent?.department || '',
          feeType: payType,
          paymentMode: payFormData.paymentMethod || rec.paymentMode || 'UPI / Online',
          paymentRef: finalRefNo,
          referenceNo: finalRefNo,
          receiptNo: finalReceiptNo,
          lastPaymentDate: today,
          lastPaymentAmount: amountNum,
          lastPaymentUpdatedAt: paymentRecordedAt,
          totalFee: newTotal,
          totalFeeDisplay: `₹${newTotal.toLocaleString('en-IN')}`,
          paidFee: newPaid,
          paidFeeDisplay: `₹${newPaid.toLocaleString('en-IN')}`,
          pendingFee: newPending,
          pendingFeeDisplay: newPending === 0 ? '₹0' : `₹${newPending.toLocaleString('en-IN')}`,
          status: newStatus,
          feeBreakdown: nextBreakdown,
          ...(nextMiscItems ? { allMiscItems: nextMiscItems } : {})
        };
      }
      return rec;
    });

    setFeeRecords(nextRecords);
    try {
      localStorage.setItem('vcas_real_fee_records', JSON.stringify(nextRecords));
      window.dispatchEvent(new Event('vcas_students_updated'));
    } catch (e) { }

    const updatedRec = nextRecords.find(r => r.id === targetStudentId);
    showToast(`Payment of ₹${amountNum.toLocaleString()} successfully recorded!`);
    setShowRecordModal(false);
    setSelectedStudentForPay(null);
    if (updatedRec) {
      setSelectedReceiptStudent(updatedRec);
    }
  };

  const handleToggleFeeStatus = (targetStudentId) => {
    const nextRecords = feeRecords.map(rec => {
      if (rec.id === targetStudentId) {
        const nextStatus = rec.status === 'Paid' ? 'Pending' : 'Paid';
        const currentTotal = Number(rec.totalFee) || 0;
        const nextPaid = nextStatus === 'Paid' ? currentTotal : 0;
        const nextPending = nextStatus === 'Paid' ? 0 : currentTotal;

        try {
          const savedPayments = JSON.parse(localStorage.getItem('vcas_saved_fee_payments') || '{}');
          savedPayments[targetStudentId] = {
            paid: nextPaid,
            status: nextStatus
          };
          localStorage.setItem('vcas_saved_fee_payments', JSON.stringify(savedPayments));

          const lookupId = (rec.mongoId && String(rec.mongoId).match(/^[0-9a-fA-F]{24}$/))
            ? rec.mongoId
            : (rec.rollNo || rec.id || rec.studentId || rec.mongoId);
          if (lookupId) {
            fetch(`${API_BASE}/students/${lookupId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ feeStatus: nextStatus, paidFee: nextPaid, pendingFee: nextPending })
            }).then(() => {
              window.dispatchEvent(new Event('vcas_students_updated'));
              window.dispatchEvent(new Event('storage'));
            }).catch(console.error);
          }
        } catch (err) { }

        return {
          ...rec,
          paidFee: nextPaid,
          paidFeeDisplay: `₹${nextPaid.toLocaleString('en-IN')}`,
          pendingFee: nextPending,
          pendingFeeDisplay: nextPending > 0 ? `₹${nextPending.toLocaleString('en-IN')}` : '₹0',
          status: nextStatus
        };
      }
      return rec;
    });

    setFeeRecords(nextRecords);
    try {
      localStorage.setItem('vcas_real_fee_records', JSON.stringify(nextRecords));
      window.dispatchEvent(new Event('vcas_students_updated'));
    } catch (e) { }
    showToast(`Fee status updated by staff for ${targetStudentId}`);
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
    let totalFee = Number(studentRec.totalFee ?? (studentRec.amount ? parseFloat(String(studentRec.amount).replace(/[^0-9.]/g, '')) : 0)) || 0;
    const rawPaid = studentRec.paidFee ?? (studentRec.amount ? parseFloat(String(studentRec.amount).replace(/[^0-9.]/g, '')) : 0);
    const paidFee = Number(rawPaid) || 0;
    let pendingFee = Math.max(0, (totalFee > 0 ? totalFee : paidFee) - paidFee);
    const payMode = studentRec.paymentMode || 'Online / UPI';
    const txnRef = String(studentRec.paymentRef || studentRec.referenceNo || studentRec.transactionRef || '').trim();
    const payDate = studentRec.date || studentRec.lastPaymentDate || new Date().toLocaleDateString('en-IN');
    const statusLabel = paidFee > 0 && pendingFee <= 0 ? 'Fully Paid' : paidFee > 0 ? 'Partial / Pending' : 'Pending';

    // Check if breakdown exists, or build from feeCategory/feeType
    const breakdown = studentRec.feeBreakdown || {};
    const tuiPaid = Number(breakdown.tuition?.paid ?? (feeCategory.toLowerCase().includes('tuition') ? paidFee : 0));
    const examPaid = Number(breakdown.exam?.paid ?? (feeCategory.toLowerCase().includes('exam') ? paidFee : 0));
    const transPaid = Number(breakdown.transport?.paid ?? (feeCategory.toLowerCase().includes('transport') ? paidFee : 0));
    const miscPaid = Number(breakdown.misc?.paid ?? (feeCategory.toLowerCase().includes('misc') ? paidFee : 0));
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

    const totalSectionPaid = tuiPaid + examPaid + transPaid + miscPaid;
    const effectivePaidFee = paidFee > 0 ? paidFee : totalSectionPaid;

    totalFee = calculateStudentFeeTotal({ ...studentRec, totalFee, paidFee: effectivePaidFee, feeBreakdown: breakdown }, fixedAnnualFee);
    const displayTotalFee = totalFee > 0 ? totalFee : (fixedAnnualFee || effectivePaidFee);
    pendingFee = Math.max(0, displayTotalFee - effectivePaidFee);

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
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #1e293b; margin: 0; padding: 8px; background: #fff; }
            .receipt-box { max-width: 100%; margin: 0 auto; border: 1.5px solid #0f172a; border-radius: 10px; padding: 12px; position: relative; box-sizing: border-box; }
            .header { text-align: center; border-bottom: 1px dashed #cbd5e1; padding-bottom: 8px; margin-bottom: 10px; }
            .brand-name { font-size: 12px; font-weight: 900; color: #0f172a; text-transform: uppercase; letter-spacing: 0.3px; margin-top: 6px; }
            .affiliation { font-size: 8px; font-weight: 600; color: #475569; margin-top: 2px; }
            .badge { display: inline-block; background: #0f172a; color: #fff; font-size: 11px; font-weight: 800; padding: 4px 14px; border-radius: 9999px; margin-top: 10px; text-transform: uppercase; letter-spacing: 1px; }
            .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; font-size: 12px; margin-bottom: 16px; background: #f8fafc; padding: 12px 16px; border-radius: 8px; border: 1px solid #e2e8f0; }
            .meta-item { display: flex; justify-content: space-between; }
            .meta-item span { color: #64748b; font-weight: 600; }
            .meta-item strong { color: #0f172a; font-weight: 700; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 12px; }
            th { background: #f1f5f9; color: #334155; font-weight: 800; text-transform: uppercase; padding: 10px 12px; border: 1px solid #cbd5e1; text-align: left; }
            td { padding: 10px 12px; border: 1px solid #cbd5e1; color: #1e293b; }
            .total-row { font-weight: 800; background: #f8fafc; }
            .paid-row { font-weight: 800; color: #047857; background: #ecfdf5; font-size: 13px; }
            .due-row { font-weight: 800; color: #b91c1c; background: #fef2f2; }
            .footer-sign { display: flex; justify-content: space-between; margin-top: 40px; padding-top: 20px; }
            .sign-box { text-align: center; width: 180px; }
            .sign-line { border-top: 1px solid #0f172a; margin-top: 40px; padding-top: 6px; font-size: 11px; font-weight: 700; color: #334155; }
            .note { font-size: 10px; color: #94a3b8; text-align: center; margin-top: 24px; font-style: italic; }
            @media print {
              body { padding: 0; }
              .receipt-box { border: 2px solid #000; }
            }
          </style>
        </head>
        <body>
          <div class="receipt-box">
            <div class="header">
              ${getCollegeLogoHtml(44)}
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
                  <th style="text-align: right; width: 25%;">Amount (₹)</th>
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
                  <td style="text-align: right;">₹${paidFee.toLocaleString('en-IN')}</td>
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
                <div style="font-size: 11px; font-weight: bold; color: #047857; margin-bottom: 4px;">✓ VERIFIED & RECORDED</div>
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
    if (dateFilter) {
      const paymentDate = String(rec.lastPaymentDate || rec.paymentDate || rec.date || '').slice(0, 10);
      matchesDate = paymentDate === dateFilter;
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
              studentOptions={studentDirectory}
              recordsList={feeRecords}
              onDeleteRecord={handleDeleteFeeRecord}
            />
          ) : activeTab === 'Tuition Fees' ? (
            <TuitionFeesManagement
              entryFormData={entryFormData}
              setEntryFormData={setEntryFormData}
              handleSaveEntrySubmit={handleSaveEntrySubmit}
              studentOptions={studentDirectory}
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
              studentOptions={studentDirectory}
              recordsList={feeRecords}
              onDeleteRecord={handleDeleteFeeRecord}
              user={user}
            />
          ) : (
            <ExamFeesManagement
              entryFormData={entryFormData}
              setEntryFormData={setEntryFormData}
              handleSaveEntrySubmit={handleSaveEntrySubmit}
              studentOptions={studentDirectory}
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
                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 py-1.5 px-2 focus:outline-none focus:border-blue-500 cursor-pointer"
                  title="Filter by payment date"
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

              {(searchTerm || feeTypeFilter !== 'All' || statusFilter !== 'All' || courseFilter !== 'All' || yearFilter !== 'All' || semFilter !== 'All' || batchFilter !== 'All' || dateFilter || paymentFilter !== 'All') && (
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
                    setDateFilter('');
                    setPaymentFilter('All');
                  }}
                  className="px-2.5 py-1.5 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                  title="Clear all active filters"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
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
                      // Roll numbers are not guaranteed unique in imported legacy data.
                      const rowKey = row.mongoId || row._id || row.id || row.rollNo || idx;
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
                                  onClick={(event) => {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    void handleInlineEditSave();
                                  }}
                                  disabled={isSavingInlineEdit}
                                  className="px-3 py-2 text-[11px] font-bold rounded-xl text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-wait shadow-sm"
                                >
                                  {isSavingInlineEdit ? 'Saving…' : 'Save Update'}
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
                            const miscItems = normalizeMiscFeeItems(
                              (row.allMiscItems && row.allMiscItems.length > 0)
                                ? row.allMiscItems
                                : (miscBreakdown.items && miscBreakdown.items.length > 0 ? miscBreakdown.items : []),
                              miscFeeStructure
                            );
                            const miscTotal = Number(miscBreakdown.paid || 0);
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
                              onClick={() => handleToggleFeeStatus(row.id)}
                              title="Click to mark as Paid or Pending"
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
                    {feeRecords.map(rec => (
                      <option key={rec.id} value={rec.id}>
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
              const totalSectionPaid = breakdownEntries.reduce((sum, section) => sum + (Number(section.paid) || 0), 0);
              const effectivePaidFee = totalSectionPaid > 0 ? totalSectionPaid : Number(selectedStudentForView.paidFee || 0);
              const effectiveTotalFee = calculateStudentFeeTotal({
                ...selectedStudentForView,
                paidFee: effectivePaidFee,
                feeBreakdown: selectedStudentForView.feeBreakdown || {}
              }, fixedAnnualFee);
              const effectivePendingFee = Math.max(0, effectiveTotalFee - effectivePaidFee);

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
                  const rMiscName = rMisc.name || selectedReceiptStudent.miscFeeName || 'Miscellaneous Fees';
                  const rMiscItems = normalizeMiscFeeItems(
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

    </div>
  );
}
