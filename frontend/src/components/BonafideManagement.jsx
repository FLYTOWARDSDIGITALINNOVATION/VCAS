import React, { useState, useEffect, useRef } from 'react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { API_BASE, BACKEND_URL } from '../apiConfig';
import {
  Award,
  Plus,
  Search,
  Filter,
  Printer,
  Eye,
  Trash2,
  Edit,
  Save,
  CheckCircle2,
  AlertCircle,
  FileText,
  User,
  Calendar,
  Building2,
  RefreshCw,
  X,
  Sparkles,
  Download,
  ShieldCheck,
  GraduationCap
} from 'lucide-react';
import CollegeLogo from './CollegeLogo';

export default function BonafideManagement({ user = {} }) {
  const isAccountant = user?.role === 'Accountant' || user?.designation === 'Accountant' || user?.canViewFees === true;
  const isAdmin = user?.role === 'Admin' || user?.role === 'SuperAdmin' || user?.role === 'Super Admin' || user?.isSuperAdmin;

  const [certificates, setCertificates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');

  // Modal states
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [viewingCert, setViewingCert] = useState(null);
  const [editingCert, setEditingCert] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState(null);
  const [printAfterPreviewLoads, setPrintAfterPreviewLoads] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);
  const pdfPreviewFrameRef = useRef(null);

  // Student auto-complete search state
  const [studentQuery, setStudentQuery] = useState('');
  const [studentSuggestions, setStudentSuggestions] = useState([]);
  const [searchingStudents, setSearchingStudents] = useState(false);

  // Issue Form state
  const [formData, setFormData] = useState({
    refNo: '',
    date: new Date().toLocaleDateString('en-GB').replace(/\//g, '-'),
    rollNo: '',
    regNo: '',
    studentName: '',
    gender: 'Female',
    prefix: 'Ms.',
    parentRelation: 'D/o',
    parentType: 'Father',
    fatherName: '',
    motherName: '',
    parentName: '',
    address: '',
    year: 'I Year',
    course: 'B.Sc. (Criminology and Forensic Science)',
    department: 'Criminology and Forensic Science',
    academicYear: '2026–2027',
    conduct: 'Her conduct and character are good.',
    purpose: 'applying scholarship under Beedi Workers scheme'
  });

  const showToast = (msg, isError = false) => {
    setToastMsg({ text: msg, isError });
    setTimeout(() => setToastMsg(null), 3500);
  };

  useEffect(() => {
    if (!pdfPreviewUrl) return undefined;
    return () => URL.revokeObjectURL(pdfPreviewUrl);
  }, [pdfPreviewUrl]);

  const handlePrintBonafide = async (cert, action = 'download') => {
    if (!cert || generatingPdf) return;

    const sourceSheet = document.getElementById('bonafide-print-sheet');
    if (!sourceSheet) {
      showToast('Could not find the Bonafide certificate to export.', true);
      return;
    }

    setGeneratingPdf(true);
    const page = document.createElement('div');
    Object.assign(page.style, {
      position: 'fixed',
      left: '-10000px',
      top: '0',
      width: '148mm',
      height: '210mm',
      padding: '7mm',
      boxSizing: 'border-box',
      background: '#ffffff'
    });

    const sheet = sourceSheet.cloneNode(true);
    Object.assign(sheet.style, {
      width: '134mm',
      minHeight: '196mm',
      height: 'auto',
      maxHeight: 'none',
      margin: '0',
      padding: '6mm 7mm',
      border: '2.5px solid #0f172a',
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      overflow: 'visible',
      background: '#ffffff',
      fontFamily: 'Georgia, "Times New Roman", serif'
    });
    page.appendChild(sheet);
    document.body.appendChild(page);

    try {
      const canvas = await html2canvas(sheet, {
        backgroundColor: '#ffffff',
        scale: 3,
        useCORS: true
      });
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' });
      const pageWidth = 148;
      const pageHeight = 210;
      const pageMargin = 7;
      const imageScale = Math.min(
        (pageWidth - pageMargin * 2) / canvas.width,
        (pageHeight - pageMargin * 2) / canvas.height
      );
      const imageWidth = canvas.width * imageScale;
      const imageHeight = canvas.height * imageScale;
      pdf.addImage(
        canvas,
        'PNG',
        (pageWidth - imageWidth) / 2,
        (pageHeight - imageHeight) / 2,
        imageWidth,
        imageHeight
      );
      if (action !== 'download') {
        setPrintAfterPreviewLoads(action === 'print');
        setPdfPreviewUrl(URL.createObjectURL(pdf.output('blob')));
      } else {
        const safeRefNo = String(cert.refNo || 'certificate').replace(/[^a-z0-9_-]/gi, '_');
        pdf.save(`Bonafide_${safeRefNo}.pdf`);
        showToast('Bonafide PDF downloaded successfully.');
      }
    } catch (error) {
      console.error('Error generating Bonafide PDF:', error);
      showToast('Could not generate the Bonafide PDF. Please try again.', true);
    } finally {
      page.remove();
      setGeneratingPdf(false);
    }
  };

  const printBonafidePreview = () => {
    const previewWindow = pdfPreviewFrameRef.current?.contentWindow;
    if (!previewWindow) {
      showToast('The Bonafide PDF preview is not ready to print yet.', true);
      return;
    }
    previewWindow.focus();
    previewWindow.print();
  };

  const handleBonafidePreviewLoad = () => {
    if (!printAfterPreviewLoads) return;
    setPrintAfterPreviewLoads(false);
    setTimeout(printBonafidePreview, 300);
  };

  // Fetch all certificates
  const fetchCertificates = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/bonafide`);
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setCertificates(json.data);
      }
    } catch (err) {
      console.error('Error fetching bonafide certificates:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCertificates();
  }, []);

  // Live student auto-completion search
  useEffect(() => {
    if (!studentQuery.trim() || studentQuery.length < 2) {
      setStudentSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchingStudents(true);
      try {
        const res = await fetch(`${API_BASE}/students?search=${encodeURIComponent(studentQuery.trim())}`);
        const data = await res.json();
        const list = Array.isArray(data.students) ? data.students : (Array.isArray(data.data) ? data.data : []);
        setStudentSuggestions(list.slice(0, 6));
      } catch (err) {
        setStudentSuggestions([]);
      } finally {
        setSearchingStudents(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [studentQuery]);

  // When a student is selected from autocomplete, populate form fields
  const handleSelectStudent = (std) => {
    const isFemale = (std.gender || '').toLowerCase() === 'female';
    const prefix = isFemale ? 'Ms.' : 'Mr.';
    const parentRelation = isFemale ? 'D/o' : 'S/o';
    const fName = (std.fatherName || '').trim();
    const mName = (std.motherName || '').trim();
    const chosenType = fName ? 'Father' : (mName ? 'Mother' : 'Father');
    const parentName = chosenType === 'Father'
      ? (fName ? (fName.startsWith('Mr.') ? fName : `Mr.${fName}`) : '')
      : (mName ? (mName.startsWith('Mrs.') ? mName : `Mrs.${mName}`) : '');
    const conduct = isFemale ? 'Her conduct and character are good.' : 'His conduct and character are good.';

    // Format year string
    let yrStr = 'I Year';
    if (String(std.year).includes('2') || String(std.sem).includes('3') || String(std.sem).includes('4')) yrStr = 'II Year';
    if (String(std.year).includes('3') || String(std.sem).includes('5') || String(std.sem).includes('6')) yrStr = 'III Year';

    setFormData(prev => ({
      ...prev,
      rollNo: std.rollNo || '',
      regNo: std.regNo || '',
      studentName: std.name || '',
      gender: isFemale ? 'Female' : 'Male',
      prefix,
      parentRelation,
      parentType: chosenType,
      fatherName: fName,
      motherName: mName,
      parentName: parentName || prev.parentName,
      address: std.permanentAddress || std.address || prev.address,
      year: yrStr,
      course: std.courseAdmitted || std.course || `${std.degree || 'B.Sc.'} (${std.department || 'Computer Science'})`,
      department: std.department || prev.department,
      conduct
    }));
    setStudentSuggestions([]);
    setStudentQuery('');
    showToast(`Loaded details for ${std.name}!`);
  };

  // Helper to switch between Father, Mother, or Guardian in forms
  const handleParentTypeChange = (chosenType, isEdit = false) => {
    const current = isEdit ? editingCert : formData;
    if (!current) return;
    const fName = (current.fatherName || '').trim();
    const mName = (current.motherName || '').trim();
    let nextParentName = current.parentName || '';

    if (chosenType === 'Father') {
      if (fName) {
        nextParentName = fName.startsWith('Mr.') ? fName : `Mr.${fName}`;
      } else if (nextParentName.startsWith('Mrs.')) {
        nextParentName = nextParentName.replace(/^Mrs\.\s*/, 'Mr.');
      } else if (!nextParentName.startsWith('Mr.')) {
        nextParentName = nextParentName ? `Mr.${nextParentName}` : 'Mr.';
      }
    } else if (chosenType === 'Mother') {
      if (mName) {
        nextParentName = mName.startsWith('Mrs.') ? mName : `Mrs.${mName}`;
      } else if (nextParentName.startsWith('Mr.')) {
        nextParentName = nextParentName.replace(/^Mr\.\s*/, 'Mrs.');
      } else if (!nextParentName.startsWith('Mrs.')) {
        nextParentName = nextParentName ? `Mrs.${nextParentName}` : 'Mrs.';
      }
    }

    if (isEdit) {
      setEditingCert(prev => ({
        ...prev,
        parentType: chosenType,
        parentName: nextParentName
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        parentType: chosenType,
        parentName: nextParentName
      }));
    }
  };

  // Gender change handler - auto-adjusts prefix, relation, conduct
  const handleGenderChange = (val) => {
    const isFemale = val === 'Female';
    setFormData(prev => ({
      ...prev,
      gender: val,
      prefix: isFemale ? 'Ms.' : 'Mr.',
      parentRelation: isFemale ? 'D/o' : 'S/o',
      conduct: isFemale ? 'Her conduct and character are good.' : 'His conduct and character are good.'
    }));
  };

  // Quick purpose selection
  const popularPurposes = [
    'applying scholarship under Beedi Workers scheme',
    'applying for National Scholarship Portal (NSP)',
    'State Transport Bus Pass application',
    'Bank Education Loan application',
    'Passport verification application',
    'Higher education admission'
  ];

  // Submit Issue Certificate
  const handleIssueCertificate = async (e) => {
    e.preventDefault();
    if (!formData.studentName.trim() || !formData.parentName.trim() || !formData.address.trim() || !formData.course.trim()) {
      showToast('Student Name, Parent Name, Address, and Course are required.', true);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/bonafide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          issuedBy: user?.name || (isAccountant ? 'Accountant' : 'Office Staff')
        })
      });
      const json = await res.json();
      if (json.success && json.data) {
        showToast(json.message);
        setCertificates(prev => [json.data, ...prev]);
        setViewingCert(json.data);
        setShowIssueModal(false);
      } else {
        showToast(json.message || 'Failed to issue certificate', true);
      }
    } catch (err) {
      showToast('Server connection error. Please try again.', true);
    } finally {
      setSubmitting(false);
    }
  };

  // Delete certificate
  const handleDeleteCert = async (id, refNo) => {
    if (!window.confirm(`Are you sure you want to cancel / remove Bonafide Certificate ${refNo}?`)) return;
    try {
      const res = await fetch(`${API_BASE}/bonafide/${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (json.success) {
        showToast('Certificate removed successfully.');
        setCertificates(prev => prev.filter(c => c._id !== id));
      }
    } catch (err) {
      showToast('Failed to remove certificate', true);
    }
  };

  // Open Edit Certificate Modal
  const handleEditCert = (cert) => {
    const fName = cert.fatherName || '';
    const mName = cert.motherName || '';
    const pType = cert.parentType || (cert.parentName && cert.parentName.startsWith('Mrs') ? 'Mother' : 'Father');
    setEditingCert({
      ...cert,
      parentType: pType,
      fatherName: fName,
      motherName: mName
    });
    setShowEditModal(true);
  };

  // Save Updated Certificate
  const handleUpdateCertificate = async (e) => {
    e.preventDefault();
    if (!editingCert || !editingCert._id) return;
    if (!editingCert.studentName?.trim() || !editingCert.parentName?.trim() || !editingCert.address?.trim() || !editingCert.course?.trim()) {
      showToast('Student Name, Parent Name, Address, and Course are required.', true);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/bonafide/${editingCert._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingCert)
      });
      const json = await res.json();
      if (json.success && json.data) {
        showToast('Bonafide Certificate updated successfully!');
        setCertificates(prev => prev.map(c => c._id === json.data._id ? json.data : c));
        if (viewingCert && viewingCert._id === json.data._id) {
          setViewingCert(json.data);
        }
        setShowEditModal(false);
        setEditingCert(null);
      } else {
        showToast(json.message || 'Failed to update certificate', true);
      }
    } catch (err) {
      showToast('Server connection error. Please try again.', true);
    } finally {
      setSubmitting(false);
    }
  };

  // Filtered list
  const filteredCertificates = certificates.filter(c => {
    if (deptFilter !== 'All' && c.department !== deptFilter) return false;
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      const matchName = (c.studentName || '').toLowerCase().includes(term);
      const matchRef = (c.refNo || '').toLowerCase().includes(term);
      const matchRoll = (c.rollNo || '').toLowerCase().includes(term);
      const matchReg = (c.regNo || '').toLowerCase().includes(term);
      const matchPurp = (c.purpose || '').toLowerCase().includes(term);
      return matchName || matchRef || matchRoll || matchReg || matchPurp;
    }
    return true;
  });

  const departments = ['All', ...new Set(certificates.map(c => c.department).filter(Boolean))];

  return (
    <div className="p-4 sm:p-7 max-w-7xl mx-auto space-y-6">

      {/* Toast Notification */}
      {toastMsg && (
        <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 p-4 rounded-2xl text-xs font-bold shadow-2xl animate-in fade-in slide-in-from-bottom-3 ${toastMsg.isError ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white'
          }`}>
          {toastMsg.isError ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200/90 shadow-xs print:hidden">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-3 py-0.5 rounded-full text-[11px] font-black bg-purple-50 text-purple-700 border border-purple-200">
              OFFICIAL STUDENT CERTIFICATION
            </span>
            <span className="text-xs text-slate-400 font-bold">•</span>
            <span className="text-xs font-semibold text-slate-500">
              {isAccountant ? 'Accountant & Finance Portal' : 'Admin & Verification Console'}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <Award className="w-6 h-6 text-purple-600" />
            Bonafide Certificate Management
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Issue, verify, search, and print official college Bonafide Certificates for scholarships, bus pass, bank loans & passport
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={fetchCertificates}
            className="p-2.5 text-slate-500 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 transition cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {/* Issue Button (Accountant & Admin) */}
          <button
            type="button"
            onClick={() => {
              setFormData(prev => ({
                ...prev,
                date: new Date().toLocaleDateString('en-GB').replace(/\//g, '-')
              }));
              setShowIssueModal(true);
            }}
            className="px-4 py-2.5 bg-purple-600 hover:bg-purple-500 active:scale-95 text-white text-xs font-black rounded-xl shadow-md shadow-purple-500/20 flex items-center gap-2 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Issue New Bonafide Certificate
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs print:hidden">
        <div className="flex items-center gap-2 flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            placeholder="Search by student name, Ref No (VC202651), Roll No, or purpose..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-purple-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none cursor-pointer"
          >
            {departments.map(d => <option key={d} value={d}>{d === 'All' ? 'All Departments' : d}</option>)}
          </select>
          <span className="text-xs text-slate-400 font-bold ml-1">
            {filteredCertificates.length} Issued
          </span>
        </div>
      </div>

      {/* Certificates Table */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden print:hidden">
        {loading ? (
          <div className="py-16 text-center text-slate-400 space-y-2">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-purple-600" />
            <p className="text-xs font-semibold">Loading certificates...</p>
          </div>
        ) : filteredCertificates.length === 0 ? (
          <div className="py-16 text-center text-slate-400 space-y-2">
            <Award className="w-10 h-10 mx-auto text-slate-300" />
            <p className="text-sm font-extrabold text-slate-700">No Bonafide Certificates found</p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Click "Issue New Bonafide Certificate" above to generate the first official certificate for a student.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-black text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Ref No & Date</th>
                  <th className="py-3 px-4">Student & Parent Details</th>
                  <th className="py-3 px-4">Course & Academic Year</th>
                  <th className="py-3 px-4">Certificate Purpose</th>
                  <th className="py-3 px-3 text-center">Issued By</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredCertificates.map((cert) => (
                  <tr key={cert._id} className="hover:bg-purple-50/20 transition-colors">

                    {/* Ref No & Date */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-mono font-black text-purple-700 bg-purple-50 px-2 py-0.5 rounded-lg border border-purple-200 block w-fit">
                        {cert.refNo}
                      </span>
                      <span className="text-[11px] text-slate-400 font-semibold mt-1 block">
                        📅 {cert.date}
                      </span>
                    </td>

                    {/* Student & Parent */}
                    <td className="py-3.5 px-4">
                      <div className="font-extrabold text-slate-900 text-sm">
                        {cert.prefix} {cert.studentName}
                      </div>
                      <div className="text-[11px] text-slate-500 font-semibold mt-0.5">
                        {cert.parentRelation} {cert.parentName}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate max-w-xs mt-0.5" title={cert.address}>
                        📍 {cert.address}
                      </div>
                    </td>

                    {/* Course */}
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-800">
                        {cert.year} {cert.course}
                      </div>
                      <div className="text-[11px] text-blue-600 font-bold mt-0.5">
                        AY {cert.academicYear}
                      </div>
                    </td>

                    {/* Purpose */}
                    <td className="py-3.5 px-4 max-w-xs">
                      <span className="inline-block px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg text-[11px] font-semibold border border-slate-200">
                        {cert.purpose}
                      </span>
                    </td>

                    {/* Issued By */}
                    <td className="py-3.5 px-3 text-center">
                      <span className="text-[11px] font-bold text-slate-600">
                        {cert.issuedBy || 'Accountant'}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingCert(cert)}
                          className="px-2.5 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded-xl font-bold text-xs flex items-center gap-1 transition cursor-pointer border border-purple-200"
                          title="View & Print Official Certificate"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View / Print
                        </button>

                        {(isAccountant || isAdmin) && (
                          <button
                            type="button"
                            onClick={() => handleEditCert(cert)}
                            className="px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl font-bold text-xs flex items-center gap-1 transition cursor-pointer border border-slate-200"
                            title="Edit Certificate (Father/Mother Name, Details)"
                          >
                            <Edit className="w-3.5 h-3.5" />
                            Edit
                          </button>
                        )}

                        {(isAccountant || isAdmin) && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCert(cert._id, cert.refNo)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>

                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ─────────────────────────────────────────────────────────────── */}
      {/* MODAL 1: ISSUE NEW BONAFIDE CERTIFICATE (ACCOUNTANT SIDE)       */}
      {/* ─────────────────────────────────────────────────────────────── */}
      {showIssueModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl space-y-5 animate-scaleUp border border-slate-100 max-h-[92vh] overflow-y-auto">

            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Award className="w-5 h-5 text-purple-600" />
                  <span>Issue Official Bonafide Certificate</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Search student to auto-populate or enter details manually
                </p>
              </div>
              <button
                onClick={() => setShowIssueModal(false)}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Student Auto-Fill Search Bar */}
            <div className="relative">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                🔍 Fast Student Auto-Fill (Search by Roll No, Reg No, or Name)
              </label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Type roll number or student name to auto-fill..."
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-purple-50/60 border border-purple-200 rounded-xl text-xs font-bold text-slate-900 placeholder:text-purple-400 focus:bg-white focus:outline-none focus:border-purple-600"
                />
                {searchingStudents && (
                  <RefreshCw className="w-4 h-4 animate-spin text-purple-600 absolute right-3 top-3" />
                )}
              </div>

              {/* Suggestions Popup */}
              {studentSuggestions.length > 0 && (
                <div className="absolute top-full left-0 right-0 z-20 mt-1 bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden max-h-56 overflow-y-auto">
                  {studentSuggestions.map((std) => (
                    <div
                      key={std._id || std.rollNo}
                      onClick={() => handleSelectStudent(std)}
                      className="p-2.5 hover:bg-purple-50 transition cursor-pointer border-b border-slate-100 last:border-b-0 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-extrabold text-slate-900">{std.name}</span>
                        <span className="text-[11px] text-purple-700 font-bold ml-2">({std.rollNo || std.regNo})</span>
                        <p className="text-[10px] text-slate-500">{std.department} • {std.year || 'I Year'}</p>
                      </div>
                      <span className="text-[10px] font-bold text-purple-600 bg-purple-50 px-2 py-0.5 rounded-lg border border-purple-200">
                        Select ➔
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form onSubmit={handleIssueCertificate} className="space-y-4 text-xs">

              {/* Row 1: Ref No & Date */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Reference Number <span className="text-slate-400 font-normal">(Auto if empty)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. VC202651"
                    value={formData.refNo}
                    onChange={(e) => setFormData({ ...formData, refNo: e.target.value.toUpperCase() })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold uppercase focus:bg-white focus:outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Issue Date *</label>
                  <input
                    type="text"
                    required
                    placeholder="DD-MM-YYYY"
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:bg-white focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              {/* Row 2: Prefix, Student Name, Gender */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Prefix</label>
                  <select
                    value={formData.prefix}
                    onChange={(e) => {
                      const p = e.target.value;
                      handleGenderChange(p === 'Ms.' ? 'Female' : 'Male');
                    }}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none cursor-pointer"
                  >
                    <option value="Ms.">Ms.</option>
                    <option value="Mr.">Mr.</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-700 font-bold mb-1">Student Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Briskilla A"
                    value={formData.studentName}
                    onChange={(e) => setFormData({ ...formData, studentName: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:bg-white focus:outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Gender</label>
                  <select
                    value={formData.gender}
                    onChange={(e) => handleGenderChange(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none cursor-pointer"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                  </select>
                </div>
              </div>

              {/* Row 3: Parent Relation, Father/Mother Dropdown & Parent Name */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Relation</label>
                  <select
                    value={formData.parentRelation}
                    onChange={(e) => setFormData({ ...formData, parentRelation: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none cursor-pointer"
                  >
                    <option value="D/o">D/o (Daughter of)</option>
                    <option value="S/o">S/o (Son of)</option>
                    <option value="W/o">W/o (Ward of)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1 flex items-center justify-between">
                    <span>Choose Parent</span>
                    <span className="text-[10px] text-purple-600 font-bold uppercase">Select</span>
                  </label>
                  <select
                    value={formData.parentType || 'Father'}
                    onChange={(e) => handleParentTypeChange(e.target.value, false)}
                    className="w-full p-2.5 bg-purple-50/70 border border-purple-300 text-purple-900 rounded-xl font-bold focus:bg-white focus:outline-none focus:border-purple-500 cursor-pointer shadow-2xs"
                  >
                    <option value="Father">
                      👨 Father {formData.fatherName ? `(${formData.fatherName})` : ''}
                    </option>
                    <option value="Mother">
                      👩 Mother {formData.motherName ? `(${formData.motherName})` : ''}
                    </option>
                    <option value="Guardian">
                      👤 Guardian / Other
                    </option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-700 font-bold mb-1">
                    {formData.parentType === 'Mother' ? "Mother's Name *" : formData.parentType === 'Father' ? "Father's Name *" : "Parent / Guardian Name *"}
                  </label>
                  {(formData.fatherName || formData.motherName) ? (
                    <select
                      required
                      value={formData.parentName}
                      onChange={(e) => setFormData({ ...formData, parentName: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:bg-white focus:outline-none focus:border-purple-500 cursor-pointer"
                    >
                      <option value="">-- Select Parent Name --</option>
                      {formData.fatherName && (
                        <option value={formData.fatherName.startsWith('Mr.') ? formData.fatherName : `Mr.${formData.fatherName}`}>
                          👨 Father: {formData.fatherName.startsWith('Mr.') ? formData.fatherName : `Mr.${formData.fatherName}`}
                        </option>
                      )}
                      {formData.motherName && (
                        <option value={formData.motherName.startsWith('Mrs.') ? formData.motherName : `Mrs.${formData.motherName}`}>
                          👩 Mother: {formData.motherName.startsWith('Mrs.') ? formData.motherName : `Mrs.${formData.motherName}`}
                        </option>
                      )}
                    </select>
                  ) : (
                    <input
                      type="text"
                      required
                      placeholder="e.g. Mr.Arulappan or Mrs.Velkani A"
                      value={formData.parentName}
                      onChange={(e) => setFormData({ ...formData, parentName: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:bg-white focus:outline-none focus:border-purple-500"
                    />
                  )}
                </div>
              </div>

              {/* Row 4: Residential Address */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">Permanent Residential Address *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="e.g. 3/182, North Street, Muthukrishnaperi - 627861, Tamil Nadu"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold leading-relaxed focus:bg-white focus:outline-none focus:border-purple-500"
                />
              </div>

              {/* Row 5: Year, Course, Academic Year */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Year of Study *</label>
                  <select
                    value={formData.year}
                    onChange={(e) => setFormData({ ...formData, year: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none cursor-pointer"
                  >
                    <option value="I Year">I Year</option>
                    <option value="II Year">II Year</option>
                    <option value="III Year">III Year</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Degree & Course *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. B.Sc. (Criminology and Forensic Science)"
                    value={formData.course}
                    onChange={(e) => setFormData({ ...formData, course: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:bg-white focus:outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Academic Year *</label>
                  <input
                    type="text"
                    required
                    placeholder="2026–2027"
                    value={formData.academicYear}
                    onChange={(e) => setFormData({ ...formData, academicYear: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:bg-white focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              {/* Row 6: Purpose */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">Purpose of Certificate *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. applying scholarship under Beedi Workers scheme"
                  value={formData.purpose}
                  onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:bg-white focus:outline-none focus:border-purple-500"
                />

                {/* Popular Purpose Quick Chips */}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {popularPurposes.map(p => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setFormData({ ...formData, purpose: p })}
                      className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 hover:bg-purple-100 hover:text-purple-800 text-slate-600 transition cursor-pointer"
                    >
                      + {p}
                    </button>
                  ))}
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowIssueModal(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl font-black shadow-md shadow-purple-500/20 flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
                >
                  <Award className="w-4 h-4" />
                  {submitting ? 'Issuing...' : 'Issue Bonafide Certificate'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────── */}
      {/* MODAL 2: OFFICIAL BONAFIDE CERTIFICATE (PRINT / PREVIEW)       */}
      {/* EXACTLY MATCHING USER'S PHYSICAL CERTIFICATE IMAGE             */}
      {/* ─────────────────────────────────────────────────────────────── */}
      {viewingCert && (
        <div className="bonafide-print-modal fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <style>{`
            @page {
              size: 148mm 210mm;
              size: A5 portrait;
              margin: 0mm !important;
            }
            @page {
              @top-left { content: none !important; }
              @top-center { content: none !important; }
              @top-right { content: none !important; }
              @bottom-left { content: none !important; }
              @bottom-center { content: none !important; }
              @bottom-right { content: none !important; }
            }
            @media print {
              html, body, #root {
                width: 148mm !important;
                max-width: 148mm !important;
                height: 210mm !important;
                max-height: 210mm !important;
                min-height: 0 !important;
                margin: 0 !important;
                padding: 0 !important;
                overflow: hidden !important;
                background: #ffffff !important;
              }
              body *:has(#bonafide-print-sheet) > *:not(:has(#bonafide-print-sheet)):not(#bonafide-print-sheet) {
                display: none !important;
              }
              body *:has(#bonafide-print-sheet) {
                position: static !important;
                inset: auto !important;
                display: block !important;
                width: 148mm !important;
                max-width: 148mm !important;
                height: auto !important;
                min-height: 0 !important;
                margin: 0 !important;
                padding: 0 !important;
                overflow: hidden !important;
                background: #ffffff !important;
                border: none !important;
                box-shadow: none !important;
                transform: none !important;
                animation: none !important;
                backdrop-filter: none !important;
              }
              .bonafide-print-card {
                width: 148mm !important;
                max-width: 148mm !important;
                height: 210mm !important;
                max-height: 210mm !important;
                padding: 7mm !important;
                margin: 0 !important;
                overflow: hidden !important;
                box-sizing: border-box !important;
              }
              #bonafide-print-sheet {
                width: 100% !important;
                height: 196mm !important;
                min-height: 196mm !important;
                max-height: 196mm !important;
                margin: 0 !important;
                padding: 6mm 7mm !important;
                border: 2.5px solid #0f172a !important;
                box-sizing: border-box !important;
                display: flex !important;
                flex-direction: column !important;
                justify-content: space-between !important;
                background: #ffffff !important;
                page-break-inside: avoid !important;
                break-inside: avoid !important;
                page-break-after: avoid !important;
                break-after: avoid !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              #bonafide-print-sheet .bonafide-header {
                gap: 3mm !important;
                padding-bottom: 2.5mm !important;
                border-bottom-width: 1.5px !important;
              }
              #bonafide-print-sheet .bonafide-logo-box {
                width: 15mm !important;
                height: 15mm !important;
              }
              #bonafide-print-sheet .bonafide-logo-box > div,
              #bonafide-print-sheet .bonafide-logo-box > div > div {
                width: 15mm !important;
                height: 15mm !important;
              }
              #bonafide-print-sheet .bonafide-college-title {
                font-size: 21pt !important;
                line-height: 1.08 !important;
              }
              #bonafide-print-sheet .bonafide-college-subtitle {
                font-size: 12pt !important;
                line-height: 1.2 !important;
                letter-spacing: 0.04em !important;
              }
              #bonafide-print-sheet .bonafide-college-affil {
                font-size: 7pt !important;
                line-height: 1.25 !important;
              }
              #bonafide-print-sheet .bonafide-college-place {
                font-size: 7.5pt !important;
                line-height: 1.25 !important;
              }
              #bonafide-print-sheet .bonafide-college-contact {
                font-size: 6.5pt !important;
                line-height: 1.25 !important;
              }
              #bonafide-print-sheet .bonafide-meta-bar {
                font-size: 8.5pt !important;
                padding-top: 3mm !important;
                padding-bottom: 2mm !important;
              }
              #bonafide-print-sheet .bonafide-title-wrap {
                margin: 2mm 0 !important;
              }
              #bonafide-print-sheet .bonafide-title {
                font-size: 11.5pt !important;
                text-underline-offset: 4px !important;
              }
              #bonafide-print-sheet .bonafide-body {
                margin: 3mm 0 !important;
                padding: 0 1mm !important;
                font-size: 9.5pt !important;
                line-height: 1.65 !important;
              }
              #bonafide-print-sheet .bonafide-body p {
                line-height: 1.65 !important;
                margin-top: 0 !important;
              }
              #bonafide-print-sheet .bonafide-body p + p {
                margin-top: 3.5mm !important;
              }
              #bonafide-print-sheet .bonafide-body p:first-child {
                text-indent: 8mm !important;
              }
              #bonafide-print-sheet .bonafide-sign-row {
                padding-top: 8mm !important;
                padding-bottom: 1mm !important;
              }
              #bonafide-print-sheet .bonafide-sign-space {
                height: 12mm !important;
              }
              #bonafide-print-sheet .bonafide-sign-box {
                min-width: 52mm !important;
              }
              #bonafide-print-sheet .bonafide-sign-principal {
                font-size: 8.5pt !important;
              }
              #bonafide-print-sheet .bonafide-sign-college {
                font-size: 7pt !important;
              }
              #bonafide-print-sheet .bonafide-sign-place {
                font-size: 6.5pt !important;
              }
            }
          `}</style>
          <div className="bonafide-print-card relative bg-white rounded-3xl max-w-4xl w-full p-6 sm:p-10 shadow-2xl my-auto animate-scaleUp print:p-0 print:m-0 print:shadow-none print:border-none print:max-w-none">

            {/* Action Bar (Hidden when printing) */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-200 print:hidden">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-black text-purple-700 bg-purple-50 px-3 py-1 rounded-xl text-sm border border-purple-200">
                  {viewingCert.refNo}
                </span>
                <span className="text-xs text-slate-500 font-bold">• Bonafide Certificate</span>
                <span className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-blue-50 text-blue-700 border border-blue-200">
                  A5 PDF Size
                </span>

                {/* Live Father / Mother Selector */}
                <div className="flex items-center gap-1.5 ml-1 sm:ml-2 bg-purple-50/70 border border-purple-200 px-2.5 py-1 rounded-xl">
                  <span className="text-[11px] font-bold text-purple-700">Parent:</span>
                  <select
                    value={viewingCert.parentType || (viewingCert.parentName?.startsWith('Mrs') ? 'Mother' : 'Father')}
                    onChange={async (e) => {
                      const chosen = e.target.value;
                      const fName = (viewingCert.fatherName || '').trim();
                      const mName = (viewingCert.motherName || '').trim();
                      let nextParent = viewingCert.parentName;
                      if (chosen === 'Father') {
                        nextParent = fName ? (fName.startsWith('Mr.') ? fName : `Mr.${fName}`) : (nextParent.startsWith('Mrs.') ? nextParent.replace(/^Mrs\.\s*/, 'Mr.') : (!nextParent.startsWith('Mr.') ? `Mr.${nextParent}` : nextParent));
                      } else if (chosen === 'Mother') {
                        nextParent = mName ? (mName.startsWith('Mrs.') ? mName : `Mrs.${mName}`) : (nextParent.startsWith('Mr.') ? nextParent.replace(/^Mr\.\s*/, 'Mrs.') : (!nextParent.startsWith('Mrs.') ? `Mrs.${nextParent}` : nextParent));
                      }
                      const updated = { ...viewingCert, parentType: chosen, parentName: nextParent };
                      setViewingCert(updated);
                      setCertificates(prev => prev.map(c => c._id === updated._id ? updated : c));
                      try {
                        await fetch(`${API_BASE}/bonafide/${updated._id}`, {
                          method: 'PUT',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ parentType: chosen, parentName: nextParent })
                        });
                        showToast(`Switched to ${chosen}'s name: ${nextParent}`);
                      } catch (err) { }
                    }}
                    className="bg-white border border-purple-300 font-bold text-slate-800 rounded-lg px-2 py-0.5 text-xs cursor-pointer focus:outline-none"
                  >
                    <option value="Father">
                      👨 Father {viewingCert.fatherName ? `(${viewingCert.fatherName})` : ''}
                    </option>
                    <option value="Mother">
                      👩 Mother {viewingCert.motherName ? `(${viewingCert.motherName})` : ''}
                    </option>
                    <option value="Guardian">
                      👤 Guardian / Other
                    </option>
                  </select>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleEditCert(viewingCert)}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs flex items-center gap-1.5 transition cursor-pointer"
                  title="Edit Certificate Details"
                >
                  <Edit className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintBonafide(viewingCert, 'preview')}
                  disabled={generatingPdf}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-700 font-black rounded-xl text-xs flex items-center gap-2 transition cursor-pointer"
                  title="Open the clean A5 PDF preview"
                >
                  <Eye className="w-4 h-4" />
                  {generatingPdf ? 'Generating PDF...' : 'Print Preview'}
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintBonafide(viewingCert, 'print')}
                  disabled={generatingPdf}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-black rounded-xl text-xs flex items-center gap-2 shadow-md shadow-blue-500/20 transition cursor-pointer"
                  title="Print the clean A5 Bonafide certificate"
                >
                  <Printer className="w-4 h-4" />
                  {generatingPdf ? 'Preparing...' : 'Print'}
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintBonafide(viewingCert)}
                  disabled={generatingPdf}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-black rounded-xl text-xs flex items-center gap-2 shadow-md shadow-blue-500/20 transition cursor-pointer"
                  title="Download Official Bonafide Certificate as A5 PDF"
                >
                  <Download className="w-4 h-4" />
                  {generatingPdf ? 'Generating PDF...' : 'Download PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => setViewingCert(null)}
                  className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* ═════════════════════════════════════════════════════════════ */}
            {/* OFFICIAL PRINTABLE CERTIFICATE SHEET (A5 PORTRAIT)            */}
            {/* ═════════════════════════════════════════════════════════════ */}
            <div id="bonafide-print-sheet" className="border-4 border-slate-900 p-6 sm:p-10 font-serif text-slate-900 relative bg-white">

              {/* College Header */}
              <div className="bonafide-header flex items-center justify-between gap-4 pb-3 border-b-2 border-slate-900">
                <div className="bonafide-logo-box w-20 h-20 shrink-0 flex items-center justify-center">
                  <CollegeLogo size="lg" showText={false} />
                </div>

                <div className="text-center flex-1 space-y-0.5">
                  <h1 className="bonafide-college-title text-3xl sm:text-4xl font-black uppercase tracking-tight text-slate-950 font-sans leading-none">
                    VIVEKANANDA
                  </h1>
                  <h2 className="bonafide-college-subtitle text-lg sm:text-xl font-extrabold uppercase tracking-wider text-slate-900 font-sans">
                    COLLEGE OF ARTS AND SCIENCE
                  </h2>
                  <p className="bonafide-college-affil text-[10px] sm:text-[11px] font-semibold text-slate-700 italic">
                    Affiliated to Manonmaniam Sundaranar University, Tirunelveli - 627 012
                  </p>
                  <p className="bonafide-college-place text-[11px] sm:text-xs font-black uppercase text-slate-900">
                    VELLALANKULAM, TENKASI (Dt) - 627 857
                  </p>
                  <p className="bonafide-college-contact text-[10px] text-slate-800 font-sans pt-0.5">
                    Email: <span className="font-bold">vivekanandacas@gmail.com</span> &nbsp;•&nbsp; Ph: 04636 245198 &nbsp;•&nbsp; Mobile: 70944 62393 / 70944 62394
                  </p>
                </div>
              </div>

              {/* Reference & Date Bar */}
              <div className="bonafide-meta-bar flex items-center justify-between font-sans text-xs sm:text-sm font-bold pt-4 pb-6">
                <div>
                  Ref No: <span className="font-extrabold">{viewingCert.refNo}</span>
                </div>
                <div>
                  Date: <span className="font-extrabold">{viewingCert.date}</span>
                </div>
              </div>

              {/* Certificate Title */}
              <div className="bonafide-title-wrap text-center my-4">
                <h3 className="bonafide-title text-base sm:text-xl font-black uppercase tracking-widest underline decoration-2 underline-offset-8">
                  BONAFIDE CERTIFICATE
                </h3>
              </div>

              {/* Certificate Official Paragraph Matching Image */}
              <div className="bonafide-body my-8 text-sm sm:text-base leading-relaxed text-justify space-y-5 px-2">
                <p className="indent-8 leading-8">
                  This is to certify that <span className="font-bold">{viewingCert.prefix} {viewingCert.studentName}</span>, <span className="font-bold">{viewingCert.parentRelation} {viewingCert.parentName}</span>, residing at <span className="font-bold">{viewingCert.address}</span>, is a bonafide student of <span className="font-bold">{viewingCert.year} {viewingCert.course}</span> at <span className="font-bold">Vivekananda College of Arts and Science, Vellalankulam</span> for the academic year <span className="font-bold">{viewingCert.academicYear}</span>. {viewingCert.conduct || (viewingCert.gender === 'Female' ? 'Her conduct and character are good.' : 'His conduct and character are good.')}
                </p>

                <p className="leading-8">
                  This certificate is issued at {viewingCert.gender === 'Female' ? 'her' : 'his'} request for <span className="font-bold">{viewingCert.purpose}</span>.
                </p>
              </div>

              {/* Signatures & Seal Block Matching Image */}
              <div className="bonafide-sign-row flex items-end justify-between pt-16 pb-4 font-sans">
                {/* Empty left block for manual seal if needed */}
                <div></div>

                {/* Principal Signature Block (Without pre-printed name/stamp) */}
                <div className="text-center flex flex-col items-center">
                  <div className="bonafide-sign-space h-14"></div>
                  <div className="bonafide-sign-box border-t-2 border-slate-900 pt-1 text-center font-sans min-w-[220px]">
                    <p className="bonafide-sign-principal text-xs sm:text-sm font-black uppercase tracking-wider text-slate-950">
                      PRINCIPAL
                    </p>
                    <p className="bonafide-sign-college text-[10px] font-black uppercase text-blue-900 leading-tight">
                      VIVEKANANDA COLLEGE OF ARTS & SCIENCE
                    </p>
                    <p className="bonafide-sign-place text-[9px] font-bold text-slate-700 uppercase">
                      VELLALANKULAM. TENKASI (DT) - 627857
                    </p>
                  </div>
                </div>
              </div>

            </div>

          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────── */}
      {/* MODAL 3: EDIT BONAFIDE CERTIFICATE (FATHER/MOTHER & DETAILS)   */}
      {/* ─────────────────────────────────────────────────────────────── */}
      {showEditModal && editingCert && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl space-y-5 animate-scaleUp border border-slate-100 max-h-[92vh] overflow-y-auto">

            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Edit className="w-5 h-5 text-purple-600" />
                  <span>Edit Bonafide Certificate</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Update certificate details, switch between Father or Mother name, or modify student details
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setShowEditModal(false); setEditingCert(null); }}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateCertificate} className="space-y-4 text-xs">

              {/* Row 1: Ref No & Date */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Ref No.</label>
                  <input
                    type="text"
                    value={editingCert.refNo}
                    disabled
                    className="w-full p-2.5 bg-slate-100 border border-slate-200 rounded-xl font-mono font-bold text-slate-500 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Date</label>
                  <input
                    type="text"
                    required
                    value={editingCert.date}
                    onChange={(e) => setEditingCert({ ...editingCert, date: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:bg-white focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              {/* Row 2: Student Name & Gender */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-slate-700 font-bold mb-1">Student Full Name *</label>
                  <input
                    type="text"
                    required
                    value={editingCert.studentName}
                    onChange={(e) => setEditingCert({ ...editingCert, studentName: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:bg-white focus:outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Gender</label>
                  <select
                    value={editingCert.gender}
                    onChange={(e) => {
                      const isF = e.target.value === 'Female';
                      setEditingCert({
                        ...editingCert,
                        gender: e.target.value,
                        prefix: isF ? 'Ms.' : 'Mr.',
                        parentRelation: isF ? 'D/o' : 'S/o',
                        conduct: isF ? 'Her conduct and character are good.' : 'His conduct and character are good.'
                      });
                    }}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none cursor-pointer"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                  </select>
                </div>
              </div>

              {/* Row 3: Parent Relation, Father/Mother Dropdown & Parent Name */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Relation</label>
                  <select
                    value={editingCert.parentRelation}
                    onChange={(e) => setEditingCert({ ...editingCert, parentRelation: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none cursor-pointer"
                  >
                    <option value="D/o">D/o (Daughter of)</option>
                    <option value="S/o">S/o (Son of)</option>
                    <option value="W/o">W/o (Ward of)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1 flex items-center justify-between">
                    <span>Choose Parent</span>
                    <span className="text-[10px] text-purple-600 font-bold uppercase">Select</span>
                  </label>
                  <select
                    value={editingCert.parentType || 'Father'}
                    onChange={(e) => handleParentTypeChange(e.target.value, true)}
                    className="w-full p-2.5 bg-purple-50/70 border border-purple-300 text-purple-900 rounded-xl font-bold focus:bg-white focus:outline-none focus:border-purple-500 cursor-pointer shadow-2xs"
                  >
                    <option value="Father">
                      👨 Father {editingCert.fatherName ? `(${editingCert.fatherName})` : ''}
                    </option>
                    <option value="Mother">
                      👩 Mother {editingCert.motherName ? `(${editingCert.motherName})` : ''}
                    </option>
                    <option value="Guardian">
                      👤 Guardian / Other
                    </option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-700 font-bold mb-1">
                    {editingCert.parentType === 'Mother' ? "Mother's Name *" : editingCert.parentType === 'Father' ? "Father's Name *" : "Parent / Guardian Name *"}
                  </label>
                  {(editingCert.fatherName || editingCert.motherName) ? (
                    <select
                      required
                      value={editingCert.parentName}
                      onChange={(e) => setEditingCert({ ...editingCert, parentName: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:bg-white focus:outline-none focus:border-purple-500 cursor-pointer"
                    >
                      <option value="">-- Select Parent Name --</option>
                      {editingCert.fatherName && (
                        <option value={editingCert.fatherName.startsWith('Mr.') ? editingCert.fatherName : `Mr.${editingCert.fatherName}`}>
                          👨 Father: {editingCert.fatherName.startsWith('Mr.') ? editingCert.fatherName : `Mr.${editingCert.fatherName}`}
                        </option>
                      )}
                      {editingCert.motherName && (
                        <option value={editingCert.motherName.startsWith('Mrs.') ? editingCert.motherName : `Mrs.${editingCert.motherName}`}>
                          👩 Mother: {editingCert.motherName.startsWith('Mrs.') ? editingCert.motherName : `Mrs.${editingCert.motherName}`}
                        </option>
                      )}
                    </select>
                  ) : (
                    <input
                      type="text"
                      required
                      placeholder="e.g. Mr.Arulappan or Mrs.Velkani A"
                      value={editingCert.parentName}
                      onChange={(e) => setEditingCert({ ...editingCert, parentName: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:bg-white focus:outline-none focus:border-purple-500"
                    />
                  )}
                </div>
              </div>

              {/* Row 4: Residential Address */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">Permanent Residential Address *</label>
                <textarea
                  rows={2}
                  required
                  value={editingCert.address}
                  onChange={(e) => setEditingCert({ ...editingCert, address: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold leading-relaxed focus:bg-white focus:outline-none focus:border-purple-500"
                />
              </div>

              {/* Row 5: Year, Course, Academic Year */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Year of Study *</label>
                  <select
                    value={editingCert.year}
                    onChange={(e) => setEditingCert({ ...editingCert, year: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none cursor-pointer"
                  >
                    <option value="I Year">I Year</option>
                    <option value="II Year">II Year</option>
                    <option value="III Year">III Year</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Course / Programme *</label>
                  <input
                    type="text"
                    required
                    value={editingCert.course}
                    onChange={(e) => setEditingCert({ ...editingCert, course: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:bg-white focus:outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Academic Year *</label>
                  <input
                    type="text"
                    required
                    value={editingCert.academicYear}
                    onChange={(e) => setEditingCert({ ...editingCert, academicYear: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:bg-white focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              {/* Row 6: Certificate Purpose */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">Certificate Purpose *</label>
                <input
                  type="text"
                  required
                  value={editingCert.purpose}
                  onChange={(e) => setEditingCert({ ...editingCert, purpose: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:bg-white focus:outline-none focus:border-purple-500"
                />

                <div className="flex flex-wrap gap-1.5 mt-2">
                  {popularPurposes.map(p => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setEditingCert({ ...editingCert, purpose: p })}
                      className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 hover:bg-purple-100 hover:text-purple-800 text-slate-600 transition cursor-pointer"
                    >
                      + {p}
                    </button>
                  ))}
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => { setShowEditModal(false); setEditingCert(null); }}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl font-black shadow-md shadow-purple-500/20 flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {submitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {pdfPreviewUrl && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Bonafide PDF preview"
        >
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-3 p-3 border-b border-slate-200">
              <h2 className="font-bold text-slate-800">Bonafide Certificate - A5 PDF Preview</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={printBonafidePreview}
                  className="px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg text-xs flex items-center gap-1.5"
                >
                  <Printer className="w-4 h-4" />
                  Print
                </button>
                <a
                  href={pdfPreviewUrl}
                  download={`Bonafide_${String(viewingCert?.refNo || 'certificate').replace(/[^a-z0-9_-]/gi, '_')}.pdf`}
                  className="px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg text-xs"
                >
                  Download PDF
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setPrintAfterPreviewLoads(false);
                    setPdfPreviewUrl(null);
                  }}
                  className="p-2 text-slate-500 hover:text-slate-700 rounded-lg hover:bg-slate-100"
                  aria-label="Close PDF preview"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <iframe
              ref={pdfPreviewFrameRef}
              src={pdfPreviewUrl}
              title="Bonafide Certificate PDF"
              className="w-full flex-1"
              onLoad={handleBonafidePreviewLoad}
            />
          </div>
        </div>
      )}

    </div>
  );
}
