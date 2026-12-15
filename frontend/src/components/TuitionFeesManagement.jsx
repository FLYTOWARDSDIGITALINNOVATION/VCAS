import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { API_BASE } from '../apiConfig';
import { getCollegeLogoHtml } from './CollegeLogo';
import { getDepartmentFixedFee, getClusterSemFee, normalizeDepartmentCodeKey, UG_FEE_STRUCTURE, SCHOLARSHIP_SLABS } from './FeeStructureView';
import { FileText, Save, Info, Award, Building2, CheckCircle2, Sparkles, User, CreditCard, Clock, AlertCircle, Search, Download, Printer, Trash2 } from 'lucide-react';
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
import { getSectionItems, isHiddenFeeTableItem } from '../utils/feeComponentUtils';
import { A6_RECEIPT_PRINT_STYLES } from '../utils/receiptPrintStyles';

export default function TuitionFeesManagement({
  entryFormData,
  setEntryFormData,
  handleSaveEntrySubmit,
  studentOptions = [],
  recordsList = [],
  onDeleteRecord
}) {
  const [feeComponent, setFeeComponent] = useState('Sem1');
  const [concessionCategory, setConcessionCategory] = useState('none');
  const [isCustomStudent, setIsCustomStudent] = useState(false);
  const [adminDepartments, setAdminDepartments] = useState([]);
  const [feeStructure, setFeeStructure] = useState({
    clusters: UG_FEE_STRUCTURE,
    scholarships: SCHOLARSHIP_SLABS
  });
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
      .catch(err => console.warn('Could not fetch admin departments in tuition fees:', err));
  }, []);

  useEffect(() => {
    const loadFeeStructure = () => {
      fetch(`${API_BASE}/fee-structure`)
        .then(res => res.json())
        .then(json => {
          if (json.success && json.data) {
            setFeeStructure({
              clusters: Array.isArray(json.data.clusters) && json.data.clusters.length > 0
                ? json.data.clusters
                : UG_FEE_STRUCTURE,
              scholarships: Array.isArray(json.data.scholarships) && json.data.scholarships.length > 0
                ? json.data.scholarships
                : SCHOLARSHIP_SLABS
            });
          }
        })
        .catch(err => console.warn('Could not fetch fee structure in tuition fees:', err));
    };
    loadFeeStructure();
    window.addEventListener('vcas_feestructure_updated', loadFeeStructure);
    window.addEventListener('storage', loadFeeStructure);
    return () => {
      window.removeEventListener('vcas_feestructure_updated', loadFeeStructure);
      window.removeEventListener('storage', loadFeeStructure);
    };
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

  const getDepartmentSelectionValue = (selectedDepartment) => {
    const raw = String(selectedDepartment || '').trim();
    if (!raw) return '';

    const normalizedRaw = normalizeDeptText(raw);
    if (normalizedRaw.includes('cfs') || normalizedRaw.includes('cafs') || normalizedRaw.includes('criminology') || normalizedRaw.includes('forensic')) {
      const cfsDept = (adminDepartments || []).find(d => {
        const n = normalizeDeptText(d.name);
        const c = normalizeDeptText(d.code);
        return n.includes('criminology') || n.includes('forensic') || c === 'cfs' || c === 'cafs';
      });
      return cfsDept?.name || cfsDept?.code || 'Criminology and Forensic Science';
    }

    const canonicalMap = {
      commerce: 'Commerce',
      bcom: 'Commerce',
      'b.com': 'Commerce',
      'b com': 'Commerce',
      computerscience: 'Computer Science',
      cs: 'Computer Science',
      'bsc computerscience': 'Computer Science',
      'bsc cs': 'Computer Science',
      artificialintelligence: 'Artificial Intelligence',
      ai: 'Artificial Intelligence',
      'bsc artificialintelligence': 'Artificial Intelligence',
      criminologyandforensicscience: 'Criminology and Forensic Science',
      criminology: 'Criminology and Forensic Science',
      forensicscience: 'Criminology and Forensic Science',
      cfs: 'Criminology and Forensic Science',
      cafs: 'Criminology and Forensic Science',
      management: 'Management',
      bba: 'Management',
      'business administration': 'Management',
      english: 'English',
      math: 'Mathematics',
      mathematics: 'Mathematics',
      physics: 'Physics',
      chemistry: 'Chemistry'
    };

    const explicitCanonical = canonicalMap[normalizedRaw];
    if (explicitCanonical) {
      const adminMatch = (adminDepartments || []).find(d => {
        const code = String(d.code || '').trim();
        const name = String(d.name || '').trim();
        const normalizedCode = normalizeDeptText(code);
        const normalizedName = normalizeDeptText(name);
        return (
          normalizedCode === normalizeDeptText(explicitCanonical) ||
          normalizedName === normalizeDeptText(explicitCanonical) ||
          normalizedCode === normalizedRaw ||
          normalizedName === normalizedRaw ||
          departmentMatches(name, explicitCanonical) ||
          departmentMatches(name, raw) ||
          departmentMatches(code, raw)
        );
      });
      return adminMatch?.name || adminMatch?.code || explicitCanonical;
    }

    const directMatch = (adminDepartments || []).find(d => {
      const code = String(d.code || '').trim();
      const name = String(d.name || '').trim();
      const normalizedCode = normalizeDeptText(code);
      const normalizedName = normalizeDeptText(name);
      return departmentMatches(code, raw) || departmentMatches(name, raw) || normalizedCode === normalizedRaw || normalizedName === normalizedRaw || (normalizedCode.length >= 3 && normalizedCode.includes(normalizedRaw)) || (normalizedName.length >= 3 && normalizedName.includes(normalizedRaw));
    });

    return directMatch?.name || directMatch?.code || raw;
  };

  useEffect(() => {
    if (adminDepartments.length === 0) return;
    const currentDept = entryFormData.department || entryFormData.course;
    if (!currentDept) return;
    const alreadyExact = adminDepartments.some(
      d => (d.name || d.code || 'UG Program') === currentDept
    );
    if (alreadyExact) return;
    const resolved = getDepartmentSelectionValue(currentDept);
    const resolvedMatchesAdmin = adminDepartments.some(
      d => (d.name || d.code || 'UG Program') === resolved
    );
    if (resolvedMatchesAdmin && resolved !== entryFormData.department) {
      setEntryFormData(prev => ({
        ...prev,
        department: resolved,
        course: getCourseCodeFromDepartment(resolved)
      }));
    }
  }, [adminDepartments]);

  const calculateTuitionAmount = useCallback((targetDept, component, concession, academicYear = 'I') => {
    const fixedInfo = getDepartmentFixedFee(targetDept);
    const targetKey = normalizeDepartmentCodeKey(targetDept);
    const configuredCluster = feeStructure.clusters.find(cluster =>
      normalizeDepartmentCodeKey(cluster.cluster) === targetKey ||
      cluster.departments?.some(dep => normalizeDepartmentCodeKey(dep) === targetKey)
    ) || fixedInfo;
    const enroll1Fee = Number(
      configuredCluster?.enroll1Fee ??
      configuredCluster?.enrollmentFee ??
      fixedInfo?.enroll1Fee ??
      fixedInfo?.enrollmentFee ??
      0
    ) || 0;
    const enroll2Fee = Number(
      configuredCluster?.enroll2Fee ??
      fixedInfo?.enroll2Fee ??
      0
    ) || 0;
    const registrationFee = Number(configuredCluster?.registrationFee ?? fixedInfo.registrationFee);
    const scholarship = feeStructure.scholarships.find(slab => slab.id === concession);
    const payableForSemester = semester => {
      const base = getClusterSemFee(configuredCluster, semester);
      const configuredAmount = scholarship?.[`sem${semester}`];
      if (configuredAmount !== null && configuredAmount !== undefined && configuredAmount !== '') {
        return Math.min(base, Math.max(0, Number(configuredAmount) || 0));
      }
      if (scholarship?.discountPercent !== null && scholarship?.discountPercent !== undefined) {
        return Math.max(0, base * (1 - Number(scholarship.discountPercent) / 100));
      }
      return concession === 'special_scholar' ? Math.max(0, base - 5000) : base;
    };

    if (component === 'Enrollment1') return enroll1Fee;
    if (component === 'Enrollment2') return enroll2Fee;
    if (component === 'Enrollment') return enroll1Fee + enroll2Fee;
    if (component === 'Reg') return registrationFee;
    if (component === 'FullYear') {
      const firstSemester = academicYear === 'II' ? 3 : academicYear === 'III' ? 5 : 1;
      const semesterTotal = payableForSemester(firstSemester) + payableForSemester(firstSemester + 1);
      return semesterTotal + (firstSemester === 1 ? enroll1Fee + enroll2Fee + registrationFee : 0);
    }
    const semester = Number(String(component).replace('Sem', ''));
    return semester >= 1 && semester <= 6 ? payableForSemester(semester) : 0;
  }, [feeStructure.clusters, feeStructure.scholarships]);

  // Auto-calculate fee using the synchronized department and scholarship schedules.
  const handleCalculateFee = (selectedCourse, component, concession, explicitDepartment = null) => {
    const targetDept = explicitDepartment || entryFormData.department || selectedCourse;
    const total = calculateTuitionAmount(targetDept, component, concession, entryFormData.year);
    const uniformNum = parseFloat(entryFormData.uniformFee) || 0;
    const bookNum = parseFloat(entryFormData.bookFee) || 0;
    const fineNum = parseFloat(entryFormData.fine) || 0;
    const grandTotal = total + uniformNum + bookNum + fineNum;
    const currentPaid = entryFormData.paidAmount !== undefined && entryFormData.paidAmount !== '' && entryFormData.paidAmount !== '0'
      ? parseFloat(entryFormData.paidAmount) || 0
      : 0;
    setEntryFormData(prev => ({
      ...prev,
      course: selectedCourse,
      department: explicitDepartment || prev.department || selectedCourse,
      amount: String(total),
      totalAmount: String(grandTotal),
      paidAmount: prev.paidAmount !== undefined && prev.paidAmount !== '' && prev.paidAmount !== '0' ? prev.paidAmount : '0',
      balance: String(Math.max(0, grandTotal - currentPaid))
    }));
  };

  useEffect(() => {
    const targetDept = entryFormData.department || entryFormData.course;
    if (!targetDept) return;

    const amount = calculateTuitionAmount(
      targetDept,
      feeComponent,
      concessionCategory,
      entryFormData.year
    );
    setEntryFormData(prev => {
      const total = amount +
        (parseFloat(prev.uniformFee) || 0) +
        (parseFloat(prev.bookFee) || 0) +
        (parseFloat(prev.fine) || 0);
      const paid = parseFloat(prev.paidAmount) || 0;
      return {
        ...prev,
        amount: String(amount),
        totalAmount: String(total),
        balance: String(Math.max(0, total - paid))
      };
    });
  }, [
    calculateTuitionAmount,
    concessionCategory,
    entryFormData.course,
    entryFormData.department,
    entryFormData.year,
    feeComponent,
    setEntryFormData
  ]);

  const onCourseChange = (e) => {
    const department = e.target.value;
    const course = getCourseCodeFromDepartment(department);
    setEntryFormData(prev => ({
      ...prev,
      course,
      department
    }));
    handleCalculateFee(course, feeComponent, concessionCategory, department);
  };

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

  const onComponentChange = (e) => {
    const comp = e.target.value;
    setFeeComponent(comp);
    const componentName = comp === 'Enrollment1'
      ? 'Enrollment Fee 1'
      : comp === 'Enrollment2'
        ? 'Enrollment Fee 2'
        : comp === 'Enrollment'
          ? 'Enrollment Fee'
          : comp === 'Reg'
            ? 'Registration Fee'
            : comp === 'FullYear'
              ? 'Full Academic Year'
              : `Semester ${Number(String(comp).replace('Sem', ''))} Fee`;
    setEntryFormData(prev => ({ ...prev, tuitionFeeName: componentName }));
    handleCalculateFee(entryFormData.course || 'B.Com', comp, concessionCategory, entryFormData.department || entryFormData.course || 'B.Com');
  };

  const onConcessionChange = (e) => {
    const conc = e.target.value;
    setConcessionCategory(conc);
    const scholarship = feeStructure.scholarships.find(slab => slab.id === conc);
    setEntryFormData(prev => ({
      ...prev,
      tuitionScholarshipId: conc,
      tuitionScholarshipLabel: scholarship?.criteria || '',
      tuitionScholarshipPercent: scholarship?.discountPercent ?? null
    }));
    handleCalculateFee(entryFormData.course || 'B.Com', feeComponent, conc, entryFormData.department || entryFormData.course || 'B.Com');
  };

  // Resolve the assessed amount for a tuition fee component under the currently
  // selected department, scholarship slab and year so the dropdown can show
  // amounts like "Semester 1 Fee (₹10,000)" (same as misc fees "Lab Fees (₹2500)").
  const optionAmount = (component) =>
    Number(
      calculateTuitionAmount(
        entryFormData.department || entryFormData.course || 'B.Com',
        component,
        concessionCategory,
        entryFormData.year
      ) || 0
    );

  // Select student and auto-fill details
  const handleStudentSelect = (selectedKey) => {
    if (!selectedKey) {
      setEntryFormData(prev => ({
        ...prev,
        studentName: '',
        regNo: '',
        rollNo: '',
        studentKey: '',
        studentMongoId: '',
        batch: ''
      }));
      return;
    }

    const found = (studentOptions || []).find(s =>
      s.mongoId === selectedKey || s._id === selectedKey || s.regNo === selectedKey || s.rollNo === selectedKey || s.id === selectedKey || s.name === selectedKey
    );

    if (found) {
      const rawDept = found.department || found.course || '';
      const departmentValue = getDepartmentSelectionValue(rawDept);
      const selectedCourseCode = getCourseCodeFromDepartment(departmentValue);
      const studentYear = found.year || entryFormData.year || 'I';
      const calcAmt = calculateTuitionAmount(
        rawDept || departmentValue || selectedCourseCode,
        feeComponent,
        concessionCategory,
        studentYear
      );
      const uniformNum = parseFloat(entryFormData.uniformFee) || 0;
      const bookNum = parseFloat(entryFormData.bookFee) || 0;
      const fineNum = parseFloat(entryFormData.fine) || 0;
      const totalPayable = calcAmt + uniformNum + bookNum + fineNum;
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
        course: selectedCourseCode,
        department: departmentValue,
        batch: studentBatch,
        year: studentYear,
        sem: getStudentSemester(found),
        academicYear: found.academicYear || prev.academicYear || '2025 - 2026',
        amount: String(calcAmt),
        totalAmount: String(totalPayable),
        paidAmount: prev.paidAmount !== undefined && prev.paidAmount !== '' && prev.paidAmount !== '0' ? String(prev.paidAmount) : '0',
        balance: String(Math.max(0, totalPayable - currentPaid))
      }));
    }
  };

  const matchesFeeSection = (record, sectionKey) => {
    if (!record) return false;
    const feeType = String(record.feeType || record.feeCategory || '').toLowerCase();
    const breakdown = record.feeBreakdown || {};

    if (sectionKey === 'tuition') {
      // Must have been explicitly saved as a tuition entry:
      // has a baseAmount > 0, or has tuition breakdown data, or feeType says tuition/semester
      const hasTuitionBreakdown = breakdown.tuition && (Number(breakdown.tuition.total) > 0 || Number(breakdown.tuition.paid) > 0);
      const hasTuitionFeeType = feeType.includes('tuition') || feeType.includes('semester') || feeType.includes('course fee');
      const hasBaseAmount = Number(record.baseAmount) > 0;
      const hasPaid = Number(record.paidFee) > 0 || Number(breakdown.tuition?.paid) > 0;
      const hasReceiptOrRef = !!(record.receiptNo || record.referenceNo || record.paymentRef || record.lastPaymentDate);
      return hasTuitionBreakdown || hasTuitionFeeType || hasBaseAmount || hasPaid || hasReceiptOrRef;
    }

    if (sectionKey === 'exam') {
      return feeType.includes('exam') || !!breakdown.exam || record.examFee !== undefined || record.examAmount !== undefined;
    }

    if (sectionKey === 'transport') {
      return feeType.includes('transport') || !!breakdown.transport || record.routeStop !== undefined || record.vehicleNo !== undefined || record.driverName !== undefined;
    }

    return false;
  };

  // Keep unpaid tuition records visible so their annual fee and balance due are clear.
  const tuitionRecords = (recordsList || []).filter(r =>
    matchesFeeSection(r, 'tuition')
  );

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

  const getTuitionScholarshipDetails = (record, items) => {
    const tuitionSection = record.feeBreakdown?.tuition || {};
    const configuredScholarship = feeStructure.scholarships.find(
      slab => slab.id === tuitionSection.scholarshipId
    );
    const savedScholarshipLabel = tuitionSection.scholarshipLabel ||
      configuredScholarship?.criteria ||
      '';
    const savedPercentValue = tuitionSection.scholarshipPercent;
    const savedPercent = savedPercentValue !== null && savedPercentValue !== undefined && savedPercentValue !== ''
      ? Number(savedPercentValue)
      : null;
    const hasSavedScholarship = tuitionSection.scholarshipApplied ||
      (tuitionSection.scholarshipId && tuitionSection.scholarshipId !== 'none');

    if (hasSavedScholarship && savedPercent !== null && Number.isFinite(savedPercent) && savedPercent > 0) {
      const recordedBaseAmount = Number(record.baseAmount || 0);
      const expectedPayableAmount = savedPercent < 100
        ? recordedBaseAmount * (1 - savedPercent / 100)
        : 0;
      const matchesExpectedPayable = items.find(item => {
        const amount = Number(item.amount ?? item.total ?? 0);
        return expectedPayableAmount > 0 && Math.abs(amount - expectedPayableAmount) < 0.01;
      });
      const matchingItem = matchesExpectedPayable || items.find(item => {
        const amount = Number(item.amount ?? item.total ?? 0);
        return amount > 0 && recordedBaseAmount > amount;
      }) || items.find(item =>
        record.tuitionFeeName &&
        String(item.feeType || item.name || '').toLowerCase() === String(record.tuitionFeeName).toLowerCase()
      );

      if (matchingItem) {
        const payableAmount = Number(matchingItem.amount ?? matchingItem.total ?? 0);
        const baseAmount = recordedBaseAmount > payableAmount
          ? recordedBaseAmount
          : (savedPercent < 100 ? payableAmount / (1 - savedPercent / 100) : 0);
        return [{
          itemName: matchingItem.feeType || record.tuitionFeeName || tuitionSection.name || 'Tuition fee',
          baseAmount,
          payableAmount,
          reduction: baseAmount > 0 ? baseAmount - payableAmount : 0,
          percent: savedPercent,
          description: [savedScholarshipLabel, configuredScholarship?.detail].filter(Boolean).join(' — ')
        }];
      }
    }

    const details = items.flatMap(item => {
      const itemName = String(item?.feeType || item?.name || '');
      const semesterMatch = itemName.match(/semester\s*(\d+)/i);
      if (!semesterMatch) return [];

      const component = `Sem${semesterMatch[1]}`;
      const department = record.department || record.course;
      const baseAmount = calculateTuitionAmount(department, component, 'none', record.year);
      const payableAmount = Number(item.amount ?? item.total ?? 0);
      if (!baseAmount || payableAmount <= 0 || payableAmount >= baseAmount) return [];

      const matchesAmount = slab =>
        slab.id !== 'none' &&
        Math.abs(calculateTuitionAmount(department, component, slab.id, record.year) - payableAmount) < 0.01;
      const scholarship = configuredScholarship && matchesAmount(configuredScholarship)
        ? configuredScholarship
        : feeStructure.scholarships.find(matchesAmount);
      if (!scholarship) return [];

      const reduction = Math.max(0, baseAmount - payableAmount);
      const percent = scholarship.discountPercent !== null && scholarship.discountPercent !== undefined
        ? Number(scholarship.discountPercent)
        : Math.round((reduction / baseAmount) * 100);

      return [{
        itemName,
        baseAmount,
        payableAmount,
        reduction,
        percent,
        description: [scholarship.criteria, scholarship.detail].filter(Boolean).join(' — ')
      }];
    });

    if (details.length > 0) return details;
    if (
      !tuitionSection.scholarshipApplied &&
      (!tuitionSection.scholarshipId || tuitionSection.scholarshipId === 'none')
    ) return [];

    const percent = savedPercent;
    const reducedItem = items.find(item =>
      Number(item.amount ?? item.total ?? 0) > 0 &&
      Number(record.baseAmount || 0) > Number(item.amount ?? item.total ?? 0)
    );
    const netAmount = reducedItem
      ? Number(reducedItem.amount ?? reducedItem.total)
      : Number(record.baseAmount || 0);
    const hasPercent = percent !== null && Number.isFinite(percent) && percent > 0 && percent < 100;
    const baseAmount = reducedItem
      ? Number(record.baseAmount)
      : (hasPercent && netAmount > 0 ? netAmount / (1 - percent / 100) : 0);
    return [{
      itemName: reducedItem?.feeType || record.tuitionFeeName || tuitionSection.name || 'Tuition fee',
      baseAmount,
      payableAmount: netAmount,
      reduction: baseAmount > 0 ? baseAmount - netAmount : 0,
      percent,
      description: savedScholarshipLabel
    }];
  };

  // Filtered tuition records based on table search query and filters
  const searchedTuitionRecords = tuitionRecords.filter(r => {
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
    const hasDiscountedSemesterItem = getSectionItems(r, 'tuition').some(item => {
      const itemName = String(item?.feeType || item?.name || '');
      const semesterMatch = itemName.match(/semester\s*(\d+)/i);
      if (!semesterMatch) return false;
      const semesterComponent = `Sem${semesterMatch[1]}`;
      const amount = Number(item.amount ?? item.total ?? 0);
      const baseAmount = calculateTuitionAmount(
        r.department || r.course,
        semesterComponent,
        'none',
        r.year
      );
      return amount > 0 &&
        baseAmount > amount &&
        feeStructure.scholarships.some(slab =>
          slab.id !== 'none' &&
          Math.abs(calculateTuitionAmount(r.department || r.course, semesterComponent, slab.id, r.year) - amount) < 0.01
        );
    });
    const scholarshipApplied = hasScholarship(r) || hasDiscountedSemesterItem;
    const matchesScholarship = tableScholarshipFilter === 'All' ||
      (tableScholarshipFilter === 'Applied' ? scholarshipApplied : !scholarshipApplied);
    return matchesSearch && matchesDept && matchesYear && matchesSem && matchesBatch && matchesScholarship;
  });

  const handleDownloadReceipt = (r) => {
    if (!r) return;
    const printWin = window.open('', '_blank');
    if (!printWin) {
      alert('Please allow popups to download or print the tuition fee bill receipt.');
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

    const studentName = safeText(r.name || r.studentName, 'Unknown Student');
    const rollNo = safeText(r.regNo || r.registerNo || r.studentId || r.admNo || r.rollNo || r.id, 'N/A');
    const dept = safeText(r.department || r.course, 'UG Program');
    const breakdown = r.feeBreakdown || {
      tuition: { total: 0, paid: 0, pending: 0 },
      exam: { total: 0, paid: 0, pending: 0 },
      transport: { total: 0, paid: 0, pending: 0 }
    };
    // Prefer section breakdown for tuition, falling back through getSectionFeeAmounts
    const sectionAmounts = getSectionFeeAmounts(r, 'tuition');
    let totalFee = sectionAmounts.total;
    const paidFee = sectionAmounts.paid;
    const deptFixedTotal = getDepartmentFixedFee(dept).totalAnnualFee;

    // Repair legacy inflated 35,000 totals while keeping legitimate 27k/28k tuition totals
    if ((totalFee === 35000 || totalFee === 34050 || totalFee === 34850) && paidFee < totalFee) {
      totalFee = Math.max(deptFixedTotal, paidFee);
    } else if (totalFee <= 0 && paidFee > 0) {
      totalFee = Math.max(deptFixedTotal, paidFee);
    }

    const pendingFee = Math.max(0, totalFee - paidFee);
    const receiptNo = safeText(r.receiptNo, '');
    const txnRef = safeText(r.referenceNo || r.paymentRef || r.transactionRef || r.paymentRefNo, '');
    const payMode = safeText(r.paymentMode, 'UPI');
    const payDate = safeText(r.lastPaymentDate || r.paymentDate, new Date().toLocaleDateString('en-IN'));
    const statusLabel = paidFee > 0 && pendingFee <= 0 ? 'Fully Paid' : paidFee > 0 ? 'Partial / Pending' : 'Pending';
    const tuitionSection = r.feeBreakdown?.tuition || {};
    const tuitionCategory = safeText(tuitionSection.name, 'Tuition Fees');
    // Print only the fee components that were actually collected, each labelled
    // with its own name and the head name as a subtitle (same as misc receipts).
    const paidTuitionItems = getSectionItems(r, 'tuition')
      .filter(item => item && Number(item.paid || 0) > 0);
    const itemizedPaidTotal = paidTuitionItems.reduce((sum, item) => sum + Number(item.paid || 0), 0);
    const unitemizedPaid = Math.max(0, paidFee - itemizedPaidTotal);
    const breakdownRows = paidTuitionItems.length > 0
      ? [
          ...paidTuitionItems.map(item => {
            const rowTotal = Number(item.amount ?? item.total ?? item.paid ?? 0);
            const rowPaid = Number(item.paid || 0);
            return {
              label: safeText(item.feeType || item.name, tuitionCategory),
              section: 'Tuition Fees',
              total: rowTotal,
              paid: rowPaid,
              pending: Math.max(0, rowTotal - rowPaid),
              dueDate: item.dueDate || tuitionSection.dueDate || r.dueDate || '—'
            };
          }),
          ...(unitemizedPaid > 0 ? [{
            label: 'Tuition Fees (additional recorded payment)',
            section: 'Tuition Fees',
            total: unitemizedPaid,
            paid: unitemizedPaid,
            pending: 0,
            dueDate: tuitionSection.dueDate || r.dueDate || '—'
          }] : [])
        ]
      : [{
        label: tuitionCategory,
        section: '',
        total: totalFee,
        paid: paidFee,
        pending: pendingFee,
        dueDate: tuitionSection.dueDate || r.dueDate || '—'
      }];

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Tuition Fee Bill - ${studentName} (${rollNo})</title>
          <style>
            @page { size: A6 portrait; margin: 0; }
            * { box-sizing: border-box; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 6px; text-align: center; }
            .receipt-box { box-sizing: border-box; border: 1.5px solid #0f172a; border-radius: 8px; padding: 10px; width: 100%; max-width: 93mm; min-height: 136mm; margin: 0 auto; display: flex; flex-direction: column; }
            @media print {
              html, body { width: 100%; margin: 0; padding: 0; }
              body { display: block; text-align: center; }
              .receipt-box { width: 93mm; max-width: 100%; min-height: 140mm; margin: 0 auto; }
            }
            .header { text-align: center; border-bottom: 1px solid #0f172a; padding-bottom: 8px; margin-bottom: 10px; }
            .college-title { font-size: 12px; font-weight: 900; letter-spacing: 0.2px; text-transform: uppercase; margin: 0; }
            .college-sub { font-size: 8px; font-weight: 700; color: #475569; margin: 2px 0 0 0; }
            .badge { display: inline-block; background: #0f172a; color: white; font-size: 8px; font-weight: 800; padding: 2px 8px; border-radius: 9999px; margin-top: 6px; letter-spacing: 0.3px; }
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
              <div class="badge">TUITION FEE OFFICIAL RECEIPT</div>
            </div>
            <div class="meta-grid">
              ${receiptNo ? `<div class="meta-item"><span>Receipt No:</span> <strong>${receiptNo}</strong></div>` : ''}
              <div class="meta-item"><span>Payment Date:</span> <strong>${payDate}</strong></div>
              <div class="meta-item"><span>Student Name:</span> <strong>${studentName}</strong></div>
              <div class="meta-item"><span>Reg No:</span> <strong>${rollNo}</strong></div>
              <div class="meta-item"><span>Department:</span> <strong>${dept}</strong></div>
              <div class="meta-item"><span>Payment Mode:</span> <strong>${payMode}</strong></div>
              ${txnRef ? `<div class="meta-item"><span>Transaction Ref:</span> <strong>${txnRef}</strong></div>` : ''}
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
                <div class="sign-line">Cashier / Finance Officer</div>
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

      {/* UPPER GRID: FORM & MATRIX */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">

        {/* LEFT 3 COLS: TUITION FEE ENTRY FORM */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">

          {/* Header */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 border border-blue-200">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                  Add Tuition Fee Entry (UG 5 Departments)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select student from dropdown to auto-fill details, auto-calculate fees, fine additions, and balance.
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveEntrySubmit} className="space-y-5 text-xs">

            {/* ROW 1: Student Dropdown, Reg No., Department, Year, Sem, Batch, Academic Year */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">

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
                    {isCustomStudent ? '← Pick from dropdown' : '+ Custom student'}
                  </button>
                </div>

                {!isCustomStudent ? (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400 z-10 pointer-events-none" />
                    <input
                      type="text"
                      placeholder={entryFormData.studentName ? entryFormData.studentName : `Search by name or reg no… (${(studentOptions || []).length} students)`}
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
                      <div className="mt-1 text-[10px] text-slate-400 pl-1">Type a name or registration number to search all {(studentOptions || []).length} students</div>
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

              {/* UG Department */}
              <div>
                <label className="block text-slate-700 font-bold mb-1.5">
                  Department <span className="text-rose-500">*</span>
                </label>
                {(() => {
                  const selectedDeptValue = entryFormData.department || entryFormData.course || '';
                  const hasMatchingAdminDept = adminDepartments.some(
                    dept => (dept.name || dept.code || 'UG Program') === selectedDeptValue
                  );
                  return (
                    <select
                      value={selectedDeptValue}
                      onChange={onCourseChange}
                      className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 font-bold focus:border-blue-500 focus:outline-none shadow-2xs cursor-pointer"
                      required
                    >
                      <option value="">Select dept...</option>
                      {adminDepartments.length > 0 ? (
                        <>
                          {adminDepartments.map((dept) => {
                            const optionValue = dept.name || dept.code || 'UG Program';
                            const optionLabel = dept.name || dept.code || 'UG Program';
                            return (
                              <option key={dept._id || optionValue} value={optionValue}>
                                {optionLabel} {dept.code && dept.name ? `(${dept.code})` : ''}
                              </option>
                            );
                          })}
                          {selectedDeptValue && !hasMatchingAdminDept && (
                            <option value={selectedDeptValue}>{selectedDeptValue}</option>
                          )}
                        </>
                      ) : (
                        <option value={selectedDeptValue || 'B.Com'}>{selectedDeptValue || 'B.Com'}</option>
                      )}
                    </select>
                  );
                })()}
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

            {/* ROW 2: Fee Component & Scholarship Category */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-blue-50/50 border border-blue-100">
              <div>
                <label className="block text-slate-800 font-bold mb-1.5">
                  Fee Component
                </label>
                <select
                  value={feeComponent}
                  onChange={onComponentChange}
                  className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 font-semibold focus:border-blue-500 focus:outline-none shadow-2xs cursor-pointer"
                >
                  {[1, 2, 3, 4, 5, 6].map(semester => (
                    <option key={semester} value={`Sem${semester}`}>
                      Semester {semester} Fee (₹{optionAmount(`Sem${semester}`).toLocaleString('en-IN')})
                    </option>
                  ))}
                  <option value="Enrollment1">Enrollment Fee 1 (₹{optionAmount('Enrollment1').toLocaleString('en-IN')})</option>
                  <option value="Enrollment2">Enrollment Fee 2 (₹{optionAmount('Enrollment2').toLocaleString('en-IN')})</option>
                  <option value="Reg">Registration Fee (₹{optionAmount('Reg').toLocaleString('en-IN')})</option>
                  <option value="FullYear">Full Academic Year (₹{optionAmount('FullYear').toLocaleString('en-IN')})</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-800 font-bold mb-1.5 flex items-center justify-between">
                  <span>Scholarship / Concession Slab</span>
                  <span className="text-[10px] text-blue-600 font-bold">Auto-discount applied</span>
                </label>
                <select
                  value={concessionCategory}
                  onChange={onConcessionChange}
                  className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 font-semibold focus:border-blue-500 focus:outline-none shadow-2xs cursor-pointer"
                >
                  <option value="none">No Scholarship (Full Base Fee)</option>
                  {feeStructure.scholarships.map(slab => (
                    <option key={slab.id} value={slab.id}>
                      {slab.criteria} ({slab.discountPercent !== null ? `${slab.discountPercent}%` : 'Discretionary'})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* ROW 3: Due Date, Base Amount, Uniform Fees, Book Fees, Fine */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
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

              {/* Base Amount */}
              <div>
                <label className="block text-slate-700 font-bold mb-1.5 flex items-center justify-between">
                  <span>Tuition / Base (₹) <span className="text-rose-500">*</span></span>
                  <span className="text-[10px] text-emerald-600 font-bold">Matrix</span>
                </label>
                <input
                  type="number"
                  min="0"
                  value={entryFormData.amount || ''}
                  readOnly
                  className="w-full p-2.5 bg-emerald-50/50 border border-emerald-300 rounded-xl text-emerald-950 font-black text-sm shadow-2xs cursor-not-allowed"
                  placeholder="Auto-filled from fee component"
                  required
                />
                <p className="mt-1 text-[10px] text-slate-500">Auto-filled from the selected fee component, department, and scholarship.</p>
              </div>

              {/* Uniform Fees Field */}
              <div>
                <label className="block text-slate-700 font-bold mb-1.5 flex items-center justify-between">
                  <span>Uniform Fees (₹)</span>
                  <span className="text-[10px] text-purple-600 font-bold">+ Uniform</span>
                </label>
                <input
                  type="number"
                  value={entryFormData.uniformFee || ''}
                  onChange={(e) => {
                    const uniVal = e.target.value;
                    const uniformNum = parseFloat(uniVal) || 0;
                    const baseAmt = parseFloat(entryFormData.amount) || 0;
                    const bookNum = parseFloat(entryFormData.bookFee) || 0;
                    const fineNum = parseFloat(entryFormData.fine) || 0;
                    const total = baseAmt + uniformNum + bookNum + fineNum;
                    const currentPaid = entryFormData.paidAmount !== undefined && entryFormData.paidAmount !== ''
                      ? parseFloat(entryFormData.paidAmount) || 0
                      : total;
                    setEntryFormData(prev => ({
                      ...prev,
                      uniformFee: uniVal,
                      totalAmount: String(total),
                      balance: String(Math.max(0, total - currentPaid))
                    }));
                  }}
                  className="w-full p-2.5 bg-purple-50/40 border border-purple-200 focus:border-purple-400 rounded-xl text-purple-950 font-bold focus:outline-none shadow-2xs"
                  placeholder="0"
                />
                <span className="text-[10px] text-purple-600 mt-1 block font-medium">Blazers, dress kit</span>
              </div>

              {/* Book Fees Field */}
              <div>
                <label className="block text-slate-700 font-bold mb-1.5 flex items-center justify-between">
                  <span>Book Fees (₹)</span>
                  <span className="text-[10px] text-blue-600 font-bold">+ Books</span>
                </label>
                <input
                  type="number"
                  value={entryFormData.bookFee || ''}
                  onChange={(e) => {
                    const bkVal = e.target.value;
                    const bookNum = parseFloat(bkVal) || 0;
                    const baseAmt = parseFloat(entryFormData.amount) || 0;
                    const uniformNum = parseFloat(entryFormData.uniformFee) || 0;
                    const fineNum = parseFloat(entryFormData.fine) || 0;
                    const total = baseAmt + uniformNum + bookNum + fineNum;
                    const currentPaid = entryFormData.paidAmount !== undefined && entryFormData.paidAmount !== ''
                      ? parseFloat(entryFormData.paidAmount) || 0
                      : total;
                    setEntryFormData(prev => ({
                      ...prev,
                      bookFee: bkVal,
                      totalAmount: String(total),
                      balance: String(Math.max(0, total - currentPaid))
                    }));
                  }}
                  className="w-full p-2.5 bg-blue-50/40 border border-blue-200 focus:border-blue-400 rounded-xl text-blue-950 font-bold focus:outline-none shadow-2xs"
                  placeholder="0"
                />
                <span className="text-[10px] text-blue-600 mt-1 block font-medium">Textbooks, manuals</span>
              </div>

              {/* Fine Amount (Auto Added) */}
              <div>
                <label className="block text-slate-700 font-bold mb-1.5 flex items-center justify-between">
                  <span>Fine (₹)</span>
                  <span className="text-[10px] text-rose-500 font-bold">+ Fine</span>
                </label>
                <input
                  type="number"
                  value={entryFormData.fine || ''}
                  onChange={(e) => {
                    const fineVal = e.target.value;
                    const fineNum = parseFloat(fineVal) || 0;
                    const baseAmt = parseFloat(entryFormData.amount) || 0;
                    const uniformNum = parseFloat(entryFormData.uniformFee) || 0;
                    const bookNum = parseFloat(entryFormData.bookFee) || 0;
                    const total = baseAmt + uniformNum + bookNum + fineNum;
                    const currentPaid = entryFormData.paidAmount !== undefined && entryFormData.paidAmount !== ''
                      ? parseFloat(entryFormData.paidAmount) || 0
                      : total;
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
                <div className="mt-1 p-1 bg-rose-50/80 border border-rose-100 rounded-lg flex items-center justify-between text-[10px]">
                  <span className="text-slate-600 font-medium">Total:</span>
                  <span className="text-rose-700 font-black">
                    ₹{((parseFloat(entryFormData.amount) || 0) + (parseFloat(entryFormData.uniformFee) || 0) + (parseFloat(entryFormData.bookFee) || 0) + (parseFloat(entryFormData.fine) || 0)).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            {/* ROW 4: Paid Amount, Balance, Payment Mode, Payment Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-slate-700 font-bold mb-1.5 flex items-center justify-between">
                  <span>Paid Amount (₹) <span className="text-rose-500">*</span></span>
                  <button
                    type="button"
                    onClick={() => {
                      const total = (parseFloat(entryFormData.amount) || 0) +
                        (parseFloat(entryFormData.uniformFee) || 0) +
                        (parseFloat(entryFormData.bookFee) || 0) +
                        (parseFloat(entryFormData.fine) || 0);
                      setEntryFormData(prev => ({
                        ...prev,
                        paidAmount: String(total),
                        balance: '0'
                      }));
                    }}
                    className="text-[10px] text-emerald-600 hover:text-emerald-800 font-bold cursor-pointer"
                  >
                    Pay Full (₹{((parseFloat(entryFormData.amount) || 0) + (parseFloat(entryFormData.uniformFee) || 0) + (parseFloat(entryFormData.bookFee) || 0) + (parseFloat(entryFormData.fine) || 0)).toLocaleString('en-IN')})
                  </button>
                </label>
                <input
                  type="number"
                  onWheel={(event) => event.currentTarget.blur()}
                  value={entryFormData.paidAmount !== undefined ? entryFormData.paidAmount : (entryFormData.amount || '')}
                  onChange={(e) => {
                    const paid = e.target.value;
                    const total = (parseFloat(entryFormData.amount) || 0) +
                      (parseFloat(entryFormData.uniformFee) || 0) +
                      (parseFloat(entryFormData.bookFee) || 0) +
                      (parseFloat(entryFormData.fine) || 0);
                    const paidVal = paid === '' ? 0 : parseFloat(paid) || 0;
                    const bal = Math.max(0, total - paidVal);
                    setEntryFormData(prev => ({
                      ...prev,
                      paidAmount: paid,
                      balance: String(bal)
                    }));
                  }}
                  className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-bold focus:border-blue-500 focus:outline-none shadow-2xs"
                  placeholder="Enter paid amount"
                  required
                />
              </div>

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
                      : String(Math.max(0, ((parseFloat(entryFormData.amount) || 0) + (parseFloat(entryFormData.uniformFee) || 0) + (parseFloat(entryFormData.bookFee) || 0) + (parseFloat(entryFormData.fine) || 0)) - (parseFloat(entryFormData.paidAmount) || 0)))
                  }
                  readOnly
                  className="w-full p-2.5 bg-amber-50/70 border border-amber-200 rounded-xl text-amber-950 font-black shadow-2xs cursor-not-allowed"
                  placeholder="0"
                />
                <p className="text-[10px] text-slate-400 mt-1">Total (Base + Uniform + Book + Fine) − Paid</p>
              </div>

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
                  <option value="Cash">Cash at Counter</option>
                  <option value="Online">Online NetBanking</option>
                  <option value="Bank">Bank Challan / NEFT</option>
                  <option value="Card">Debit / Credit Card</option>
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
                <label className="block text-slate-700 font-bold mb-1.5">Receipt No.</label>
                <input
                  type="text"
                  value={entryFormData.receiptNo || ''}
                  onChange={(e) => setEntryFormData({ ...entryFormData, receiptNo: e.target.value })}
                  className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 font-medium focus:border-blue-500 focus:outline-none shadow-2xs"
                  placeholder="REC-TUI-1001"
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

            {/* ROW 5: UPI ID & Account Holder Name (Optional, shown only for UPI/Online/Bank) */}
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

            {/* ACTION BUTTONS */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                type="submit"
                className="flex items-center justify-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-md shadow-blue-500/20 transition-all text-xs cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save Tuition Entry</span>
              </button>
            </div>

          </form>

        </div>

        {/* RIGHT 1 COL: OFFICIAL FEE MATRIX REFERENCE PANEL */}
        <div className="bg-slate-50 border border-slate-200 rounded-3xl p-6 space-y-5 shadow-xs">
          <div className="flex items-center gap-2.5 border-b border-slate-200 pb-3">
            <Building2 className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
              UG Fee Matrix (5 Depts)
            </h3>
          </div>

          {/* Department Cluster Quick Summary */}
          <div className="space-y-3 text-xs">
            <div className="p-3 bg-white border border-slate-200 rounded-2xl space-y-1">
              <div className="flex justify-between font-bold text-slate-900">
                <span>B.Com &amp; BBA</span>
                <span className="text-blue-600">₹27,000 / yr</span>
              </div>
              <p className="text-[11px] text-slate-500">
                Reg: ₹7,000 • Sem I: ₹10,000 • Sem II: ₹10,000
              </p>
            </div>

            <div className="p-3 bg-white border border-slate-200 rounded-2xl space-y-1">
              <div className="flex justify-between font-bold text-slate-900">
                <span>CS, AI &amp; CFS</span>
                <span className="text-purple-600">₹28,000 / yr</span>
              </div>
              <p className="text-[11px] text-slate-500">
                Reg: ₹8,000 • Sem I: ₹10,000 • Sem II: ₹10,000
              </p>
            </div>
          </div>

          {/* Scholarship Slab Quick Reference */}
          <div className="pt-2 border-t border-slate-200 space-y-2">
            <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">
              Scholarship Slabs (Sem Fee)
            </span>
            <div className="space-y-1.5 text-[11px] text-slate-600">
              <div className="flex justify-between">
                <span>Marks &gt; 550 (100%):</span>
                <strong className="text-emerald-600">₹0 (Free)</strong>
              </div>
              <div className="flex justify-between">
                <span>Marks &gt; 500 (75%):</span>
                <strong className="text-slate-900">₹2,500</strong>
              </div>
              <div className="flex justify-between">
                <span>Marks &gt; 450 (50%):</span>
                <strong className="text-slate-900">₹5,000</strong>
              </div>
              <div className="flex justify-between">
                <span>Marks &gt; 400 (25%):</span>
                <strong className="text-slate-900">₹7,500</strong>
              </div>
              <div className="flex justify-between">
                <span>Single Parent (25%):</span>
                <strong className="text-slate-900">₹7,500</strong>
              </div>
              <div className="flex justify-between">
                <span>Disabled Quota (25%):</span>
                <strong className="text-slate-900">₹7,500</strong>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center gap-2 text-[10px] text-slate-500 font-medium">
            <Info className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <span>Select student from dropdown to auto-fill matriculation fee rates.</span>
          </div>
        </div>

      </div>

      {/* BELOW: ADDED STUDENTS & COLLECTIONS LIST */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span>📋 Added Tuition Fee Students & Collections</span>
              <span className="text-xs bg-blue-100 text-blue-700 px-2.5 py-0.5 rounded-full font-bold">
                {searchedTuitionRecords.length} / {tuitionRecords.length} Records
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              All tuition fee records, including paid amounts and outstanding balances. Newly saved entries appear right at the top.
            </p>
          </div>

          {/* Search and Filters: Department, Year, Batch */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-52">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search student / roll / receipt..."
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
              aria-label="Filter tuition records by scholarship application"
              className="py-1.5 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
            >
              <option value="All">All Scholarships</option>
              <option value="Applied">Applied</option>
              <option value="Not Applied">Not Applied</option>
            </select>
          </div>
        </div>

        {searchedTuitionRecords.length === 0 ? (
          <div className="p-8 text-center text-slate-400 border border-dashed border-slate-200 rounded-2xl">
            <User className="w-8 h-8 mx-auto mb-2 opacity-40 text-blue-500" />
            <p className="text-xs font-semibold text-slate-600">
              {tableSearchTerm ? 'No students match your search query' : 'No tuition entries added yet'}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {tableSearchTerm ? 'Try typing a different name, registration number, or receipt number' : 'Select a student above and click "Save Tuition Entry" to record collections.'}
            </p>
          </div>
        ) : (
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full min-w-[1300px] text-left text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200 text-[11px]">
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3">S.No.</th>
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3">Student Name</th>
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3">Year</th>
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3">Sem</th>
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3">Department</th>
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3 text-right">Base Tuition</th>
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3">Scholarship / Reduction</th>
                  <th className="sticky top-0 z-10 bg-slate-50 py-3 px-3">Paid By Category</th>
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
                {searchedTuitionRecords.map((r, i) => {
                  const sectionKey = 'tuition';
                  const sectionAmounts = getSectionFeeAmounts(r, sectionKey);
                  const tuitionItems = Array.isArray(r.feeBreakdown?.tuition?.items)
                    ? r.feeBreakdown.tuition.items.filter(item =>
                      (Number(item?.amount ?? item?.total ?? 0) > 0 || Number(item?.paid) > 0) &&
                      !isHiddenFeeTableItem(item)
                    )
                    : [];
                  const itemizedTuitionTotal = tuitionItems.reduce(
                    (sum, item) => sum + Number(item.amount ?? item.total ?? 0),
                    0
                  );
                  const itemizedTuitionPaid = tuitionItems.reduce(
                    (sum, item) => sum + Number(item.paid || 0),
                    0
                  );
                  const paidVal = tuitionItems.length > 0 ? itemizedTuitionPaid : sectionAmounts.paid;
                  const totalVal = tuitionItems.length > 0
                    ? Math.max(itemizedTuitionTotal, paidVal)
                    : (sectionAmounts.total > 0 ? sectionAmounts.total : paidVal);
                  const pendVal = Math.max(0, totalVal - paidVal);
                  const baseVal = getDepartmentFixedFee(r.department || r.course).totalAnnualFee;
                  const scholarshipDetails = getTuitionScholarshipDetails(r, tuitionItems);

                  return (
                    <tr key={i} className="hover:bg-blue-50/40 transition-colors">
                      <td className="py-3 px-3 text-center font-bold text-slate-500">{i + 1}</td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-[11px] shrink-0">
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
                      <td className="py-3 px-3 text-slate-600">{r.course || 'UG'}</td>
                      <td className="py-3 px-3 text-right font-semibold text-slate-800">₹{baseVal.toLocaleString('en-IN')}</td>
                      <td className="py-3 px-3">
                        {scholarshipDetails.length > 0 ? (
                          <div className="flex flex-col gap-2 min-w-[220px]">
                            {scholarshipDetails.map((detail, detailIndex) => (
                              <div key={`${detail.itemName}-${detailIndex}`} className="rounded-lg bg-violet-50 px-2.5 py-2 text-[10px] leading-4 text-violet-900">
                                <span className="block font-bold">
                                  {detail.itemName} · {detail.percent === null ? 'Scholarship' : `${detail.percent}% off`}
                                </span>
                                {detail.baseAmount > 0 && (
                                  <span className="block">
                                    ₹{detail.baseAmount.toLocaleString('en-IN')} → ₹{detail.payableAmount.toLocaleString('en-IN')}
                                    {' · '}₹{detail.reduction.toLocaleString('en-IN')} reduced
                                  </span>
                                )}
                                {detail.description && <span className="block text-violet-700">For: {detail.description}</span>}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400">No scholarship</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {tuitionItems.length > 0 ? (
                          <div className="flex flex-col gap-1">
                            {tuitionItems.map((item, itemIndex) => (
                              <span key={`${item.feeType}-${itemIndex}`} className="whitespace-nowrap text-[10px] font-semibold text-blue-700">
                                {item.feeType}: ₹{Number(item.paid || 0).toLocaleString('en-IN')} paid
                                {Number(item.amount ?? item.total ?? 0) > Number(item.paid || 0) && (
                                  <span className="text-amber-700"> • ₹{Math.max(0, Number(item.amount ?? item.total ?? 0) - Number(item.paid || 0)).toLocaleString('en-IN')} pending</span>
                                )}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400">{r.tuitionFeeName || r.feeBreakdown?.tuition?.name || '—'}</span>
                        )}
                      </td>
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
                      <td className="py-3 px-3 text-slate-500 text-[11px]">
                        {r.lastPaymentDate || r.paymentDate || '—'}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {paidVal > 0 && (
                            <button
                              type="button"
                              onClick={() => handleDownloadReceipt(r)}
                              className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 hover:text-emerald-800 border border-emerald-200 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer shadow-2xs"
                              title="Download / Print Bill"
                            >
                              <Download className="w-3 h-3" />
                              <span>Bill</span>
                            </button>
                          )}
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
