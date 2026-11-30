
<<<<<<< HEAD
export const pickMiscItems = (...candidates) => {
  for (const list of candidates) {
    if (Array.isArray(list) && list.length > 0) return list;
  }
  return [];
};

export const getApprovedMiscFeePrice = (feeName, feeStructure = []) => {
  const name = String(feeName || '').trim().toLowerCase();
  if (!name) return null;

  const match = (feeStructure || []).find(
    (fee) => String(fee?.feeType || '').trim().toLowerCase() === name
  );
  if (!match) return null;

  const price = Number(match.amount);
  return Number.isFinite(price) && price >= 0 ? price : null;
};

export const normalizeMiscFeeItems = (items, feeStructure = []) => {
  if (!Array.isArray(items) || items.length === 0) return [];

  return items.map((item) => {
    if (!item) return item;

    const price = getApprovedMiscFeePrice(item.feeType || item.name, feeStructure);
    if (price === null) return item;

    const amount = Number(item.amount ?? item.total ?? 0);
    const paid = Number(item.paid ?? 0);

    // Only clamp an inflated assessed amount when the excess was never actually
    // paid. Real overpayments (paid > approved price) are left untouched.
    if (amount > price && paid <= price) {
      return {
        ...item,
        amount: price,
        total: price,
        balance: Math.max(0, price - paid),
        status: price > 0 && paid >= price ? 'Paid' : paid > 0 ? 'Partial' : 'Pending'
      };
    }

    return item;
  });
};

export const sumMiscFeeItems = (items = []) => {
  const total = items.reduce(
    (sum, item) => sum + Number(item?.amount ?? item?.total ?? 0),
    0
  );
  const paid = items.reduce(
    (sum, item) => {
      // Only an explicitly recorded paid amount counts as collected. A bare
      // status of "Paid" (legacy/auto-filled rows) must not inflate the total.
      if (item?.paid !== undefined && item?.paid !== null && item?.paid !== '') {
        return sum + Number(item.paid || 0);
      }
      return sum;
    },
    0
  );

  return { total: Math.max(total, paid), paid };
};
=======
>>>>>>> d7cb4dca5310a67fe2839fad15706cb38324494a
