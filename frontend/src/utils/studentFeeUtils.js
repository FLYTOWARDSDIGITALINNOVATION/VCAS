import { isHiddenFeeTableItem, sumSectionItems } from './feeComponentUtils';

export function normalizeBatch(batch) {
  if (batch === null || batch === undefined) return '';
  let value = String(batch).trim().replace(/\s*[–—]\s*/g, '-').replace(/\s+/g, '');
  if (/^\d{4}-\d{4}$/.test(value)) return value;
  // Handle 2-digit years e.g. 26-29 -> 2026-2029
  if (/^\d{2}-\d{2}$/.test(value)) {
    const [p1, p2] = value.split('-');
    return `20${p1}-20${p2}`;
  }
  return value || '';
}

export function getStudentBatch(student = {}) {
  if (!student) return '';

  // 1. Direct batch if present
  const direct = normalizeBatch(student.batch);
  if (direct) return direct;

  // 2. From course duration / batch years
  let from = student.courseDurationFrom || student.batchStartYear;
  let to = student.courseDurationTo;
  const duration = Number(student.courseDurationYears) || 3;

  if (from) {
    from = String(from).trim();
    if (from.length === 2) from = `20${from}`;
  }
  if (to) {
    to = String(to).trim();
    if (to.length === 2) to = `20${to}`;
  }

  if (from && to) {
    const calculated = normalizeBatch(`${from}-${to}`);
    if (calculated) return calculated;
  }

  if (from && duration > 0) {
    const calculated = normalizeBatch(`${from}-${Number(from) + duration}`);
    if (calculated) return calculated;
  }

  // 3. Fallback to academic year if present
  const academicYear = normalizeBatch(student.academicYear);
  if (academicYear) return academicYear;

  return '';
}

export function getStudentSemester(student = {}) {
  const rawSemester = String(student.sem || student.semester || '').trim();
  const romanValues = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };
  const ordinalValues = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6 };
  const semesterText = rawSemester.toLowerCase();
  const semesterMatch = semesterText.match(/\d+/);
  const semesterWord = Object.keys(ordinalValues).find(word => semesterText.includes(word));
  const romanSemester = semesterText.replace(/semester|sem/g, '').trim();
  let semesterNumber = semesterMatch
    ? Number(semesterMatch[0])
    : (ordinalValues[semesterWord] || romanValues[romanSemester]);

  if (!semesterNumber) {
    const rawYear = String(student.year || student.academicYearNum || '').toLowerCase();
    const yearMatch = rawYear.match(/\d+/);
    const yearWord = Object.keys(ordinalValues).find(word => rawYear.includes(word));
    const romanYear = rawYear.replace(/year/g, '').trim();
    const yearNumber = yearMatch
      ? Number(yearMatch[0])
      : (ordinalValues[yearWord] || romanValues[romanYear] || 1);
    semesterNumber = yearNumber * 2 - 1;
  }

  const ordinalLabels = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
  return semesterNumber >= 1 && semesterNumber <= ordinalLabels.length
    ? `${ordinalLabels[semesterNumber - 1]} Sem`
    : rawSemester || '1st Sem';
}

const getYearNumber = (value) => {
  const yearText = String(value || '').trim().toLowerCase();
  const numberMatch = yearText.match(/\d+/);
  if (numberMatch) {
    const number = Number(numberMatch[0]);
    return number >= 1 && number <= 3 ? number : 0;
  }
  const yearWord = ['first', 'second', 'third'].findIndex(word => yearText.includes(word));
  if (yearWord >= 0) return yearWord + 1;
  const romanYear = yearText.replace(/year/g, '').trim();
  return ({ i: 1, ii: 2, iii: 3 })[romanYear] || 0;
};

export function getAcademicYearCode(year) {
  return ['I', 'II', 'III'][getYearNumber(year) - 1] || 'I';
}

export function getAcademicYearFromSemester(semester) {
  const semesterNumber = Number(String(semester || '').match(/\d+/)?.[0]) || 1;
  return ['I', 'II', 'III'][Math.ceil(semesterNumber / 2) - 1] || 'I';
}

export function getSemesterForAcademicYear(year, currentSemester) {
  const yearNumber = getYearNumber(year) || 1;
  const firstSemester = (yearNumber - 1) * 2 + 1;
  const currentSemesterNumber = Number(String(currentSemester || '').match(/\d+/)?.[0]) || 0;
  if (currentSemesterNumber >= firstSemester && currentSemesterNumber <= firstSemester + 1) {
    return `${['1st', '2nd', '3rd', '4th', '5th', '6th'][currentSemesterNumber - 1]} Sem`;
  }
  return `${['1st', '2nd', '3rd', '4th', '5th', '6th'][firstSemester - 1]} Sem`;
}

export function getStudentYear(student = {}) {
  const semesterNumber = Number(getStudentSemester(student).match(/\d+/)?.[0]) || 1;
  return `${['1st', '2nd', '3rd'][Math.ceil(semesterNumber / 2) - 1] || '1st'} Year`;
}

// ── Fee section helpers ─────────────────────────────────────────────
// Fee payments can be stored either on a section (feeBreakdown.tuition.paid)
// or only on the record itself (paidFee). Older/edited records sometimes have
// an unallocated paidFee while the section paid stays 0, which made the
// per-section fee tabs show ₹0 even though collections showed the payment.
export const FEE_SECTION_KEYS = ['tuition', 'exam', 'transport', 'misc'];

const toAmount = (value) => {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : 0;
};

const getItemizedTuitionAmounts = (items) => {
  const visibleItems = Array.isArray(items)
    ? items.filter(item => item && !isHiddenFeeTableItem(item))
    : [];
  if (visibleItems.length === 0) return null;

  const amounts = sumSectionItems(visibleItems);
  return {
    total: Math.max(amounts.total, amounts.paid),
    paid: amounts.paid
  };
};

export function hasScholarship(record = {}) {
  const tuition = record.feeBreakdown?.tuition || {};
  return Number(record.scholarshipAmount || 0) > 0 ||
    Number(record.scholarshipMarks || 0) + Number(record.scholarshipOthers || 0) > 0 ||
    tuition.scholarshipApplied === true ||
    Boolean(tuition.scholarshipId && tuition.scholarshipId !== 'none');
}

export function getFeeSectionKeyFromType(feeType = '') {
  const type = String(feeType || '').toLowerCase();
  if (!type.trim()) return '';
  if (type.includes('exam')) return 'exam';
  if (type.includes('transport')) return 'transport';
  if (type.includes('misc')) return 'misc';
  if (type.includes('tuition') || type.includes('semester') || type.includes('course fee') || type.includes('base')) return 'tuition';
  return '';
}

// Returns the section that should receive a record-level payment that was never
// stored against a fee head. Explicit fee type wins; otherwise the only section
// with an assessed total; otherwise tuition (legacy default).
export function getUnallocatedPaymentSection(record = {}) {
  const breakdown = record.feeBreakdown || {};
  const allocatedPaid = FEE_SECTION_KEYS.reduce(
    (sum, key) => sum + toAmount(breakdown[key]?.paid),
    0
  );
  const overallPaid = toAmount(record.paidFee ?? record.paidAmount);
  if (overallPaid <= allocatedPaid) return '';

  const typedKey = getFeeSectionKeyFromType(record.feeType || record.feeCategory);
  if (typedKey) return typedKey;

  const sectionsWithTotal = FEE_SECTION_KEYS.filter(
    (key) => toAmount(breakdown[key]?.total) > 0
  );
  if (sectionsWithTotal.length === 1) return sectionsWithTotal[0];

  return 'tuition';
}

// Resolve total / paid / pending for one fee head, honouring a record-level
// paidFee that has not been allocated to any section yet.
export function getSectionFeeAmounts(record = {}, sectionKey = 'tuition') {
  // Normalise first so this matches exactly what the shared record list and
  // the other fee tabs display (a partially allocated paidFee still counts).
  const normalized = normalizeFeeBreakdownPayment(record);
  const breakdown = normalized.feeBreakdown || {};
  const section = breakdown[sectionKey] || {};
  const targetKey = getUnallocatedPaymentSection(normalized);

  let paid = toAmount(section.paid);
  if (targetKey === sectionKey) {
    const allocatedPaid = FEE_SECTION_KEYS.reduce(
      (sum, key) => sum + toAmount(breakdown[key]?.paid),
      0
    );
    const otherAllocated = Math.max(0, allocatedPaid - paid);
    const share = Math.max(0, toAmount(normalized.paidFee ?? normalized.paidAmount) - otherAllocated);
    paid = Math.max(paid, share);
  }

  let total = toAmount(section.total);
  if (total <= 0 && targetKey === sectionKey) {
    // Only the tuition head may fall back to the record-level annual fee; for
    // other heads the record total covers every section and would be wrong.
    if (targetKey === 'tuition') {
      const otherTotals = FEE_SECTION_KEYS
        .filter((key) => key !== 'tuition')
        .reduce((sum, key) => sum + toAmount(breakdown[key]?.total), 0);
      total = Math.max(Math.max(0, toAmount(normalized.totalFee) - otherTotals), paid);
    } else {
      total = paid;
    }
  }
  if (total < paid) total = paid;

  if (sectionKey === 'tuition') {
    const itemized = getItemizedTuitionAmounts(section.items);
    if (itemized) {
      return {
        ...itemized,
        pending: Math.max(0, itemized.total - itemized.paid)
      };
    }
  }

  return {
    total,
    paid,
    pending: Math.max(0, total - paid)
  };
}

// Move a record-level paidFee into the matching fee head so every section view
// (table, summary, receipt) sees the same paid amount. Idempotent.
export function normalizeFeeBreakdownPayment(record = {}) {
  if (!record || !record.feeBreakdown) return record;

  const targetKey = getUnallocatedPaymentSection(record);
  if (!targetKey) return record;

  const breakdown = record.feeBreakdown;
  const section = breakdown[targetKey] || {};
  const allocatedPaid = FEE_SECTION_KEYS.reduce(
    (sum, key) => sum + toAmount(breakdown[key]?.paid),
    0
  );
  const unallocated = Math.max(0, toAmount(record.paidFee ?? record.paidAmount) - allocatedPaid);
  if (unallocated <= 0) return record;

  const paid = toAmount(section.paid) + unallocated;
  let total = toAmount(section.total);
  if (total <= 0) {
    // Tuition can inherit the record-level annual fee; other heads must not,
    // because that total spans all fee sections.
    if (targetKey === 'tuition') {
      const otherTotals = FEE_SECTION_KEYS
        .filter((key) => key !== 'tuition')
        .reduce((sum, key) => sum + toAmount(breakdown[key]?.total), 0);
      total = Math.max(Math.max(0, toAmount(record.totalFee) - otherTotals), paid);
    } else {
      total = paid;
    }
  }
  if (total < paid) total = paid;

  return {
    ...record,
    feeBreakdown: {
      ...breakdown,
      [targetKey]: {
        ...section,
        total,
        paid,
        pending: Math.max(0, total - paid)
      }
    }
  };
}

const LEGACY_INFLATED_TOTALS = new Set([25000, 35000, 34050, 34850]);

// Compute consistent totals across all fee heads.
// Annual tuition (e.g. ₹28,000 for CS/AI/CFS, ₹27,000 for B.Com/BBA) belongs
// solely to the tuition head: payments for exam, transport, or miscellaneous
// fees add to their own heads and NEVER reduce the tuition balance due.
export function computeStudentFeeSummary(record = {}, fixedAnnualFee = 0) {
  const breakdown = record?.feeBreakdown || {};
  const miscCleared = Boolean(
    breakdown.misc &&
    Number(breakdown.misc.paid || 0) === 0 &&
    Number(breakdown.misc.total || 0) === 0
  );

  let tuitionPaid = toAmount(breakdown.tuition?.paid);
  let examPaid = toAmount(breakdown.exam?.paid);
  let transportPaid = toAmount(breakdown.transport?.paid);
  let miscPaid = miscCleared ? 0 : toAmount(breakdown.misc?.paid);

  const sectionPaid = tuitionPaid + examPaid + transportPaid + miscPaid;
  const recordPaid = toAmount(record?.paidFee ?? record?.paidAmount);

  // If payments were recorded at the record level with no breakdown yet,
  // route them to the matching fee head so non-tuition payments don't reduce tuition.
  if (sectionPaid === 0 && recordPaid > 0) {
    const targetKey = getFeeSectionKeyFromType(record?.feeType || record?.feeCategory) || 'tuition';
    if (targetKey === 'exam') examPaid = recordPaid;
    else if (targetKey === 'transport') transportPaid = recordPaid;
    else if (targetKey === 'misc') miscPaid = recordPaid;
    else tuitionPaid = recordPaid;
  }

  const itemizedTuition = getItemizedTuitionAmounts(breakdown.tuition?.items);
  if (itemizedTuition) tuitionPaid = itemizedTuition.paid;

  const annualTuitionFee = toAmount(fixedAnnualFee);
  const rawTuitionTotal = toAmount(breakdown.tuition?.total);
  const hasScholarship = toAmount(record?.scholarshipAmount) > 0;
  const isFullScholarship = hasScholarship &&
    toAmount(record?.originalTuitionFee || annualTuitionFee) > 0 &&
    toAmount(record?.scholarshipAmount) >= toAmount(record?.originalTuitionFee || annualTuitionFee);

  let tuitionTotal;
  if (itemizedTuition) {
    tuitionTotal = itemizedTuition.total;
  } else if (isFullScholarship) {
    tuitionTotal = tuitionPaid;
  } else if ((record?.manualTotalEdit || hasScholarship) && rawTuitionTotal > 0) {
    tuitionTotal = rawTuitionTotal;
  } else {
    tuitionTotal = (!record?.manualTotalEdit && (rawTuitionTotal <= 0 || LEGACY_INFLATED_TOTALS.has(rawTuitionTotal)))
      ? annualTuitionFee
      : (rawTuitionTotal > 0 ? rawTuitionTotal : annualTuitionFee);
  }

  if (!record?.manualTotalEdit && !hasScholarship && annualTuitionFee > 0 && tuitionTotal > annualTuitionFee && tuitionPaid <= annualTuitionFee) {
    tuitionTotal = annualTuitionFee;
  }
  tuitionTotal = Math.max(tuitionTotal, tuitionPaid);

  const examTotal = (examPaid > 0 || (Array.isArray(breakdown.exam?.items) && breakdown.exam.items.length > 0))
    ? Math.max(toAmount(breakdown.exam?.total), examPaid)
    : 0;
  const transportAssigned = Boolean(breakdown.transport?.assigned) ||
    (Array.isArray(breakdown.transport?.items) && breakdown.transport.items.length > 0);
  const transportTotal = (transportPaid > 0 || transportAssigned)
    ? Math.max(toAmount(breakdown.transport?.total), transportPaid)
    : 0;
  const miscTotal = (!miscCleared && miscPaid > 0) ? Math.max(toAmount(breakdown.misc?.total), miscPaid) : 0;

  const tuitionPending = Math.max(0, tuitionTotal - tuitionPaid);
  const examPending = Math.max(0, examTotal - examPaid);
  const transportPending = Math.max(0, transportTotal - transportPaid);
  const miscPending = Math.max(0, miscTotal - miscPaid);

  const combinedPaid = tuitionPaid + examPaid + transportPaid + miscPaid;
  const paid = (record?.manualPaidEdit && recordPaid !== combinedPaid) ? recordPaid : combinedPaid;
  const combinedTotal = tuitionTotal + examTotal + transportTotal + miscTotal;

  // Respect explicit manual total overrides when they weren't just the old
  // inline-edit bug locking totalFee at annualTuitionFee despite other fees.
  const rawRecordTotal = toAmount(record?.totalFee);
  const otherTotal = examTotal + transportTotal + miscTotal;
  const useManualTotal = Boolean(record?.manualTotalEdit) &&
    rawRecordTotal > 0 &&
    !(annualTuitionFee > 0 && rawRecordTotal === annualTuitionFee && otherTotal > 0);

  const total = Math.max(useManualTotal ? rawRecordTotal : combinedTotal, paid);
  const pending = Math.max(0, total - paid);
  const rawStatus = String(record?.status || record?.feeStatus || '').trim();
  const status = (total > 0 && pending === 0 && paid > 0)
    ? 'Paid'
    : (paid > 0 ? 'Partial' : (rawStatus && rawStatus !== 'Paid' && rawStatus !== 'Partial' ? rawStatus : 'Pending'));

  return {
    total,
    paid,
    pending,
    status,
    breakdown: {
      tuition: {
        ...(breakdown.tuition || {}),
        total: tuitionTotal,
        paid: tuitionPaid,
        pending: tuitionPending
      },
      exam: {
        ...(breakdown.exam || {}),
        total: examTotal,
        paid: examPaid,
        pending: examPending
      },
      transport: {
        ...(breakdown.transport || {}),
        total: transportTotal,
        paid: transportPaid,
        pending: transportPending,
        assigned: Boolean(transportAssigned || transportTotal > 0 || transportPaid > 0)
      },
      misc: {
        ...(breakdown.misc || {}),
        total: miscTotal,
        paid: miscPaid,
        pending: miscPending
      }
    }
  };
}