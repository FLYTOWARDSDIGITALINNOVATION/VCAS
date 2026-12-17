export const FEE_RECEIPT_STORAGE_KEY = 'vcas_next_fee_receipt_no';

export function formatFeeReceiptNo(prefix, number) {
  const cleanPrefix = String(prefix || 'Vcas').trim() || 'Vcas';
  const cleanNumber = Number(number);
  return `${cleanPrefix}${Number.isFinite(cleanNumber) ? cleanNumber : 832}`;
}

export function getCachedNextFeeReceiptNo() {
  try {
    const cached = String(localStorage.getItem(FEE_RECEIPT_STORAGE_KEY) || '').trim();
    if (/^[A-Za-z]+\d+$/.test(cached)) return cached;
  } catch (_) {}
  return 'Vcas832';
}

export function setCachedNextFeeReceiptNo(receiptNo) {
  const clean = String(receiptNo || '').trim();
  if (!/^[A-Za-z]+\d+$/.test(clean)) return;
  try {
    localStorage.setItem(FEE_RECEIPT_STORAGE_KEY, clean);
  } catch (_) {}
  try {
    window.dispatchEvent(new CustomEvent('vcas_fee_receipt_updated', { detail: { receiptNo: clean } }));
  } catch (_) {}
}
