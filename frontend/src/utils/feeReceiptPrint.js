// feeReceiptPrint.js
// A6 (105mm x 148mm) fee receipt printing for VCAS.
// Use ONE template for all roles (Super Admin, Accountant) so there is no old/duplicate receipt code.

export const A6_RECEIPT_PRINT_STYLES = `
  @page {
    size: 105mm 148mm;
    margin: 4mm;          /* keeps content inside the printer's unprintable edge */
  }

  * { box-sizing: border-box; }

  html, body {
    width: 97mm;
    margin: 0;
    padding: 0;
    background: #fff;
    color: #0f172a;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .receipt-box {
    width: 100%;
    max-width: 97mm;
    margin: 0 auto;
    padding: 3mm;
    border: 1.5px solid #0f172a;
    border-radius: 2mm;
    display: block;
    page-break-inside: avoid;
    break-inside: avoid;
  }

  .header {
    text-align: center;
    border-bottom: 1px dashed #94a3b8;
    padding-bottom: 2mm;
    margin-bottom: 2mm;
  }
  .header img, .header svg { max-height: 12mm; width: auto; }
  .brand-name { font-size: 10px; font-weight: 900; text-transform: uppercase; margin-top: 1mm; line-height: 1.2; }
  .affiliation { font-size: 7px; font-weight: 600; color: #475569; margin-top: 0.8mm; }
  .badge {
    display: inline-block;
    background: #0f172a;
    color: #fff;
    font-size: 7.5px;
    font-weight: 800;
    padding: 0.8mm 3mm;
    border-radius: 9999px;
    margin-top: 1.5mm;
    text-transform: uppercase;
    letter-spacing: 0.2px;
  }

  .meta-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1.2mm 2.5mm;
    font-size: 8px;
    margin-bottom: 2mm;
    background: #f8fafc;
    padding: 2mm;
    border: 1px solid #e2e8f0;
    border-radius: 1.5mm;
  }
  .meta-item { display: flex; justify-content: space-between; gap: 1mm; min-width: 0; }
  .meta-item span { color: #64748b; font-weight: 600; white-space: nowrap; }
  .meta-item strong { font-weight: 700; text-align: right; overflow-wrap: anywhere; word-break: break-word; }

  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    margin-bottom: 2mm;
    font-size: 7.5px;
  }
  th {
    background: #0f172a;
    color: #fff;
    font-weight: 800;
    text-transform: uppercase;
    font-size: 6.5px;
    text-align: left;
    padding: 1mm 0.7mm;
    border: 1px solid #0f172a;
    line-height: 1.15;
  }
  td {
    padding: 1mm 0.7mm;
    border: 1px solid #e2e8f0;
    line-height: 1.2;
    overflow-wrap: anywhere;
    word-break: break-word;
  }
  tr { page-break-inside: avoid; break-inside: avoid; }
  .num { text-align: right; }
  .center { text-align: center; }
  .sub { font-size: 6.5px; color: #64748b; font-weight: 600; }
  .total-row td { font-weight: 800; background: #f1f5f9; }
  .paid-row td { font-weight: 800; color: #047857; background: #ecfdf5; }
  .balance-row td { font-weight: 800; background: #fef2f2; color: #b91c1c; }

  .footer-sign {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    margin-top: 4mm;
    padding-top: 2mm;
  }
  .sign-box { text-align: center; min-width: 0; width: 42%; }
  .verified { font-size: 7.5px; font-weight: 800; color: #047857; }
  .sign-line {
    border-top: 1px dashed #0f172a;
    margin-top: 6mm;
    padding-top: 1mm;
    font-size: 7px;
    font-weight: 700;
    color: #475569;
  }
  .note {
    font-size: 6.5px;
    color: #94a3b8;
    text-align: center;
    margin-top: 2.5mm;
    font-style: italic;
  }
`;

// Fallback when the printer cannot take A6 paper: prints a 105x148mm receipt on an A4 sheet.
export const A4_BOX_OVERRIDE_STYLES = `
  @page { size: A4 portrait; margin: 10mm; }
  html, body { width: 190mm; }
  .receipt-box { width: 105mm; max-width: 105mm; margin: 0; outline: 1px dashed #94a3b8; outline-offset: 2mm; }
`;

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const inr = (amount) => `₹${Number(amount || 0).toLocaleString('en-IN')}`;

/**
 * Build the receipt HTML document string.
 */
export function buildFeeReceiptHtml({
  receiptNo = '',
  rollNo = '',
  logoHtml = '',                 // pass getCollegeLogoHtml(38)
  metaItems = [],                // [['Payment Date', '2026-12-12'], ['Student Name', 'testlatha'], ...]
  breakdownRows = [],            // [{ label, section, dueDate, total, paid, pending }]
  displayTotalFee = 0,
  effectivePaidFee = 0,
  pendingAmount = 0,
  paperMode = 'A6',              // 'A6' (direct A6 paper) or 'A4BOX' (A6-sized box on A4 sheet)
  badgeText = 'Tuition Fee Official Receipt',      // e.g. 'Exam Fee Official Receipt'
  affiliationText = 'Vellalankulam, Tenkasi • Official Fee Receipt',
  signerTitle = 'Cashier / Finance Officer',
}) {
  const metaHtml = metaItems
    .map(
      ([label, value]) =>
        `<div class="meta-item"><span>${escapeHtml(label)}:</span> <strong>${escapeHtml(value)}</strong></div>`
    )
    .join('');

  const rowsHtml = breakdownRows
    .map(
      (row, index) => `
        <tr>
          <td class="center">${index + 1}</td>
          <td>
            <strong>${escapeHtml(row.label)}</strong>
            ${row.section && row.section !== row.label ? `<div class="sub">${escapeHtml(row.section)}</div>` : ''}
          </td>
          <td>${escapeHtml(row.dueDate || '—')}</td>
          <td class="num">${inr(row.total)}</td>
          <td class="num">${inr(row.paid)}</td>
          <td class="num">${inr(row.pending)}</td>
        </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Fee_Receipt_${escapeHtml(receiptNo)}_${escapeHtml(rollNo)}</title>
    <style>${A6_RECEIPT_PRINT_STYLES}${paperMode === 'A4BOX' ? A4_BOX_OVERRIDE_STYLES : ''}</style>
  </head>
  <body>
    <div class="receipt-box">
      <div class="header">
        ${logoHtml}
        <div class="brand-name">Vivekananda College of Arts and Science</div>
        <div class="affiliation">${escapeHtml(affiliationText)}</div>
        <div class="badge">${escapeHtml(badgeText)}</div>
      </div>

      <div class="meta-grid">${metaHtml}</div>

      <table>
        <colgroup>
          <col style="width: 7%;" />
          <col style="width: 29%;" />
          <col style="width: 16%;" />
          <col style="width: 16%;" />
          <col style="width: 16%;" />
          <col style="width: 16%;" />
        </colgroup>
        <thead>
          <tr>
            <th>S.No</th>
            <th>Fee Description / Particulars</th>
            <th>Due Date</th>
            <th class="num">Assessed (₹)</th>
            <th class="num">Paid (₹)</th>
            <th class="num">Pending (₹)</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr class="total-row">
            <td colspan="3" class="num">Total Assessed:</td>
            <td class="num">${inr(displayTotalFee)}</td>
            <td colspan="2"></td>
          </tr>
          <tr class="paid-row">
            <td colspan="4" class="num">Amount Paid:</td>
            <td class="num">${inr(effectivePaidFee)}</td>
            <td></td>
          </tr>
          <tr class="balance-row">
            <td colspan="4" class="num">Balance Outstanding:</td>
            <td colspan="2" class="num">${inr(pendingAmount)}</td>
          </tr>
        </tbody>
      </table>

      <div class="footer-sign">
        <div class="sign-box">
          <div class="sign-line">Student Signature</div>
        </div>
        <div class="sign-box">
          <div class="verified">✓ VERIFIED &amp; RECORDED</div>
          <div class="sign-line">${escapeHtml(signerTitle)}</div>
        </div>
      </div>

      <div class="note">
        Computer-generated official receipt issued by Vivekananda College of Arts &amp; Science Finance System.
      </div>
    </div>

    <script>
      (function () {
        var printed = false;
        function doPrint() {
          if (printed) return;
          printed = true;
          window.focus();
          window.print();
        }
        function waitForImages() {
          var imgs = Array.prototype.slice.call(document.images);
          var pending = imgs.filter(function (img) { return !img.complete; });
          if (pending.length === 0) { setTimeout(doPrint, 300); return; }
          var left = pending.length;
          pending.forEach(function (img) {
            var done = function () { left--; if (left <= 0) setTimeout(doPrint, 300); };
            img.addEventListener('load', done);
            img.addEventListener('error', done);
          });
          setTimeout(doPrint, 2500); // fallback so print never hangs
        }
        if (document.readyState === 'complete') waitForImages();
        else window.addEventListener('load', waitForImages);
      })();
    </script>
  </body>
</html>`;
}

/**
 * Open a print window and print the receipt on A6.
 * Call this from the Print button. This must be the ONLY receipt print function in the project.
 */
export function printFeeReceipt(data) {
  const printWin = window.open('', '_blank', 'width=440,height=640');
  if (!printWin) {
    alert('Popup blocked. Please allow popups for this site to print the receipt.');
    return;
  }
  printWin.document.open();
  printWin.document.write(buildFeeReceiptHtml(data));
  printWin.document.close();
}