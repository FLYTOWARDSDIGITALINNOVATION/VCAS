import React, { useState, useEffect, useMemo } from 'react';
import { API_BASE } from '../apiConfig';
import { getCollegeLogoHtml } from './CollegeLogo';
import { FileText, Save, User, CreditCard, Clock, AlertCircle, Search, Download, Printer, Trash2 } from 'lucide-react';
import {
  getAcademicYearCode,
  getAcademicYearFromSemester,
  getSemesterForAcademicYear,
  getStudentBatch,
  getStudentSemester,
  getStudentYear,
  getSectionFeeAmounts,
  hasScholarship
} from '../utils/studentFeeUtils';
import { findFeeComponent, getSectionItems, isHiddenFeeTableItem } from '../utils/feeComponentUtils';
import { A6_RECEIPT_PRINT_STYLES } from '../utils/receiptPrintStyles';
import FeeComponentsManager from './FeeComponentsManager';

export default function ExamFeesManagement({
  entryFormData,
  setEntryFormData,
  handleSaveEntrySubmit,
  studentOptions = [],
  recordsList = [],
  onDeleteRecord,
  user
}) {
  const [isCustomStudent, setIsCustomStudent] = useState(false);
  const [adminDepartments, setAdminDepartments] = useState([]);
  const [feeComponents, setFeeComponents] = useState([]);
  const [studentSearchTerm, setStudentSearchTerm] = useState('');
  const [tableSearchTerm, setTableSearchTerm] = useState('');
  const [tableDeptFilter, setTableDeptFilter] = useState('All');
  const [tableYearFilter, setTableYearFilter] = useState('All');
  const [tableSemFilter, setTableSemFilter] = useState('All');
  const [tableBatchFilter, setTableBatchFilter] = useState('All');
  const [tableScholarshipFilter, setTableScholarshipFilter] = useState('All');

  // Fetch only admin-added departments
  useEffect(() => {
    fetch(`${API_BASE}/departments`)
      .then(res => res.json())
      .then(json => {
        if (json.success && Array.isArray(json.data) && json.data.length > 0) {
          setAdminDepartments(json.data);
        }
      })
      .catch(err => console.warn('Could not fetch admin departments in exam fees:', err));
  }, []);

  const normalizeDeptText = (value = '') => String(value || '').trim().toLowerCase().replace(/[^a-z]/g, '');

  const departmentMatches = (actualValue, expectedValue) => {
    const actual = normalizeDeptText(actualValue);
    const expected = normalizeDeptText(expectedValue);
    if (!actual || !expected) return false;
    if (actual === expected) return true;
    if (actual.length >= 3 && expected.length >= 3) {
      return actual.includes(expected) || expected.includes(actual);
    }
    return false;
  };

  const getCourseCodeFromDepartment = (selectedDepartment) => {
    const departmentValue = String(selectedDepartment || '').trim();
    if (!departmentValue) return 'B.Com';

    const normalized = normalizeDeptText(departmentValue);
    if (normalized.includes('cfs') || normalized.includes('cafs') || normalized.includes('criminology') || normalized.includes('forensic')) return 'CFS';
    if (normalized.includes('computer') || normalized.includes('cs')) return 'CS';
    if (normalized.includes('ai')) return 'AI';
    if (normalized.includes('bba') || normalized.includes('management')) return 'BBA';
    if (normalized.includes('commerce') || normalized.includes('bcom')) return 'B.Com';

    const matchedDept = (adminDepartments || []).find(d => {
      const code = String(d.code || '').trim();
      const name = String(d.name || '').trim();
      return normalizeDeptText(code) === normalized || normalizeDeptText(name) === normalized;
    });

    return matchedDept?.code || departmentValue;
  };

  // Unique batches dynamically fetched from student details section
  const availableBatches = useMemo(() => {
    const set = new Set(['2026-2027', '2025-2026', '2024-2025']);
    [...(studentOptions || []), ...(recordsList || [])].forEach(s => {
      const b = String(s.batch || s.academicYear || '').trim().replace('–', '-');
      if (b && b !== 'All' && !b.toLowerCase().includes('batch')) {
        set.add(b);
      }
    });
    return Array.from(set).sort().reverse();
  }, [studentOptions, recordsList]);

  // Auto-fill student details from dropdown
  const onYearChange = (e) => {
    const year = e.target.value;
    setEntryFormData(prev => ({
      ...prev,
      year,
      sem: getSemesterForAcademicYear(year, prev.sem)
    }));
  };

  const onSemesterChange = (e) => {
    const sem = e.target.value;
    setEntryFormData(prev => ({
      ...prev,
      sem,
      year: getAcademicYearFromSemester(sem)
    }));
  };

  const handleStudentSelect = (selectedKey) => {
    if (!selectedKey) {
      setEntryFormData(prev => ({
        ...prev,
        studentName: '',
        regNo: '',
        rollNo: '',
        studentKey: '',
        studentMongoId: ''
      }));
      return;
    }

    const found = (studentOptions || []).find(s =>
      s.mongoId === selectedKey || s._id === selectedKey || s.regNo === selectedKey || s.rollNo === selectedKey || s.id === selectedKey || s.name === selectedKey
    );

    if (found) {
      const rawDept = String(found.department || found.course || '').trim();
      const normRaw = normalizeDeptText(rawDept);
      let matchingDepartment = null;
      if (normRaw.includes('cfs') || normRaw.includes('cafs') || normRaw.includes('criminology') || normRaw.includes('forensic')) {
        matchingDepartment = (adminDepartments || []).find(d => {
          const n = normalizeDeptText(d.name);
          const c = normalizeDeptText(d.code);
          return n.includes('criminology') || n.includes('forensic') || c === 'cfs' || c === 'cafs';
        });
      } else {
        matchingDepartment = (adminDepartments || []).find(d => {
          const deptName = String(d.name || '').trim();
          const deptCode = String(d.code || '').trim();
          return departmentMatches(deptName, rawDept) || departmentMatches(deptCode, rawDept);
        });
      }
      const fallbackDepartment = rawDept || 'Commerce';
      const departmentValue = matchingDepartment ? (matchingDepartment.name || matchingDepartment.code || fallbackDepartment) : (normRaw.includes('cfs') || normRaw.includes('criminology') ? 'Criminology and Forensic Science' : fallbackDepartment);
      const courseValue = getCourseCodeFromDepartment(departmentValue);
      const baseAmt = parseFloat(entryFormData.amount) || 5000;
      const fineAmt = parseFloat(entryFormData.fine) || 0;
      const total = baseAmt + fineAmt;
      const currentPaid = entryFormData.paidAmount !== undefined && entryFormData.paidAmount !== '' && entryFormData.paidAmount !== '0'
        ? parseFloat(entryFormData.paidAmount) || 0
        : 0;

      const studentBatch = (found.batch || getStudentBatch(found) || found.academicYear || availableBatches[0] || '').trim();

      setEntryFormData(prev => ({
        ...prev,
        studentName: found.name,
        regNo: found.regNo || found.registerNumber || found.studentId || found.admNo || found.rollNo || found.id,
        rollNo: found.rollNo || found.id,
        studentKey: found.mongoId || found._id || found.rollNo || found.id,
        studentMongoId: found.mongoId || found._id || '',
        course: courseValue,
        department: departmentValue,
        batch: studentBatch,
        year: found.year || prev.year || 'I',
        sem: getStudentSemester(found),
        academicYear: found.academicYear || prev.academicYear || '2024 - 2025',
        amount: prev.amount || '5000',
        totalAmount: String(total),
        paidAmount: prev.paidAmount && prev.paidAmount !== '0' ? String(prev.paidAmount) : '0',
        balance: String(Math.max(0, total - currentPaid))
      }));
    }
  };

  const handleComponentChange = (selectedName) => {
    const component = findFeeComponent(feeComponents, selectedName);
    const amountValue = component ? Number(component.amount) || 0 : 0;
    const fineValue = parseFloat(entryFormData.fine) || 0;
    const total = amountValue + fineValue;
    setEntryFormData(prev => ({
      ...prev,
      examFeeName: selectedName,
      amount: String(amountValue),
      totalAmount: String(total),
      paidAmount: '0',
      balance: String(total)
    }));
  };

  useEffect(() => {
    if (feeComponents.length === 0) return;
    if (entryFormData.examFeeName) return;
    const first = feeComponents[0];
    const baseAmount = entryFormData.amount === '' || entryFormData.amount === undefined || entryFormData.amount === null
      ? Number(first.amount) || 0
      : Number(entryFormData.amount) || 0;
    const fineValue = parseFloat(entryFormData.fine) || 0;
    setEntryFormData(prev => ({
      ...prev,
      examFeeName: first.feeType,
      amount: String(baseAmount),
      totalAmount: String(baseAmount + fineValue)
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feeComponents]);

  const matchesFeeSection = (record, sectionKey) => {
    if (!record) return false;
    const feeType = String(record.feeType || record.feeCategory || '').toLowerCase();
    const breakdown = record.feeBreakdown || {};

    if (sectionKey === 'exam') {
      return !feeType ||
        feeType.includes('exam') ||
        feeType.includes('examination') ||
        !!breakdown.exam ||
        record.examFee !== undefined ||
        record.examAmount !== undefined ||
        (Number(record.amount) > 0 && !record.uniformFee && !record.bookFee && !record.vehicleNo);
    }

    if (sectionKey === 'tuition') {
      return feeType.includes('tuition') || !!breakdown.tuition || record.baseAmount !== undefined || record.uniformFee !== undefined || record.bookFee !== undefined;
    }

    if (sectionKey === 'transport') {
      return feeType.includes('transport') || !!breakdown.transport || record.routeStop !== undefined || record.vehicleNo !== undefined || record.driverName !== undefined;
    }

    return false;
  };

  // Filter exam fee records to list added students
  const examRecords = (recordsList || []).filter(r =>
    matchesFeeSection(r, 'exam') && getSectionFeeAmounts(r, 'exam').paid > 0
  );

  // Filtered student options based on search query
  const filteredStudentOptions = (studentOptions || []).filter(s => {
    if (!studentSearchTerm.trim()) return true;
    const term = studentSearchTerm.toLowerCase();
    return (
      (s.name && s.name.toLowerCase().includes(term)) ||
      (s.regNo && s.regNo.toLowerCase().includes(term)) ||
      (s.rollNo && s.rollNo.toLowerCase().includes(term)) ||
      (s.id && s.id.toLowerCase().includes(term)) ||
      (s.course && s.course.toLowerCase().includes(term))
    );
  });

  // Filtered exam records based on table search query and filters
  const searchedExamRecords = examRecords.filter(r => {
    const term = (tableSearchTerm || '').toLowerCase().trim();
    const matchesSearch = !term || (
      (r.name && r.name.toLowerCase().includes(term)) ||
      (r.regNo && r.regNo.toLowerCase().includes(term)) ||
      (r.rollNo && r.rollNo.toLowerCase().includes(term)) ||
      (r.id && r.id.toLowerCase().includes(term)) ||
      (r.course && r.course.toLowerCase().includes(term)) ||
      (r.department && r.department.toLowerCase().includes(term)) ||
      (r.status && r.status.toLowerCase().includes(term)) ||
      (r.receiptNo && r.receiptNo.toLowerCase().includes(term)) ||
      (r.referenceNo && r.referenceNo.toLowerCase().includes(term)) ||
      (r.paymentRef && r.paymentRef.toLowerCase().includes(term))
    );
    let matchesDept = true;
    if (tableDeptFilter !== 'All') {
      const fDept = String(tableDeptFilter || '').trim();
      const rCourse = String(r.course || '').trim();
      const rDept = String(r.department || '').trim();
      matchesDept = departmentMatches(rDept, fDept) || departmentMatches(rCourse, fDept) || departmentMatches(fDept, rDept) || departmentMatches(fDept, rCourse);
    }
    const parseYearNum = (v) => {
      const s = String(v || '').toLowerCase().trim();
      if (s === 'iii' || s.includes('3') || s.startsWith('third')) return 3;
      if (s === 'ii' || s.includes('2') || s.startsWith('second')) return 2;
      if (s === 'i' || s.includes('1') || s.startsWith('first')) return 1;
      return 0;
    };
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
    const matchesYear = tableYearFilter === 'All' || parseYearNum(r.year) === parseYearNum(tableYearFilter);
    const matchesSem = tableSemFilter === 'All' || parseSemNum(r.sem || r.semester || (r.year ? (parseYearNum(r.year) * 2 - 1) : 1)) === parseSemNum(tableSemFilter);
    const matchesBatch = tableBatchFilter === 'All' || String(r.batch || r.academicYear || '').toLowerCase().includes(tableBatchFilter.toLowerCase());
    const scholarshipApplied = hasScholarship(r);
    const matchesScholarship = tableScholarshipFilter === 'All' ||
      (tableScholarshipFilter === 'Applied' ? scholarshipApplied : !scholarshipApplied);
    return matchesSearch && matchesDept && matchesYear && matchesSem && matchesBatch && matchesScholarship;
  });

  const handleDownloadReceipt = (r) => {
    if (!r) return;
    const printWin = window.open('', '_blank');
    if (!printWin) {
      alert('Please allow popups to download or print the examination fee receipt.');
      return;
    }

    const safeText = (value, fallback = '') => {
      const text = String(value ?? '').trim();
      return text || fallback;
    };

    const safeNumber = (value, fallback = 0) => {
      const num = Number(value ?? fallback);
      return Number.isFinite(num) ? num : fallback;
    };

    const studentName = safeText(r.name, 'Student');
    const rollNo = safeText(r.regNo || r.registerNo || r.studentId || r.admNo || r.rollNo || r.id, 'N/A');
    const dept = safeText(r.department || r.course, 'UG Program');
    const breakdown = r.feeBreakdown || {
      tuition: { total: 0, paid: 0, pending: 0 },
      exam: { total: 0, paid: 0, pending: 0 },
      transport: { total: 0, paid: 0, pending: 0 }
    };
    const feeSection = breakdown.exam || { total: safeNumber(r.totalFee, 0), paid: safeNumber(r.paidFee, 0), pending: safeNumber(r.pendingFee, 0) };
    const totalFee = safeNumber(feeSection.total ?? r.totalFee ?? 0, 0);
    const paidFee = getSectionFeeAmounts(r, 'exam').paid;
    const pendingFee = Math.max(0, totalFee - paidFee);
    const receiptNo = safeText(r.receiptNo, '');
    const txnRef = safeText(r.referenceNo || r.paymentRef || r.transactionRef || r.paymentRefNo, '');
    const payDate = safeText(r.lastPaymentDate || r.paymentDate, new Date().toISOString().split('T')[0]);
    const statusLabel = paidFee > 0 && pendingFee <= 0 ? 'Fully Paid' : paidFee > 0 ? 'Partial / Pending' : 'Pending';
    // Print only the fee components that were actually collected, each labelled
    // with its own name and the head name as a subtitle (same as misc receipts).
    const paidSectionItems = getSectionItems(r, 'exam').filter(item => Number(item.paid || 0) > 0);
    const breakdownRows = paidSectionItems.length > 0
      ? paidSectionItems.map(item => {
        const rowTotal = Number(item.amount ?? item.total ?? item.paid ?? 0);
        const rowPaid = Number(item.paid) || 0;
        return {
          label: item.feeType || 'Exam Fees',
          section: 'Exam Fees',
          total: rowTotal,
          paid: rowPaid,
          pending: Math.max(0, rowTotal - rowPaid),
          dueDate: item.dueDate || r.dueDate || '—'
        };
      })
      : [{
        label: 'Exam Fees',
        section: '',
        total: totalFee,
        paid: paidFee,
        pending: pendingFee,
        dueDate: r.dueDate || '—'
      }];

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Exam Fee Bill - ${studentName} (${rollNo})</title>
          <style>
            @page { size: A6; margin: 6mm; }
            * { box-sizing: border-box; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 6px; text-align: center; }
            .receipt-box { box-sizing: border-box; border: 1.5px solid #0f172a; border-radius: 8px; padding: 10px; width: 100%; max-width: 93mm; min-height: 136mm; margin: 0 auto; display: flex; flex-direction: column; }
            @media print {
              html, body { width: 100%; margin: 0; padding: 0; }
              body { display: block; }
              .receipt-box { width: 93mm; max-width: 100%; margin: 0 auto; }
            }
            .header { text-align: center; border-bottom: 1px solid #0f172a; padding-bottom: 8px; margin-bottom: 10px; }
            .college-title { font-size: 12px; font-weight: 900; letter-spacing: 0.2px; text-transform: uppercase; margin: 0; }
            .college-sub { font-size: 8px; font-weight: 700; color: #475569; margin: 2px 0 0 0; }
            .badge { display: inline-block; background: #6b21a8; color: white; font-size: 8px; font-weight: 800; padding: 2px 8px; border-radius: 9999px; margin-top: 6px; letter-spacing: 0.3px; }
            .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 10px; font-size: 9px; margin-bottom: 10px; padding: 8px; background: #f8fafc; border-radius: 6px; }
            .meta-item span { color: #64748b; font-weight: 500; }
            .meta-item strong { color: #0f172a; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 9px; }
            th { background: #0f172a; color: white; padding: 5px 6px; text-align: left; font-size: 8px; text-transform: uppercase; }
            td { padding: 5px 6px; border-bottom: 1px solid #e2e8f0; }
            .total-row td { font-weight: bold; background: #f1f5f9; }
            .paid-row td { font-weight: bold; color: #047857; background: #ecfdf5; }
            .due-row td { font-weight: bold; color: #b91c1c; background: #fef2f2; }
            .footer-sign { display: flex; justify-content: space-between; margin-top: auto; padding-top: 8px; }
            .sign-box { text-align: center; min-width: 90px; }
            .sign-line { border-top: 1px dashed #0f172a; margin-top: 18px; padding-top: 3px; font-size: 8px; font-weight: bold; color: #475569; }
            .note { text-align: center; font-size: 7px; color: #94a3b8; font-style: italic; margin-top: 10px; }
            ${A6_RECEIPT_PRINT_STYLES}
          </style>
        </head>
        <body>
          <div class="receipt-box">
            <div class="header">
              ${getCollegeLogoHtml(44)}
              <h1 class="college-title">VIVEKANANDA COLLEGE OF ARTS AND SCIENCE</h1>
              <p class="college-sub">Vellalankulam, Tenkasi • Official Fee Receipt</p>
              <div class="badge">EXAMINATION FEE RECEIPT</div>
            </div>
            <div class="meta-grid">
              ${receiptNo ? `<div class="meta-item"><span>Receipt No:</span> <strong>${receiptNo}</strong></div>` : ''}
              ${txnRef ? `<div class="meta-item"><span>Transaction Ref:</span> <strong>${txnRef}</strong></div>` : ''}
              <div class="meta-item"><span>Payment Date:</span> <strong>${payDate}</strong></div>
              <div class="meta-item"><span>Student Name:</span> <strong>${studentName}</strong></div>
              <div class="meta-item"><span>Reg No:</span> <strong>${rollNo}</strong></div>
              <div class="meta-item"><span>Department:</span> <strong>${dept}</strong></div>
              <div class="meta-item"><span>Status:</span> <strong>${statusLabel}</strong></div>
            </div>
            <table>
              <thead>
                <tr>
                  <th style="width: 8%;">S.No</th>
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
                  <td colspan="3" style="text-align: right;">Total Assessed:</td>
                  <td style="text-align: right;">₹${totalFee.toLocaleString('en-IN')}</td>
                  <td style="text-align: right;">—</td>
                  <td style="text-align: right;">—</td>
                </tr>
                <tr class="paid-row">
                  <td colspan="4" style="text-align: right;">Amount Paid:</td>
                  <td style="text-align: right;">₹${paidFee.toLocaleString('en-IN')}</td>
                  <td style="text-align: right;">—</td>
                </tr>
                <tr class="due-row">
                  <td colspan="4" style="text-align: right;">Balance Outstanding:</td>
                  <td style="text-align: right;">₹${pendingFee.toLocaleString('en-IN')}</td>
                  <td style="text-align: right;">—</td>
                </tr>
              </tbody>
            </table>
            <div class="footer-sign">
              <div class="sign-box"><div class="sign-line">Student Signature</div></div>
              <div class="sign-box">
                <div style="font-size: 11px; font-weight: bold; color: #047857; margin-bottom: 4px;">✓ VERIFIED & RECORDED</div>
                <div class="sign-line">Controller of Examinations</div>
              </div>
            </div>
            <div class="note">Computer-generated official receipt issued by Vivekananda College of Arts & Science Finance System.</div>
          </div>
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  return (
    <div className="space-y-6">

      <FeeComponentsManager
        category="exam"
        user={user}
        accent="cyan"
        onComponentsLoaded={setFeeComponents}
      />

      {/* FORM CARD */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">

        {/* Form Header */}
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-600 flex items-center justify-center shrink-0 border border-purple-200">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
              Add Exam Fees Entry
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select student from dropdown to auto-fill details, auto-calculate fees, fine additions, and balance.
            </p>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSaveEntrySubmit} className="space-y-6 text-xs">

          {/* ROW 1: Student, Reg No., Department, Year, Sem, Batch */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">

            {/* Student Dropdown */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-slate-800 font-bold">
                  Student <span className="text-rose-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setIsCustomStudent(!isCustomStudent)}
                  className="text-[10px] text-blue-600 hover:text-blue-800 font-bold transition-colors cursor-pointer"
                >
                  {isCustomStudent ? '← Dropdown' : '+ Custom'}
                </button>
              </div>

              {!isCustomStudent ? (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400 z-10 pointer-events-none" />
                  <input
                    type="text"
                    placeholder={entryFormData.studentName ? entryFormData.studentName : `Search by name or reg no… (${(studentOptions||[]).length} students)`}
                    value={studentSearchTerm}
                    onChange={(e) => { setStudentSearchTerm(e.target.value); }}
                    className="w-full pl-8 pr-7 py-2 bg-white border border-blue-300 rounded-xl text-slate-800 text-[11px] placeholder-slate-400 focus:outline-none focus:border-blue-500 shadow-2xs"
                  />
                  {studentSearchTerm && (
                    <button
                      type="button"
                      onClick={() => setStudentSearchTerm('')}
                      className="absolute right-2 top-2 text-xs text-slate-400 hover:text-slate-600 font-bold z-10"
                      title="Clear search"
                    >✕</button>
                  )}
                  {/* Autocomplete dropdown */}
                  {studentSearchTerm.trim() && (
                    <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-blue-200 rounded-xl shadow-lg max-h-52 overflow-y-auto">
                      {filteredStudentOptions.length === 0 ? (
                        <div className="px-3 py-2 text-[11px] text-slate-400 italic">No students match "{studentSearchTerm}"</div>
                      ) : (
                        filteredStudentOptions.map((s, idx) => (
                          <button
                            key={s.mongoId || s._id || idx}
                            type="button"
                            onMouseDown={(e) => { e.preventDefault(); handleStudentSelect(s.mongoId || s._id || s.regNo || s.rollNo || s.id); setStudentSearchTerm(''); }}
                            className="w-full text-left px-3 py-2 hover:bg-blue-50 text-[11px] border-b border-slate-100 last:border-0 cursor-pointer"
                          >
                            <span className="font-bold text-slate-800">{s.name}</span>
                            <span className="text-slate-500 ml-1">({s.regNo || s.registerNumber || s.studentId || s.rollNo || s.id})</span>
                            <span className="text-slate-400 ml-1">• {s.course}</span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                  {/* Show selected student pill */}
                  {!studentSearchTerm && entryFormData.studentName && (
                    <div className="mt-1.5 flex items-center gap-1.5 px-2 py-1 bg-blue-50 border border-blue-200 rounded-lg">
                      <span className="text-[11px] font-bold text-blue-800">{entryFormData.studentName}</span>
                      <span className="text-[10px] text-blue-500">({entryFormData.regNo})</span>
                      <button type="button" onClick={() => { handleStudentSelect(''); setStudentSearchTerm(''); }} className="ml-auto text-blue-400 hover:text-red-500 text-xs font-bold">✕</button>
                    </div>
                  )}
                  {!studentSearchTerm && !entryFormData.studentName && (
                    <div className="mt-1 text-[10px] text-slate-400 pl-1">Type a name or registration number to search all {(studentOptions||[]).length} students</div>
                  )}
                </div>
              ) : (
                <input
                  type="text"
                  value={entryFormData.studentName}
                  onChange={(e) => setEntryFormData({ ...entryFormData, studentName: e.target.value })}
                  className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 font-medium focus:border-blue-500 focus:outline-none shadow-2xs"
                  placeholder="Enter student name"
                  required
                />
              )}
            </div>

            {/* Registration No */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5">
                Reg No. <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={entryFormData.regNo || ''}
                onChange={(e) => setEntryFormData({ ...entryFormData, regNo: e.target.value })}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold focus:border-blue-500 focus:outline-none shadow-2xs"
                placeholder="Auto-filled"
                required
              />
            </div>

            {/* Department */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5">
                Department <span className="text-rose-500">*</span>
              </label>
              <select
                value={entryFormData.department || entryFormData.course || ''}
                onChange={(e) => {
                  const nextDepartment = e.target.value;
                  setEntryFormData({
                    ...entryFormData,
                    department: nextDepartment,
                    course: getCourseCodeFromDepartment(nextDepartment)
                  });
                }}
                className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 font-medium focus:border-blue-500 focus:outline-none shadow-2xs cursor-pointer"
                required
              >
                <option value="">Select dept...</option>
                {adminDepartments.length > 0 ? (
                  adminDepartments.map((dept) => {
                    const val = dept.name || dept.code || dept._id || '';
                    return (
                      <option key={dept._id || val} value={val}>
                        {dept.name} {dept.code ? `(${dept.code})` : ''}
                      </option>
                    );
                  })
                ) : (
                  <option value={entryFormData.department || entryFormData.course || 'B.Com'}>{entryFormData.department || entryFormData.course || 'B.Com'}</option>
                )}
              </select>
            </div>

            {/* Year */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5">Year <span className="text-rose-500">*</span></label>
              <select
                value={getAcademicYearCode(entryFormData.year)}
                onChange={onYearChange}
                className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 font-bold focus:border-blue-500 focus:outline-none shadow-2xs cursor-pointer"
              >
                <option value="I">I Year</option>
                <option value="II">II Year</option>
                <option value="III">III Year</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1.5">Sem <span className="text-rose-500">*</span></label>
              <select
                value={entryFormData.sem || '1st Sem'}
                onChange={onSemesterChange}
                className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 font-bold focus:border-blue-500 focus:outline-none shadow-2xs cursor-pointer"
              >
                {['1st', '2nd', '3rd', '4th', '5th', '6th'].map(label => (
                  <option key={label} value={`${label} Sem`}>{label} Sem</option>
                ))}
              </select>
            </div>

            {/* Batch */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5">Batch <span className="text-rose-500">*</span></label>
              <select
                value={entryFormData.batch || availableBatches[0] || ''}
                onChange={(e) => setEntryFormData({ ...entryFormData, batch: e.target.value })}
                className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 font-bold focus:border-blue-500 focus:outline-none shadow-2xs cursor-pointer"
              >
                <option value="">Select Batch</option>
                {availableBatches.map(b => (
                  <option key={b} value={b}>{b.replace('-', '–')}</option>
                ))}
                {entryFormData.batch && !availableBatches.includes(entryFormData.batch) && (
                  <option value={entryFormData.batch}>{entryFormData.batch.replace('-', '–')}</option>
                )}
              </select>
            </div>

          </div>

          {/* ROW 2: Fee Type, Base Amount, Due Date, Fine */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

            {/* Fee Type / Component */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5 flex items-center justify-between">
                <span>Fee Type <span className="text-rose-500">*</span></span>
                <span className="text-[10px] text-cyan-600 font-bold">Auto-fills amount</span>
              </label>
              <select
                value={entryFormData.examFeeName || ''}
                onChange={(e) => handleComponentChange(e.target.value)}
                className="w-full p-2.5 bg-cyan-50/60 border border-cyan-300 rounded-xl text-slate-900 font-bold focus:border-cyan-500 focus:outline-none shadow-2xs cursor-pointer"
                required
              >
                <option value="">-- Select Exam Fee Type ({feeComponents.length}) --</option>
                {feeComponents.map((component, idx) => (
                  <option key={`${component.feeType}-${idx}`} value={component.feeType}>
                    {component.feeType} (₹{Number(component.amount).toLocaleString('en-IN')})
                  </option>
                ))}
              </select>
            </div>

            {/* Amount */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5">
                Amount (₹) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                value={entryFormData.amount || ''}
                readOnly
                className="w-full p-2.5 bg-cyan-50/60 border border-cyan-200 rounded-xl text-slate-900 font-bold shadow-2xs cursor-not-allowed"
                placeholder="Auto-filled from fee type"
                required
              />
            </div>

            {/* Due Date */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5 flex items-center justify-between">
                <span>Due Date</span>
                <span className="text-[10px] text-slate-400 font-normal">Optional</span>
              </label>
              <input
                type="date"
                value={entryFormData.dueDate || ''}
                onChange={(e) => setEntryFormData({ ...entryFormData, dueDate: e.target.value })}
                className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 font-medium focus:border-blue-500 focus:outline-none shadow-2xs cursor-pointer"
              />
            </div>

            {/* Fine (Auto-adds to Total) */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5 flex items-center justify-between">
                <span>Fine (₹)</span>
                <span className="text-[10px] text-rose-500 font-bold">+ Auto-adds to Total</span>
              </label>
              <input
                type="number"
                value={entryFormData.fine || ''}
                onChange={(e) => {
                  const fineVal = e.target.value;
                  const fineNum = parseFloat(fineVal) || 0;
                  const baseAmt = parseFloat(entryFormData.amount) || 0;
                  const total = baseAmt + fineNum;
                  const currentPaid = entryFormData.paidAmount !== undefined && entryFormData.paidAmount !== ''
                    ? parseFloat(entryFormData.paidAmount) || 0
                    : 0;
                  setEntryFormData(prev => ({
                    ...prev,
                    fine: fineVal,
                    totalAmount: String(total),
                    balance: String(Math.max(0, total - currentPaid))
                  }));
                }}
                className="w-full p-2.5 bg-white border border-rose-200 focus:border-rose-400 rounded-xl text-slate-800 font-bold focus:outline-none shadow-2xs"
                placeholder="0"
              />
              <div className="mt-1.5 p-1.5 bg-rose-50/80 border border-rose-100 rounded-lg flex items-center justify-between text-[11px]">
                <span className="text-slate-600 font-medium">Total with Fine:</span>
                <span className="text-rose-700 font-black">
                  ₹{((parseFloat(entryFormData.amount) || 0) + (parseFloat(entryFormData.fine) || 0)).toLocaleString('en-IN')}
                </span>
              </div>
            </div>

          </div>

          {/* ROW 3: Paid Amount, Balance, Payment Mode, Payment Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

            {/* Paid Amount */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5 flex items-center justify-between">
                <span>Paid Amount (₹) <span className="text-rose-500">*</span></span>
                <button
                  type="button"
                  onClick={() => {
                    const total = (parseFloat(entryFormData.amount) || 0) + (parseFloat(entryFormData.fine) || 0);
                    setEntryFormData(prev => ({
                      ...prev,
                      paidAmount: String(total),
                      balance: '0'
                    }));
                  }}
                  className="text-[10px] text-emerald-600 hover:text-emerald-800 font-bold cursor-pointer"
                >
                  Pay Full (₹{((parseFloat(entryFormData.amount) || 0) + (parseFloat(entryFormData.fine) || 0)).toLocaleString('en-IN')})
                </button>
              </label>
              <input
                type="number"
                onWheel={(event) => event.currentTarget.blur()}
                value={entryFormData.paidAmount !== undefined ? entryFormData.paidAmount : (entryFormData.amount || '')}
                onChange={(e) => {
                  const paid = e.target.value;
                  const total = (parseFloat(entryFormData.amount) || 0) + (parseFloat(entryFormData.fine) || 0);
                  const paidVal = paid === '' ? 0 : parseFloat(paid) || 0;
                  const bal = Math.max(0, total - paidVal);
                  setEntryFormData(prev => ({
                    ...prev,
                    paidAmount: paid,
                    balance: String(bal)
                  }));
                }}
                className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-bold focus:border-blue-500 focus:outline-none shadow-2xs"
                placeholder="e.g. 5000"
                required
              />
            </div>

            {/* Balance */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5 flex items-center justify-between">
                <span>Balance Due (₹)</span>
                <span className="text-[10px] text-amber-600 font-bold">Auto-calculated</span>
              </label>
              <input
                type="number"
                value={
                  entryFormData.balance !== undefined
                    ? entryFormData.balance
                    : String(Math.max(0, ((parseFloat(entryFormData.amount) || 0) + (parseFloat(entryFormData.fine) || 0)) - (parseFloat(entryFormData.paidAmount) || 0)))
                }
                readOnly
                className="w-full p-2.5 bg-amber-50/70 border border-amber-200 rounded-xl text-amber-950 font-black shadow-2xs cursor-not-allowed"
                placeholder="0"
              />
              <p className="text-[10px] text-slate-400 mt-1">Total (Base + Fine) − Paid</p>
            </div>

            {/* Payment Mode */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5">
                Payment Mode <span className="text-rose-500">*</span>
              </label>
              <select
                value={entryFormData.paymentMode || 'UPI'}
                onChange={(e) => setEntryFormData({ ...entryFormData, paymentMode: e.target.value })}
                className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 font-medium focus:border-blue-500 focus:outline-none shadow-2xs cursor-pointer"
                required
              >
                <option value="UPI">UPI / GPay / PhonePe</option>
                <option value="Online">Online NetBanking</option>
                <option value="Cash">Cash</option>
                <option value="Cheque">Cheque</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </div>

            {/* Payment Date */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5">
                Payment Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={entryFormData.paymentDate || new Date().toISOString().split('T')[0]}
                onChange={(e) => setEntryFormData({ ...entryFormData, paymentDate: e.target.value })}
                className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 font-medium focus:border-blue-500 focus:outline-none shadow-2xs cursor-pointer"
                required
              />
            </div>

          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-700 font-bold mb-1.5">Receipt No. (optional)</label>
              <input
                type="text"
                value={entryFormData.receiptNo || ''}
                onChange={(e) => setEntryFormData({ ...entryFormData, receiptNo: e.target.value })}
                className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 font-medium focus:border-blue-500 focus:outline-none shadow-2xs"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1.5">Transaction Ref No.</label>
              <input
                type="text"
                value={entryFormData.referenceNo || ''}
                onChange={(e) => setEntryFormData({ ...entryFormData, referenceNo: e.target.value })}
                className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 font-medium focus:border-blue-500 focus:outline-none shadow-2xs"
                placeholder="TXN1234567890"
              />
            </div>
          </div>

          {/* ROW 3 cont: UPI ID & Account Holder Name optional */}
          {['UPI', 'Online', 'Bank Transfer'].includes(entryFormData.paymentMode) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-indigo-50/50 border border-indigo-100">
              <div>
                <label className="block text-slate-700 font-bold mb-1.5 flex items-center justify-between">
                  <span>UPI ID</span>
                  <span className="text-[10px] text-indigo-500 font-bold">Optional</span>
                </label>
                <input
                  type="text"
                  value={entryFormData.upiId || ''}
                  onChange={(e) => setEntryFormData({ ...entryFormData, upiId: e.target.value })}
                  className="w-full p-2.5 bg-white border border-indigo-200 rounded-xl text-slate-800 font-medium focus:border-indigo-400 focus:outline-none shadow-2xs"
                  placeholder="e.g. student@okicici"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-bold mb-1.5 flex items-center justify-between">
                  <span>Account Holder Name</span>
                  <span className="text-[10px] text-indigo-500 font-bold">Optional</span>
                </label>
                <input
                  type="text"
                  value={entryFormData.accountHolderName || ''}
                  onChange={(e) => setEntryFormData({ ...entryFormData, accountHolderName: e.target.value })}
                  className="w-full p-2.5 bg-white border border-indigo-200 rounded-xl text-slate-800 font-medium focus:border-indigo-400 focus:outline-none shadow-2xs"
                  placeholder="Account holder's full name"
                />
              </div>
            </div>
          )}

          {/* ACTION BUTTONS */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="submit"
              className="flex items-center justify-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-md shadow-blue-500/20 transition-all text-xs cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Save Exam Entry</span>
            </button>
          </div>

        </form>

      </div>

      {/* BELOW: ADDED STUDENTS & COLLECTIONS LIST */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span>📋 Added Exam Fee Students & Collections</span>
              <span className="text-xs bg-purple-100 text-purple-700 px-2.5 py-0.5 rounded-full font-bold">
                {searchedExamRecords.length} / {examRecords.length} Records
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Live list of all students with exam fee collections recorded. Newly saved students appear right at the top.
            </p>
          </div>

          {/* Search and Filters: Department, Year, Batch */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-52">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search student / roll..."
                value={tableSearchTerm}
                onChange={(e) => setTableSearchTerm(e.target.value)}
                className="w-full pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none transition-all shadow-2xs"
              />
              {tableSearchTerm && (
                <button
                  type="button"
                  onClick={() => setTableSearchTerm('')}
                  className="absolute right-2.5 top-1.5 text-xs text-slate-400 hover:text-slate-600 font-bold"
                  title="Clear search"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Department Filter */}
            <select
              value={tableDeptFilter}
              onChange={(e) => setTableDeptFilter(e.target.value)}
              className="py-1.5 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
            >
              <option value="All">All Depts</option>
              {adminDepartments.map(d => (
                <option key={d._id || d.code || d.name} value={d.name}>
                  {d.name} {d.code ? `(${d.code})` : ''}
                </option>
              ))}
            </select>

            {/* Year Filter */}
            <select
              value={tableYearFilter}
              onChange={(e) => setTableYearFilter(e.target.value)}
              className="py-1.5 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
            >
              <option value="All">All Years</option>
              <option value="I">I Year</option>
              <option value="II">II Year</option>
              <option value="III">III Year</option>
            </select>

            {/* Semester Filter */}
            <select
              value={tableSemFilter}
              onChange={(e) => setTableSemFilter(e.target.value)}
              className="py-1.5 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
            >
              <option value="All">All Sems</option>
              <option value="1">1st Sem</option>
              <option value="2">2nd Sem</option>
              <option value="3">3rd Sem</option>
              <option value="4">4th Sem</option>
              <option value="5">5th Sem</option>
              <option value="6">6th Sem</option>
            </select>

            {/* Batch Filter */}
            <select
              value={tableBatchFilter}
              onChange={(e) => setTableBatchFilter(e.target.value)}
              className="py-1.5 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
            >
              <option value="All">All Batches</option>
              {availableBatches.map(b => (
                <option key={b} value={b}>{b.replace('-', '–')}</option>
              ))}
            </select>

            <select
              value={tableScholarshipFilter}
              onChange={(e) => setTableScholarshipFilter(e.target.value)}
              aria-label="Filter exam records by scholarship application"
              className="py-1.5 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
            >
              <option value="All">All Scholarships</option>
              <option value="Applied">Applied</option>
              <option value="Not Applied">Not Applied</option>
            </select>
          </div>
        </div>

        {searchedExamRecords.length === 0 ? (
          <div className="p-8 text-center text-slate-400 border border-dashed border-slate-200 rounded-2xl">
            <User className="w-8 h-8 mx-auto mb-2 opacity-40 text-purple-500" />
            <p className="text-xs font-semibold text-slate-600">
              {tableSearchTerm ? 'No students match your search query' : 'No exam fee entries added yet'}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {tableSearchTerm ? 'Try typing a different name or registration number' : 'Select a student above and click "Save Exam Entry" to record collections.'}
            </p>
          </div>
        ) : (
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full min-w-[1250px] text-left text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200 text-[11px]">
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3">Student Name</th>
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3">Year</th>
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3">Sem</th>
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3">Course</th>
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3">Fee Components</th>
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3 text-right">Base Amount</th>
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3 text-right">Total Payable</th>
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3 text-right">Paid Amount</th>
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3 text-right">Balance Due</th>
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3 text-center">Status</th>
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3">Due Date</th>
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3">Payment Date</th>
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {searchedExamRecords.map((r, i) => {
                  const sectionKey = 'exam';
                  const sectionBreakdown = r.feeBreakdown?.[sectionKey] || {};
                  const fineVal = Number(r.fine) || 0;
                  const totalVal = Number(sectionBreakdown.total ?? r.totalFee ?? ((Number(r.paidFee) || 0) + (Number(r.pendingFee) || 0)) ?? 0);
                  const paidVal = getSectionFeeAmounts(r, sectionKey).paid;
                  const pendVal = Math.max(0, totalVal - paidVal);
                  const baseVal = r.baseAmount !== undefined ? Number(r.baseAmount) : Math.max(0, totalVal - fineVal);
                  const sectionItems = getSectionItems(r, sectionKey).filter(item => !isHiddenFeeTableItem(item));

                  return (
                    <tr key={i} className="hover:bg-purple-50/40 transition-colors">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-purple-100 text-purple-700 font-bold flex items-center justify-center text-[11px] shrink-0">
                            {(r.name || 'S').charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <span className="font-bold text-slate-900 block">{r.name}</span>
                            <span className="text-[10px] text-slate-400">{r.regNo || r.registerNumber || r.studentId || r.id}</span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-600">{getStudentYear(r)}</td>
                      <td className="py-3 px-3 text-slate-600">{getStudentSemester(r)}</td>
                      <td className="py-3 px-3 text-slate-600">{r.course || 'Degree'}</td>
                      <td className="py-3 px-3">
                        {sectionItems.length > 0 ? (
                          <div className="flex flex-col gap-0.5 max-w-[190px]">
                            {sectionItems.slice(0, 2).map((item, idx) => (
                              <span key={idx} className="text-[10px] text-slate-600 truncate" title={`${item.feeType} · ₹${Number(item.amount).toLocaleString('en-IN')}`}>
                                {item.feeType} · ₹{Number(item.amount).toLocaleString('en-IN')}
                              </span>
                            ))}
                            {sectionItems.length > 2 && (
                              <span className="text-[10px] text-purple-600 font-bold">+{sectionItems.length - 2} more</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-400">Exam Fees</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-slate-800">₹{baseVal.toLocaleString('en-IN')}</td>
                      <td className="py-3 px-3 text-right font-black text-slate-900">₹{totalVal.toLocaleString('en-IN')}</td>
                      <td className="py-3 px-3 text-right font-bold text-emerald-600">₹{paidVal.toLocaleString('en-IN')}</td>
                      <td className="py-3 px-3 text-right font-bold text-amber-600">
                        {pendVal === 0 ? '₹0' : `₹${pendVal.toLocaleString('en-IN')}`}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {(() => {
                          const itemStatus = (paidVal > 0 && pendVal <= 0) ? 'Paid' : (paidVal > 0 ? 'Partial' : 'Pending');
                          return (
                            <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${itemStatus === 'Paid'
                              ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                              : itemStatus === 'Partial'
                                ? 'bg-blue-100 text-blue-700 border border-blue-200'
                                : 'bg-amber-100 text-amber-700 border border-amber-200'
                              }`}>
                              {itemStatus}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="py-3 px-3 text-slate-500 text-[11px]">{r.dueDate || '—'}</td>
                      <td className="py-3 px-3 text-slate-500 text-[11px]">{r.lastPaymentDate || r.paymentDate || '—'}</td>
                      <td className="py-3 px-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDownloadReceipt(r)}
                            className="px-2.5 py-1 bg-purple-50 hover:bg-purple-100 text-purple-700 hover:text-purple-800 border border-purple-200 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer shadow-2xs"
                            title="Download / Print Bill"
                          >
                            <Download className="w-3 h-3" />
                            <span>Bill</span>
                          </button>
                          {onDeleteRecord && (
                            <button
                              type="button"
                              onClick={() => onDeleteRecord(r)}
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Delete Collection Record"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-rose-500 hover:text-rose-600" />
                            </button>
                          )}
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
  );
}
