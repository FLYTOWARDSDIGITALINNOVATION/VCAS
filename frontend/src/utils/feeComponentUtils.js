// Shared helpers for the per-category fee component catalogues
// (Exam Fees, Transport Fees and Tuition Fees).
//
// Super Admin maintains the catalogue in the Fee Structure document, the
// Accountant picks a component from a dropdown (amount auto-fills) and every
// saved component is kept as a separate line item inside the section's
// feeBreakdown (`feeBreakdown.<section>.items`) exactly like Miscellaneous
// fees are kept inside `feeBreakdown.misc.items`.

export const FEE_COMPONENT_CONFIG = {
  exam: {
    feeStructureKey: 'examFees',
    formField: 'examFeeName',
    sectionLabel: 'Exam Fees'
  },
  transport: {
    feeStructureKey: 'transportFees',
    formField: 'transportFeeName',
    sectionLabel: 'Transport Fees'
  },
  tuition: {
    feeStructureKey: 'tuitionFees',
    formField: 'tuitionFeeName',
    sectionLabel: 'Tuition Fees'
  }
};

// Super Admin adds components from the fee tab; nothing is pre-filled.
export const DEFAULT_EXAM_FEES = [];
export const DEFAULT_TRANSPORT_FEES = [];
export const DEFAULT_TUITION_FEES = [];

export const DEFAULT_COMPONENTS_BY_CATEGORY = {
  exam: DEFAULT_EXAM_FEES,
  transport: DEFAULT_TRANSPORT_FEES,
  tuition: DEFAULT_TUITION_FEES
};

export function getFeeComponents(feeStructure, category) {
  const config = FEE_COMPONENT_CONFIG[category];
  if (!config) return [];
  const list = feeStructure && feeStructure[config.feeStructureKey];
  if (Array.isArray(list)) {
    const seen = new Set();
    return list
      .map(item => ({
        feeType: String(item?.feeType || '').trim(),
        amount: Math.max(0, Number(item?.amount) || 0)
      }))
      .filter(item => {
        if (!item.feeType) return false;
        const key = item.feeType.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }
  return [];
}

export function findFeeComponent(list, name) {
  const target = String(name || '').trim().toLowerCase();
  if (!target) return null;
  return (list || []).find(item => String(item?.feeType || '').trim().toLowerCase() === target) || null;
}

const toNumber = value => {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : 0;
};

export function computeItemStatus(amount, paid) {
  if (paid > 0 && paid >= amount) return 'Paid';
  if (paid > 0) return 'Partial';
  return 'Pending';
}

export function normalizeSectionItems(items) {
  if (!Array.isArray(items)) return [];
  return items
    .filter(Boolean)
    .map(item => {
      // A component's assessed amount is its own fee — never grow it to match
      // the money collected, otherwise a ₹7,000 fee paid over time starts
      // reporting ₹25,000 as the "assessed" amount on bills.
      const assessed = toNumber(item.amount ?? item.total);
      const paid = toNumber(item.paid);
      const amount = assessed > 0 ? assessed : paid;
      return {
        ...item,
        feeType: String(item.feeType || item.name || 'Fee Component').trim() || 'Fee Component',
        amount,
        paid,
        balance: Math.max(0, amount - paid),
        status: computeItemStatus(amount, paid)
      };
    });
}

export function sumSectionItems(items) {
  return normalizeSectionItems(items).reduce(
    (acc, item) => ({
      total: acc.total + toNumber(item.amount),
      paid: acc.paid + toNumber(item.paid)
    }),
    { total: 0, paid: 0 }
  );
}

// Convert a legacy section (total/paid with no items) into a single opening
// line item so a new component can be added on top instead of replacing it.
export function seedSectionItems(section, defaultName) {
  const existing = normalizeSectionItems(section?.items);
  if (existing.length > 0) return existing;

  const total = Math.max(toNumber(section?.total), toNumber(section?.paid));
  const paid = toNumber(section?.paid);
  if (total <= 0) return [];

  const amount = total;
  return [{
    feeType: String(defaultName || section?.name || 'Fee Component').trim() || 'Fee Component',
    amount,
    paid,
    balance: Math.max(0, amount - paid),
    status: computeItemStatus(amount, paid)
  }];
}

// Merge one recorded payment into the section's line items. An existing item
// with the same name accumulates the newly collected amount; otherwise a new
// line item is added.
export function upsertSectionItem(items, payment = {}) {
  const list = normalizeSectionItems(items);
  const feeType = String(payment.feeType || 'Fee Component').trim() || 'Fee Component';
  const incomingTotal = toNumber(payment.total ?? payment.amount);
  const incomingPaid = toNumber(payment.paid);
  const date = payment.date || '';
  const dueDate = payment.dueDate || '';
  const paidAt = payment.paidAt || '';
  const receiptNo = payment.receiptNo || '';

  const index = list.findIndex(
    item => String(item.feeType || '').trim().toLowerCase() === feeType.toLowerCase()
  );

  if (index >= 0) {
    const prev = list[index];
    const nextPaid = toNumber(prev.paid) + incomingPaid;
    // The assessed amount is the component's own fee, not the running total of
    // what has been collected. Letting `paid` raise `amount` turned a ₹7,000
    // Registration Fee into a ₹25,000 "assessed" fee after partial payments.
    const assessed = Math.max(toNumber(prev.amount), incomingTotal);
    const nextAmount = assessed > 0 ? assessed : nextPaid;
    list[index] = {
      ...prev,
      feeType,
      amount: nextAmount,
      paid: nextPaid,
      balance: Math.max(0, nextAmount - nextPaid),
      status: computeItemStatus(nextAmount, nextPaid),
      date: date || prev.date || '',
      dueDate: dueDate || prev.dueDate || '',
      paidAt: paidAt || prev.paidAt || '',
      receiptNo: receiptNo || prev.receiptNo || ''
    };
    return list;
  }

  const amount = incomingTotal > 0 ? incomingTotal : incomingPaid;
  list.push({
    feeType,
    amount,
    paid: incomingPaid,
    balance: Math.max(0, amount - incomingPaid),
    status: computeItemStatus(amount, incomingPaid),
    date,
    dueDate,
    paidAt,
    receiptNo
  });
  return list;
}

export function getSectionItems(record, sectionKey) {
  const breakdown = record?.feeBreakdown || {};
  return normalizeSectionItems(breakdown?.[sectionKey]?.items);
}

// ── Current bill (latest payment) helpers ──────────────────────────────
// Every fee component line item keeps the payment it was collected under
// (`receiptNo`, `paidAt`, `date`). A printed bill must show only the items that
// belong to the payment being billed. Earlier bills stay stored on the record
// but must never appear on a new receipt.

const toPaymentTime = (value) => {
  const time = new Date(value || '').getTime();
  return Number.isFinite(time) ? time : 0;
};

export function getSectionKeyForPayment(payment = {}) {
  const raw = String(payment.feeKey || payment.feeType || '').toLowerCase();
  if (raw.includes('exam')) return 'exam';
  if (raw.includes('transport') || raw.includes('bus')) return 'transport';
  if (raw.includes('misc')) return 'misc';
  if (
    raw.includes('tuition') || raw.includes('semester') || raw.includes('registration') ||
    raw.includes('course fee') || raw.includes('annual') || raw.includes('admission')
  ) return 'tuition';
  return '';
}

export function getLatestSectionPayment(record, sectionKey) {
  const history = (Array.isArray(record?.paymentHistory) ? record.paymentHistory : [])
    .filter(Boolean)
    .map((payment, index) => ({ payment, index }));
  const sectionHistory = history.filter(({ payment }) => getSectionKeyForPayment(payment) === sectionKey);
  const pool = sectionHistory.length > 0 ? sectionHistory : history;
  if (pool.length === 0) return null;
  return [...pool].sort((a, b) => {
    const paidAtDiff = toPaymentTime(b.payment.paidAt) - toPaymentTime(a.payment.paidAt);
    if (paidAtDiff !== 0) return paidAtDiff;
    const dateDiff = toPaymentTime(b.payment.date) - toPaymentTime(a.payment.date);
    if (dateDiff !== 0) return dateDiff;
    return b.index - a.index;
  })[0].payment;
}

// Return only the line items that belong to the most recent payment (the
// "current bill"). Falls back to every item when nothing identifies the current
// payment so a receipt is never left blank.
export function getCurrentBillSectionItems(record, sectionKey) {
  const allItems = normalizeSectionItems(record?.feeBreakdown?.[sectionKey]?.items);
  if (allItems.length === 0) return allItems;

  const latest = getLatestSectionPayment(record, sectionKey);

  const receipts = Array.from(new Set([
    String(record?.receiptNo || '').trim(),
    String(latest?.receiptNo || '').trim()
  ].filter(Boolean)));
  const latestPaidAt = String(latest?.paidAt || '').trim();
  const latestFeeType = String(latest?.feeType || '').trim().toLowerCase();
  const latestDate = String(latest?.date || record?.lastPaymentDate || '').trim();

  const pick = (predicate) => {
    const matched = allItems.filter(predicate);
    return matched.length > 0 ? matched : null;
  };

  if (receipts.length > 0) {
    const matched = pick(item => receipts.includes(String(item.receiptNo || '').trim()));
    if (matched) return matched;
  }
  if (latestPaidAt) {
    const matched = pick(item => String(item.paidAt || '').trim() === latestPaidAt);
    if (matched) return matched;
  }
  if (latestFeeType) {
    const matched = pick(item => String(item.feeType || item.name || '').trim().toLowerCase() === latestFeeType);
    if (matched) return matched;
  }
  if (latestDate) {
    const matched = pick(item => String(item.date || '').trim() === latestDate);
    if (matched) return matched;
  }
  return allItems;
}

export function isHiddenFeeTableItem(item) {
  const feeType = String(item?.feeType || item?.name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  return [
    'uniform', 'uniformfee', 'uniformfees',
    'book', 'books', 'bookfee', 'bookfees',
    'fine', 'finefee', 'finefees', 'latefine', 'latefinefee', 'latefinefees',
    'finelatefee', 'finelatefees',
    'uniformbook', 'uniformbookfee', 'uniformbookfees',
    'uniformandbook', 'uniformandbookfee', 'uniformandbookfees'
  ].includes(feeType);
}
