const xlsx = require('xlsx');

const DEPT_FIXED_FEES = {
  BCOM: 27000,
  BBA: 27000,
  CS: 28000,
  AI: 28000,
  CFS: 28000
};

function normalizeDeptKey(deptOrCourse = '') {
  const s = String(deptOrCourse || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (!s) return '';
  if (s.includes('COMMERCE') || s === 'BCOM' || s === 'C') return 'BCOM';
  if (s.includes('MANAGEMENT') || s === 'BBA' || s.includes('BUSINESSADMINISTRATION')) return 'BBA';
  if (s.includes('ARTIFICIAL') || s === 'AI' || s === 'BSCAI') return 'AI';
  if (s.includes('CRIMINOLOGY') || s.includes('FORENSIC') || s === 'CFS' || s === 'CAFS') return 'CFS';
  if (s.includes('COMPUTER') || s === 'CS' || s === 'BSCCS') return 'CS';
  return s;
}

function getCanonicalDepartmentName(deptKey) {
  switch (normalizeDeptKey(deptKey)) {
    case 'BCOM': return 'COMMERCE';
    case 'BBA': return 'MANAGEMENT';
    case 'CS': return 'COMPUTER SCIENCE';
    case 'AI': return 'ARTIFICIAL INTELLIGENCE';
    case 'CFS': return 'CRIMINOLOGY AND FORENSIC SCIENCE';
    default: return String(deptKey || 'General').trim();
  }
}

function getCanonicalCourseCode(deptKey) {
  switch (normalizeDeptKey(deptKey)) {
    case 'BCOM': return 'B.Com';
    case 'BBA': return 'BBA';
    case 'CS': return 'B.Sc CS';
    case 'AI': return 'B.Sc AI';
    case 'CFS': return 'B.Sc CFS';
    default: return String(deptKey || 'UG').trim();
  }
}

function normalizeYearNum(val) {
  if (val === null || val === undefined) return 0;
  const s = String(val).toUpperCase().trim();
  if (!s) return 0;
  if (s.includes('FIRST') || s.includes('1ST') || s === '1' || s === 'I' || /^I\b/.test(s)) return 1;
  if (s.includes('SECOND') || s.includes('2ND') || s === '2' || s === 'II' || /^II\b/.test(s)) return 2;
  if (s.includes('THIRD') || s.includes('3RD') || s === '3' || s === 'III' || /^III\b/.test(s)) return 3;
  if (s.includes('FOURTH') || s.includes('4TH') || s === '4' || s === 'IV') return 4;
  const m = s.match(/\d+/);
  return m ? parseInt(m[0], 10) : 0;
}

function yearNumToLabel(num) {
  if (num === 1) return '1st Year';
  if (num === 2) return '2nd Year';
  if (num === 3) return '3rd Year';
  if (num === 4) return '4th Year';
  return '1st Year';
}

function yearNumToSem(num) {
  if (num === 1) return '1st Sem';
  if (num === 2) return '3rd Sem';
  if (num === 3) return '5th Sem';
  return '1st Sem';
}

function yearNumToBatch(num, academicYearStart = 2026) {
  const start = academicYearStart - (Math.max(1, num) - 1);
  return `${start}-${start + 3}`;
}

function toNum(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val).replace(/[₹,\s]/g, '').trim();
  if (!cleaned || cleaned === '-') return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function parseDateList(val) {
  if (!val) return [];
  if (val instanceof Date && !isNaN(val.getTime())) {
    const y = val.getFullYear();
    if (y >= 2000 && y <= 2100) {
      return [`${y}-${String(val.getMonth() + 1).padStart(2, '0')}-${String(val.getDate()).padStart(2, '0')}`];
    }
    return [];
  }
  if (typeof val === 'number' && val > 20000 && val < 80000) {
    const date = new Date(Math.round((val - 25569) * 86400 * 1000));
    if (!isNaN(date.getTime())) {
      const y = date.getUTCFullYear();
      if (y >= 2000 && y <= 2100) {
        return [`${y}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`];
      }
    }
    return [];
  }

  const parts = String(val)
    .split(/[\r\n,;]+/)
    .map(p => p.trim())
    .filter(Boolean);

  const isoDates = [];
  for (const part of parts) {
    // YYYY-MM-DD or YYYY/MM/DD
    let m = part.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (m) {
      const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
      if (y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
        isoDates.push(`${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
      }
      continue;
    }
    // DD-MM-YYYY or DD/MM/YYYY
    m = part.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (m) {
      const d = Number(m[1]), mo = Number(m[2]), y = Number(m[3]);
      if (y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
        isoDates.push(`${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
      }
    }
  }
  return isoDates;
}

function getLatestIsoDate(...vals) {
  const all = [];
  for (const v of vals) {
    all.push(...parseDateList(v));
  }
  if (all.length === 0) return '';
  all.sort();
  return all[all.length - 1];
}

function cleanBillNumbers(...vals) {
  const bills = [];
  const seen = new Set();
  for (const val of vals) {
    if (val === null || val === undefined) continue;
    const str = String(val).trim();
    if (!str || /^discount$/i.test(str) || /^unknown$/i.test(str) || /^nil$/i.test(str)) continue;
    const parts = str.split(/[\n,&/]+/).map(s => s.trim()).filter(Boolean);
    for (const p of parts) {
      if (!seen.has(p)) {
        seen.add(p);
        bills.push(p);
      }
    }
  }
  return bills.join(', ');
}

function formatSingleDateDisplay(val) {
  const dates = parseDateList(val);
  return dates.length > 0 ? dates[dates.length - 1] : '';
}

function detectCollegeHeaderRow(matrix, startRow = 0, endRow = matrix.length) {
  for (let r = startRow; r < Math.min(endRow, matrix.length); r++) {
    const row = matrix[r];
    if (!Array.isArray(row)) continue;
    const upperCells = row.map(c => String(c || '').trim().toUpperCase());
    if (upperCells.includes('STUDENTS NAME') || upperCells.includes('STUDENT NAME')) {
      return r;
    }
  }
  return -1;
}

function buildSectionColumnMap(matrix, headerRowIdx) {
  const row0 = matrix[headerRowIdx] || [];
  const row1 = matrix[headerRowIdx + 1] || [];
  const row2 = matrix[headerRowIdx + 2] || [];
  const maxCols = Math.max(row0.length, row1.length, row2.length);

  // Determine which column belongs to which group from row0
  let currentGroup = '';
  const groups = [];
  for (let c = 0; c < maxCols; c++) {
    const g = String(row0[c] || '').trim().toUpperCase();
    if (g) currentGroup = g;
    groups[c] = currentGroup;
  }

  const colMap = {
    sno: -1,
    deptCount: -1,
    name: -1,
    dept: -1,
    year: -1,
    originalFee: -1,
    hscMarks: -1,
    scholarshipMarks: -1,
    scholarshipOthers: -1,
    busFareOverall: -1,
    actualToBePaid: -1,
    amountPaidTillDate: -1,
    balanceToBePaid: -1,
    reg: { toBePaid: -1, paid: -1, balance: -1, billNo: -1, date: -1 },
    semOdd: { toBePaid: -1, paid: -1, balance: -1, billNo: -1, date: -1 },
    semEven: { toBePaid: -1, paid: -1, billNo: -1, date: -1 },
    busOdd: { toBePaid: -1, paid: -1, balance: -1, billNo: -1, date: -1 },
    busEven: { toBePaid: -1, paid: -1, billNo: -1, date: -1 }
  };

  for (let c = 0; c < maxCols; c++) {
    const h0 = String(row0[c] || '').trim().toUpperCase();
    const h1 = String(row1[c] || '').trim().toUpperCase();
    const h2 = String(row2[c] || '').trim().toUpperCase();
    const grp = groups[c] || '';

    if (h0 === 'S.NO' || h0 === 'SNO' || h0 === 'SL.NO') { colMap.sno = c; continue; }
    if (h0.includes('DEPT COUNT')) { colMap.deptCount = c; continue; }
    if (h0 === 'STUDENTS NAME' || h0 === 'STUDENT NAME' || h0 === 'NAME') { colMap.name = c; continue; }
    if (h0 === 'DEPT' || h0 === 'DEPARTMENT') { colMap.dept = c; continue; }
    if (h0 === 'YEAR') { colMap.year = c; continue; }

    if (h1.includes('ORIGINAL FEES')) { colMap.originalFee = c; continue; }
    if (h1.includes('MARKS OBTAINED')) { colMap.hscMarks = c; continue; }
    if (h1.includes('SCHOLARSHIP') || h2 === 'MARKS') {
      if (h2 === 'MARKS') { colMap.scholarshipMarks = c; continue; }
      if (h2 === 'OTHERS') { colMap.scholarshipOthers = c; continue; }
      if (colMap.scholarshipMarks === -1) { colMap.scholarshipMarks = c; continue; }
    }
    if (h2 === 'OTHERS' && colMap.scholarshipOthers === -1) { colMap.scholarshipOthers = c; continue; }
    if (h1.startsWith('BUS FARE') && !grp.includes('BUS')) { colMap.busFareOverall = c; continue; }
    if (h1.includes('ACTUAL AMOUNT')) { colMap.actualToBePaid = c; continue; }
    if (h1.includes('AMOUNT PAID TILL DATE')) { colMap.amountPaidTillDate = c; continue; }
    if (h1.includes('BALANCE TO BE PAID')) { colMap.balanceToBePaid = c; continue; }

    // Block assignments by group header (check BUS BEFORE SEMESTER because "BUS FARE -SEMESTER 1" contains "SEMESTER 1")
    const targetBlock =
      grp.includes('REGISTRATION') ? colMap.reg :
      grp.includes('BUS')
        ? ((grp.includes('1') || grp.includes('3') || grp.includes('5')) ? colMap.busOdd : colMap.busEven)
        : (grp.includes('SEMESTER 1') || grp.includes('SEMESTER 3') || grp.includes('SEMESTER 5')) ? colMap.semOdd :
          (grp.includes('SEMESTER 2') || grp.includes('SEMESTER 4') || grp.includes('SEMESTER 6')) ? colMap.semEven :
          null;

    if (targetBlock) {
      if (h1.includes('AMOUNT TO BE PAID') && targetBlock.toBePaid === -1) targetBlock.toBePaid = c;
      else if (h1.includes('AMOUNT PAID') && targetBlock.paid === -1) targetBlock.paid = c;
      else if (h1.includes('BALANCE') && 'balance' in targetBlock && targetBlock.balance === -1) targetBlock.balance = c;
      else if (h1.includes('BILL') && targetBlock.billNo === -1) targetBlock.billNo = c;
      else if (h1.includes('DATE') && targetBlock.date === -1) targetBlock.date = c;
    }
  }

  return colMap;
}

function parseCollegeMatrix(matrix, sourceName = 'Sheet1') {
  if (!Array.isArray(matrix) || matrix.length === 0) return [];

  // Check if this is a standard flat fee sheet (single header with e.g. Student Name + Tuition/Exam/Transport/Paid Fee)
  const firstHeaderIdx = detectCollegeHeaderRow(matrix);
  if (firstHeaderIdx === -1) {
    return parseGenericFlatFeeMatrix(matrix, sourceName);
  }

  const parsedRecords = [];
  let r = 0;
  let activeAcademicYear = '2026-2027';
  let activeDefaultYearNum = 0;
  let colMap = null;
  let skipSection = false;

  while (r < matrix.length) {
    const row = matrix[r] || [];
    const upperJoined = row.map(c => String(c || '').trim()).join(' ').toUpperCase();

    // Extract academic year from title if present (e.g. ACADEMIC YEAR 2026-27 -> 2026-2027)
    const ayMatch = upperJoined.match(/ACADEMIC YEAR\s*(\d{4})\s*[-–]\s*(\d{2,4})/);
    if (ayMatch) {
      const startY = ayMatch[1];
      const endPart = ayMatch[2].length === 2 ? `${startY.slice(0, 2)}${ayMatch[2]}` : ayMatch[2];
      activeAcademicYear = `${startY}-${endPart}`;
    }

    if (upperJoined.includes('STUDENTS FEES PENDING LIST') || upperJoined.includes('STUDENT STRENGTH')) {
      skipSection = true;
      colMap = null;
      r++;
      continue;
    }

    if (upperJoined.includes('FEES COLLECTION DETAILS FOR FIRST YEAR')) {
      skipSection = false;
      activeDefaultYearNum = 1;
    } else if (upperJoined.includes('FEES COLLECTION DETAILS FOR SECOND YEAR')) {
      skipSection = false;
      activeDefaultYearNum = 2;
    } else if (upperJoined.includes('FEES COLLECTION DETAILS FOR THIRD YEAR')) {
      skipSection = false;
      activeDefaultYearNum = 3;
    }

    const upperCells = row.map(c => String(c || '').trim().toUpperCase());
    if (upperCells.includes('STUDENTS NAME') || upperCells.includes('STUDENT NAME')) {
      const nextRowJoined = (matrix[r + 1] || []).map(c => String(c || '').trim().toUpperCase()).join(' ');
      const isPendingListHeader = upperCells.some(c => c.includes('BALANCE PAYMENT')) ||
        (!upperJoined.includes('REGISTRATION') && !upperJoined.includes('SEMESTER') && !nextRowJoined.includes('ORIGINAL FEES'));
      if (isPendingListHeader) {
        skipSection = true;
        colMap = null;
        r++;
        continue;
      }
      skipSection = false;
      colMap = buildSectionColumnMap(matrix, r);
      // Advance past subheader rows
      r += 2;
      if (r < matrix.length) {
        const nextCells = (matrix[r] || []).map(c => String(c || '').trim().toUpperCase());
        if (nextCells.includes('MARKS') || nextCells.includes('OTHERS')) {
          r += 1;
        }
      }
      continue;
    }

    if (skipSection || !colMap || colMap.name === -1) {
      r++;
      continue;
    }

    // Stop or skip notes table like "Bill No:, Amount, Remarks"
    if (upperCells.some(c => c.startsWith('BILL NO') || c === 'REMARKS' || c.includes('ORIGINAL FEES'))) {
      if (upperCells.some(c => c.startsWith('BILL NO'))) {
        skipSection = true;
      }
      r++;
      continue;
    }

    const name = String(row[colMap.name] || '').trim();
    const deptRaw = colMap.dept !== -1 ? String(row[colMap.dept] || '').trim() : '';
    const yearRaw = colMap.year !== -1 ? String(row[colMap.year] || '').trim() : '';
    const yearNum = normalizeYearNum(yearRaw) || activeDefaultYearNum;

    // Skip blank / summary / non-student rows
    if (!name || !deptRaw || yearNum === 0) {
      r++;
      continue;
    }
    const nameUpper = name.toUpperCase();
    if (
      nameUpper.includes('VIVEKANANDA COLLEGE') ||
      nameUpper.includes('GRAND TOTAL') ||
      nameUpper.includes('FEES COLLECTION') ||
      nameUpper === 'LEFT' ||
      /^\d+$/.test(name)
    ) {
      r++;
      continue;
    }

    const getCol = (idx) => (idx !== -1 && idx < row.length ? row[idx] : '');

    const deptKey = normalizeDeptKey(deptRaw);
    const fixedAnnual = DEPT_FIXED_FEES[deptKey] || 27000;
    const originalFee = toNum(getCol(colMap.originalFee)) || fixedAnnual;
    const hscMarksRaw = String(getCol(colMap.hscMarks) || '').trim();
    const scholarshipMarks = toNum(getCol(colMap.scholarshipMarks));
    const scholarshipOthers = toNum(getCol(colMap.scholarshipOthers));
    const scholarshipTotal = scholarshipMarks + scholarshipOthers;

    const regToBePaid = toNum(getCol(colMap.reg.toBePaid));
    const regPaid = toNum(getCol(colMap.reg.paid));
    const regBillNo = cleanBillNumbers(getCol(colMap.reg.billNo));
    const regDate = formatSingleDateDisplay(getCol(colMap.reg.date));

    const semOddToBePaid = toNum(getCol(colMap.semOdd.toBePaid));
    const semOddPaid = toNum(getCol(colMap.semOdd.paid));
    const semOddBillNo = cleanBillNumbers(getCol(colMap.semOdd.billNo));
    const semOddDate = formatSingleDateDisplay(getCol(colMap.semOdd.date));

    const semEvenToBePaid = toNum(getCol(colMap.semEven.toBePaid));
    const semEvenPaid = toNum(getCol(colMap.semEven.paid));
    const semEvenBillNo = cleanBillNumbers(getCol(colMap.semEven.billNo));
    const semEvenDate = formatSingleDateDisplay(getCol(colMap.semEven.date));

    const actualValRaw = getCol(colMap.actualToBePaid);
    const hasActualCol = actualValRaw !== '' && actualValRaw !== null && actualValRaw !== undefined;
    const actualTuitionTotal = hasActualCol
      ? toNum(actualValRaw)
      : Math.max(0, originalFee - scholarshipTotal);

    const paidTillDateRaw = getCol(colMap.amountPaidTillDate);
    const hasPaidTillDate = paidTillDateRaw !== '' && paidTillDateRaw !== null && paidTillDateRaw !== undefined;
    const sumInstallmentsPaid = regPaid + semOddPaid + semEvenPaid;
    const tuitionPaid = hasPaidTillDate ? toNum(paidTillDateRaw) : sumInstallmentsPaid;
    const tuitionTotal = Math.max(actualTuitionTotal, tuitionPaid);
    const tuitionPending = Math.max(0, tuitionTotal - tuitionPaid);

    const busOddToBePaid = toNum(getCol(colMap.busOdd.toBePaid));
    const busOddPaid = toNum(getCol(colMap.busOdd.paid));
    const busOddBillNo = cleanBillNumbers(getCol(colMap.busOdd.billNo));
    const busOddDate = formatSingleDateDisplay(getCol(colMap.busOdd.date));

    const busEvenToBePaid = toNum(getCol(colMap.busEven.toBePaid));
    const busEvenPaid = toNum(getCol(colMap.busEven.paid));
    const busEvenBillNo = cleanBillNumbers(getCol(colMap.busEven.billNo));
    const busEvenDate = formatSingleDateDisplay(getCol(colMap.busEven.date));

    const busOverall = toNum(getCol(colMap.busFareOverall));
    const busPaid = busOddPaid + busEvenPaid;
    const busTotal = Math.max(busOddToBePaid + busEvenToBePaid || busOverall, busPaid);
    const busPending = Math.max(0, busTotal - busPaid);
    const busAssigned = busTotal > 0 || busPaid > 0;

    const combinedReceiptNo = cleanBillNumbers(regBillNo, semOddBillNo, semEvenBillNo, busOddBillNo, busEvenBillNo);
    const lastPaymentDate = getLatestIsoDate(
      getCol(colMap.reg.date),
      getCol(colMap.semOdd.date),
      getCol(colMap.semEven.date),
      getCol(colMap.busOdd.date),
      getCol(colMap.busEven.date)
    );

    const semOddLabel = yearNum === 1 ? 'Sem 1' : yearNum === 2 ? 'Sem 3' : 'Sem 5';
    const semEvenLabel = yearNum === 1 ? 'Sem 2' : yearNum === 2 ? 'Sem 4' : 'Sem 6';

    parsedRecords.push({
      source: sourceName,
      sourceRow: r + 1,
      sno: String(getCol(colMap.sno) || '').trim(),
      name,
      deptRaw,
      deptKey,
      department: getCanonicalDepartmentName(deptKey),
      course: getCanonicalCourseCode(deptKey),
      yearNum,
      year: yearNumToLabel(yearNum),
      sem: yearNumToSem(yearNum),
      academicYear: activeAcademicYear,
      batch: yearNumToBatch(yearNum, parseInt(activeAcademicYear.slice(0, 4), 10) || 2026),
      hscMarks: hscMarksRaw,
      originalTuitionFee: originalFee,
      scholarshipMarks,
      scholarshipOthers,
      scholarshipAmount: scholarshipTotal,
      tuitionTotal,
      tuitionPaid,
      tuitionPending,
      examTotal: 0,
      examPaid: 0,
      transportTotal: busTotal,
      transportPaid: busPaid,
      transportPending: busPending,
      transportAssigned: busAssigned,
      miscTotal: 0,
      miscPaid: 0,
      receiptNo: combinedReceiptNo,
      lastPaymentDate,
      paymentMode: (tuitionPaid > 0 || busPaid > 0 || combinedReceiptNo) ? 'Cash' : '',
      feeDetails: {
        academicYear: activeAcademicYear,
        originalTuitionFee: originalFee,
        hscMarks: hscMarksRaw,
        scholarshipMarks,
        scholarshipOthers,
        scholarshipTotal,
        actualAmountToBePaid: actualTuitionTotal,
        amountPaidTillDate: tuitionPaid,
        balanceToBePaid: tuitionPending,
        registration: {
          toBePaid: regToBePaid,
          paid: regPaid,
          balance: Math.max(0, regToBePaid - regPaid),
          billNo: regBillNo,
          date: regDate
        },
        semOdd: {
          label: semOddLabel,
          toBePaid: semOddToBePaid,
          paid: semOddPaid,
          balance: semOddToBePaid - semOddPaid,
          billNo: semOddBillNo,
          date: semOddDate
        },
        semEven: {
          label: semEvenLabel,
          toBePaid: semEvenToBePaid,
          paid: semEvenPaid,
          balance: Math.max(0, semEvenToBePaid - semEvenPaid),
          billNo: semEvenBillNo,
          date: semEvenDate
        },
        busOdd: {
          label: `Bus ${semOddLabel}`,
          toBePaid: busOddToBePaid,
          paid: busOddPaid,
          balance: Math.max(0, busOddToBePaid - busOddPaid),
          billNo: busOddBillNo,
          date: busOddDate
        },
        busEven: {
          label: `Bus ${semEvenLabel}`,
          toBePaid: busEvenToBePaid,
          paid: busEvenPaid,
          balance: Math.max(0, busEvenToBePaid - busEvenPaid),
          billNo: busEvenBillNo,
          date: busEvenDate
        }
      }
    });

    r++;
  }

  return parsedRecords;
}

function parseGenericFlatFeeMatrix(matrix, sourceName = 'Sheet1') {
  if (!Array.isArray(matrix) || matrix.length === 0) return [];
  let headerIdx = -1;
  for (let r = 0; r < Math.min(matrix.length, 15); r++) {
    const rowStr = (matrix[r] || []).map(c => String(c || '').toLowerCase().replace(/[^a-z0-9]/g, '')).join(' ');
    if (rowStr.includes('name') && (rowStr.includes('tuition') || rowStr.includes('paid') || rowStr.includes('fee') || rowStr.includes('roll') || rowStr.includes('reg'))) {
      headerIdx = r;
      break;
    }
  }
  if (headerIdx === -1) return [];

  const headers = (matrix[headerIdx] || []).map(h => String(h || '').trim());
  const cleanHeaders = headers.map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ''));

  const findIdx = (...aliases) => {
    for (const a of aliases) {
      const ca = a.toLowerCase().replace(/[^a-z0-9]/g, '');
      const exact = cleanHeaders.indexOf(ca);
      if (exact !== -1) return exact;
    }
    for (const a of aliases) {
      const ca = a.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (ca.length < 4) continue;
      const partial = cleanHeaders.findIndex(h => h.includes(ca));
      if (partial !== -1) return partial;
    }
    return -1;
  };

  const cName = findIdx('studentname', 'studentsname', 'name', 'fullname');
  const cReg = findIdx('regno', 'registerno', 'registrationnumber');
  const cRoll = findIdx('rollno', 'rollnumber', 'studentid');
  const cDept = findIdx('department', 'dept', 'course');
  const cYear = findIdx('year', 'classyear');
  const cBatch = findIdx('batch', 'academicyear');
  const cOrig = findIdx('originalfee', 'originalfees', 'annualfee');
  const cSchol = findIdx('scholarship', 'scholarshipamount', 'concession');
  const cTuiTot = findIdx('tuitiontotal', 'tuitionfee', 'actualamounttobepaid');
  const cTuiPaid = findIdx('tuitionpaid', 'amountpaidtilldate', 'paidtuition');
  const cExamTot = findIdx('examtotal', 'examfee');
  const cExamPaid = findIdx('exampaid');
  const cTrTot = findIdx('transporttotal', 'transportfee', 'busfare');
  const cTrPaid = findIdx('transportpaid', 'buspaid');
  const cMiscTot = findIdx('misctotal', 'miscfee');
  const cMiscPaid = findIdx('miscpaid');
  const cTotal = findIdx('totalfee', 'total');
  const cPaid = findIdx('paidfee', 'amountpaid', 'paid');
  const cReceipt = findIdx('receiptno', 'billno', 'billnumber', 'receipt');
  const cDate = findIdx('paymentdate', 'lastpaymentdate', 'dateofpayment', 'date');
  const cMode = findIdx('paymentmode', 'mode');

  if (cName === -1 && cReg === -1 && cRoll === -1) return [];

  const records = [];
  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const name = cName !== -1 ? String(row[cName] || '').trim() : '';
    const regNo = cReg !== -1 ? String(row[cReg] || '').trim().toUpperCase() : '';
    const rollNo = cRoll !== -1 ? String(row[cRoll] || '').trim().toUpperCase() : '';
    if (!name && !regNo && !rollNo) continue;

    const deptRaw = cDept !== -1 ? String(row[cDept] || '').trim() : '';
    const deptKey = normalizeDeptKey(deptRaw);
    const fixedAnnual = DEPT_FIXED_FEES[deptKey] || 27000;
    const yearNum = cYear !== -1 ? normalizeYearNum(row[cYear]) : 1;
    const academicYear = cBatch !== -1 ? String(row[cBatch] || '').trim() || '2026-2027' : '2026-2027';

    const originalFee = cOrig !== -1 ? (toNum(row[cOrig]) || fixedAnnual) : fixedAnnual;
    const scholarshipAmount = cSchol !== -1 ? toNum(row[cSchol]) : 0;
    const tuiPaid = cTuiPaid !== -1 ? toNum(row[cTuiPaid]) : (cTuiTot === -1 && cPaid !== -1 ? toNum(row[cPaid]) : 0);
    const tuiTotal = cTuiTot !== -1
      ? Math.max(toNum(row[cTuiTot]), tuiPaid)
      : (cTotal !== -1 && cTrTot === -1 && cExamTot === -1 && cMiscTot === -1
        ? Math.max(toNum(row[cTotal]), tuiPaid)
        : Math.max(Math.max(0, originalFee - scholarshipAmount), tuiPaid));

    const examPaid = cExamPaid !== -1 ? toNum(row[cExamPaid]) : 0;
    const examTotal = cExamTot !== -1 ? Math.max(toNum(row[cExamTot]), examPaid) : examPaid;
    const trPaid = cTrPaid !== -1 ? toNum(row[cTrPaid]) : 0;
    const trTotal = cTrTot !== -1 ? Math.max(toNum(row[cTrTot]), trPaid) : trPaid;
    const miscPaid = cMiscPaid !== -1 ? toNum(row[cMiscPaid]) : 0;
    const miscTotal = cMiscTot !== -1 ? Math.max(toNum(row[cMiscTot]), miscPaid) : miscPaid;

    records.push({
      source: sourceName,
      sourceRow: r + 1,
      name,
      regNo,
      rollNo,
      deptRaw,
      deptKey,
      department: deptKey ? getCanonicalDepartmentName(deptKey) : (deptRaw || 'General'),
      course: deptKey ? getCanonicalCourseCode(deptKey) : (deptRaw || 'UG'),
      yearNum: yearNum || 1,
      year: yearNumToLabel(yearNum || 1),
      sem: yearNumToSem(yearNum || 1),
      academicYear,
      batch: /^\d{4}-\d{4}$/.test(academicYear) ? academicYear : yearNumToBatch(yearNum || 1, 2026),
      hscMarks: '',
      originalTuitionFee: originalFee,
      scholarshipMarks: scholarshipAmount,
      scholarshipOthers: 0,
      scholarshipAmount,
      tuitionTotal: tuiTotal,
      tuitionPaid: tuiPaid,
      tuitionPending: Math.max(0, tuiTotal - tuiPaid),
      examTotal,
      examPaid,
      transportTotal: trTotal,
      transportPaid: trPaid,
      transportPending: Math.max(0, trTotal - trPaid),
      transportAssigned: trTotal > 0 || trPaid > 0,
      miscTotal,
      miscPaid,
      receiptNo: cReceipt !== -1 ? cleanBillNumbers(row[cReceipt]) : '',
      lastPaymentDate: cDate !== -1 ? getLatestIsoDate(row[cDate]) : '',
      paymentMode: cMode !== -1 ? String(row[cMode] || '').trim() : ((tuiPaid + examPaid + trPaid + miscPaid) > 0 ? 'Cash' : ''),
      feeDetails: null
    });
  }
  return records;
}

// Excel files frequently carry a bloated "!ref" (e.g. A1:XFD1048576) because
// formatting was applied to whole columns. sheet_to_json iterates the entire
// declared range, which can take many minutes for an otherwise small sheet.
// Trim the used range to the cells that actually contain data first.
function trimWorksheetRange(ws) {
  if (!ws || !ws['!ref']) return ws;
  const declared = xlsx.utils.decode_range(ws['!ref']);
  let maxRow = -1;
  let maxCol = -1;
  for (const key of Object.keys(ws)) {
    if (!key || key.charCodeAt(0) === 33 /* ! */) continue;
    const cell = ws[key];
    if (!cell) continue;
    const hasValue = cell.v !== undefined && cell.v !== null && cell.v !== '';
    if (!hasValue && !cell.f) continue;
    let addr;
    try {
      addr = xlsx.utils.decode_cell(key);
    } catch (_) {
      continue;
    }
    if (addr.r > maxRow) maxRow = addr.r;
    if (addr.c > maxCol) maxCol = addr.c;
  }
  if (maxRow < 0 || maxCol < 0) {
    ws['!ref'] = 'A1:A1';
    return ws;
  }
  ws['!ref'] = xlsx.utils.encode_range({
    s: { r: declared.s.r, c: declared.s.c },
    e: { r: maxRow, c: maxCol }
  });
  return ws;
}

function parseFeeWorkbookBuffer(buffer, fileName = 'upload.xlsx') {
  const isCsv = String(fileName || '').toLowerCase().endsWith('.csv');
  const wb = xlsx.read(buffer, { type: 'buffer', cellDates: !isCsv, raw: isCsv });
  const allRows = [];
  for (const sheetName of wb.SheetNames || []) {
    const lowerSheet = String(sheetName || '').toLowerCase();
    if (lowerSheet.includes('pending') || lowerSheet.includes('strength') || lowerSheet.includes('summary')) {
      continue;
    }
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    trimWorksheetRange(ws);
    const matrix = xlsx.utils.sheet_to_json(ws, { header: 1, defval: '' });
    const rows = parseCollegeMatrix(matrix, `${fileName} (${sheetName})`);
    allRows.push(...rows);
  }
  return allRows;
}

// ─── Fuzzy Tamil/Indian Name Matcher ───────────────────────────────────────────

function cleanNameTokens(raw) {
  const s = String(raw || '').toUpperCase()
    .replace(/\./g, ' ')
    .replace(/[^A-Z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const tokens = s.split(' ').filter(Boolean);
  const initials = [];
  const words = [];
  for (const t of tokens) {
    if (t.length === 1) initials.push(t);
    else words.push(t);
  }
  return { raw: s, tokens, initials, words };
}

function phoneticNormalize(str) {
  return String(str || '').toUpperCase()
    .replace(/[^A-Z]/g, '')
    .replace(/IY/g, 'I')
    .replace(/EY/g, 'E')
    .replace(/SH/g, 'S')
    .replace(/CH/g, 'S')
    .replace(/TH/g, 'T')
    .replace(/DH/g, 'D')
    .replace(/BH/g, 'B')
    .replace(/PH/g, 'F')
    .replace(/GH/g, 'G')
    .replace(/KH/g, 'K')
    .replace(/ZH/g, 'L')
    .replace(/EE/g, 'I')
    .replace(/OO/g, 'U')
    .replace(/AA/g, 'A')
    .replace(/Y/g, 'I')
    .replace(/Z/g, 'S')
    .replace(/W/g, 'V')
    .replace(/P/g, 'B')
    .replace(/T/g, 'D')
    .replace(/K/g, 'G')
    .replace(/C/g, 'S')
    .replace(/(.)\1+/g, '$1');
}

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  let previous = Array.from({ length: n + 1 }, (_, i) => i);
  let current = new Array(n + 1);

  for (let i = 1; i <= m; i++) {
    current[0] = i;
    for (let j = 1; j <= n; j++) {
      current[j] = a[i - 1] === b[j - 1]
        ? previous[j - 1]
        : 1 + Math.min(current[j - 1], previous[j], previous[j - 1]);
    }
    [previous, current] = [current, previous];
  }
  return previous[n];
}

function buildNameBigrams(phonetic) {
  const set = new Set();
  for (let i = 0; i < phonetic.length - 1; i++) {
    set.add(phonetic.slice(i, i + 2));
  }
  return set;
}

function prepareMatchName(rawName) {
  const name = cleanNameTokens(rawName);
  const joined = name.words.join('');
  const phonetic = phoneticNormalize(joined);
  return {
    ...name,
    joined,
    all: name.tokens.join(''),
    phonetic,
    phoneticWords: name.words.map(phoneticNormalize),
    firstChar: phonetic.charAt(0),
    bigrams: buildNameBigrams(phonetic),
    // Order-insensitive token key: catches "NX KALPANA NATHAN" vs
    // "KALPANA NATHAN NX" and similar spreadsheet variations.
    tokenKey: [...name.tokens].sort().join('|')
  };
}

// Cheap pre-filter: rejects obviously unrelated names before running the
// (comparatively expensive) Levenshtein based scorer. This keeps matching
// near-linear instead of comparing every Excel row against every student.
function isPlausibleNamePair(c, d) {
  const a = c.phonetic;
  const b = d.phonetic;
  if (!a || !b) return false;

  const minLen = Math.min(a.length, b.length);
  const maxLen = Math.max(a.length, b.length);
  if (minLen >= 4 && minLen / maxLen < 0.45) {
    // Allow short-name vs full-name cases such as ARUN / ARUNKUMAR
    if (!a.startsWith(b) && !b.startsWith(a)) return false;
  }

  if (c.bigrams.size === 0 || d.bigrams.size === 0) return true;
  const small = c.bigrams.size <= d.bigrams.size ? c.bigrams : d.bigrams;
  const large = small === c.bigrams ? d.bigrams : c.bigrams;
  let hits = 0;
  for (const gram of small) {
    if (large.has(gram)) {
      hits++;
      if (hits >= 2) return true;
    }
  }
  return hits >= 1 && Math.min(c.bigrams.size, d.bigrams.size) <= 2;
}

function scorePreparedNameMatch(c, d) {
  const cJoined = c.joined;
  const dJoined = d.joined;
  const cAll = c.all;
  const dAll = d.all;

  if (!cJoined && !cAll) return 0;
  if (c.raw === d.raw) return 1000;
  if (cAll === dAll && cAll.length > 0) return 960;
  if (cJoined === dJoined && cJoined.length > 0) {
    if (c.initials.length && d.initials.length) {
      const common = c.initials.filter(x => d.initials.includes(x)).length;
      return common > 0 ? 940 : 750;
    }
    return 900;
  }

  const cPhon = c.phonetic;
  const dPhon = d.phonetic;
  if (cPhon === dPhon && cPhon.length > 0) {
    if (c.initials.length && d.initials.length) {
      const common = c.initials.filter(x => d.initials.includes(x)).length;
      return common > 0 ? 890 : 700;
    }
    return 860;
  }

  // Handle "MARIAMMAL" vs "MARIAMMAL ALIAS MAHALAKSHMI M"
  if (c.words.length >= 1 && d.phoneticWords.some(w => w === cPhon && cPhon.length >= 5)) {
    return 840;
  }

  const maxLen = Math.max(cJoined.length, dJoined.length, 1);
  const rawSim = 1 - levenshtein(cJoined, dJoined) / maxLen;
  const phonMax = Math.max(cPhon.length, dPhon.length, 1);
  const phonSim = 1 - levenshtein(cPhon, dPhon) / phonMax;

  let prefixWordSim = 0;
  if (c.words.length >= 1 && d.words.length > 1) {
    const dFirst = d.phoneticWords[0];
    const dist = levenshtein(cPhon, dFirst);
    prefixWordSim = 1 - dist / Math.max(cPhon.length, dFirst.length, 1);
  }
  if (d.words.length >= 1 && c.words.length > 1) {
    const cFirst = c.phoneticWords[0];
    const dist = levenshtein(cFirst, dPhon);
    prefixWordSim = Math.max(prefixWordSim, 1 - dist / Math.max(cFirst.length, dPhon.length, 1));
  }

  let best = Math.max(rawSim, phonSim, prefixWordSim * 0.95) * 800;
  if (c.initials.length && d.initials.length) {
    const common = c.initials.filter(x => d.initials.includes(x)).length;
    if (common > 0) best += 50;
    else best -= 80;
  }
  return best;
}

function matchFeeRowsToStudents(parsedRows, dbStudents) {
  const usedStudentIds = new Set();
  const parsedNames = parsedRows.map(row => prepareMatchName(row.name));
  const studentMetadata = new Map();
  const studentsByDepartment = new Map();
  const studentsByYear = new Map();
  const studentsByDepartmentAndYear = new Map();
  const assignments = parsedRows.map(row => ({
    parsed: row,
    student: null,
    matchType: 'unmatched',
    score: 0
  }));

  const addToBucket = (map, key, student) => {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(student);
  };

  for (const student of dbStudents) {
    const department = normalizeDeptKey(student.department || student.course);
    const year = normalizeYearNum(student.year);
    const preparedName = prepareMatchName(student.name);
    studentMetadata.set(student, {
      id: String(student._id),
      department,
      year,
      name: preparedName
    });

    addToBucket(studentsByDepartment, department, student);
    addToBucket(studentsByYear, year, student);
    addToBucket(studentsByDepartmentAndYear, `${department}:${year}`, student);
  }

  // Candidate lists are cached so repeated rows never rebuild (and re-allocate)
  // the same merged arrays.
  const candidateCache = new Map();
  const cachedCandidates = (key, build) => {
    if (!candidateCache.has(key)) candidateCache.set(key, build());
    return candidateCache.get(key);
  };

  const getSameYearCandidates = (department, year) => {
    if (!year) {
      if (!department) return dbStudents;
      return cachedCandidates(`d:${department}`, () => [
        ...(studentsByDepartment.get(department) || []),
        ...(studentsByDepartment.get('') || [])
      ]);
    }
    if (!department) {
      return cachedCandidates(`y:${year}`, () => studentsByYear.get(year) || []);
    }
    return cachedCandidates(`dy:${department}:${year}`, () => [
      ...(studentsByDepartmentAndYear.get(`${department}:${year}`) || []),
      ...(studentsByDepartmentAndYear.get(`:${year}`) || [])
    ]);
  };

  const getSameDepartmentCandidates = (department) => {
    if (!department) return dbStudents;
    return cachedCandidates(`d:${department}`, () => [
      ...(studentsByDepartment.get(department) || []),
      ...(studentsByDepartment.get('') || [])
    ]);
  };

  // Index by RegNo / RollNo / StudentId
  const idIndex = new Map();
  for (const s of dbStudents) {
    [s.regNo, s.studentId, s.rollNo, s.admNo].forEach(val => {
      const k = String(val || '').trim().toUpperCase();
      if (k && k !== '—' && k !== '-') idIndex.set(k, s);
    });
  }

  // Pass 1: Direct ID match
  assignments.forEach(item => {
    const p = item.parsed;
    const keys = [p.regNo, p.rollNo].map(k => String(k || '').trim().toUpperCase()).filter(Boolean);
    for (const k of keys) {
      const s = idIndex.get(k);
      if (s && !usedStudentIds.has(String(s._id))) {
        item.student = s;
        item.matchType = 'id';
        item.score = 1000;
        usedStudentIds.add(String(s._id));
        break;
      }
    }
  });

  // Only the best few candidates per row are kept. Collecting every qualifying
  // pair (the previous behaviour) produced millions of objects and made large
  // sheets take minutes.
  const MAX_CANDIDATES_PER_ROW = 5;
  const MAX_SCORED_CANDIDATES_PER_ROW = 40;
  const pushTopCandidate = (list, candidate) => {
    if (list.length < MAX_CANDIDATES_PER_ROW) {
      list.push(candidate);
      if (list.length === MAX_CANDIDATES_PER_ROW) list.sort((a, b) => b.sc - a.sc);
      return;
    }
    if (candidate.sc <= list[list.length - 1].sc) return;
    list[list.length - 1] = candidate;
    list.sort((a, b) => b.sc - a.sc);
  };

  const countBigramOverlap = (a, b) => {
    const small = a.size <= b.size ? a : b;
    const large = small === a ? b : a;
    let hits = 0;
    for (const gram of small) {
      if (large.has(gram)) hits++;
    }
    return hits;
  };

  const countWordOverlap = (a, b) => {
    if (!a.length || !b.length) return 0;
    const small = a.length <= b.length ? a : b;
    const large = small === a ? b : a;
    let hits = 0;
    for (const word of small) {
      if (large.includes(word)) hits++;
    }
    return hits;
  };

  const countInitialOverlap = (a, b) => {
    if (!a.length || !b.length) return 0;
    let hits = 0;
    for (const x of a) {
      if (b.includes(x)) hits++;
    }
    return hits;
  };

  const byCandidateScore = (a, b) =>
    (b.tokenMatch - a.tokenMatch) || (b.overlap - a.overlap) ||
    (b.words - a.words) || (b.initials - a.initials);

  const collectPairs = (threshold, getCandidates, matchDept, matchYear) => {
    const pairs = [];
    const ranked = [];
    assignments.forEach((item, idx) => {
      if (item.student) return;
      const p = item.parsed;
      const pDept = normalizeDeptKey(p.deptKey || p.department || p.course);
      const pYear = normalizeYearNum(p.yearNum);
      const prepared = parsedNames[idx];
      const candidates = getCandidates(pDept, pYear);
      // Large pools: names with a different leading phonetic letter almost
      // never refer to the same person; skipping them keeps matching fast.
      // Rows that begin with initials (e.g. "NX KALPANA NATHAN") are exempt.
      const gateByFirstChar = candidates.length > 250 && (prepared.tokens[0] || '').length > 2;

      ranked.length = 0;
      for (const s of candidates) {
        const metadata = studentMetadata.get(s);
        if (!metadata || usedStudentIds.has(metadata.id)) continue;
        if (matchDept && pDept && metadata.department && pDept !== metadata.department) continue;
        if (matchYear && pYear && metadata.year !== pYear) continue;

        const tokenMatch = metadata.name.tokenKey === prepared.tokenKey;
        if (gateByFirstChar && !tokenMatch && metadata.name.firstChar !== prepared.firstChar) continue;

        const overlap = countBigramOverlap(prepared.bigrams, metadata.name.bigrams);
        if (overlap < 1) continue;
        if (overlap < 2 && metadata.name.bigrams.size > 2) continue;
        ranked.push({
          s,
          overlap,
          tokenMatch: tokenMatch ? 1 : 0,
          words: countWordOverlap(prepared.words, metadata.name.words),
          initials: countInitialOverlap(prepared.initials, metadata.name.initials)
        });
        if (ranked.length >= MAX_SCORED_CANDIDATES_PER_ROW * 2) {
          ranked.sort(byCandidateScore);
          ranked.length = MAX_SCORED_CANDIDATES_PER_ROW;
        }
      }

      if (ranked.length > MAX_SCORED_CANDIDATES_PER_ROW) {
        ranked.sort(byCandidateScore);
        ranked.length = MAX_SCORED_CANDIDATES_PER_ROW;
      }

      const best = [];
      for (const { s } of ranked) {
        const metadata = studentMetadata.get(s);
        if (!isPlausibleNamePair(prepared, metadata.name)) continue;
        const sc = scorePreparedNameMatch(prepared, metadata.name);
        if (sc >= threshold) pushTopCandidate(best, { idx, s, sc });
      }

      for (const candidate of best) pairs.push(candidate);
    });
    return pairs.sort((a, b) => b.sc - a.sc);
  };

  // Pass 2: Same Department + Same Year greedy match
  const pairsSameYD = collectPairs(620, getSameYearCandidates, true, true);
  for (const { idx, s, sc } of pairsSameYD) {
    if (assignments[idx].student || usedStudentIds.has(String(s._id))) continue;
    assignments[idx].student = s;
    assignments[idx].matchType = sc >= 850 ? 'exact' : 'fuzzy';
    assignments[idx].score = Math.round(sc);
    usedStudentIds.add(String(s._id));
  }

  // Pass 3: Same Department across any Year (handles un-promoted academic year students)
  const pairsSameDept = collectPairs(680, (department) => getSameDepartmentCandidates(department), true, false);
  for (const { idx, s, sc } of pairsSameDept) {
    if (assignments[idx].student || usedStudentIds.has(studentMetadata.get(s).id)) continue;
    assignments[idx].student = s;
    assignments[idx].matchType = 'dept-fallback';
    assignments[idx].score = Math.round(sc);
    usedStudentIds.add(studentMetadata.get(s).id);
  }

  return assignments;
}

module.exports = {
  DEPT_FIXED_FEES,
  normalizeDeptKey,
  getCanonicalDepartmentName,
  getCanonicalCourseCode,
  normalizeYearNum,
  yearNumToLabel,
  yearNumToSem,
  yearNumToBatch,
  parseFeeWorkbookBuffer,
  parseCollegeMatrix,
  matchFeeRowsToStudents
};
