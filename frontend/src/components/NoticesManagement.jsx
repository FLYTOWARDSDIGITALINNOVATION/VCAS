import React, { useState, useEffect, useMemo } from 'react';
import { API_BASE, BACKEND_URL } from '../apiConfig';
import {
  Bell,
  Plus,
  Search,
  Filter,
  Pin,
  Calendar,
  Users,
  FileText,
  Download,
  Eye,
  Pencil,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  X,
  Share2,
  Sparkles,
  Tag,
  Clock,
  Send,
  Building,
  GraduationCap,
  Paperclip,
  Check,
  Upload
} from 'lucide-react';
import ModalPortal from './ModalPortal';
import { isNoticeVisible } from '../utils/noticeAudience';

const INITIAL_NOTICES = [
  {
    id: 1,
    refNo: 'CIR/2025/EXAM-089',
    title: 'End-Semester University Practical Examination Schedule – May 2025',
    category: 'Examinations',
    priority: 'Urgent',
    targetAudience: 'All Students',
    targetDept: 'All Departments',
    publishDate: '2025-04-28',
    expiryDate: '2025-05-30',
    isPinned: true,
    author: 'Dr. K. Senthil Kumar',
    designation: 'Controller of Examinations',
    viewsCount: 1420,
    content: 'All undergraduate and postgraduate students are hereby informed that the End-Semester University Practical Examinations for the Academic Year 2024-2025 will commence from May 12, 2025. Detailed lab-wise timetable and batch allocation have been published on the department notice boards and student portals. Students must bring their validated lab observation record books and identity cards without fail.',
    attachments: [
      { name: 'Practical_Exam_Schedule_May2025.pdf', size: '2.4 MB' },
      { name: 'Lab_Batch_Allocation_List.pdf', size: '1.1 MB' }
    ]
  },
  {
    id: 2,
    refNo: 'CIR/2025/ACAD-114',
    title: 'Submission of Final Year UG & PG Project Dissertations & Viva Voce',
    category: 'Academic',
    priority: 'High',
    targetAudience: 'Students',
    targetDept: 'All Final Year (Computer Science, Commerce, AI, Management, CFS)',
    publishDate: '2025-04-25',
    expiryDate: '2025-05-15',
    isPinned: true,
    author: 'Academic Council Office',
    designation: 'Dean – Academics & Research',
    viewsCount: 890,
    content: 'All 6th Semester Undergraduate (B.Com, B.Sc, B.A, BBA, BCA) and 4th Semester Postgraduate students must submit two bound copies of their Project Dissertation along with the guide approval certificate to their respective department coordinators on or before May 10, 2025. Final viva-voce examinations with external university examiners will be scheduled shortly thereafter.',
    attachments: [
      { name: 'Project_Report_Formatting_Guidelines_2025.pdf', size: '850 KB' },
      { name: 'Plagiarism_Declaration_Form.docx', size: '120 KB' }
    ]
  },
  {
    id: 3,
    refNo: 'CIR/2025/ADMIN-056',
    title: 'Institutional Holiday on Account of Buddha Purnima',
    category: 'Holidays',
    priority: 'Normal',
    targetAudience: 'All',
    targetDept: 'All Departments',
    publishDate: '2025-04-26',
    expiryDate: '2025-05-05',
    isPinned: false,
    author: 'Prof. V. Ramanathan',
    designation: 'Registrar & Head of Administration',
    viewsCount: 2150,
    content: 'The institution will remain closed on Monday, May 05, 2025 on account of Buddha Purnima. All regular classes, laboratory sessions, and administrative offices will not function. Hostels, campus security, and essential emergency services will operate as customary.',
    attachments: []
  },
  {
    id: 4,
    refNo: 'CIR/2025/PLACE-034',
    title: 'Campus Placement Drive: Tata Consultancy Services (TCS Digital / Ninja)',
    category: 'Placements',
    priority: 'High',
    targetAudience: 'Students',
    targetDept: 'CS, Commerce, AI, Management',
    publishDate: '2025-04-22',
    expiryDate: '2025-05-08',
    isPinned: true,
    author: 'Mr. Rajesh Verma',
    designation: 'Head – Training & Placement Cell',
    viewsCount: 1780,
    content: 'TCS will be conducting an On-Campus recruitment drive for 2025 passing out batch students. Eligible registered candidates with CGPA >= 7.0 and no active backlogs must report to the APJ Abdul Kalam Auditorium at 08:30 AM on May 06, 2025 in formal attire with 2 updated resumes and valid ID proofs. Pre-placement talk begins at 09:00 AM followed by the technical aptitude test.',
    attachments: [
      { name: 'TCS_Campus_Drive_Job_Description.pdf', size: '1.8 MB' },
      { name: 'Shortlisted_Eligible_Candidates_RollNos.xlsx', size: '420 KB' }
    ]
  },
  {
    id: 5,
    refNo: 'CIR/2025/FAC-077',
    title: 'Faculty Development Programme (FDP) on Generative AI & Deep Learning',
    category: 'Events',
    priority: 'Normal',
    targetAudience: 'Faculty',
    targetDept: 'Computer Science & Artificial Intelligence',
    publishDate: '2025-04-20',
    expiryDate: '2025-05-20',
    isPinned: false,
    author: 'Department Head',
    designation: 'HOD – Computer Science',
    viewsCount: 410,
    content: 'A 5-day UGC sponsored national level Faculty Development Programme on "Generative AI Foundations, Prompt Engineering and Modern Computational Thinking" will be organized from May 20 to May 24, 2025 in Computing Lab 4. Faculty members across all disciplines are encouraged to participate. Certificates of completion will be awarded to all registered attendees.',
    attachments: [
      { name: 'FDP_GenAI_Brochure_Schedule.pdf', size: '3.2 MB' }
    ]
  },
  {
    id: 6,
    refNo: 'CIR/2025/FEE-029',
    title: 'Reminder: Clearance of Outstanding Tuition & Examination Fees',
    category: 'Administrative',
    priority: 'Urgent',
    targetAudience: 'Students',
    targetDept: 'All Departments',
    publishDate: '2025-04-18',
    expiryDate: '2025-05-10',
    isPinned: false,
    author: 'Mr. K. Narayanan',
    designation: 'Chief Accounts Officer',
    viewsCount: 1620,
    content: 'Students who have not cleared their pending semester tuition fees, transport fees, or hostel dues are strictly instructed to pay the remaining dues before May 10, 2025 through the student online portal or at the finance counter. Hall tickets for the upcoming university exams will be issued only upon full clearance of dues.',
    attachments: []
  }
];

const CATEGORIES = ['All', 'Examinations', 'Academic', 'Placements', 'Holidays', 'Administrative', 'Events', 'Others'];
const STANDARD_NOTICE_TAGS = ['Academic', 'Exam', 'Development', 'Event', 'Research'];
const PRIORITIES = ['All', 'Urgent', 'High', 'Normal', 'Low'];
const AUDIENCES = ['All', 'All Students', 'Students', 'Staff', 'HODs', 'Administration', 'Accountant'];

export default function NoticesManagement({ user }) {
  const activeUser = user || (() => {
    try {
      return JSON.parse(sessionStorage.getItem('vcas_user') || '{}');
    } catch {
      return null;
    }
  })();

  const isAdminUser = activeUser?.role === 'Admin' ||
    activeUser?.role === 'Super Admin' ||
    activeUser?.role === 'SuperAdmin' ||
    activeUser?.isSuperAdmin === true ||
    activeUser?.designation === 'Principal';

  const [notices, setNotices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedPriority, setSelectedPriority] = useState('All');
  const [selectedAudience, setSelectedAudience] = useState('All');
  const [selectedDepartment, setSelectedDepartment] = useState('All');
  const [departmentsList, setDepartmentsList] = useState([]);
  const [staffMembers, setStaffMembers] = useState([]);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(null);
  const [showEditModal, setShowEditModal] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(null);
  const [toastMessage, setToastMessage] = useState('');

  // Fetch notices from MongoDB
  const fetchNotices = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE}/notices`);
      const data = await res.json();
      if (res.ok && data.success) {
        const formatted = (data.notices || []).map(n => ({
          id: n._id || n.id,
          _id: n._id || n.id,
          refNo: n.refNo || `CIR/${new Date(n.createdAt || Date.now()).getFullYear()}/${(n._id || '0000').substring(0, 4).toUpperCase()}`,
          title: n.title,
          category: n.tag || n.category || 'Academic',
          priority: n.urgent ? 'Urgent' : (n.priority || 'Normal'),
          targetAudience: n.targetAudience || 'All Students',
          assignedTo: n.assignedTo || null,
          assignedToStaffId: n.assignedToStaffId || n.assignedTo?.staffId || '',
          assignedToStaffName: n.assignedToStaffName || n.assignedTo?.name || '',
          targetDept: n.department || 'All Departments',
          publishDate: n.date || (n.createdAt ? new Date(n.createdAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]),
          expiryDate: n.expiryDate || '',
          isPinned: Boolean(n.pinned || n.isPinned),
          author: n.postedBy || n.author || 'Admin Office',
          designation: n.designation || 'Dean / Registrar',
          viewsCount: n.viewsCount || 0,
          content: n.body || n.content || '',
          attachments: n.attachments || []
        }));
        setNotices(formatted);
      }
    } catch (err) {
      console.error('Failed to load notices:', err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch staff list for notice assignment
  const fetchStaffMembers = async () => {
    try {
      const res = await fetch(`${API_BASE}/staff`);
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.data)) {
        setStaffMembers(data.data);
      }
    } catch (err) {
      console.warn('Could not fetch staff for notice assignment:', err);
    }
  };

  // Fetch departments strictly from Super Admin departments collection
  const fetchDepartments = async () => {
    try {
      const res = await fetch(`${API_BASE}/departments`);
      const data = await res.json();
      const list = Array.isArray(data?.data) ? data.data : (Array.isArray(data?.departments) ? data.departments : (Array.isArray(data) ? data : []));
      const uniqueMap = new Map();
      list.forEach(d => {
        const name = (typeof d === 'string' ? d : d?.name || '').trim();
        if (!name) return;
        const lower = name.toLowerCase();
        if (lower === 'all' || lower === 'all departments') return;
        if (!uniqueMap.has(lower)) uniqueMap.set(lower, name);
      });
      setDepartmentsList(Array.from(uniqueMap.values()).sort());
    } catch (err) {
      console.warn('Could not fetch departments for notices:', err);
    }
  };

  useEffect(() => {
    fetchNotices();
    fetchStaffMembers();
    fetchDepartments();
    const handleDeptSync = () => fetchDepartments();
    window.addEventListener('vcas_departments_updated', handleDeptSync);
    window.addEventListener('focus', handleDeptSync);
    return () => {
      window.removeEventListener('vcas_departments_updated', handleDeptSync);
      window.removeEventListener('focus', handleDeptSync);
    };
  }, []);

  // Lock background scroll when any modal is open
  React.useEffect(() => {
    const isAnyModalOpen = Boolean(showCreateModal || showViewModal || showEditModal || showDeleteModal);
    const scrollContainer = document.getElementById('main-content-scroll-container');
    if (isAnyModalOpen) {
      document.body.style.overflow = 'hidden';
      if (scrollContainer) scrollContainer.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
      if (scrollContainer) scrollContainer.style.overflow = 'auto';
    }
    return () => {
      document.body.style.overflow = 'unset';
      if (scrollContainer) scrollContainer.style.overflow = 'auto';
    };
  }, [showCreateModal, showViewModal, showEditModal, showDeleteModal]);

  // Form State for Add / Edit
  const [formData, setFormData] = useState({
    title: '',
    reason: '',
    targetAudience: 'All',
    targetDept: 'All',
    assignedToStaffId: '',
    assignedToStaffName: '',
    assignedTo: null,
    content: '',
    category: 'Academic',
    customCategory: '',
    urgent: false,
    attachments: []
  });

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  // Strictly use departments added in Super Admin Departments section
  const availableDepartments = useMemo(() => {
    return departmentsList;
  }, [departmentsList]);

  // Base visible notices restricted by targetAudience and department for the logged-in role
  const visibleNotices = useMemo(() => {
    return notices.filter(n => isNoticeVisible(n, activeUser));
  }, [notices, activeUser]);

  // Filtered Notices
  const filteredNotices = useMemo(() => {
    const standardFilterCats = new Set(['Examinations', 'Academic', 'Placements', 'Holidays', 'Administrative', 'Events', 'Exam', 'Development', 'Event', 'Research']);
    return visibleNotices.filter(item => {
      const q = (searchTerm || '').toLowerCase().trim();
      const matchSearch = !q || (
        String(item.title || '').toLowerCase().includes(q) ||
        String(item.refNo || '').toLowerCase().includes(q) ||
        String(item.author || item.postedBy || '').toLowerCase().includes(q) ||
        String(item.assignedToStaffName || item.assignedTo?.name || '').toLowerCase().includes(q) ||
        String(item.content || item.body || '').toLowerCase().includes(q) ||
        String(item.category || item.tag || '').toLowerCase().includes(q) ||
        String(item.targetDept || item.department || '').toLowerCase().includes(q)
      );

      const itemCat = item.category || item.tag || '';
      const matchCategory = selectedCategory === 'All' ||
        (selectedCategory === 'Others'
          ? !standardFilterCats.has(itemCat) || itemCat === 'Others'
          : item.category === selectedCategory || item.tag === selectedCategory);
      const matchPriority = selectedPriority === 'All' || item.priority === selectedPriority;
      const matchAudience = selectedAudience === 'All' ||
        item.targetAudience === selectedAudience ||
        String(item.targetAudience || '').toLowerCase() === selectedAudience.toLowerCase();
      const itemDept = (item.targetDept || item.department || 'All').trim();
      const matchDepartment = selectedDepartment === 'All' ||
        itemDept.toLowerCase() === selectedDepartment.toLowerCase();

      return matchSearch && matchCategory && matchPriority && matchAudience && matchDepartment;
    });
  }, [visibleNotices, searchTerm, selectedCategory, selectedPriority, selectedAudience, selectedDepartment]);

  // Pinned Notices
  const pinnedNotices = useMemo(() => {
    return visibleNotices.filter(n => n.isPinned);
  }, [visibleNotices]);

  // Handlers
  const handleTogglePin = (id, e) => {
    if (e) e.stopPropagation();
    setNotices(prev => prev.map(n => n.id === id ? { ...n, isPinned: !n.isPinned } : n));
    showToast('Notice pin status updated');
  };

  const handleOpenCreate = () => {
    setFormData({
      title: '',
      reason: '',
      targetAudience: 'All',
      targetDept: 'All',
      assignedToStaffId: '',
      assignedToStaffName: '',
      assignedTo: null,
      content: '',
      category: 'Academic',
      customCategory: '',
      urgent: false,
      attachments: []
    });
    setShowCreateModal(true);
  };

  const handleFileUpload = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        const sizeFormatted = file.size > 1024 * 1024
          ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
          : `${Math.round(file.size / 1024)} KB`;

        const newAttachment = {
          name: file.name,
          size: sizeFormatted,
          type: file.type || 'application/octet-stream',
          dataUrl: uploadEvent.target.result
        };

        setFormData(prev => ({
          ...prev,
          attachments: [...(prev.attachments || []), newAttachment]
        }));
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleRemoveAttachment = (indexToRemove) => {
    setFormData(prev => ({
      ...prev,
      attachments: (prev.attachments || []).filter((_, idx) => idx !== indexToRemove)
    }));
  };

  const getAttachmentHref = (att, notice) => {
    if (!att) return '';
    if (typeof att.dataUrl === 'string' && att.dataUrl.startsWith('data:')) return att.dataUrl;
    if (typeof att.url === 'string' && att.url && !att.url.startsWith('data:')) return att.url;
    const noticeId = notice?._id || notice?.id;
    if (noticeId && att._id) return `${API_BASE}/notices/${noticeId}/attachments/${att._id}`;
    return '';
  };

  const handleDownloadAttachment = (att, notice) => {
    const href = getAttachmentHref(att, notice);
    if (!href) {
      showToast(`Attachment "${att?.name || 'file'}" is not available.`);
      return;
    }
    const link = document.createElement('a');
    link.href = href;
    link.download = att.name || 'Notice_Attachment';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSaveCreate = async (e) => {
    e.preventDefault();
    const resolvedCategory = formData.category === 'Others'
      ? (formData.customCategory || '').trim()
      : (formData.category || 'Academic');

    if (formData.category === 'Others' && !resolvedCategory) {
      alert('Please enter a custom category.');
      return;
    }

    if (!(formData.title || '').trim() || !(formData.content || formData.body || '').trim()) {
      alert('Please fill out the circular title and detailed content.');
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/notices`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: (formData.title || '').trim(),
          reason: (formData.reason || '').trim(),
          body: (formData.content || formData.body || '').trim(),
          tag: resolvedCategory,
          urgent: Boolean(formData.urgent),
          targetAudience: formData.targetAudience || 'All',
          assignedToStaffId: formData.assignedToStaffId || '',
          assignedToStaffName: formData.assignedToStaffName || '',
          assignedTo: formData.assignedTo || null,
          postedBy: activeUser?.name ? `${activeUser.name} (${activeUser.role || 'Staff'})` : 'Admin Office',
          postedByStaffId: activeUser?.staffId || '',
          department: formData.targetDept || 'All',
          attachments: formData.attachments || []
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setShowCreateModal(false);
        showToast('Notice published successfully!');
        fetchNotices();
      } else {
        alert(data.message || 'Failed to save notice.');
      }
    } catch (err) {
      alert('Unable to connect to server.');
    }
  };

  const handleOpenEdit = (notice, e) => {
    if (e) e.stopPropagation();
    const existingCat = (notice.category || notice.tag || 'Academic').trim();
    const isStandard = STANDARD_NOTICE_TAGS.includes(existingCat);
    setShowEditModal(notice);
    setFormData({
      title: notice.title || '',
      reason: notice.reason || '',
      content: notice.content || notice.body || '',
      category: isStandard ? existingCat : 'Others',
      customCategory: isStandard ? '' : existingCat,
      urgent: Boolean(notice.urgent || notice.priority === 'Urgent'),
      targetAudience: notice.targetAudience || 'All Students',
      targetDept: (!notice.targetDept || notice.targetDept === 'All Departments' || notice.targetDept === 'All') ? 'All' : notice.targetDept,
      assignedToStaffId: notice.assignedToStaffId || notice.assignedTo?.staffId || '',
      assignedToStaffName: notice.assignedToStaffName || notice.assignedTo?.name || '',
      assignedTo: notice.assignedTo || null,
      attachments: notice.attachments || []
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    const cleanTitle = (formData.title || '').trim();
    const cleanReason = (formData.reason || '').trim();
    const cleanBody = (formData.content || formData.body || '').trim();
    const resolvedCategory = formData.category === 'Others'
      ? (formData.customCategory || '').trim()
      : (formData.category || 'Academic');

    if (formData.category === 'Others' && !resolvedCategory) {
      alert('Please enter a custom category.');
      return;
    }

    try {
      const noticeId = showEditModal._id || showEditModal.id;
      if (noticeId && String(noticeId).length === 24) {
        await fetch(`${API_BASE}/notices/${noticeId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: cleanTitle,
            reason: cleanReason,
            body: cleanBody,
            tag: resolvedCategory,
            urgent: Boolean(formData.urgent),
            targetAudience: formData.targetAudience || 'All Students',
            department: formData.targetDept || 'All',
            assignedToStaffId: formData.assignedToStaffId || '',
            assignedToStaffName: formData.assignedToStaffName || '',
            assignedTo: formData.assignedTo || null,
            attachments: formData.attachments || []
          })
        });
      }
    } catch (_) { }
    setNotices(prev => prev.map(n => (n.id === showEditModal.id || n._id === showEditModal._id) ? {
      ...n,
      title: cleanTitle,
      reason: cleanReason,
      body: cleanBody,
      content: cleanBody,
      tag: resolvedCategory,
      category: resolvedCategory,
      urgent: Boolean(formData.urgent),
      priority: formData.urgent ? 'Urgent' : 'Normal',
      targetAudience: formData.targetAudience || 'All Students',
      targetDept: (!formData.targetDept || formData.targetDept === 'All') ? 'All Departments' : formData.targetDept,
      department: formData.targetDept || 'All',
      assignedToStaffId: formData.assignedToStaffId || '',
      assignedToStaffName: formData.assignedToStaffName || '',
      assignedTo: formData.assignedTo || null,
      attachments: formData.attachments || []
    } : n));
    setShowEditModal(null);
    showToast('Notice updated successfully!');
  };

  const handleDeleteNotice = async (id) => {
    try {
      await fetch(`${API_BASE}/notices/${id}`, { method: 'DELETE' });
      setNotices(prev => prev.filter(n => n.id !== id && n._id !== id));
      setShowDeleteModal(null);
      if (showViewModal?.id === id || showViewModal?._id === id) setShowViewModal(null);
      showToast('Notice deleted successfully.');
    } catch (err) {
      alert('Unable to delete notice from server.');
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto w-full">

      {/* TOAST ALERT */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-3 border border-slate-700 animate-fadeIn">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* HEADER BAR */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center font-bold">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Notices & Circulars</h1>
              <p className="text-xs text-slate-500 font-medium">
                Broadcast official circulars, exam notifications, and campus announcements
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={handleOpenCreate}
            className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-md shadow-blue-500/20 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Notice</span>
          </button>
        </div>
      </div>

      {/* STAT CARDS (Admins only) */}
      {isAdminUser && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Notices</p>
              <p className="text-2xl font-black text-slate-900 mt-1">{visibleNotices.length}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Pinned Bulletins</p>
              <p className="text-2xl font-black text-amber-600 mt-1">{pinnedNotices.length}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Pin className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Urgent Alerts</p>
              <p className="text-2xl font-black text-rose-600 mt-1">
                {visibleNotices.filter(n => n.priority === 'Urgent').length}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      {/* TOP PINNED NOTICES BANNER */}
      {pinnedNotices.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-200/80 rounded-3xl p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 text-amber-800 font-bold text-xs uppercase tracking-wider">
            <Pin className="w-4 h-4 fill-amber-600 text-amber-600" />
            <span>Priority Pinned Announcements</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pinnedNotices.map((pin) => (
              <div
                key={pin.id}
                onClick={() => setShowViewModal(pin)}
                className="bg-white p-4 rounded-2xl border border-amber-200/70 shadow-2xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-3 group"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 bg-amber-100 text-amber-800 rounded-md">
                      {pin.category}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">{pin.refNo}</span>
                  </div>
                  <h4 className="text-xs font-bold text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-2">
                    {pin.title}
                  </h4>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                  <span className="flex items-center gap-1 font-medium">
                    <Clock className="w-3 h-3 text-slate-400" /> {pin.publishDate}
                  </span>
                  <span className="font-bold text-blue-600 flex items-center gap-1">
                    Read Notice →
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SEARCH AND FILTER BAR */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search circulars, ref numbers, content..."
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none transition-all"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
            {/* Priority Filter */}
            <select
              value={selectedPriority}
              onChange={(e) => setSelectedPriority(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 px-3 py-2 rounded-xl focus:outline-none focus:border-blue-500"
            >
              {PRIORITIES.map(p => (
                <option key={p} value={p}>Priority: {p}</option>
              ))}
            </select>

            {/* Audience Filter */}
            <select
              value={selectedAudience}
              onChange={(e) => setSelectedAudience(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 px-3 py-2 rounded-xl focus:outline-none focus:border-blue-500"
            >
              {AUDIENCES.map(a => (
                <option key={a} value={a}>Audience: {a}</option>
              ))}
            </select>

            {/* Department Filter */}
            <select
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 px-3 py-2 rounded-xl focus:outline-none focus:border-blue-500"
            >
              <option value="All">Dept: All Departments</option>
              {availableDepartments.map(dept => (
                <option key={dept} value={dept}>Dept: {dept}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${selectedCategory === cat
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* NOTICES LIST */}
      <div className="space-y-3">
        {filteredNotices.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-slate-200/80 shadow-xs space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
              <Bell className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-800">No circulars or notices found</h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Try adjusting your search terms, category, or priority filters to find what you're looking for.
            </p>
          </div>
        ) : (
          filteredNotices.map((notice) => {
            const isUrgent = notice.priority === 'Urgent';
            const isHigh = notice.priority === 'High';

            return (
              <div
                key={notice.id}
                onClick={() => setShowViewModal(notice)}
                className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-xs hover:shadow-md transition-all cursor-pointer space-y-4 group"
              >
                {/* Notice Top Meta */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Priority Badge */}
                    <span className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full flex items-center gap-1 ${isUrgent
                      ? 'bg-rose-100 text-rose-700 border border-rose-200'
                      : isHigh
                        ? 'bg-amber-100 text-amber-700 border border-amber-200'
                        : 'bg-blue-100 text-blue-700 border border-blue-200'
                      }`}>
                      {isUrgent && <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-pulse"></span>}
                      {notice.priority}
                    </span>

                    {/* Category */}
                    <span className="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {notice.category}
                    </span>

                    {/* Target Audience & Department */}
                    <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 bg-slate-50 px-2 py-0.5 rounded-lg border border-slate-200/60">
                      <Users className="w-3 h-3 text-slate-400" />
                      {notice.targetAudience} • {(notice.targetDept === 'All' || !notice.targetDept) ? 'All Departments' : notice.targetDept}
                    </span>

                    {/* Assigned Staff Badge if assigned */}
                    {(notice.assignedToStaffName || notice.assignedTo?.name) && (
                      <span className="text-[11px] font-bold text-indigo-700 flex items-center gap-1 bg-indigo-50 px-2.5 py-0.5 rounded-lg border border-indigo-200">
                        <span>🎯 Assigned:</span>
                        <span>{notice.assignedToStaffName || notice.assignedTo?.name}</span>
                        {notice.assignedToStaffId && <span className="text-indigo-400 font-mono text-[10px]">({notice.assignedToStaffId})</span>}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <span className="text-xs font-mono font-bold text-slate-400">{notice.refNo}</span>

                    {/* View Notice button */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowViewModal(notice);
                      }}
                      title="View notice details"
                      className="px-2.5 py-1 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-all flex items-center gap-1 border border-blue-200/80 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-blue-600" />
                      <span>View</span>
                    </button>

                    {/* Pin button */}
                    <button
                      onClick={(e) => handleTogglePin(notice.id, e)}
                      title={notice.isPinned ? "Unpin notice" : "Pin notice"}
                      className={`p-1.5 rounded-lg transition-all ${notice.isPinned
                        ? 'bg-amber-100 text-amber-600 hover:bg-amber-200'
                        : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600'
                        }`}
                    >
                      <Pin className={`w-4 h-4 ${notice.isPinned ? 'fill-amber-600' : ''}`} />
                    </button>

                    {/* Edit button */}
                    <button
                      onClick={(e) => handleOpenEdit(notice, e)}
                      title="Edit notice"
                      className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>

                    {/* Delete button */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowDeleteModal(notice);
                      }}
                      title="Delete notice"
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Title & Excerpt */}
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900 group-hover:text-blue-600 transition-colors">
                    {notice.title}
                  </h3>
                  <p className="text-xs text-slate-600 mt-2 line-clamp-2 leading-relaxed">
                    {notice.content}
                  </p>
                </div>

                {/* Attachments & Author Footer */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
                  <div className="flex items-center gap-2 flex-wrap">
                    {notice.attachments?.map((att, idx) => (
                      <span key={idx} className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-xl border border-blue-100">
                        <Paperclip className="w-3 h-3 text-blue-500" />
                        <span>{att.name}</span>
                        <span className="text-slate-400 font-normal">({att.size})</span>
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-4 text-xs text-slate-400 font-medium shrink-0">
                    <div className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{notice.publishDate}</span>
                    </div>
                    <div>
                      <span>By </span>
                      <strong className="text-slate-700">{notice.author}</strong>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* MODAL: VIEW NOTICE IN DETAIL */}
      {showViewModal && (
        <ModalPortal isOpen={Boolean(showViewModal)} onClose={() => setShowViewModal(null)}>
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-slate-200 shadow-2xl p-6 sm:p-8 space-y-6 my-auto" onClick={(e) => e.stopPropagation()}>

            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  <span className="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-700">
                    {showViewModal.category}
                  </span>
                  <span className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full ${showViewModal.priority === 'Urgent' ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700'
                    }`}>
                    {showViewModal.priority} Priority
                  </span>
                  <span className="text-xs font-mono font-bold text-slate-400">
                    {showViewModal.refNo}
                  </span>
                </div>
                <h2 className="text-xl font-extrabold text-slate-900 leading-tight">
                  {showViewModal.title}
                </h2>
              </div>
              <button
                onClick={() => setShowViewModal(null)}
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Circular Info Meta */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl text-xs border border-slate-100">
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase">Target Audience</p>
                <p className="font-bold text-slate-800 mt-0.5">{showViewModal.targetAudience}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase">Department</p>
                <p className="font-bold text-slate-800 mt-0.5">{(!showViewModal.targetDept || showViewModal.targetDept === 'All') ? 'All Departments' : showViewModal.targetDept}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase">Publish Date</p>
                <p className="font-bold text-slate-800 mt-0.5">{showViewModal.publishDate}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase">Valid Until</p>
                <p className="font-bold text-slate-800 mt-0.5">{showViewModal.expiryDate || 'Indefinite'}</p>
              </div>
            </div>

            {/* Assigned Staff Notice Meta if assigned */}
            {(showViewModal.assignedToStaffName || showViewModal.assignedTo?.name) && (
              <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-3.5 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-base">🎯</span>
                  <div>
                    <p className="text-[10px] font-extrabold text-indigo-500 uppercase tracking-wider">Assigned Person (Exclusive Edit Access)</p>
                    <p className="font-extrabold text-indigo-900 text-sm">
                      {showViewModal.assignedToStaffName || showViewModal.assignedTo?.name}
                      {showViewModal.assignedToStaffId && <span className="font-mono text-xs text-indigo-600 font-semibold ml-2">({showViewModal.assignedToStaffId})</span>}
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-black uppercase px-2.5 py-1 bg-indigo-100 text-indigo-800 rounded-md">
                  Assigned Notice
                </span>
              </div>
            )}

            {/* Circular Body Content */}
            <div className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line bg-white p-4 rounded-2xl border border-slate-100">
              {showViewModal.content}
            </div>

            {/* Attachments Section */}
            {showViewModal.attachments?.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-900 uppercase tracking-wider">Attached Documents</p>
                <div className="space-y-2">
                  {showViewModal.attachments.map((att, i) => (
                    <div key={i} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-blue-600" />
                        <div>
                          <p className="text-xs font-bold text-slate-900">{att.name}</p>
                          <p className="text-[10px] text-slate-400">{att.size}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadAttachment(att, showViewModal)}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-lg flex items-center gap-1 shadow-xs cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Author Footer */}
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex items-center justify-between text-xs">
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase">Issued By</p>
                <p className="font-bold text-slate-900">{showViewModal.author}</p>
                <p className="text-[11px] text-slate-500">{showViewModal.designation}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Date Published</p>
                <p className="font-bold text-slate-700 text-xs">{showViewModal.publishDate || 'Recent'}</p>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setShowViewModal(null)}
                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl"
              >
                Close
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* MODAL: CREATE / EDIT NOTICE */}
      {(showCreateModal || showEditModal) && (
        <ModalPortal isOpen={Boolean(showCreateModal || showEditModal)} onClose={() => { setShowCreateModal(false); setShowEditModal(null); }}>
          <div className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 shadow-2xl my-auto text-left" onClick={(e) => e.stopPropagation()}>
            <div className={`px-6 py-4 text-white flex items-center justify-between shrink-0 ${showCreateModal ? 'bg-gradient-to-r from-blue-600 to-indigo-700' : 'bg-gradient-to-r from-amber-600 to-amber-700'}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/20">
                  {showCreateModal ? <Plus className="w-5 h-5" /> : <Pencil className="w-5 h-5" />}
                </div>
                <div>
                  <h2 className="text-base font-black tracking-tight">
                    {showCreateModal ? 'Post New Department Circular' : 'Edit Circular / Notice'}
                  </h2>
                  <p className="text-[11px] text-white/80 font-medium">
                    Publish announcements to students, faculty, or department groups
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCreateModal(false);
                  setShowEditModal(null);
                }}
                className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={showCreateModal ? handleSaveCreate : handleSaveEdit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-6 overflow-y-auto flex-1 min-h-0 space-y-4 bg-slate-50/50">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
                      🏛️ Target Department
                    </label>
                    <select
                      value={formData.targetDept || 'All'}
                      onChange={(e) => setFormData({ ...formData, targetDept: e.target.value })}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs"
                    >
                      <option value="All">🏛️ All Departments</option>
                      {availableDepartments.map(dept => (
                        <option key={dept} value={dept}>{dept}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
                      📢 Broadcast To (Role / Group)
                    </label>
                    <select
                      value={formData.targetAudience}
                      onChange={(e) => setFormData({ ...formData, targetAudience: e.target.value })}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs"
                    >
                      <option value="All">📢 Everyone (Staff & Students)</option>
                      <option value="Students">🎓 Students Only</option>
                      <option value="Staff">👨‍🏫 Staff / Faculty Only</option>
                      <option value="HODs">🏛️ Heads of Department (HODs)</option>
                      <option value="Administration">🏢 Administration & Office</option>
                      <option value="Accountant">💰 Accountant / Accounts Office</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2 bg-blue-50/70 border border-blue-200/80 rounded-xl px-3 py-2 text-[11px] font-semibold text-blue-900 flex items-center gap-2">
                    <Building className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>
                      Delivering to: <strong>{(!formData.targetDept || formData.targetDept === 'All') ? 'All Departments' : formData.targetDept}</strong> → <strong>{formData.targetAudience === 'All' ? 'Everyone (Staff & Students)' : formData.targetAudience}</strong>
                    </span>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
                      🏷️ Category Tag
                    </label>
                    <select
                      value={formData.category}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData({
                          ...formData,
                          category: val,
                          customCategory: val === 'Others' ? formData.customCategory : ''
                        });
                      }}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs"
                    >
                      <option value="Academic">Academic</option>
                      <option value="Exam">Exam</option>
                      <option value="Development">Development</option>
                      <option value="Event">Event</option>
                      <option value="Research">Research</option>
                      <option value="Others">Others</option>
                    </select>
                  </div>

                  {formData.category === 'Others' && (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
                        ✏️ Custom Category Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Type your category (e.g., Sports, Cultural, Scholarship, Hostel)..."
                        value={formData.customCategory || ''}
                        onChange={(e) => setFormData({ ...formData, customCategory: e.target.value })}
                        className="w-full bg-white border border-blue-300 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs"
                      />
                    </div>
                  )}

                  {/* Assign To Specific Staff (Exclusive Edit & View) */}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-extrabold text-slate-700 mb-1.5 flex items-center justify-between">
                      <span>🎯 Assign To Specific Person (Optional)</span>
                      <span className="text-[10px] text-indigo-600 font-semibold">
                        Exclusive Edit Access for Assigned Person
                      </span>
                    </label>
                    <select
                      value={formData.assignedToStaffId || ''}
                      onChange={(e) => {
                        const sId = e.target.value;
                        if (!sId) {
                          setFormData({
                            ...formData,
                            assignedToStaffId: '',
                            assignedToStaffName: '',
                            assignedTo: null
                          });
                        } else {
                          const staffObj = staffMembers.find(s => (s.staffId && s.staffId === sId) || (s._id && s._id === sId));
                          const resolvedId = staffObj?.staffId || staffObj?._id || sId;
                          setFormData({
                            ...formData,
                            assignedToStaffId: resolvedId,
                            assignedToStaffName: staffObj?.name || '',
                            assignedTo: staffObj ? {
                              staffId: resolvedId,
                              name: staffObj.name,
                              department: staffObj.department || '',
                              designation: staffObj.designation || staffObj.role || 'Staff'
                            } : null
                          });
                        }
                      }}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 shadow-2xs"
                    >
                      <option value="">-- None (Broadcast to general audience) --</option>
                      {staffMembers.map((staff) => {
                        const val = staff.staffId || staff._id;
                        return (
                          <option key={val} value={val}>
                            {staff.name} ({staff.staffId || 'ID'} • {staff.designation || staff.department || staff.role || 'Staff'})
                          </option>
                        );
                      })}
                    </select>
                    <p className="text-[10px] text-slate-400 mt-1">
                      If assigned to a staff member, other staff will not view it, and only the assigned person has edit access.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
                    Notice Title <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Internal Exam 1 Schedule & Hall Allocation Announced"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 font-semibold placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
                    Reason / Context <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Scheduled as per University Circular ref #42"
                    value={formData.reason}
                    onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 font-medium placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
                    Notice Content & Details <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    rows="4"
                    required
                    placeholder="Provide full announcement details, instructions for students/faculty, and deadlines..."
                    value={formData.content}
                    onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-xl p-3 text-xs text-slate-800 font-medium placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs leading-relaxed"
                  ></textarea>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
                    📎 Attach Documents & Circulars
                  </label>
                  <div className="border-2 border-dashed border-slate-200 hover:border-blue-400 bg-white rounded-2xl p-4 text-center transition-colors shadow-2xs">
                    <input
                      type="file"
                      id="admin-notice-file-upload"
                      multiple
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.zip"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <label htmlFor="admin-notice-file-upload" className="cursor-pointer flex flex-col items-center justify-center gap-1.5">
                      <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                        <Upload className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold text-blue-600 hover:underline">Click to browse or drop documents</span>
                      <span className="text-[10px] text-slate-400">PDF, Excel, Word, or Image files (multiple files supported)</span>
                    </label>
                  </div>

                  {formData.attachments && formData.attachments.length > 0 && (
                    <div className="mt-2.5 space-y-1.5">
                      {formData.attachments.map((att, idx) => (
                        <div key={idx} className="flex items-center justify-between p-2.5 bg-white border border-slate-200 rounded-xl text-xs shadow-2xs">
                          <div className="flex items-center gap-2 overflow-hidden">
                            <Paperclip className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span className="truncate font-bold text-slate-800">{att.name}</span>
                            <span className="text-[10px] text-slate-400 shrink-0">({att.size})</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveAttachment(idx)}
                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            title="Remove"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2.5 p-3 bg-red-50/50 border border-red-200 rounded-xl">
                  <input
                    type="checkbox"
                    id="adminUrgentCheck"
                    checked={Boolean(formData.urgent)}
                    onChange={(e) => setFormData({ ...formData, urgent: e.target.checked })}
                    className="w-4 h-4 text-red-600 rounded border-red-300 focus:ring-red-500 cursor-pointer"
                  />
                  <label htmlFor="adminUrgentCheck" className="text-xs font-bold text-red-900 cursor-pointer">
                    Flag as Urgent / High Priority Notice
                  </label>
                </div>
              </div>

              {/* Sticky / fixed bottom action bar */}
              <div className="flex items-center justify-end gap-3 px-6 py-4 bg-white border-t border-slate-200 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false);
                    setShowEditModal(null);
                  }}
                  className="px-5 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-6 py-2.5 rounded-xl text-xs font-extrabold text-white shadow-md transition-all cursor-pointer ${showCreateModal ? 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/20' : 'bg-amber-600 hover:bg-amber-700 shadow-amber-500/20'}`}
                >
                  {showCreateModal ? 'Publish Notice' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* MODAL: DELETE NOTICE CONFIRMATION */}
      {showDeleteModal && (
        <ModalPortal isOpen={Boolean(showDeleteModal)} onClose={() => setShowDeleteModal(null)}>
          <div className="bg-white rounded-3xl max-w-md w-full p-6 border border-slate-200 shadow-2xl space-y-4 my-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Delete Notice</h3>
                <p className="text-xs text-slate-500 mt-0.5">Are you sure you want to permanently remove this notice?</p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs font-bold text-slate-800">
              "{showDeleteModal.title}"
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setShowDeleteModal(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteNotice(showDeleteModal._id || showDeleteModal.id)}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-md shadow-rose-500/20"
              >
                Yes, Delete
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

    </div>
  );
}
