import React, { useState, useEffect, useMemo } from 'react';
import { API_BASE } from '../apiConfig';
import { getCollegeLogoHtml } from './CollegeLogo';
import { Bus, Save, User, CreditCard, Clock, AlertCircle, Search, Gauge, Fuel, Download, Printer, Trash2 } from 'lucide-react';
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
import { findFeeComponent, getSectionItems, isHiddenFeeTableItem, getCurrentBillSectionItems } from '../utils/feeComponentUtils';
import { printFeeReceipt } from '../utils/feeReceiptPrint';
import FeeComponentsManager from './FeeComponentsManager';
import SearchableFeeComponent from './SearchableFeeComponent';

export default function TransportFeesManagement({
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
      .catch(err => console.warn('Could not fetch admin departments in transport fees:', err));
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
      const baseAmt = parseFloat(entryFormData.amount) || 800;
      const fineAmt = parseFloat(entryFormData.fine) || 0;
      const total = baseAmt + fineAmt;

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
        amount: prev.amount || '800',
        totalAmount: String(total),
        paidAmount: prev.paidAmount !== undefined ? prev.paidAmount : '0',
        balance: String(Math.max(0, total - (parseFloat(prev.paidAmount) || 0)))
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
      transportFeeName: selectedName,
      amount: String(amountValue),
      totalAmount: String(total),
      paidAmount: '0',
      balance: String(total)
    }));
  };

  useEffect(() => {
    if (feeComponents.length === 0) return;
    if (entryFormData.transportFeeName) return;
    const first = feeComponents[0];
    const baseAmount = entryFormData.amount === '' || entryFormData.amount === undefined || entryFormData.amount === null
      ? Number(first.amount) || 0
      : Number(entryFormData.amount) || 0;
    const fineValue = parseFloat(entryFormData.fine) || 0;
    setEntryFormData(prev => ({
      ...prev,
      transportFeeName: first.feeType,
      amount: String(baseAmount),
      totalAmount: String(baseAmount + fineValue)
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feeComponents]);

  const matchesFeeSection = (record, sectionKey) => {
    if (!record) return false;
    const feeType = String(record.feeType || '').toLowerCase();
    const breakdown = record.feeBreakdown || {};

    if (sectionKey === 'transport') {
      return !feeType || feeType.includes('transport') || !!breakdown.transport || record.routeStop !== undefined || record.vehicleNo !== undefined || record.driverName !== undefined;
    }

    if (sectionKey === 'exam') {
      return feeType.includes('exam') || !!breakdown.exam || record.examFee !== undefined || record.examAmount !== undefined;
    }

    if (sectionKey === 'tuition') {
      return feeType.includes('tuition') || !!breakdown.tuition || record.baseAmount !== undefined || record.uniformFee !== undefined || record.bookFee !== undefined;
    }

    return false;
  };

  // Filter transport fee records to list added students
  const transportRecords = (recordsList || []).filter(r =>
    matchesFeeSection(r, 'transport') &&
    (getSectionFeeAmounts(r, 'transport').paid > 0 || getSectionFeeAmounts(r, 'transport').total > 0)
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

  // Filtered transport records based on table search query and filters
  const searchedTransportRecords = transportRecords.filter(r => {
    const term = (tableSearchTerm || '').toLowerCase().trim();
    const matchesSearch = !term || (
      (r.name && r.name.toLowerCase().includes(term)) ||
      (r.regNo && r.regNo.toLowerCase().includes(term)) ||
      (r.rollNo && r.rollNo.toLowerCase().includes(term)) ||
      (r.id && r.id.toLowerCase().includes(term)) ||
      (r.course && r.course.toLowerCase().includes(term)) ||
      (r.vehicleNo && r.vehicleNo.toLowerCase().includes(term)) ||
      (r.routeStop && r.routeStop.toLowerCase().includes(term)) ||
      (r.status && r.status.toLowerCase().includes(term))
    );
    let matchesDept = true;
    if (tableDeptFilter !== 'All') {
      const fDept = tableDeptFilter.toLowerCase().trim();
      const rCourse = String(r.course || '').toLowerCase().trim();
      const rDept = String(r.department || '').toLowerCase().trim();

      const isCommerceFilter = fDept.includes('commerce') || fDept === 'b.com' || fDept === 'c';
      const isCSFilter = fDept.includes('computer') || fDept === 'cs' || fDept.includes('science');

      const isCommerceStudent = rDept.includes('commerce') || rCourse.includes('commerce') || rDept.includes('b.com') || rCourse.includes('b.com');
      const isCSStudent = (rDept.includes('computer') || rCourse.includes('computer') || rDept.includes('cs') || rCourse.includes('cs')) && !isCommerceStudent;

      if (isCommerceFilter) {
        matchesDept = isCommerceStudent;
      } else if (isCSFilter) {
        matchesDept = isCSStudent;
      } else {
        matchesDept = rDept.includes(fDept) || rCourse.includes(fDept) || (fDept.length >= 4 && (fDept.includes(rDept) || fDept.includes(rCourse)));
      }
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
    const feeSection = breakdown.transport || { total: safeNumber(r.totalFee, 0), paid: safeNumber(r.paidFee, 0), pending: safeNumber(r.pendingFee, 0) };
    const sectionTotalFee = safeNumber(feeSection.total ?? r.totalFee ?? 0, 0);
    const sectionPaidFee = getSectionFeeAmounts(r, 'transport').paid;
    const sectionPendingFee = Math.max(0, sectionTotalFee - sectionPaidFee);
    const receiptNo = safeText(r.receiptNo, '');
    const txnRef = safeText(r.referenceNo || r.paymentRef || r.transactionRef || r.paymentRefNo, '');
    const payMode = safeText(r.paymentMode, 'UPI');
    const payDate = safeText(r.lastPaymentDate || r.paymentDate, new Date().toISOString().split('T')[0]);
    // Print only the items collected in the current bill. Past bill payments stay
    // stored on the record but are never shown on this receipt.
    const currentBillItems = getCurrentBillSectionItems(r, 'transport').filter(item => Number(item.paid || 0) > 0);
    const breakdownRows = currentBillItems.length > 0
      ? currentBillItems.map(item => {
        const rowTotal = Number(item.amount ?? item.total ?? item.paid ?? 0);
        const rowPaid = Number(item.paid) || 0;
        return {
          label: item.feeType || 'Transport Fees',
          section: 'Transport Fees',
          total: rowTotal,
          paid: rowPaid,
          pending: Math.max(0, rowTotal - rowPaid),
          dueDate: item.dueDate || r.dueDate || '—'
        };
      })
      : [{
        label: `Transport Fees${r.routeStop ? ` (${r.routeStop})` : ''}`,
        section: '',
        total: sectionTotalFee,
        paid: sectionPaidFee,
        pending: sectionPendingFee,
        dueDate: r.dueDate || '—'
      }];
    const totalFee = currentBillItems.length > 0
      ? breakdownRows.reduce((sum, row) => sum + row.total, 0)
      : sectionTotalFee;
    const paidFee = currentBillItems.length > 0
      ? breakdownRows.reduce((sum, row) => sum + row.paid, 0)
      : sectionPaidFee;
    const pendingFee = currentBillItems.length > 0
      ? breakdownRows.reduce((sum, row) => sum + row.pending, 0)
      : sectionPendingFee;
    const statusLabel = paidFee > 0 && pendingFee <= 0 ? 'Fully Paid' : paidFee > 0 ? 'Partial / Pending' : 'Pending';

    const metaItems = [
      ['Payment Date', payDate],
      ['Student Name', studentName],
      ['Reg No', rollNo],
      ['Department', dept],
      ['Payment Mode', payMode],
      ['Status', statusLabel],
      ['Receipt No', receiptNo],
      ['Transaction Ref', txnRef]
    ].filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '');

    printFeeReceipt({
      receiptNo,
      rollNo,
      logoHtml: getCollegeLogoHtml(38),
      metaItems,
      breakdownRows,
      displayTotalFee: totalFee,
      effectivePaidFee: paidFee,
      pendingAmount: pendingFee,
      paperMode: 'A6',
      badgeText: 'Total Fees',
      affiliationText: 'Vellalankulam, Tenkasi • Official Fee Receipt',
      signerTitle: 'Cashier / Finance Officer'
    });
  };

  return (
    <div className="space-y-6">

      <FeeComponentsManager
        category="transport"
        user={user}
        accent="emerald"
        onComponentsLoaded={setFeeComponents}
      />

      {/* FORM CARD */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">

        {/* Header */}
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-200">
            <Bus className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
              Add Transport Fee Entry
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select student from dropdown to auto-fill details, route assignment, fine additions, and balance.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveEntrySubmit} className="space-y-5 text-xs">

          {/* ROW 1: Student, Reg No., Department, Year, Sem, Batch */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-4">

            {/* Student Dropdown */}
            <div className="lg:col-span-2">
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
                    className="w-full pl-8 pr-7 py-2 bg-white border border-emerald-300 rounded-xl text-slate-800 text-[11px] placeholder-slate-400 focus:outline-none focus:border-emerald-500 shadow-2xs"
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
                    <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-emerald-200 rounded-xl shadow-lg max-h-52 overflow-y-auto">
                      {filteredStudentOptions.length === 0 ? (
                        <div className="px-3 py-2 text-[11px] text-slate-400 italic">No students match "{studentSearchTerm}"</div>
                      ) : (
                        filteredStudentOptions.map((s, idx) => (
                          <button
                            key={s.mongoId || s._id || idx}
                            type="button"
                            onMouseDown={(e) => { e.preventDefault(); handleStudentSelect(s.mongoId || s._id || s.regNo || s.rollNo || s.id); setStudentSearchTerm(''); }}
                            className="w-full text-left px-3 py-2 hover:bg-emerald-50 text-[11px] border-b border-slate-100 last:border-0 cursor-pointer"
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
                    <div className="mt-1.5 flex items-center gap-1.5 px-2 py-1 bg-emerald-50 border border-emerald-200 rounded-lg">
                      <span className="text-[11px] font-bold text-emerald-800">{entryFormData.studentName}</span>
                      <span className="text-[10px] text-emerald-500">({entryFormData.regNo})</span>
                      <button type="button" onClick={() => { handleStudentSelect(''); setStudentSearchTerm(''); }} className="ml-auto text-emerald-400 hover:text-red-500 text-xs font-bold">✕</button>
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

          <div className="pt-2">
            <label className="block text-slate-700 font-bold mb-1 flex items-center justify-between sm:w-64">
              <span>Due Date</span>
              <span className="text-[10px] text-slate-400 font-normal">Optional</span>
            </label>
            <input
              type="date"
              value={entryFormData.dueDate || ''}
              onChange={(e) => setEntryFormData({ ...entryFormData, dueDate: e.target.value })}
              className="w-full sm:w-64 p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 font-medium focus:border-emerald-500 focus:outline-none shadow-2xs cursor-pointer"
            />
          </div>

          {/* Fee Type / Location based component */}
          <div>
            <label htmlFor="transport-fee-type" className="block text-slate-700 font-bold mb-1.5 flex items-center justify-between sm:w-96">
              <span>Fee Type / Location <span className="text-rose-500">*</span></span>
              <span className="text-[10px] text-emerald-600 font-bold">Auto-fills amount</span>
            </label>
            <SearchableFeeComponent
              id="transport-fee-type"
              containerClassName="w-full sm:w-96"
              value={entryFormData.transportFeeName || ''}
              onChange={handleComponentChange}
              inputClassName="w-full p-2.5 pr-9 bg-emerald-50/60 border border-emerald-300 rounded-xl text-slate-900 font-bold focus:border-emerald-500 focus:outline-none shadow-2xs"
              placeholder={`-- Select Transport Fee / Location (${feeComponents.length}) --`}
              options={[...feeComponents].sort((a, b) => a.feeType.localeCompare(b.feeType, 'en', { numeric: true, sensitivity: 'base' })).map(component => ({
                value: component.feeType,
                label: `${component.feeType} (₹${Number(component.amount).toLocaleString('en-IN')})`
              }))}
              required
            />
          </div>

          {/* ROW 3: Base Amount, Fine, Paid Amount, Balance */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

            {/* Amount */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5">
                Amount (₹) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                value={entryFormData.amount || ''}
                readOnly
                className="w-full p-2.5 bg-emerald-50/60 border border-emerald-200 rounded-xl text-slate-900 font-bold shadow-2xs cursor-not-allowed"
                placeholder="Auto-filled from transport fee"
                required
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
                placeholder="e.g. 800"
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

          </div>

          {/* ROW 4: Payment Mode, Payment Date, UPI optional */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                <option value="Cash">Cash at Bus Office</option>
                <option value="Bank">Bank Challan</option>
              </select>
            </div>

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

          {/* UPI ID & Account Holder Name (Optional) */}
          {['UPI', 'Online', 'Bank'].includes(entryFormData.paymentMode) && (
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

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="flex items-center justify-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-md shadow-blue-500/20 transition-all text-xs cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Save Transport Entry</span>
            </button>
          </div>

        </form>

      </div>

      {/* BELOW: ADDED STUDENTS & COLLECTIONS LIST */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span>📋 Added Transport Fee Students & Collections</span>
              <span className="text-xs bg-emerald-100 text-emerald-700 px-2.5 py-0.5 rounded-full font-bold">
                {searchedTransportRecords.length} / {transportRecords.length} Records
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Live list of all students with transport collections recorded and route details.
            </p>
          </div>

          {/* Search and Filters: Department, Year, Batch */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-52">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search student, route, or vehicle..."
                value={tableSearchTerm}
                onChange={(e) => setTableSearchTerm(e.target.value)}
                className="w-full pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:border-emerald-500 focus:outline-none transition-all shadow-2xs"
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
              className="py-1.5 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white focus:border-emerald-500 focus:outline-none cursor-pointer"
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
              className="py-1.5 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white focus:border-emerald-500 focus:outline-none cursor-pointer"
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
              className="py-1.5 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white focus:border-emerald-500 focus:outline-none cursor-pointer"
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
              className="py-1.5 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white focus:border-emerald-500 focus:outline-none cursor-pointer"
            >
              <option value="All">All Batches</option>
              {availableBatches.map(b => (
                <option key={b} value={b}>{b.replace('-', '–')}</option>
              ))}
            </select>

            <select
              value={tableScholarshipFilter}
              onChange={(e) => setTableScholarshipFilter(e.target.value)}
              aria-label="Filter transport records by scholarship application"
              className="py-1.5 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white focus:border-emerald-500 focus:outline-none cursor-pointer"
            >
              <option value="All">All Scholarships</option>
              <option value="Applied">Applied</option>
              <option value="Not Applied">Not Applied</option>
            </select>
          </div>
        </div>

        {searchedTransportRecords.length === 0 ? (
          <div className="p-8 text-center text-slate-400 border border-dashed border-slate-200 rounded-2xl">
            <User className="w-8 h-8 mx-auto mb-2 opacity-40 text-emerald-500" />
            <p className="text-xs font-semibold text-slate-600">
              {tableSearchTerm ? 'No students match your search query' : 'No transport entries added yet'}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {tableSearchTerm ? 'Try typing a different name, registration number, or vehicle' : 'Select a student above and click "Save Transport Entry" to record collections.'}
            </p>
          </div>
        ) : (
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full min-w-[1200px] text-left text-xs">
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
                {searchedTransportRecords.map((r, i) => {
                  const sectionKey = 'transport';
                  const sectionAmounts = getSectionFeeAmounts(r, sectionKey);
                  const fineVal = Number(r.fine) || 0;
                  const totalVal = sectionAmounts.total > 0 ? sectionAmounts.total : sectionAmounts.paid;
                  const paidVal = sectionAmounts.paid;
                  const pendVal = Math.max(0, totalVal - paidVal);
                  const baseVal = totalVal > 0 ? Math.max(0, totalVal - fineVal) : (Number(r.baseAmount) || 0);
                  const sectionItems = getSectionItems(r, sectionKey).filter(item => !isHiddenFeeTableItem(item));

                  return (
                    <tr key={i} className="hover:bg-emerald-50/40 transition-colors">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center text-[11px] shrink-0">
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
                              <span className="text-[10px] text-emerald-600 font-bold">+{sectionItems.length - 2} more</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-400">{r.routeStop || 'Transport Fees'}</span>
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
                            className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 hover:text-emerald-800 border border-emerald-200 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer"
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
