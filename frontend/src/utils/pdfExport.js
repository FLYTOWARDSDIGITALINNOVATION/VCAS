import { jsPDF } from 'jspdf';

/**
 * Generates and downloads a structured A4 PDF document for slips and credential passes.
 */
export function downloadStructuredPdf({
  title = 'OFFICIAL DOCUMENT',
  subtitle = 'Affiliated to Manonmaniam Sundaranar University • Vellalankulam, Tamil Nadu',
  meta = [],
  highlightTitle = '',
  highlightItems = [],
  sections = [],
  footerNote = '',
  signatures = [],
  fileName = 'document.pdf',
}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = 15;

  const ensureSpace = (neededHeight) => {
    if (y + neededHeight > pageHeight - 16) {
      doc.addPage();
      y = 16;
    }
  };

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 30, 60);
  doc.text('VIVEKANANDA COLLEGE OF ARTS & SCIENCE', pageWidth / 2, y, { align: 'center' });
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(subtitle, pageWidth / 2, y, { align: 'center' });
  y += 5.5;

  // Badge / Document Title
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(191, 219, 254);
  const badgeText = String(title).toUpperCase();
  const badgeWidth = Math.min(contentWidth, Math.max(70, doc.getTextWidth(badgeText) + 18));
  doc.roundedRect((pageWidth - badgeWidth) / 2, y - 3.5, badgeWidth, 6.5, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(30, 64, 175);
  doc.text(badgeText, pageWidth / 2, y + 1, { align: 'center' });
  y += 6.5;

  doc.setDrawColor(30, 58, 138);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 5;

  // Metadata bar
  if (meta.length > 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.roundedRect(margin, y, contentWidth, 8, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    const metaText = meta.map(([k, v]) => `${k}: ${v ?? '—'}`).join('   |   ');
    doc.text(metaText, margin + 3, y + 5.2, { maxWidth: contentWidth - 6 });
    y += 11;
  }

  // Highlighted Credentials Box
  if (highlightItems.length > 0) {
    const cols = Math.min(highlightItems.length, 4);
    const boxHeight = 18;
    ensureSpace(boxHeight + 4);
    doc.setFillColor(250, 245, 255);
    doc.setDrawColor(147, 51, 234);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, y, contentWidth, boxHeight, 2, 2, 'FD');

    if (highlightTitle) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(126, 34, 206);
      doc.text(highlightTitle.toUpperCase(), margin + 3.5, y + 5);
    }

    const colWidth = (contentWidth - 7) / cols;
    highlightItems.slice(0, 4).forEach(([label, value], idx) => {
      const cx = margin + 3.5 + idx * colWidth;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(107, 33, 168);
      doc.text(String(label).toUpperCase(), cx, y + 10);

      doc.setFont('courier', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      const valLines = doc.splitTextToSize(String(value ?? '—'), colWidth - 3);
      doc.text(valLines[0] || '—', cx, y + 14.5);
    });
    y += boxHeight + 5;
  }

  // Sections
  sections.forEach((section) => {
    const rows = section.rows || [];
    const headerHeight = 7;
    const rowLineHeight = 4.6;

    // Pre-calculate wrapped rows
    const labelColW = 54;
    const valueColW = contentWidth - labelColW - 8;
    const preparedRows = rows.map(([label, value]) => {
      const valStr = value === undefined || value === null || value === '' ? '—' : String(value);
      const wrapped = doc.splitTextToSize(valStr, valueColW);
      const height = Math.max(1, wrapped.length) * rowLineHeight + 1.4;
      return { label: String(label), wrapped, height };
    });

    const totalSectionHeight = headerHeight + preparedRows.reduce((sum, r) => sum + r.height, 0) + 3;
    ensureSpace(Math.min(totalSectionHeight, 45));

    // Section title bar
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.rect(margin, y, contentWidth, headerHeight, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 58, 138);
    doc.text(String(section.title || '').toUpperCase(), margin + 3, y + 4.8);
    y += headerHeight;

    // Rows
    preparedRows.forEach((row, idx) => {
      ensureSpace(row.height + 4);
      if (idx % 2 === 1) {
        doc.setFillColor(250, 250, 252);
        doc.rect(margin, y, contentWidth, row.height, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.15);
      doc.line(margin, y + row.height, pageWidth - margin, y + row.height);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(100, 116, 139);
      doc.text(row.label, margin + 3, y + 4);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(row.wrapped, margin + labelColW + 3, y + 4);
      y += row.height;
    });

    y += 4;
  });

  // Signatures
  if (signatures.length > 0) {
    ensureSpace(18);
    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    const step = contentWidth / signatures.length;
    signatures.forEach((sig, i) => {
      const sx = margin + i * step + step / 2;
      doc.setDrawColor(148, 163, 184);
      doc.line(sx - 24, y, sx + 24, y);
      doc.text(sig, sx, y + 4.5, { align: 'center' });
    });
    y += 10;
  }

  // Footer note
  if (footerNote) {
    ensureSpace(12);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.2);
    doc.line(margin, y, pageWidth - margin, y);
    y += 4;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const footerLines = doc.splitTextToSize(footerNote, contentWidth);
    doc.text(footerLines, pageWidth / 2, y, { align: 'center' });
  }

  const safeFileName = fileName.toLowerCase().endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  doc.save(safeFileName);
}

const sanitizePdfText = (value) => {
  if (value === undefined || value === null || value === '') return '—';
  return String(value)
    .replace(/₹/g, 'Rs.')
    .replace(/[–—]/g, '-')
    .replace(/•/g, '|');
};

/**
 * Generates and downloads a structured A4 table PDF report (supports From/To date ranges & pagination).
 */
export function downloadTablePdf({
  title = 'INSTITUTIONAL REPORT',
  subtitle = 'Affiliated to Manonmaniam Sundaranar University | Vellalankulam, Tamil Nadu',
  meta = [],
  summaryItems = [],
  columns = [],
  rows = [],
  footerNote = '',
  fileName = 'report.pdf',
  orientation = 'landscape'
}) {
  const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  let y = 14;

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 30, 60);
  doc.text('VIVEKANANDA COLLEGE OF ARTS & SCIENCE', pageWidth / 2, y, { align: 'center' });
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(sanitizePdfText(subtitle), pageWidth / 2, y, { align: 'center' });
  y += 5.5;

  const badgeText = sanitizePdfText(title).toUpperCase();
  const badgeWidth = Math.min(contentWidth, Math.max(70, doc.getTextWidth(badgeText) + 18));
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(191, 219, 254);
  doc.roundedRect((pageWidth - badgeWidth) / 2, y - 3.5, badgeWidth, 6.5, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(30, 64, 175);
  doc.text(badgeText, pageWidth / 2, y + 1, { align: 'center' });
  y += 6.5;

  doc.setDrawColor(30, 58, 138);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 4.5;

  // Meta bar
  if (meta.length > 0) {
    const metaText = meta.map(([k, v]) => `${sanitizePdfText(k)}: ${sanitizePdfText(v)}`).join('   |   ');
    const wrappedMeta = doc.splitTextToSize(metaText, contentWidth - 6);
    const metaH = Math.max(7.5, wrappedMeta.length * 4 + 3.5);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.roundedRect(margin, y, contentWidth, metaH, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(wrappedMeta, margin + 3, y + 4.8);
    y += metaH + 3.5;
  }

  // Optional summary strip
  if (summaryItems.length > 0) {
    const colsCount = Math.min(summaryItems.length, 5);
    const boxW = contentWidth / colsCount;
    const boxH = 12;
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(margin, y, contentWidth, boxH, 1.5, 1.5, 'FD');

    summaryItems.slice(0, 5).forEach(([label, val], idx) => {
      const sx = margin + idx * boxW;
      if (idx > 0) doc.line(sx, y + 1.5, sx, y + boxH - 1.5);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(100, 116, 139);
      doc.text(sanitizePdfText(label).toUpperCase(), sx + 3, y + 4.3);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      doc.text(sanitizePdfText(val), sx + 3, y + 9.2);
    });
    y += boxH + 4;
  }

  // Normalize column widths to fill contentWidth
  const totalWeight = columns.reduce((sum, c) => sum + (Number(c.width) || 1), 0) || 1;
  const colDefs = columns.map(c => ({
    label: sanitizePdfText(c.label),
    align: c.align || 'left',
    w: ((Number(c.width) || 1) / totalWeight) * contentWidth
  }));

  const drawTableHeader = () => {
    const headerH = 7.5;
    doc.setFillColor(30, 58, 138);
    doc.setDrawColor(30, 58, 138);
    doc.setLineWidth(0.25);
    doc.rect(margin, y, contentWidth, headerH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);

    let cx = margin;
    colDefs.forEach((col) => {
      const tx = col.align === 'center'
        ? cx + col.w / 2
        : col.align === 'right'
          ? cx + col.w - 2
          : cx + 2;
      doc.text(col.label, tx, y + 5, { align: col.align });
      cx += col.w;
    });
    y += headerH;
  };

  drawTableHeader();

  const rowLineH = 3.8;
  rows.forEach((row, rIdx) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    const wrappedCells = colDefs.map((col, cIdx) => {
      const cellStr = sanitizePdfText(row[cIdx]);
      return doc.splitTextToSize(cellStr, Math.max(8, col.w - 3.5));
    });
    const maxLines = Math.max(1, ...wrappedCells.map(lines => lines.length));
    const rowH = Math.max(6.5, maxLines * rowLineH + 2.5);

    if (y + rowH > pageHeight - 16) {
      doc.addPage();
      y = 14;
      drawTableHeader();
    }

    if (rIdx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowH, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.15);
    doc.rect(margin, y, contentWidth, rowH, 'S');

    let cx = margin;
    wrappedCells.forEach((lines, cIdx) => {
      const col = colDefs[cIdx];
      if (cIdx > 0) doc.line(cx, y, cx, y + rowH);
      doc.setFont('helvetica', cIdx === 0 ? 'bold' : 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      const tx = col.align === 'center'
        ? cx + col.w / 2
        : col.align === 'right'
          ? cx + col.w - 2
          : cx + 2;
      doc.text(lines, tx, y + 4.1, { align: col.align });
      cx += col.w;
    });

    y += rowH;
  });

  if (footerNote) {
    if (y + 12 > pageHeight - 12) {
      doc.addPage();
      y = 14;
    }
    y += 4;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(footerNote), margin, y);
  }

  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Generated on ${new Date().toLocaleString('en-IN')} | Page ${p} of ${totalPages}`,
      pageWidth - margin,
      pageHeight - 6,
      { align: 'right' }
    );
  }

  const safeFileName = fileName.toLowerCase().endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  doc.save(safeFileName);
}
