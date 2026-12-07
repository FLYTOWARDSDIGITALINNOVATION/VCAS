import React, { useState, useEffect, useMemo, useRef } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { API_BASE, getKnownDepartments } from '../apiConfig';
import ModalPortal from './ModalPortal';
import {
  BookOpen,
  UploadCloud,
  FileText,
  Eye,
  Download,
  Trash2,
  Search,
  Filter,
  Lock,
  Plus,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Building2,
  User,
  Calendar,
  Layers,
  RefreshCw,
  ZoomIn,
  ZoomOut,
  ShieldCheck,
  FolderOpen
} from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function normalizeYearKey(val) {
  const raw = String(val || '').trim();
  if (!raw) return '';
  const digit = raw.match(/\d+/)?.[0];
  if (digit) return digit;
  const romanMap = { I: '1', II: '2', III: '3', IV: '4', V: '5' };
  return romanMap[raw.toUpperCase()] || raw;
}

function formatYearLabel(val) {
  const key = normalizeYearKey(val);
  const labels = { '1': '1st Year', '2': '2nd Year', '3': '3rd Year', '4': '4th Year', '5': '5th Year' };
  return labels[key] || (val ? String(val) : '');
}

const YEAR_OPTIONS = [
  { value: '1', label: '1st Year' },
  { value: '2', label: '2nd Year' },
  { value: '3', label: '3rd Year' }
];

function sanitizeHtmlPreview(html = '') {
  if (!html) return '';
  return String(html)
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
}

function base64DataUriToUint8Array(dataUri = '') {
  const parts = String(dataUri).split(',');
  const base64 = parts.length > 1 ? parts[1] : parts[0];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function PdfCanvasViewer({ fileData, canDownload }) {
  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.2);
  const [loadingPdf, setLoadingPdf] = useState(true);
  const [pdfError, setPdfError] = useState('');
  const containerRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    let loadedTask = null;

    async function loadPdf() {
      try {
        setLoadingPdf(true);
        setPdfError('');
        const bytes = base64DataUriToUint8Array(fileData);
        loadedTask = pdfjsLib.getDocument({ data: bytes });
        const doc = await loadedTask.promise;
        if (cancelled) return;
        setPdfDoc(doc);
        setNumPages(doc.numPages || 0);
      } catch (err) {
        if (!cancelled) {
          setPdfError(err?.message || 'Unable to render PDF document.');
        }
      } finally {
        if (!cancelled) setLoadingPdf(false);
      }
    }

    if (fileData) loadPdf();
    return () => {
      cancelled = true;
      if (loadedTask && typeof loadedTask.destroy === 'function') {
        loadedTask.destroy().catch(() => {});
      }
    };
  }, [fileData]);

  useEffect(() => {
    if (!pdfDoc || !containerRef.current) return;
    let cancelled = false;

    async function renderAllPages() {
      const container = containerRef.current;
      if (!container) return;
      container.innerHTML = '';

      for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum += 1) {
        if (cancelled) return;
        const page = await pdfDoc.getPage(pageNum);
        if (cancelled) return;
        const viewport = page.getViewport({ scale });

        const pageWrapper = document.createElement('div');
        pageWrapper.className = 'mb-4 flex flex-col items-center';

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const outputScale = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        canvas.className = 'rounded-xl shadow-md bg-white border border-slate-200 max-w-full h-auto';

        const label = document.createElement('div');
        label.className = 'text-[11px] font-bold text-slate-400 mt-1.5';
        label.textContent = `Page ${pageNum} of ${pdfDoc.numPages}`;

        pageWrapper.appendChild(canvas);
        pageWrapper.appendChild(label);
        container.appendChild(pageWrapper);

        const transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null;
        await page.render({ canvasContext: ctx, transform, viewport }).promise;
      }
    }

    renderAllPages().catch((err) => {
      if (!cancelled) setPdfError(err?.message || 'Error rendering PDF pages.');
    });

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, scale]);

  return (
    <div
      className={`flex flex-col h-full ${!canDownload ? 'select-none' : ''}`}
      onContextMenu={(e) => {
        if (!canDownload) e.preventDefault();
      }}
    >
      {/* Zoom & Page Controls */}
      <div className="flex items-center justify-between px-4 py-2 bg-slate-100 border-b border-slate-200 shrink-0">
        <span className="text-xs font-bold text-slate-600">
          {numPages > 0 ? `${numPages} Page${numPages > 1 ? 's' : ''}` : 'PDF Preview'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.7, Number((s - 0.15).toFixed(2))))}
            className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-xs font-extrabold text-slate-700 min-w-[46px] text-center">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.2, Number((s + 0.15).toFixed(2))))}
            className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Rendered PDF Pages */}
      <div className="flex-1 overflow-auto p-4 sm:p-6 bg-slate-200/60">
        {loadingPdf && (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-slate-500 text-xs font-bold py-12">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            <span>Rendering PDF pages...</span>
          </div>
        )}
        {pdfError && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 text-center">
            {pdfError}
          </div>
        )}
        <div ref={containerRef} className="flex flex-col items-center" />
      </div>
    </div>
  );
}

export default function SubjectMaterialsManagement({ user, studentMode = false, studentIdentifier = '' }) {
  const currentUser = useMemo(() => {
    if (user && (user.role || user.staffId)) return user;
    try {
      return JSON.parse(sessionStorage.getItem('vcas_user') || '{}') || {};
    } catch {
      return {};
    }
  }, [user]);

  const roleStr = String(currentUser?.role || '').trim();
  const roleLower = roleStr.toLowerCase();
  const desigLower = String(currentUser?.designation || '').toLowerCase();

  const isStudent = studentMode || roleLower === 'student';
  const isSuperAdmin = !isStudent && Boolean(
    roleLower === 'super admin' ||
    roleLower === 'superadmin' ||
    currentUser?.isSuperAdmin === true
  );
  const isAdmin = !isStudent && !isSuperAdmin && Boolean(
    roleLower === 'admin' ||
    roleLower === 'principal' ||
    roleLower === 'administrator'
  );
  const isStaffOrHod = !isStudent && !isSuperAdmin && !isAdmin;
  const isHod = isStaffOrHod && Boolean(
    currentUser?.isHod === true ||
    roleLower.includes('hod') ||
    desigLower.includes('hod')
  );

  const currentStaffId = String(currentUser?.staffId || currentUser?.employeeId || currentUser?._id || currentUser?.id || '').trim();
  const currentStaffName = String(currentUser?.name || currentUser?.fullName || 'Faculty').trim();

  const requestHeaders = useMemo(() => ({
    'x-user-role': isStudent ? 'Student' : (isSuperAdmin ? 'Super Admin' : (isAdmin ? 'Admin' : (isHod ? 'HOD' : (roleStr || 'Staff')))),
    'x-staff-id': isStudent ? '' : currentStaffId,
    'x-is-super-admin': isSuperAdmin ? 'true' : 'false'
  }), [isStudent, isSuperAdmin, isAdmin, isHod, roleStr, currentStaffId]);

  const [materials, setMaterials] = useState([]);
  const [handlingClasses, setHandlingClasses] = useState([]);
  const [departments, setDepartments] = useState(() => getKnownDepartments());
  const [staffDirectory, setStaffDirectory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingClasses, setLoadingClasses] = useState(false);

  // Filters & Tabs
  const [scopeTab, setScopeTab] = useState('all'); // 'all' | 'mine' | 'others'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState('All Departments');
  const [selectedStaff, setSelectedStaff] = useState('All Staff');
  const [selectedYear, setSelectedYear] = useState('All Years');

  // Upload Modal State
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedClassCode, setSelectedClassCode] = useState('');
  const [uploadYear, setUploadYear] = useState('1');
  const [title, setTitle] = useState('');
  const [unit, setUnit] = useState('');
  const [description, setDescription] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileType, setFileType] = useState('');
  const [fileSize, setFileSize] = useState('');
  const [fileData, setFileData] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  // Viewer Modal State
  const [viewingMaterial, setViewingMaterial] = useState(null);
  const [loadingViewer, setLoadingViewer] = useState(false);

  // Feedback
  const [toast, setToast] = useState({ message: '', isError: false });

  const showToast = (message, isError = false) => {
    setToast({ message, isError });
    setTimeout(() => setToast({ message: '', isError: false }), 3500);
  };

  const fetchMaterials = async () => {
    try {
      setLoading(true);
      const materialsUrl = isStudent && studentIdentifier
        ? `${API_BASE}/subject-materials/student/${encodeURIComponent(studentIdentifier)}`
        : `${API_BASE}/subject-materials`;

      const [matRes, deptRes, staffRes] = await Promise.allSettled([
        fetch(materialsUrl, { headers: requestHeaders }),
        isStudent ? Promise.resolve({ ok: false }) : fetch(`${API_BASE}/departments`),
        isStudent ? Promise.resolve({ ok: false }) : fetch(`${API_BASE}/staff`)
      ]);

      if (matRes.status === 'fulfilled' && matRes.value.ok) {
        const json = await matRes.value.json();
        setMaterials(json.success && Array.isArray(json.data) ? json.data : []);
      } else {
        showToast('Failed to load subject study materials.', true);
      }

      if (deptRes.status === 'fulfilled' && deptRes.value.ok) {
        const dJson = await deptRes.value.json();
        if (dJson.success && Array.isArray(dJson.data)) {
          const names = dJson.data.map((d) => d.name).filter(Boolean);
          if (names.length > 0) setDepartments(names);
        }
      }

      if (staffRes.status === 'fulfilled' && staffRes.value.ok) {
        const sJson = await staffRes.value.json();
        const list = Array.isArray(sJson?.data)
          ? sJson.data
          : Array.isArray(sJson?.staff)
            ? sJson.staff
            : Array.isArray(sJson)
              ? sJson
              : [];
        setStaffDirectory(list);
      }
    } catch {
      showToast('Server error while fetching study materials.', true);
    } finally {
      setLoading(false);
    }
  };

  const fetchHandlingClasses = async () => {
    if (!isStaffOrHod || !currentStaffId) return;
    try {
      setLoadingClasses(true);
      const res = await fetch(`${API_BASE}/subject-materials/handling-classes/${encodeURIComponent(currentStaffId)}`);
      const json = await res.json();
      if (json.success && Array.isArray(json.classes)) {
        setHandlingClasses(json.classes);
        if (json.classes.length > 0 && !selectedClassCode) {
          setSelectedClassCode(json.classes[0].subjectCode);
          setUploadYear(normalizeYearKey(json.classes[0].year) || '1');
        }
      }
    } catch {
      setHandlingClasses([]);
    } finally {
      setLoadingClasses(false);
    }
  };

  useEffect(() => {
    fetchMaterials();
    fetchHandlingClasses();
  }, [currentStaffId, isSuperAdmin, isAdmin, isStudent, studentIdentifier]);

  const departmentOptions = useMemo(() => {
    const fromMaterials = materials.map((m) => m.department).filter(Boolean);
    return Array.from(new Set([...departments, ...fromMaterials])).sort();
  }, [departments, materials]);

  const staffOptions = useMemo(() => {
    const map = new Map();
    const deptFilter = selectedDept !== 'All Departments' ? selectedDept.toLowerCase() : null;

    staffDirectory.forEach((s) => {
      const id = String(s.staffId || s._id || '').trim();
      const name = String(s.name || s.fullName || '').trim();
      const dept = String(s.department || '').trim().toLowerCase();
      if (!id && !name) return;
      if (deptFilter && dept && dept !== deptFilter) return;
      const key = (id || name).toUpperCase();
      map.set(key, {
        value: key,
        label: name && id ? `${name} (${id})` : (name || id)
      });
    });

    materials.forEach((m) => {
      const id = String(m.staffId || '').trim();
      const name = String(m.staffName || '').trim();
      const dept = String(m.department || '').trim().toLowerCase();
      if (!id && !name) return;
      if (deptFilter && dept && dept !== deptFilter) return;
      const key = (id || name).toUpperCase();
      if (!map.has(key)) {
        map.set(key, {
          value: key,
          label: name && id ? `${name} (${id})` : (name || id)
        });
      }
    });

    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [staffDirectory, materials, selectedDept]);

  const yearOptions = useMemo(() => {
    const map = new Map();
    YEAR_OPTIONS.forEach((y) => map.set(y.value, y.label));
    materials.forEach((m) => {
      const key = normalizeYearKey(m.year);
      if (key && !map.has(key)) {
        map.set(key, formatYearLabel(m.year));
      }
    });
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [materials]);

  const filteredMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return materials.filter((item) => {
      if (isStaffOrHod) {
        if (scopeTab === 'mine' && !item.isOwner) return false;
        if (scopeTab === 'others' && item.isOwner) return false;
      }
      if (selectedDept !== 'All Departments' && String(item.department || '').toLowerCase() !== selectedDept.toLowerCase()) {
        return false;
      }
      if (selectedStaff !== 'All Staff') {
        const itemStaffKey = String(item.staffId || item.staffName || '').trim().toUpperCase();
        if (itemStaffKey !== selectedStaff) return false;
      }
      if (selectedYear !== 'All Years') {
        if (normalizeYearKey(item.year) !== selectedYear) return false;
      }

      if (!q) return true;
      return (
        String(item.title || '').toLowerCase().includes(q) ||
        String(item.subjectCode || '').toLowerCase().includes(q) ||
        String(item.subjectName || '').toLowerCase().includes(q) ||
        String(item.staffName || '').toLowerCase().includes(q) ||
        String(item.staffId || '').toLowerCase().includes(q) ||
        String(item.department || '').toLowerCase().includes(q) ||
        String(item.unit || '').toLowerCase().includes(q) ||
        String(item.year || '').toLowerCase().includes(q)
      );
    });
  }, [materials, isStaffOrHod, scopeTab, selectedDept, selectedStaff, selectedYear, searchQuery]);

  const stats = useMemo(() => {
    const total = materials.length;
    const mine = materials.filter((m) => m.isOwner).length;
    const others = materials.filter((m) => !m.isOwner).length;
    const pdfCount = materials.filter((m) => m.fileExtension === 'pdf').length;
    const docCount = materials.filter((m) => ['doc', 'docx'].includes(m.fileExtension)).length;
    return { total, mine, others, pdfCount, docCount };
  }, [materials]);

  const formatFileSize = (bytes) => {
    if (!bytes) return '0 KB';
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.min(2, Math.floor(Math.log(bytes) / Math.log(1024)));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
  };

  const handleFileSelect = (file) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['pdf', 'doc', 'docx'].includes(ext)) {
      showToast('Only PDF (.pdf) and Word (.doc, .docx) files are allowed.', true);
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      showToast('File size exceeds 15 MB limit.', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setFileName(file.name);
      setFileType(file.type || (ext === 'pdf' ? 'application/pdf' : 'application/msword'));
      setFileSize(formatFileSize(file.size));
      setFileData(reader.result);
    };
    reader.onerror = () => showToast('Failed to read selected file.', true);
    reader.readAsDataURL(file);
  };

  const resetUploadForm = () => {
    setTitle('');
    setUnit('');
    setDescription('');
    setFileName('');
    setFileType('');
    setFileSize('');
    setFileData('');
    if (handlingClasses.length > 0) {
      setSelectedClassCode(handlingClasses[0].subjectCode);
      setUploadYear(normalizeYearKey(handlingClasses[0].year) || '1');
    } else {
      setUploadYear('1');
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!isStaffOrHod) return;
    const chosenClass = handlingClasses.find((c) => c.subjectCode === selectedClassCode);
    if (!chosenClass) {
      showToast('Please select one of your handling classes.', true);
      return;
    }
    if (!title.trim()) {
      showToast('Please enter a title for the study material.', true);
      return;
    }
    if (!uploadYear) {
      showToast('Please select the Year for this study material.', true);
      return;
    }
    if (!fileData || !fileName) {
      showToast('Please attach a PDF or DOC/DOCX file.', true);
      return;
    }

    try {
      setUploading(true);
      const res = await fetch(`${API_BASE}/subject-materials`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...requestHeaders
        },
        body: JSON.stringify({
          title: title.trim(),
          unit: unit.trim(),
          description: description.trim(),
          classId: chosenClass.classId,
          subjectCode: chosenClass.subjectCode,
          subjectName: chosenClass.subjectName,
          department: chosenClass.department,
          year: uploadYear || normalizeYearKey(chosenClass.year) || '',
          semester: chosenClass.semester,
          section: chosenClass.section,
          academicYear: chosenClass.academicYear,
          staffId: currentStaffId,
          staffName: currentStaffName,
          uploaderRole: isHod ? 'HOD' : 'Staff',
          fileName,
          fileType,
          fileSize,
          fileData
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.message || 'Upload failed.', true);
        return;
      }

      setMaterials((prev) => [json.data, ...prev]);
      setShowUploadModal(false);
      resetUploadForm();
      showToast('Study material uploaded successfully!');
    } catch {
      showToast('Server error while uploading study material.', true);
    } finally {
      setUploading(false);
    }
  };

  const handleViewMaterial = async (item) => {
    try {
      setLoadingViewer(true);
      setViewingMaterial({ ...item, loading: true });
      const res = await fetch(`${API_BASE}/subject-materials/${item._id}/view`, {
        headers: requestHeaders
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setViewingMaterial(null);
        showToast(json.message || 'Unable to open study material.', true);
        return;
      }
      setViewingMaterial(json.data);
    } catch {
      setViewingMaterial(null);
      showToast('Server error while loading document preview.', true);
    } finally {
      setLoadingViewer(false);
    }
  };

  const handleDownloadMaterial = async (item) => {
    if (!item?.canDownload) {
      showToast('You only have view-only permission for this material.', true);
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/subject-materials/${item._id}/download`, {
        headers: requestHeaders
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data?.fileData) {
        showToast(json.message || 'Download is not permitted for this file.', true);
        return;
      }
      const link = document.createElement('a');
      link.href = json.data.fileData;
      link.download = json.data.fileName || item.fileName || 'study_material';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      showToast('Failed to download study material.', true);
    }
  };

  const handleDeleteMaterial = async (item) => {
    if (!item?.canDelete) return;
    if (!window.confirm(`Delete "${item.title}" (${item.fileName})?`)) return;
    try {
      const res = await fetch(`${API_BASE}/subject-materials/${item._id}`, {
        method: 'DELETE',
        headers: requestHeaders
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.message || 'Delete failed.', true);
        return;
      }
      setMaterials((prev) => prev.filter((m) => m._id !== item._id));
      if (viewingMaterial?._id === item._id) setViewingMaterial(null);
      showToast('Study material deleted.');
    } catch {
      showToast('Server error while deleting study material.', true);
    }
  };

  const accessBadge = isStudent
    ? { label: 'Student • View Only', cls: 'bg-amber-50 text-amber-800 border-amber-200', icon: Lock }
    : isSuperAdmin
      ? { label: 'Super Admin • View & Download', cls: 'bg-blue-50 text-blue-700 border-blue-200', icon: ShieldCheck }
      : isAdmin
        ? { label: 'Principal / Admin • View Only', cls: 'bg-amber-50 text-amber-800 border-amber-200', icon: Lock }
        : { label: `${isHod ? 'HOD' : 'Staff'} • Upload Own / View All`, cls: 'bg-indigo-50 text-indigo-700 border-indigo-200', icon: BookOpen };
  const AccessIcon = accessBadge.icon;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Toast Notification */}
      {toast.message && (
        <div className={`fixed top-5 right-5 z-[10000] px-4 py-3 rounded-2xl shadow-xl border text-xs font-bold flex items-center gap-2 ${
          toast.isError
            ? 'bg-rose-50 text-rose-800 border-rose-200'
            : 'bg-emerald-50 text-emerald-800 border-emerald-200'
        }`}>
          {toast.isError ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5 mb-1">
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Study Materials
            </h1>
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border inline-flex items-center gap-1 ${accessBadge.cls}`}>
              <AccessIcon className="w-3 h-3" />
              <span>{accessBadge.label}</span>
            </span>
          </div>
          <p className="text-xs text-slate-500">
            {isStudent
              ? 'View PDF and Word (DOC/DOCX) study materials shared by faculty for your attending subjects (view-only).'
              : isSuperAdmin
                ? 'View and download PDF/DOC study materials uploaded across all departments and subjects.'
                : isAdmin
                  ? 'View study materials uploaded by faculty across all departments (view-only access; downloads disabled).'
                  : 'Upload PDF or Word (DOC/DOCX) study materials for your handling classes, download your own uploads, and view other faculty materials (view-only).'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={fetchMaterials}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {isStaffOrHod && (
            <button
              type="button"
              onClick={() => setShowUploadModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Upload Study Material</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Stats */}
      <div className={`grid grid-cols-2 ${isStaffOrHod ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-4`}>
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Materials</p>
            <p className="text-xl font-black text-slate-900">{stats.total}</p>
          </div>
        </div>

        {isStaffOrHod && (
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <UploadCloud className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">My Uploads</p>
              <p className="text-xl font-black text-emerald-700">{stats.mine}</p>
            </div>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">PDF Documents</p>
            <p className="text-xl font-black text-rose-700">{stats.pdfCount}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">DOC / DOCX Files</p>
            <p className="text-xl font-black text-indigo-700">{stats.docCount}</p>
          </div>
        </div>
      </div>

      {/* Staff / HOD Scope Tabs */}
      {isStaffOrHod && (
        <div className="flex flex-wrap gap-2 p-1.5 bg-slate-100 rounded-2xl border border-slate-200 w-fit">
          {[
            { id: 'all', label: `All Materials (${stats.total})` },
            { id: 'mine', label: `My Uploads (${stats.mine}) • Downloadable` },
            { id: 'others', label: `Other Staff Materials (${stats.others}) • View Only` }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScopeTab(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                scopeTab === tab.id
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Search & Filters */}
      {!isStudent && (
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, subject code, subject name, faculty, unit, or department..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
            <Filter className="w-3.5 h-3.5" />
            <span>Filters:</span>
          </div>

          {!isStudent && (
            <select
              value={selectedDept}
              onChange={(e) => {
                setSelectedDept(e.target.value);
                setSelectedStaff('All Staff');
              }}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="All Departments">All Departments</option>
              {departmentOptions.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          )}

          <select
            value={selectedStaff}
            onChange={(e) => setSelectedStaff(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer max-w-[220px]"
          >
            <option value="All Staff">All Staff</option>
            {staffOptions.map((st) => (
              <option key={st.value} value={st.value}>{st.label}</option>
            ))}
          </select>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value="All Years">All Years</option>
            {yearOptions.map((yr) => (
              <option key={yr.value} value={yr.value}>{yr.label}</option>
            ))}
          </select>
        </div>
      </div>
      )}

      {/* Materials Grid */}
      {loading ? (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-16 text-center text-slate-400 text-xs font-semibold flex flex-col items-center gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
          <span>Loading study materials...</span>
        </div>
      ) : filteredMaterials.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-14 text-center space-y-2.5">
          <FolderOpen className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="text-sm font-extrabold text-slate-700">No Study Materials Found</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {materials.length === 0
              ? (isStudent
                  ? 'Study materials uploaded by faculty for your attending subjects will appear here.'
                  : isStaffOrHod
                    ? 'Upload PDF or DOC/DOCX study materials for your handling classes using the "Upload Study Material" button.'
                    : 'Study materials uploaded by faculty will appear here.')
              : 'No study materials match your current filter or search criteria.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredMaterials.map((item) => {
            const isPdf = item.fileExtension === 'pdf';
            return (
              <div
                key={item._id}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className={`w-11 h-11 rounded-xl flex items-center justify-center font-black text-xs shrink-0 border ${
                        isPdf
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-blue-50 text-blue-700 border-blue-200'
                      }`}>
                        {String(item.fileExtension || 'DOC').toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[10px] font-extrabold">
                            {item.subjectCode}
                          </span>
                          {item.unit && (
                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                              {item.unit}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-extrabold text-slate-900 leading-snug line-clamp-2" title={item.title}>
                          {item.title}
                        </h3>
                        <p className="text-xs font-semibold text-slate-500 truncate mt-0.5" title={item.subjectName}>
                          {item.subjectName}
                        </p>
                      </div>
                    </div>

                    <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-black border flex items-center gap-1 ${
                      item.canDownload
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}>
                      {item.canDownload ? (
                        <>
                          <Download className="w-2.5 h-2.5" />
                          <span>{item.isOwner ? 'My File' : 'Download'}</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-2.5 h-2.5" />
                          <span>View Only</span>
                        </>
                      )}
                    </span>
                  </div>

                  {item.description && (
                    <p className="text-xs text-slate-500 line-clamp-2">{item.description}</p>
                  )}

                  <div className="space-y-1.5 text-xs text-slate-600 pt-1">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate font-semibold">{item.department}</span>
                      {(item.year || item.semester) && (
                        <span className="text-[11px] text-slate-400 shrink-0">
                          • {item.year ? `Yr ${item.year}` : ''}{item.semester ? ` / Sem ${item.semester}` : ''}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-bold text-slate-800 truncate">{item.staffName}</span>
                      <span className="text-[10px] font-mono text-slate-400">({item.staffId})</span>
                      {item.uploaderRole === 'HOD' && (
                        <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 text-[9px] font-black uppercase">HOD</span>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                      <span className="truncate max-w-[180px]" title={item.fileName}>{item.fileName}</span>
                      <span className="shrink-0 flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {item.createdAt ? new Date(item.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Recent'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleViewMaterial(item)}
                    className="flex-1 py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{item.canDownload ? 'View' : 'View Only'}</span>
                  </button>

                  {item.canDownload && (
                    <button
                      type="button"
                      onClick={() => handleDownloadMaterial(item)}
                      title="Download Study Material"
                      className="py-2 px-3 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                  )}

                  {item.canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDeleteMaterial(item)}
                      title="Delete Study Material"
                      className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload Modal (Staff & HOD Only) */}
      {showUploadModal && isStaffOrHod && (
        <ModalPortal>
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5">
            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs" onClick={() => !uploading && setShowUploadModal(false)} />
            <div className="relative bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 z-10 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">Upload Subject Study Material</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Select one of your handling classes and attach a PDF or Word (DOC / DOCX) file.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => !uploading && setShowUploadModal(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {loadingClasses ? (
                <div className="py-8 text-center text-xs font-semibold text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  <span>Loading your handling classes...</span>
                </div>
              ) : handlingClasses.length === 0 ? (
                <div className="p-5 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-800 space-y-1.5">
                  <p className="font-extrabold">No Handling Classes Assigned</p>
                  <p>
                    We could not find any subjects or classes assigned to your Staff ID ({currentStaffId}). Once classes are allocated to you in My Classes / Timetable / Subjects, you can upload study materials for them here.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleUploadSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-extrabold text-slate-600 uppercase tracking-wider mb-1.5">
                        Handling Class / Subject *
                      </label>
                      <select
                        value={selectedClassCode}
                        onChange={(e) => {
                          const code = e.target.value;
                          setSelectedClassCode(code);
                          const cls = handlingClasses.find((c) => c.subjectCode === code);
                          if (cls?.year) {
                            setUploadYear(normalizeYearKey(cls.year) || '1');
                          }
                        }}
                        required
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-blue-500"
                      >
                        {handlingClasses.map((cls) => (
                          <option key={cls.subjectCode} value={cls.subjectCode}>
                            {cls.subjectCode} — {cls.subjectName} ({cls.department}{cls.year ? ` • Yr ${cls.year}` : ''}{cls.semester ? ` • Sem ${cls.semester}` : ''})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-600 uppercase tracking-wider mb-1.5">
                        Year *
                      </label>
                      <select
                        value={uploadYear}
                        onChange={(e) => setUploadYear(e.target.value)}
                        required
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-blue-500"
                      >
                        {YEAR_OPTIONS.map((yr) => (
                          <option key={yr.value} value={yr.value}>{yr.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-extrabold text-slate-600 uppercase tracking-wider mb-1.5">
                        Material Title *
                      </label>
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g. Unit 1 - Data Structures Lecture Notes"
                        required
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-600 uppercase tracking-wider mb-1.5">
                        Unit / Module
                      </label>
                      <input
                        type="text"
                        value={unit}
                        onChange={(e) => setUnit(e.target.value)}
                        placeholder="e.g. Unit I"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-600 uppercase tracking-wider mb-1.5">
                      Description / Notes (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Brief summary of topics covered in this study material..."
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-blue-500 resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-600 uppercase tracking-wider mb-1.5">
                      Study Material File (PDF or DOC / DOCX) *
                    </label>

                    {fileName ? (
                      <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-2xl flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-xs shrink-0 border ${
                            fileName.toLowerCase().endsWith('.pdf')
                              ? 'bg-rose-100 text-rose-700 border-rose-200'
                              : 'bg-blue-100 text-blue-700 border-blue-200'
                          }`}>
                            {fileName.split('.').pop()?.toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-slate-900 truncate">{fileName}</p>
                            <p className="text-[11px] text-slate-500 font-medium">{fileSize}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setFileName('');
                            setFileData('');
                            setFileSize('');
                            setFileType('');
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          title="Remove file"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div
                        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                        onDragLeave={() => setIsDragging(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDragging(false);
                          const dropped = e.dataTransfer.files?.[0];
                          if (dropped) handleFileSelect(dropped);
                        }}
                        onClick={() => fileInputRef.current?.click()}
                        className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
                          isDragging
                            ? 'border-blue-500 bg-blue-50/70'
                            : 'border-slate-200 bg-slate-50/70 hover:bg-slate-50 hover:border-blue-400'
                        }`}
                      >
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                          onChange={(e) => handleFileSelect(e.target.files?.[0])}
                          className="hidden"
                        />
                        <UploadCloud className="w-8 h-8 mx-auto mb-2 text-blue-600" />
                        <p className="text-xs font-bold text-slate-700">
                          Click to browse or drag &amp; drop your file here
                        </p>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Accepted formats: PDF (.pdf), Word (.doc, .docx) • Max 15 MB
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => !uploading && setShowUploadModal(false)}
                      className="flex-1 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={uploading}
                      className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {uploading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{uploading ? 'Uploading...' : 'Upload Material'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Document Viewer Modal */}
      {viewingMaterial && (
        <ModalPortal>
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5">
            <div className="absolute inset-0 bg-slate-900/75 backdrop-blur-xs" onClick={() => setViewingMaterial(null)} />
            <div className="relative bg-white rounded-3xl shadow-2xl w-full max-w-5xl h-[90vh] flex flex-col overflow-hidden z-10 border border-slate-200">
              {/* Modal Header */}
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 shrink-0 gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-xs shrink-0 border ${
                    viewingMaterial.fileExtension === 'pdf'
                      ? 'bg-rose-100 text-rose-700 border-rose-200'
                      : 'bg-blue-100 text-blue-700 border-blue-200'
                  }`}>
                    {String(viewingMaterial.fileExtension || 'DOC').toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-extrabold text-slate-900 truncate" title={viewingMaterial.title}>
                        {viewingMaterial.title}
                      </h3>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border inline-flex items-center gap-1 ${
                        viewingMaterial.canDownload
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}>
                        {viewingMaterial.canDownload ? (
                          <>
                            <Download className="w-2.5 h-2.5" />
                            <span>Download Enabled</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-2.5 h-2.5" />
                            <span>View Only</span>
                          </>
                        )}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {viewingMaterial.subjectCode} • {viewingMaterial.subjectName} • Uploaded by {viewingMaterial.staffName} ({viewingMaterial.fileName})
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {viewingMaterial.canDownload && (
                    <button
                      type="button"
                      onClick={() => handleDownloadMaterial(viewingMaterial)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewingMaterial(null)}
                    className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-xl cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Viewer Body */}
              <div className="flex-1 min-h-0 bg-slate-100 overflow-hidden">
                {loadingViewer || viewingMaterial.loading ? (
                  <div className="h-full flex flex-col items-center justify-center gap-2 text-slate-500 text-xs font-bold">
                    <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                    <span>Loading study material preview...</span>
                  </div>
                ) : viewingMaterial.viewMode === 'pdf' && viewingMaterial.fileData ? (
                  <PdfCanvasViewer
                    fileData={viewingMaterial.fileData}
                    canDownload={Boolean(viewingMaterial.canDownload)}
                  />
                ) : viewingMaterial.viewMode === 'html' ? (
                  <div
                    className={`h-full overflow-auto p-5 sm:p-8 bg-slate-200/60 ${!viewingMaterial.canDownload ? 'select-none' : ''}`}
                    onContextMenu={(e) => {
                      if (!viewingMaterial.canDownload) e.preventDefault();
                    }}
                  >
                    <div className="max-w-4xl mx-auto bg-white rounded-2xl shadow-md border border-slate-200 p-6 sm:p-10">
                      <div className="border-b border-slate-200 pb-4 mb-6 flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-black uppercase tracking-wider text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
                            {viewingMaterial.subjectCode} • {viewingMaterial.subjectName}
                          </span>
                          <h4 className="text-lg font-extrabold text-slate-900 mt-1.5">{viewingMaterial.title}</h4>
                        </div>
                        {!viewingMaterial.canDownload && (
                          <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200 shrink-0">
                            View-Only Mode
                          </span>
                        )}
                      </div>
                      <div
                        className="prose prose-slate max-w-none text-sm leading-relaxed text-slate-800 [&_h1]:text-xl [&_h1]:font-extrabold [&_h1]:mb-3 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:mb-2 [&_h3]:text-base [&_h3]:font-bold [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-3 [&_table]:w-full [&_table]:border-collapse [&_table]:my-4 [&_td]:border [&_td]:border-slate-300 [&_td]:p-2 [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-50 [&_th]:p-2"
                        dangerouslySetInnerHTML={{ __html: sanitizeHtmlPreview(viewingMaterial.previewHtml) }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center p-8 text-center text-xs font-semibold text-slate-500">
                    Unable to preview this study material.
                  </div>
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
