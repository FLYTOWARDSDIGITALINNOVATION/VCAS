import { jsPDF } from 'jspdf';

/**
 * Shared Course Plan / Action Plan helpers for formatting durations, dates,
 * completion metrics, and generating official PDF/CSV downloads.
 */
export const hoursToMinutes = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 60);
};

export const minutesToHours = (minutes) =>
  Math.round((Math.max(0, minutes) / 60) * 10000) / 10000;

export const formatDuration = (value, { short = false } = {}) => {
  const total = hoursToMinutes(value);
  if (total <= 0) return '';
  const hrs = Math.floor(total / 60);
  const mins = total % 60;
  const parts = [];
  if (hrs > 0) parts.push(short ? `${hrs}h` : `${hrs} hr${hrs === 1 ? '' : 's'}`);
  if (mins > 0) parts.push(short ? `${mins}m` : `${mins} min${mins === 1 ? '' : 's'}`);
  return parts.join(' ');
};

export const normalizeDateValue = (value) => {
  if (!value) return '';
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const date = new Date(`${raw}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === raw ? raw : '';
  }
  const match = raw.match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2}|\d{4})$/);
  if (match) {
    let [, d, m, y] = match;
    if (y.length === 2) y = `20${y}`;
    const normalized = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    const date = new Date(`${normalized}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === normalized ? normalized : '';
  }
  return '';
};

export const formatDateForPrint = (value) => {
  const normalized = normalizeDateValue(value);
  if (!normalized) return '--';
  const [y, m, d] = normalized.split('-');
  return `${d}.${m}.${y}`;
};

export const getTopicPlannedDates = (topic) =>
  Array.isArray(topic?.plannedDates) && topic.plannedDates.length > 0
    ? topic.plannedDates
    : (topic?.plannedDate ? [topic.plannedDate] : []);

export const formatTopicPlannedDates = (topic) => {
  const dates = getTopicPlannedDates(topic)
    .map(formatDateForPrint)
    .filter((date) => date !== '--');
  return dates.length > 0 ? dates.join(', ') : '--';
};

export const getTopicExecutionDates = (topic) =>
  Array.isArray(topic?.executionDates) && topic.executionDates.length > 0
    ? topic.executionDates
    : (topic?.executionDate ? [topic.executionDate] : []);

export const formatTopicExecutionDates = (topic) => {
  const dates = getTopicExecutionDates(topic)
    .map(formatDateForPrint)
    .filter((date) => date !== '--');
  return dates.length > 0 ? dates.join(', ') : '--';
};

export const getCoursePlanStats = (plan) => {
  const topics = Array.isArray(plan?.topics) ? plan.topics : [];
  const namedTopics = topics.filter((t) => String(t?.topic || '').trim());
  const totalTopics = namedTopics.length > 0 ? namedTopics.length : topics.length;
  const completedTopics = topics.filter((t) => t.sign === 'Completed' || t.sign === 'Signed' || t.status === 'Completed' || t.status === 'Signed').length;
  const inProgressTopics = topics.filter((t) => (t.sign === 'In Progress' || t.status === 'In Progress') && t.sign !== 'Completed' && t.sign !== 'Signed').length;
  const pendingTopics = Math.max(0, totalTopics - completedTopics - inProgressTopics);
  const completionPercentage = totalTopics > 0 ? Math.min(100, Math.round((completedTopics / totalTopics) * 100)) : 0;
  const totalPlannedMinutes = topics.reduce((sum, t) => sum + hoursToMinutes(t.noOfHours), 0);
  const totalExecutionMinutes = topics.reduce((sum, t) => sum + hoursToMinutes(t.executionHours), 0);

  return {
    totalTopics,
    completedTopics,
    inProgressTopics,
    pendingTopics,
    completionPercentage,
    totalPlannedMinutes,
    totalExecutionMinutes
  };
};

/**
 * Generates and downloads an official A4 PDF Action Plan for a CoursePlan record.
 */
export const downloadCoursePlanPdf = (plan) => {
  if (!plan) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 10;
  const contentWidth = pageWidth - margin * 2;
  let y = 12;

  const stats = getCoursePlanStats(plan);
  const topics = Array.isArray(plan.topics) ? plan.topics : [];

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('VIVEKANANDA COLLEGE OF ARTS AND SCIENCE', pageWidth / 2, y, { align: 'center' });
  y += 4.5;

  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text('VELLALANKULAM - 627856', pageWidth / 2, y, { align: 'center' });
  y += 4.5;

  doc.setFontSize(9.5);
  doc.setTextColor(30, 58, 138);
  doc.text(`DEPARTMENT OF ${String(plan.department || 'GENERAL').toUpperCase()}`, pageWidth / 2, y, { align: 'center' });
  y += 5;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.4);
  doc.roundedRect(pageWidth / 2 - 24, y - 3.5, 48, 6.5, 1.5, 1.5, 'FD');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('ACTION PLAN', pageWidth / 2, y + 1, { align: 'center' });
  y += 6.5;

  // Metadata Box
  const subjectLabel = plan.subjectCode ? `${plan.subjectName || '—'} (${plan.subjectCode})` : (plan.subjectName || '—');
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentWidth, 19, 1.5, 1.5, 'FD');

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`Name of the Faculty: ${String(plan.staffName || plan.staffId || '—').toUpperCase()}`, margin + 3, y + 5.5);
  doc.text(`Academic Year: ${plan.academicYear || '—'}`, margin + contentWidth / 2 + 2, y + 5.5);

  doc.text(`Subject Name: ${subjectLabel}`, margin + 3, y + 11);
  doc.text(`Year / Semester: ${plan.yearSemester || '—'}`, margin + contentWidth / 2 + 2, y + 11);

  doc.text(`Plan Status: ${plan.status || 'In Progress'}`, margin + 3, y + 16.5);
  doc.text(`Portion Completion: ${stats.completionPercentage}% (${stats.completedTopics}/${stats.totalTopics} topics)`, margin + contentWidth / 2 + 2, y + 16.5);
  y += 23;

  // Table columns (total = 190mm)
  const cols = [
    { label: 'S.No', w: 10, align: 'center' },
    { label: 'Planned Dates', w: 24, align: 'center' },
    { label: 'Planned Hrs', w: 18, align: 'center' },
    { label: 'TOPIC', w: 54, align: 'left' },
    { label: 'Exec. Dates', w: 24, align: 'center' },
    { label: 'Exec. Hrs', w: 18, align: 'center' },
    { label: 'Deviation', w: 23, align: 'left' },
    { label: 'Status', w: 19, align: 'center' }
  ];

  const drawTableHeader = () => {
    const headerH = 8;
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.35);
    doc.rect(margin, y, contentWidth, headerH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);

    let cx = margin;
    cols.forEach((col, i) => {
      if (i > 0) doc.line(cx, y, cx, y + headerH);
      const tx = col.align === 'center' ? cx + col.w / 2 : cx + 1.5;
      doc.text(col.label, tx, y + 5.2, { align: col.align === 'center' ? 'center' : 'left' });
      cx += col.w;
    });
    y += headerH;
  };

  drawTableHeader();

  // Table rows
  const lineH = 3.8;
  topics.forEach((t, idx) => {
    const rowValues = [
      String(t.sNo || idx + 1),
      formatTopicPlannedDates(t),
      formatDuration(t.noOfHours, { short: true }) || '--',
      String(t.topic || '--'),
      formatTopicExecutionDates(t),
      formatDuration(t.executionHours, { short: true }) || '--',
      String(t.deviation || '—'),
      String(t.sign || t.status || 'Pending')
    ];

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    const wrappedCells = rowValues.map((val, i) => doc.splitTextToSize(val, cols[i].w - 2.5));
    const maxLines = Math.max(1, ...wrappedCells.map((lines) => lines.length));
    const rowH = Math.max(7, maxLines * lineH + 2.6);

    if (y + rowH > pageHeight - 28) {
      doc.addPage();
      y = 12;
      drawTableHeader();
    }

    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.2);
    doc.rect(margin, y, contentWidth, rowH, 'S');

    let cx = margin;
    wrappedCells.forEach((lines, i) => {
      if (i > 0) doc.line(cx, y, cx, y + rowH);
      doc.setFont('helvetica', i === 0 || i === 7 ? 'bold' : 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      const tx = cols[i].align === 'center' ? cx + cols[i].w / 2 : cx + 1.5;
      doc.text(lines, tx, y + 4.2, { align: cols[i].align === 'center' ? 'center' : 'left' });
      cx += cols[i].w;
    });

    y += rowH;
  });

  // Summary row
  if (y + 10 > pageHeight - 25) {
    doc.addPage();
    y = 12;
  }
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.35);
  doc.rect(margin, y, contentWidth, 8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  const plannedStr = stats.totalPlannedMinutes > 0 ? formatDuration(stats.totalPlannedMinutes / 60) : '--';
  const execStr = stats.totalExecutionMinutes > 0 ? formatDuration(stats.totalExecutionMinutes / 60) : '--';
  doc.text(`Total Planned Hours: ${plannedStr}`, margin + 3, y + 5.2);
  doc.text(`Total Executed Hours: ${execStr}`, margin + contentWidth * 0.45, y + 5.2);
  doc.text(`Completed: ${stats.completedTopics}/${stats.totalTopics}`, margin + contentWidth - 3, y + 5.2, { align: 'right' });
  y += 16;

  // Signatures
  if (y + 16 > pageHeight - 10) {
    doc.addPage();
    y = 18;
  }
  const sigLabels = ['Signature of Faculty', 'Head of Department (HOD)', 'Principal'];
  const step = contentWidth / sigLabels.length;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  sigLabels.forEach((lbl, i) => {
    const sx = margin + i * step + step / 2;
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.3);
    doc.line(sx - 20, y, sx + 20, y);
    doc.text(lbl, sx, y + 4.5, { align: 'center' });
  });

  const safeSubject = String(plan.subjectName || 'Course_Plan').replace(/[^a-zA-Z0-9]+/g, '_');
  const safeFaculty = String(plan.staffName || plan.staffId || 'Faculty').replace(/[^a-zA-Z0-9]+/g, '_');
  doc.save(`CoursePlan_${safeSubject}_${safeFaculty}.pdf`);
};

/**
 * Exports a single Course Plan's topic register as a CSV file.
 */
export const downloadCoursePlanCsv = (plan) => {
  if (!plan) return;
  const escapeCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers = ['S.No', 'Planned Dates', 'Planned Hours', 'Topic', 'Execution Dates', 'Executed Hours', 'Deviation', 'Status'];
  const rows = (plan.topics || []).map((t, idx) => [
    t.sNo || idx + 1,
    formatTopicPlannedDates(t),
    formatDuration(t.noOfHours) || '--',
    t.topic || '',
    formatTopicExecutionDates(t),
    formatDuration(t.executionHours) || '--',
    t.deviation || '',
    t.sign || t.status || 'Pending'
  ]);

  const metaRows = [
    ['Department', plan.department || ''],
    ['Faculty Name', plan.staffName || plan.staffId || ''],
    ['Subject Name', plan.subjectName || ''],
    ['Subject Code', plan.subjectCode || ''],
    ['Academic Year', plan.academicYear || ''],
    ['Year / Semester', plan.yearSemester || ''],
    ['Plan Status', plan.status || ''],
    []
  ];

  const csv = [
    ...metaRows.map((r) => r.map(escapeCsv).join(',')),
    headers.map(escapeCsv).join(','),
    ...rows.map((r) => r.map(escapeCsv).join(','))
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const safeSubject = String(plan.subjectName || 'Course_Plan').replace(/[^a-zA-Z0-9]+/g, '_');
  link.download = `CoursePlan_${safeSubject}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
