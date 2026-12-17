import React, { useState, useEffect, useMemo } from "react";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { API_BASE, BACKEND_URL, getKnownDepartments } from '../../apiConfig';
import { getCollegeLogoSrc } from '../CollegeLogo';
import {
  FileText, Plus, Trash2, Edit3, Eye, Save, CheckCircle,
  ChevronDown, ChevronRight, BookOpen, Layers, X, AlertCircle,
  Archive, Send, RotateCcw, List, Clock, Award, Download, Printer,
  Table as TableIcon, Image as ImageIcon, UploadCloud, Check,
  MinusCircle, PlusCircle, Filter, Search, Sparkles
} from "lucide-react";

const API = `${API_BASE}/question-papers`;

const EXAM_TYPE_OPTIONS = [
  { value: "internal1", label: "Internal 1" },
  { value: "internal 2", label: "Internal 2" },
  { value: "model", label: "Model" },
  { value: "semester", label: "Semester" },
  { value: "seminar", label: "Seminar" },
  { value: "project", label: "Project" }
];
const EXAM_TYPES = EXAM_TYPE_OPTIONS.map(o => o.value);
const QUESTION_TYPES = ["MCQ", "5 Mark", "8 Mark"];

const YEAR_OPTIONS = [
  { value: 1, label: "1st Year (Year 1)" },
  { value: 2, label: "2nd Year (Year 2)" },
  { value: 3, label: "3rd Year (Year 3)" },
  { value: 4, label: "4th Year (Year 4)" }
];

const STATUS_COLORS = {
  Draft:     "bg-amber-100 text-amber-700 border-amber-200",
  Published: "bg-emerald-100 text-emerald-700 border-emerald-200",
  Archived:  "bg-slate-100 text-slate-500 border-slate-200"
};
const STATUS_ICONS = { Draft: Edit3, Published: CheckCircle, Archived: Archive };

const blankQuestion = (no, type = "MCQ") => ({
  questionNo: no,
  text: "",
  marks: type === "MCQ" ? 1 : (type === "8 Mark" ? 8 : 5),
  unit: "",
  type: type,
  options: type === "MCQ" ? ["", "", "", ""] : [],
  answer: "",
  hasOrOption: false,
  orText: "",
  hasTable: false,
  tableData: {
    headers: ["Parameter", "Description / Value"],
    rows: [["Row 1", "Data 1"], ["Row 2", "Data 2"]]
  },
  hasImage: false,
  imageUrl: "",
  imageCaption: ""
});

const blankSection = (index = 0, startNo = 1) => {
  const letter = String.fromCharCode(65 + index);
  return {
    sectionLabel: `PART - ${letter}`,
    instructions: index === 0 ? "Choose the correct answer" : "Answer the following question",
    questionsToAnswer: 0,
    totalMarks: 0,
    questions: [blankQuestion(startNo, index === 0 ? "MCQ" : (index >= 2 ? "8 Mark" : "5 Mark"))]
  };
};

const blankPaper = (staffUser) => ({
  staffId: staffUser?.staffId || "",
  staffName: staffUser?.name || "",
  department: staffUser?.department || "",
  subjectCode: "",
  subjectName: "",
  semester: 1,
  year: 1,
  section: "A",
  examType: "internal1",
  examDate: new Date().toISOString().slice(0, 10),
  duration: "1 Hr 30 Mins",
  totalMarks: 20,
  instructions: "",
  status: "Draft",
  sections: [blankSection(0, 1)],
  academicYear: String(new Date().getFullYear())
});

export default function StaffQuestionPaper({ staffUser }) {
  const [papers, setPapers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState("list");
  const [current, setCurrent] = useState(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [expandedSection, setExpandedSection] = useState(0);
  const [deleteId, setDeleteId] = useState(null);
  const [subjectCatalog, setSubjectCatalog] = useState([]);
  const [customSubjectCodeMode, setCustomSubjectCodeMode] = useState(false);
  const [customSubjectNameMode, setCustomSubjectNameMode] = useState(false);

  // Department and Year dropdown state
  const [departmentsList, setDepartmentsList] = useState([]);
  const [customDeptMode, setCustomDeptMode] = useState(false);

  // Filter dropdown state for Question Paper list
  const [filterDepartment, setFilterDepartment] = useState("ALL");
  const [filterYear, setFilterYear] = useState("ALL");
  const [filterStatus, setFilterStatus] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    fetchPapers();
    fetchSubjectsCatalog();
  }, [staffUser?.staffId]);

  const fetchSubjectsCatalog = async () => {
    try {
      const staffId = staffUser?.staffId || '';
      const dept = staffUser?.department || '';
      const [subjectsRes, classesRes, deptClassesRes, allClassesRes, deptsRes] = await Promise.all([
        fetch(`${API_BASE}/subjects`).then(r => r.json()).catch(() => ({ success: false, data: [] })),
        fetch(`${API_BASE}/classes/staff/${encodeURIComponent(staffId)}`).then(r => r.json()).catch(() => ({ success: false, classes: [] })),
        fetch(`${API_BASE}/classes?dept=${encodeURIComponent(dept)}`).then(r => r.json()).catch(() => ({ success: false, classes: [] })),
        fetch(`${API_BASE}/classes`).then(r => r.json()).catch(() => ({ success: false, classes: [] })),
        fetch(`${API_BASE}/departments`).then(r => r.json()).catch(() => ({ success: false, data: [] }))
      ]);

      const depts = Array.isArray(deptsRes?.data) ? deptsRes.data : (Array.isArray(deptsRes) ? deptsRes : []);
      const deptNames = depts.map(d => typeof d === 'string' ? d : d?.name).filter(Boolean);
      if (deptNames.length > 0) {
        setDepartmentsList(deptNames);
      }

      const subjectsList = Array.isArray(subjectsRes?.data) ? subjectsRes.data : (Array.isArray(subjectsRes) ? subjectsRes : []);
      const staffClasses = Array.isArray(classesRes?.classes) ? classesRes.classes : (Array.isArray(classesRes?.data) ? classesRes.data : []);
      const deptClasses = Array.isArray(deptClassesRes?.classes) ? deptClassesRes.classes : (Array.isArray(deptClassesRes?.data) ? deptClassesRes.data : []);
      const allClasses = Array.isArray(allClassesRes?.classes) ? allClassesRes.classes : (Array.isArray(allClassesRes?.data) ? allClassesRes.data : []);

      const subMap = new Map();
      [...staffClasses, ...deptClasses, ...allClasses].forEach(c => {
        const code = String(c?.code || c?.subjectCode || '').trim().toUpperCase();
        if (code) {
          subMap.set(code, {
            code,
            name: c.name || c.subjectName || code,
            department: c.dept || c.department || dept,
            semester: c.semester || 1
          });
        }
      });
      subjectsList.forEach(s => {
        const code = String(s?.code || s?.subjectCode || '').trim().toUpperCase();
        if (code && !subMap.has(code)) {
          subMap.set(code, {
            code,
            name: s.name || s.subjectName || code,
            department: s.department || s.dept || dept,
            semester: s.sem ? parseInt(String(s.sem).replace(/\D/g, '')) || 1 : (s.semester || 1)
          });
        }
      });
      setSubjectCatalog(Array.from(subMap.values()));
    } catch (e) {
      console.warn("Could not load subject catalog for question papers", e);
    }
  };

  // Dynamically aggregate all available departments for dropdowns (case-insensitive deduplication)
  const allDepartments = useMemo(() => {
    const map = new Map();
    const addDept = (raw) => {
      const name = String(raw || '').trim();
      if (!name) return;
      const key = name.toLowerCase().replace(/\s+/g, ' ');
      if (!map.has(key)) map.set(key, name);
    };
    departmentsList.forEach(d => addDept(typeof d === 'string' ? d : d?.name));
    getKnownDepartments().forEach(addDept);
    subjectCatalog.forEach(s => addDept(s.department));
    papers.forEach(p => addDept(p.department));
    if (staffUser?.department) addDept(staffUser.department);
    if (map.size === 0) {
      ["Computer Science", "Information Technology", "Commerce", "Business Administration", "Mathematics", "English", "Physics", "Chemistry"].forEach(addDept);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [staffUser?.department, departmentsList, subjectCatalog, papers]);

  // Filtered Question Papers based on Department, Year, Status, and Search
  const filteredPapers = useMemo(() => {
    return papers.filter(p => {
      if (filterDepartment !== "ALL" && p.department !== filterDepartment) return false;
      if (filterYear !== "ALL") {
        const pYear = String(p.year || (p.semester <= 2 ? 1 : p.semester <= 4 ? 2 : p.semester <= 6 ? 3 : 4));
        if (pYear !== String(filterYear)) return false;
      }
      if (filterStatus !== "ALL" && p.status !== filterStatus) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const code = (p.subjectCode || "").toLowerCase();
        const name = (p.subjectName || "").toLowerCase();
        const dept = (p.department || "").toLowerCase();
        if (!code.includes(q) && !name.includes(q) && !dept.includes(q)) return false;
      }
      return true;
    });
  }, [papers, filterDepartment, filterYear, filterStatus, searchQuery]);

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const fetchPapers = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API}/staff/${staffUser?.staffId}`);
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.message || "Failed to fetch papers");
      setPapers(Array.isArray(d.data) ? d.data : []);
    } catch (error) { showToast(error.message || "Failed to fetch papers", "error"); }
    setLoading(false);
  };

  const openNew = () => { setCurrent(blankPaper(staffUser)); setExpandedSection(0); setView("editor"); };
  const openEdit = (paper) => { setCurrent(JSON.parse(JSON.stringify(paper))); setExpandedSection(0); setView("editor"); };
  const openPreview = (paper) => { setCurrent(JSON.parse(JSON.stringify(paper))); setView("preview"); };

  const savePaper = async () => {
    if (!current.subjectName?.trim()) { showToast("Subject Name is required", "error"); return; }
    if (!current.staffId?.trim()) { showToast("Staff ID missing – please re-login", "error"); return; }

    setSaving(true);
    try {
      const updated = {
        ...current,
        staffId: current.staffId || staffUser?.staffId || "",
        staffName: current.staffName || staffUser?.name || "",
        department: current.department || staffUser?.department || "",
        sections: current.sections.map(s => ({
          ...s,
          totalMarks: s.questions.reduce((a, q) => a + Number(q.marks || 0), 0)
        }))
      };
      const url = updated._id ? `${API}/${updated._id}` : API;
      const method = updated._id ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updated)
      });
      const data = await res.json();
      if (data.success) {
        showToast("Question paper saved successfully!");
        await fetchPapers();
        setView("list");
      } else { showToast(data.message || "Failed to save paper", "error"); }
    } catch (error) { showToast(error.message || "Network error saving paper", "error"); }
    setSaving(false);
  };

  const changeStatus = async (id, status) => {
    try {
      const res = await fetch(`${API}/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status })
      });
      const data = await res.json();
      if (data.success) {
        showToast(`Status updated to ${status}`);
        fetchPapers();
      }
    } catch { showToast("Failed to update status", "error"); }
  };

  const deletePaper = async (id) => {
    try {
      const res = await fetch(`${API}/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        showToast("Paper deleted");
        setDeleteId(null);
        fetchPapers();
      }
    } catch { showToast("Failed to delete paper", "error"); }
  };

  const updateField = (path, val) => {
    const keys = path.split(".");
    setCurrent(prev => {
      const copy = JSON.parse(JSON.stringify(prev));
      let cur = copy;
      for (let i = 0; i < keys.length - 1; i++) {
        cur = cur[keys[i]];
      }
      cur[keys[keys.length - 1]] = val;
      return copy;
    });
  };

  const updateQuestion = (si, qi, field, val) => {
    setCurrent(prev => {
      const copy = JSON.parse(JSON.stringify(prev));
      copy.sections[si].questions[qi][field] = val;
      return copy;
    });
  };

  const handleTypeSelect = (si, qi, newType) => {
    const defaultMarks = newType === "MCQ" ? 1 : (newType === "8 Mark" ? 8 : 5);
    setCurrent(prev => {
      const copy = JSON.parse(JSON.stringify(prev));
      const q = copy.sections[si].questions[qi];
      q.type = newType;
      q.marks = defaultMarks;
      if (newType === "MCQ" && (!q.options || q.options.length === 0)) {
        q.options = ["Option A", "Option B", "Option C", "Option D"];
      }
      return copy;
    });
  };

  const addQuestion = (si) => {
    setCurrent(prev => {
      const copy = JSON.parse(JSON.stringify(prev));
      const nextNo = copy.sections[si].questions.length + 1;
      copy.sections[si].questions.push(blankQuestion(nextNo, "MCQ"));
      return copy;
    });
  };

  const removeQuestion = (si, qi) => {
    setCurrent(prev => {
      const copy = JSON.parse(JSON.stringify(prev));
      copy.sections[si].questions.splice(qi, 1);
      copy.sections[si].questions.forEach((q, i) => { q.questionNo = i + 1; });
      return copy;
    });
  };

  const addSection = () => {
    setCurrent(prev => {
      const copy = JSON.parse(JSON.stringify(prev));
      const letter = String.fromCharCode(65 + copy.sections.length);
      copy.sections.push({
        sectionLabel: `Section ${letter}`,
        instructions: "Answer all questions.",
        totalMarks: 0,
        questions: [blankQuestion(1, "5 Mark")]
      });
      return copy;
    });
    setExpandedSection(current?.sections ? current.sections.length : 0);
  };

  const removeSection = (si) => {
    setCurrent(prev => {
      const copy = JSON.parse(JSON.stringify(prev));
      copy.sections.splice(si, 1);
      return copy;
    });
    setExpandedSection(0);
  };

  // Table manipulation helpers
  const toggleTable = (si, qi) => {
    setCurrent(prev => {
      const copy = JSON.parse(JSON.stringify(prev));
      const q = copy.sections[si].questions[qi];
      q.hasTable = !q.hasTable;
      if (q.hasTable && (!q.tableData || !q.tableData.headers || q.tableData.headers.length === 0)) {
        q.tableData = {
          headers: ["Column 1", "Column 2"],
          rows: [["Data 1", "Data 2"]]
        };
      }
      return copy;
    });
  };

  const addTableColumn = (si, qi) => {
    setCurrent(prev => {
      const copy = JSON.parse(JSON.stringify(prev));
      const q = copy.sections[si].questions[qi];
      const colNum = (q.tableData.headers.length || 0) + 1;
      q.tableData.headers.push(`Column ${colNum}`);
      q.tableData.rows.forEach(r => r.push(`Data`));
      return copy;
    });
  };

  const addTableRow = (si, qi) => {
    setCurrent(prev => {
      const copy = JSON.parse(JSON.stringify(prev));
      const q = copy.sections[si].questions[qi];
      const newRow = new Array(q.tableData.headers.length).fill("");
      q.tableData.rows.push(newRow);
      return copy;
    });
  };

  const removeTableRow = (si, qi, ri) => {
    setCurrent(prev => {
      const copy = JSON.parse(JSON.stringify(prev));
      const q = copy.sections[si].questions[qi];
      q.tableData.rows.splice(ri, 1);
      return copy;
    });
  };

  // Image manipulation helpers
  const handleImageUpload = (si, qi, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert("Image is larger than 2MB. Please upload a smaller image.");
      return;
    }
    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      const dataUrl = uploadEvent.target.result;
      setCurrent(prev => {
        const copy = JSON.parse(JSON.stringify(prev));
        const q = copy.sections[si].questions[qi];
        q.hasImage = true;
        q.imageUrl = dataUrl;
        return copy;
      });
    };
    reader.readAsDataURL(file);
  };

  const removeImage = (si, qi) => {
    setCurrent(prev => {
      const copy = JSON.parse(JSON.stringify(prev));
      const q = copy.sections[si].questions[qi];
      q.hasImage = false;
      q.imageUrl = "";
      q.imageCaption = "";
      return copy;
    });
  };

  if (view === "preview" && current) {
    return <PreviewView paper={current} papers={papers} onBack={() => setView(papers.length ? "list" : "editor")} />;
  }

  if (view === "editor" && current) {
    return (
      <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6 animate-fadeIn pb-16">
        {toast && (
          <div className={`fixed top-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-2xl shadow-xl text-xs font-bold ${toast.type === "error" ? "bg-rose-600 text-white" : "bg-emerald-600 text-white"}`}>
            {toast.type === "error" ? <AlertCircle className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
            {toast.msg}
          </div>
        )}

        {/* Top Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <button onClick={() => setView("list")} className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-500 cursor-pointer">
              <ChevronRight className="w-4 h-4 rotate-180" />
            </button>
            <div>
              <h2 className="text-xl font-black text-slate-900">
                {current._id ? "Edit Question Paper" : "Create Question Paper"}
              </h2>
              <p className="text-xs text-slate-500">Method: MCQ, 5 Mark & 8 Mark Questions with Tables & Diagrams</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => openPreview(current)} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer">
              <Eye className="w-3.5 h-3.5" /> Preview
            </button>
            <button onClick={savePaper} disabled={saving} className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/20 cursor-pointer">
              <Save className="w-3.5 h-3.5" /> {saving ? "Saving..." : "Save Paper"}
            </button>
          </div>
        </div>

        {/* Paper Metadata Card */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
          <h3 className="text-xs font-extrabold uppercase text-slate-400 tracking-wider">Exam Information</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-slate-700 font-bold">Subject Code <span className="text-slate-400 font-normal">(optional)</span></label>
                <button
                  type="button"
                  onClick={() => setCustomSubjectCodeMode(prev => !prev)}
                  className="text-[10px] text-blue-600 hover:text-blue-800 font-bold underline cursor-pointer"
                >
                  {customSubjectCodeMode ? 'Choose from list' : 'Custom code'}
                </button>
              </div>
              {customSubjectCodeMode ? (
                <input
                  value={current.subjectCode}
                  onChange={e => updateField("subjectCode", e.target.value.toUpperCase())}
                  placeholder="e.g. CS301 (optional)"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold uppercase text-xs"
                />
              ) : (
                <select
                  value={current.subjectCode}
                  onChange={e => {
                    const chosenCode = e.target.value;
                    if (chosenCode === '__CUSTOM__') {
                      setCustomSubjectCodeMode(true);
                      return;
                    }
                    const matched = subjectCatalog.find(
                      s => (s.code || s.subjectCode || '').toUpperCase() === chosenCode.toUpperCase()
                    );
                    updateField("subjectCode", chosenCode);
                    if (matched) {
                      if (matched.name || matched.subjectName) {
                        updateField("subjectName", matched.name || matched.subjectName);
                      }
                      if (matched.department || matched.dept) {
                        updateField("department", matched.department || matched.dept);
                      }
                      if (matched.semester) {
                        updateField("semester", Number(matched.semester));
                      }
                    }
                  }}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold uppercase text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                >
                  <option value="">-- Select Subject Code --</option>
                  {Array.from(new Set(subjectCatalog.map(s => (s.code || s.subjectCode || '').toUpperCase()).filter(Boolean))).map(code => {
                    const matched = subjectCatalog.find(s => (s.code || s.subjectCode || '').toUpperCase() === code);
                    return (
                      <option key={code} value={code}>
                        {code} {matched?.name ? `(${matched.name})` : ''}
                      </option>
                    );
                  })}
                  {current.subjectCode && !subjectCatalog.some(s => (s.code || s.subjectCode || '').toUpperCase() === current.subjectCode.toUpperCase()) && (
                    <option value={current.subjectCode}>{current.subjectCode}</option>
                  )}
                  <option value="__CUSTOM__">+ Enter custom code...</option>
                </select>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-slate-700 font-bold">Subject Name *</label>
                <button
                  type="button"
                  onClick={() => setCustomSubjectNameMode(prev => !prev)}
                  className="text-[10px] text-blue-600 hover:text-blue-800 font-bold underline cursor-pointer"
                >
                  {customSubjectNameMode ? 'Choose from list' : 'Custom name'}
                </button>
              </div>
              {customSubjectNameMode ? (
                <input
                  value={current.subjectName}
                  onChange={e => updateField("subjectName", e.target.value)}
                  placeholder="e.g. Data Structures & Algorithms"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs"
                  required
                />
              ) : (
                <select
                  value={current.subjectName}
                  onChange={e => {
                    const chosenName = e.target.value;
                    if (chosenName === '__CUSTOM__') {
                      setCustomSubjectNameMode(true);
                      return;
                    }
                    const matched = subjectCatalog.find(
                      s => (s.name || s.subjectName) === chosenName || (s.code || s.subjectCode) === chosenName
                    );
                    updateField("subjectName", chosenName);
                    if (matched) {
                      if (matched.code || matched.subjectCode) {
                        updateField("subjectCode", (matched.code || matched.subjectCode).toUpperCase());
                      }
                      if (matched.department || matched.dept) {
                        updateField("department", matched.department || matched.dept);
                      }
                      if (matched.semester) {
                        updateField("semester", Number(matched.semester));
                      }
                    }
                  }}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                  required
                >
                  <option value="">-- Select Subject Name --</option>
                  {subjectCatalog.map((sub, idx) => (
                    <option key={sub._id || sub.code || idx} value={sub.name || sub.subjectName || sub.code}>
                      {(sub.code || sub.subjectCode ? `${sub.code || sub.subjectCode} - ` : '') + (sub.name || sub.subjectName || '')}
                    </option>
                  ))}
                  {current.subjectName && !subjectCatalog.some(s => (s.name || s.subjectName) === current.subjectName) && (
                    <option value={current.subjectName}>{current.subjectName}</option>
                  )}
                  <option value="__CUSTOM__">+ Enter custom name...</option>
                </select>
              )}
            </div>
            <div>
              <label className="block text-slate-700 font-bold mb-1">Exam Type</label>
              <select value={current.examType} onChange={e => updateField("examType", e.target.value)} className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold cursor-pointer">
                {EXAM_TYPE_OPTIONS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-slate-700 font-bold">Department *</label>
                <button
                  type="button"
                  onClick={() => setCustomDeptMode(prev => !prev)}
                  className="text-[10px] text-blue-600 hover:text-blue-800 font-bold underline cursor-pointer"
                >
                  {customDeptMode ? 'Choose from list' : 'Custom dept'}
                </button>
              </div>
              {customDeptMode ? (
                <input
                  value={current.department || ''}
                  onChange={e => updateField("department", e.target.value)}
                  placeholder="e.g. Computer Science"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs"
                  required
                />
              ) : (
                <select
                  value={current.department || ''}
                  onChange={e => {
                    const chosen = e.target.value;
                    if (chosen === '__CUSTOM__') {
                      setCustomDeptMode(true);
                      return;
                    }
                    updateField("department", chosen);
                  }}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                  required
                >
                  <option value="">-- Select Department --</option>
                  {allDepartments.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                  {current.department && !allDepartments.includes(current.department) && (
                    <option value={current.department}>{current.department}</option>
                  )}
                  <option value="__CUSTOM__">+ Enter custom department...</option>
                </select>
              )}
            </div>
            <div>
              <label className="block text-slate-700 font-bold mb-1">Year *</label>
              <select
                value={Number(current.year) || 1}
                onChange={e => updateField("year", Number(e.target.value))}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold cursor-pointer text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                required
              >
                {YEAR_OPTIONS.map(y => (
                  <option key={y.value} value={y.value}>{y.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-700 font-bold mb-1">Semester *</label>
              <select
                value={current.semester}
                onChange={e => {
                  const s = Number(e.target.value);
                  updateField("semester", s);
                  const suggestedYear = s <= 2 ? 1 : s <= 4 ? 2 : s <= 6 ? 3 : 4;
                  updateField("year", suggestedYear);
                }}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold cursor-pointer text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                required
              >
                {[1,2,3,4,5,6,7,8].map(s => <option key={s} value={s}>Semester {s}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-slate-700 font-bold mb-1">Duration</label>
              <input value={current.duration} onChange={e => updateField("duration", e.target.value)} placeholder="3 Hours" className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold" />
            </div>
            <div>
              <label className="block text-slate-700 font-bold mb-1">Maximum Marks</label>
              <input type="number" value={current.totalMarks} onChange={e => updateField("totalMarks", Number(e.target.value))} className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold" />
            </div>
            <div>
              <label className="block text-slate-700 font-bold mb-1">Academic Year</label>
              <input value={current.academicYear} onChange={e => updateField("academicYear", e.target.value)} placeholder="2025-2026" className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold" />
            </div>
          </div>
        </div>

        {/* Sections & Questions Editor */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-600" />
              <span>Exam Sections & Questions (MCQ, 5 Mark, 8 Mark)</span>
            </h3>
            <span className="text-xs font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
              {(current.sections || []).length} Sections
            </span>
          </div>

          {(current.sections || []).map((sec, si) => {
            const isOpen = expandedSection === si;
            const secMarks = (sec.questions || []).reduce((a, q) => a + Number(q.marks || 0), 0);

            return (
              <div key={si} className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
                {/* Section Header */}
                <div 
                  className="p-4 sm:p-5 flex items-center justify-between bg-slate-50/70 hover:bg-slate-100/70 transition cursor-pointer border-b border-slate-100"
                  onClick={() => setExpandedSection(isOpen ? -1 : si)}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 font-black flex items-center justify-center text-xs shrink-0">
                      {si + 1}
                    </div>
                    <div>
                      <input 
                        value={sec.sectionLabel} 
                        onClick={e => e.stopPropagation()} 
                        onChange={e => updateField(`sections.${si}.sectionLabel`, e.target.value)} 
                        className="font-extrabold text-slate-900 text-sm bg-transparent border-none outline-none focus:bg-white px-2 py-0.5 rounded-lg" 
                      />
                      <span className="text-xs text-slate-500 font-medium block ml-2">
                        {sec.questions.length} Questions · Total {secMarks} Marks
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {current.sections.length > 1 && (
                      <button 
                        type="button" 
                        onClick={(e) => { e.stopPropagation(); removeSection(si); }}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50"
                        title="Delete Section"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {isOpen ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                  </div>
                </div>

                {/* Section Questions */}
                {isOpen && (
                  <div className="p-5 sm:p-6 space-y-4">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                        Section Instructions
                      </label>
                      <input 
                        value={sec.instructions} 
                        onChange={e => updateField(`sections.${si}.instructions`, e.target.value)} 
                        placeholder="e.g. Answer all questions. Each carries 5 marks." 
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium" 
                      />
                    </div>

                    <div className="space-y-4 pt-2">
                      {sec.questions.map((q, qi) => (
                        <div key={qi} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3.5 hover:border-blue-200 transition">
                          
                          {/* Question Top Row: Q Number, Type Selector, Marks, Unit, Delete */}
                          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3">
                            <div className="flex items-center gap-2">
                              <span className="w-6 h-6 rounded-lg bg-blue-600 text-white font-extrabold text-xs flex items-center justify-center shrink-0">
                                {q.questionNo}
                              </span>
                              <span className="text-xs font-bold text-slate-700">Question {q.questionNo}</span>
                            </div>

                            {/* Method Selector: MCQ, 5 Mark, 8 Mark */}
                            <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
                              {QUESTION_TYPES.map(t => (
                                <button
                                  key={t}
                                  type="button"
                                  onClick={() => handleTypeSelect(si, qi, t)}
                                  className={`px-3 py-1 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                                    q.type === t 
                                      ? 'bg-blue-600 text-white shadow-2xs' 
                                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                                  }`}
                                >
                                  {t}
                                </button>
                              ))}
                            </div>

                            {/* Marks & Unit */}
                            <div className="flex items-center gap-2">
                              <div className="flex items-center gap-1">
                                <span className="text-[10px] font-bold text-slate-400 uppercase">Marks:</span>
                                <input
                                  type="number"
                                  min={1}
                                  value={q.marks}
                                  onChange={e => updateQuestion(si, qi, "marks", Number(e.target.value))}
                                  className="w-14 p-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-center"
                                />
                              </div>
                              <div className="flex items-center gap-1">
                                <span className="text-[10px] font-bold text-slate-400 uppercase">Unit:</span>
                                <input
                                  type="text"
                                  placeholder="Unit I"
                                  value={q.unit}
                                  onChange={e => updateQuestion(si, qi, "unit", e.target.value)}
                                  className="w-16 p-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-center"
                                />
                              </div>
                              {sec.questions.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeQuestion(si, qi)}
                                  className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50"
                                  title="Remove Question"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Question Text */}
                          <div>
                            <textarea
                              rows={2}
                              value={q.text}
                              onChange={e => updateQuestion(si, qi, "text", e.target.value)}
                              placeholder={`Type your ${q.type} question statement here...`}
                              className="w-full p-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-500 shadow-2xs resize-none"
                            />
                          </div>

                          {/* MCQ Options (Shown when MCQ is selected) */}
                          {q.type === "MCQ" && (
                            <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                                Multiple Choice Options
                              </span>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                {["A", "B", "C", "D"].map((optLetter, optIdx) => (
                                  <div key={optIdx} className="flex items-center gap-2">
                                    <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-600 font-bold text-[10px] flex items-center justify-center shrink-0">
                                      {optLetter}
                                    </span>
                                    <input
                                      type="text"
                                      placeholder={`Option ${optLetter}`}
                                      value={q.options?.[optIdx] || ""}
                                      onChange={(e) => {
                                        const newOpts = [...(q.options || ["", "", "", ""])];
                                        newOpts[optIdx] = e.target.value;
                                        updateQuestion(si, qi, "options", newOpts);
                                      }}
                                      className="flex-1 p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* TABLE FORMAT BUILDER (Requirement 2) */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <button
                                type="button"
                                onClick={() => toggleTable(si, qi)}
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border ${
                                  q.hasTable 
                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs' 
                                    : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50'
                                }`}
                              >
                                <TableIcon className="w-3.5 h-3.5" />
                                <span>{q.hasTable ? "Table Format Included ✓" : "+ Add Table Format"}</span>
                              </button>

                              {/* IMAGE FORMAT UPLOAD (Requirement 2) */}
                              <div className="flex items-center gap-2">
                                <label className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border ${
                                  q.hasImage 
                                    ? 'bg-purple-600 text-white border-purple-600 shadow-2xs' 
                                    : 'bg-white text-purple-700 border-purple-200 hover:bg-purple-50'
                                }`}>
                                  <ImageIcon className="w-3.5 h-3.5" />
                                  <span>{q.hasImage ? "Diagram / Image Attached ✓" : "+ Upload Image Format"}</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => handleImageUpload(si, qi, e)}
                                  />
                                </label>
                              </div>
                            </div>

                            {/* Active Table Editor */}
                            {q.hasTable && q.tableData && (
                              <div className="p-3 bg-white rounded-xl border border-indigo-200 space-y-3">
                                <div className="flex items-center justify-between border-b border-indigo-100 pb-2">
                                  <span className="text-[11px] font-extrabold text-indigo-900 flex items-center gap-1.5">
                                    <TableIcon className="w-3.5 h-3.5 text-indigo-600" />
                                    <span>Interactive Question Table</span>
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => addTableColumn(si, qi)}
                                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[10px] font-bold cursor-pointer"
                                    >
                                      <PlusCircle className="w-3 h-3" /> Add Column
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => addTableRow(si, qi)}
                                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[10px] font-bold cursor-pointer"
                                    >
                                      <PlusCircle className="w-3 h-3" /> Add Row
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleTable(si, qi)}
                                      className="text-slate-400 hover:text-rose-600 text-[10px] font-bold cursor-pointer ml-1"
                                    >
                                      Remove Table
                                    </button>
                                  </div>
                                </div>

                                <div className="overflow-x-auto">
                                  <table className="w-full text-xs border border-indigo-100 rounded-lg">
                                    <thead>
                                      <tr className="bg-indigo-50/70 border-b border-indigo-200">
                                        {(q.tableData.headers || []).map((head, hi) => (
                                          <th key={hi} className="p-2">
                                            <input
                                              type="text"
                                              value={head}
                                              onChange={(e) => {
                                                const newH = [...q.tableData.headers];
                                                newH[hi] = e.target.value;
                                                updateQuestion(si, qi, "tableData", { ...q.tableData, headers: newH });
                                              }}
                                              className="w-full p-1 bg-white border border-indigo-200 rounded text-xs font-bold text-slate-800 text-center"
                                              placeholder={`Header ${hi + 1}`}
                                            />
                                          </th>
                                        ))}
                                        <th className="w-8"></th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-indigo-50">
                                      {(q.tableData.rows || []).map((row, ri) => (
                                        <tr key={ri}>
                                          {row.map((cell, ci) => (
                                            <td key={ci} className="p-1.5">
                                              <input
                                                type="text"
                                                value={cell}
                                                onChange={(e) => {
                                                  const newR = JSON.parse(JSON.stringify(q.tableData.rows));
                                                  newR[ri][ci] = e.target.value;
                                                  updateQuestion(si, qi, "tableData", { ...q.tableData, rows: newR });
                                                }}
                                                className="w-full p-1 bg-white border border-slate-200 rounded text-xs text-slate-800 text-center"
                                                placeholder="Cell value"
                                              />
                                            </td>
                                          ))}
                                          <td className="p-1.5 text-center">
                                            {q.tableData.rows.length > 1 && (
                                              <button
                                                type="button"
                                                onClick={() => removeTableRow(si, qi, ri)}
                                                className="text-slate-300 hover:text-rose-600"
                                                title="Delete Row"
                                              >
                                                <Trash2 className="w-3 h-3" />
                                              </button>
                                            )}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            )}

                            {/* Active Image Attachment Preview */}
                            {q.hasImage && q.imageUrl && (
                              <div className="p-3 bg-white rounded-xl border border-purple-200 flex items-start gap-4">
                                <img
                                  src={q.imageUrl}
                                  alt="Question diagram"
                                  className="w-24 h-24 object-contain rounded-lg border border-purple-100 bg-slate-50 shrink-0"
                                />
                                <div className="flex-1 space-y-2">
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                      Diagram / Figure Caption (Optional)
                                    </label>
                                    <input
                                      type="text"
                                      placeholder="e.g. Figure 1: Circuit diagram / Entity Relationship Schema"
                                      value={q.imageCaption || ""}
                                      onChange={(e) => updateQuestion(si, qi, "imageCaption", e.target.value)}
                                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => removeImage(si, qi)}
                                    className="text-xs font-bold text-rose-600 hover:text-rose-800 flex items-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" /> Remove Image
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>

                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => addQuestion(si)}
                      className="mt-3 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border-2 border-dashed border-blue-200 text-blue-600 text-xs font-bold hover:bg-blue-50 transition w-full cursor-pointer"
                    >
                      <Plus className="w-4 h-4" /> Add Question (MCQ / 5M / 8M)
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={addSection}
            className="flex items-center justify-center gap-2 px-5 py-3 rounded-2xl border-2 border-dashed border-indigo-200 text-indigo-600 text-xs font-extrabold hover:bg-indigo-50 transition w-full cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Another Section
          </button>
        </div>
      </div>
    );
  }

  // List View
  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6 animate-fadeIn pb-16">
      {toast && (
        <div className={`fixed top-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-2xl shadow-xl text-xs font-bold ${toast.type === "error" ? "bg-rose-600 text-white" : "bg-emerald-600 text-white"}`}>
          {toast.type === "error" ? <AlertCircle className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Question Papers</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Create and manage exam question papers with MCQ, 5 Mark, 8 Mark, formatted tables, and diagrams
          </p>
        </div>
        <button
          onClick={openNew}
          className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 transition cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>New Question Paper</span>
        </button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: "Total Papers", value: papers.length, icon: FileText, color: "text-blue-600", bg: "bg-blue-50" },
          { label: "Published", value: papers.filter(p => p.status === "Published").length, icon: CheckCircle, color: "text-emerald-600", bg: "bg-emerald-50" },
          { label: "Drafts", value: papers.filter(p => p.status === "Draft").length, icon: Edit3, color: "text-amber-600", bg: "bg-amber-50" },
          { label: "Archived", value: papers.filter(p => p.status === "Archived").length, icon: Archive, color: "text-slate-500", bg: "bg-slate-100" }
        ].map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl ${bg} flex items-center justify-center shrink-0`}>
              <Icon className={`w-5 h-5 ${color}`} />
            </div>
            <div>
              <p className="text-xl font-black text-slate-900">{value}</p>
              <p className="text-xs text-slate-500 font-semibold">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Filter Bar with Department and Year Dropdowns */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 mr-1">
              <Filter className="w-3.5 h-3.5 text-blue-600" />
              <span>Filter By:</span>
            </div>

            {/* Department Dropdown Filter */}
            <select
              value={filterDepartment}
              onChange={e => setFilterDepartment(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 min-w-[170px] cursor-pointer"
            >
              <option value="ALL">All Departments</option>
              {allDepartments.map(dept => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>

            {/* Year Dropdown Filter */}
            <select
              value={filterYear}
              onChange={e => setFilterYear(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 min-w-[130px] cursor-pointer"
            >
              <option value="ALL">All Years</option>
              {YEAR_OPTIONS.map(y => (
                <option key={y.value} value={String(y.value)}>{y.label}</option>
              ))}
            </select>

            {/* Status Dropdown Filter */}
            <select
              value={filterStatus}
              onChange={e => setFilterStatus(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 min-w-[120px] cursor-pointer"
            >
              <option value="ALL">All Statuses</option>
              <option value="Draft">Draft</option>
              <option value="Published">Published</option>
              <option value="Archived">Archived</option>
            </select>
          </div>

          {/* Search Box */}
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search code, name, department..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </div>

        {(filterDepartment !== "ALL" || filterYear !== "ALL" || filterStatus !== "ALL" || searchQuery) && (
          <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100 text-slate-500 font-medium">
            <span>Showing {filteredPapers.length} of {papers.length} question papers</span>
            <button
              onClick={() => {
                setFilterDepartment("ALL");
                setFilterYear("ALL");
                setFilterStatus("ALL");
                setSearchQuery("");
              }}
              className="text-blue-600 hover:text-blue-800 font-bold underline cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        )}
      </div>

      {/* Papers List */}
      {loading ? (
        <div className="py-16 text-center text-slate-400">
          <Clock className="w-7 h-7 mx-auto animate-spin text-blue-500" />
          <p className="text-xs font-bold text-slate-600 mt-2">Loading question papers...</p>
        </div>
      ) : papers.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center shadow-xs space-y-3">
          <FileText className="w-12 h-12 mx-auto text-blue-500/40" />
          <h3 className="text-base font-bold text-slate-800">No Question Papers Created Yet</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Get started by creating your first exam paper with MCQ, 5 Mark, 8 Mark questions, tabular problems, and figures.
          </p>
          <button
            onClick={openNew}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md transition cursor-pointer"
          >
            Create Question Paper
          </button>
        </div>
      ) : filteredPapers.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center shadow-xs space-y-3">
          <Filter className="w-10 h-10 mx-auto text-slate-300" />
          <h3 className="text-base font-bold text-slate-800">No Question Papers Match Your Filters</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Try resetting your department, year, status, or search query filters.
          </p>
          <button
            onClick={() => {
              setFilterDepartment("ALL");
              setFilterYear("ALL");
              setFilterStatus("ALL");
              setSearchQuery("");
            }}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
          >
            Clear All Filters
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredPapers.map(paper => {
            const StatusIcon = STATUS_ICONS[paper.status] || Edit3;
            const totalQ = (paper.sections || []).reduce((a, s) => a + s.questions.length, 0);
            const paperYear = paper.year || (paper.semester <= 2 ? 1 : paper.semester <= 4 ? 2 : paper.semester <= 6 ? 3 : 4);

            return (
              <div key={paper._id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:shadow-md hover:border-blue-200 transition">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-4 flex-1 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center shrink-0 text-white">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <h3 className="font-extrabold text-slate-900 text-sm truncate">{paper.subjectName || "Untitled"}</h3>
                        <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${STATUS_COLORS[paper.status]}`}>
                          <StatusIcon className="w-3 h-3 inline mr-1" />
                          {paper.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 font-medium">
                        <span className="font-bold text-slate-700">{paper.subjectCode || "NO CODE"}</span>
                        {paper.department && ` · ${paper.department}`}
                        {` · Year ${paperYear} (Sem ${paper.semester})`}
                        {` · ${paper.examType}`}
                      </p>
                      <div className="flex flex-wrap gap-3 mt-2 text-[11px] text-slate-400">
                        <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{paper.duration}</span>
                        <span className="flex items-center gap-1"><Award className="w-3 h-3" />{paper.totalMarks} Marks</span>
                        <span className="flex items-center gap-1"><List className="w-3 h-3" />{totalQ} Questions</span>
                        <span className="flex items-center gap-1"><Layers className="w-3 h-3" />{(paper.sections || []).length} Sections</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                    <button onClick={() => openPreview(paper)} title="Preview & Print" className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 hover:text-blue-600 transition cursor-pointer">
                      <Eye className="w-4 h-4" />
                    </button>
                    <button onClick={() => openEdit(paper)} title="Edit Paper" className="p-2 rounded-xl hover:bg-blue-50 text-slate-500 hover:text-blue-600 transition cursor-pointer">
                      <Edit3 className="w-4 h-4" />
                    </button>
                    {paper.status === "Draft" && (
                      <button onClick={() => changeStatus(paper._id, "Published")} title="Publish" className="p-2 rounded-xl hover:bg-emerald-50 text-slate-500 hover:text-emerald-600 transition cursor-pointer">
                        <Send className="w-4 h-4" />
                      </button>
                    )}
                    {paper.status === "Published" && (
                      <button onClick={() => changeStatus(paper._id, "Archived")} title="Archive" className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 hover:text-slate-600 transition cursor-pointer">
                        <Archive className="w-4 h-4" />
                      </button>
                    )}
                    {paper.status === "Archived" && (
                      <button onClick={() => changeStatus(paper._id, "Draft")} title="Restore to Draft" className="p-2 rounded-xl hover:bg-amber-50 text-slate-500 hover:text-amber-600 transition cursor-pointer">
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    )}
                    <button onClick={() => setDeleteId(paper._id)} title="Delete Paper" className="p-2 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-3xl shadow-2xl p-6 w-full max-w-sm text-center space-y-4">
            <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-900 text-base">Delete Question Paper?</h3>
              <p className="text-xs text-slate-500 mt-1">This paper and its questions will be permanently deleted.</p>
            </div>
            <div className="flex gap-2.5 pt-2">
              <button onClick={() => setDeleteId(null)} className="flex-1 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50">
                Cancel
              </button>
              <button onClick={() => deletePaper(deleteId)} className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 rounded-xl text-xs font-bold text-white shadow-md shadow-rose-600/20">
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const escapePaperHtml = (value) => String(value ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#39;");

function QuestionPaperSheet({ targetPaper, compact = false }) {
  const yearLabel = targetPaper.year || (targetPaper.semester <= 2 ? 1 : targetPaper.semester <= 4 ? 2 : targetPaper.semester <= 6 ? 3 : 4);
  return (
    <div className={`bg-white font-serif text-slate-900 ${compact ? "p-4 sm:p-5 space-y-3 text-[11px]" : "p-8 sm:p-12 space-y-6"}`}>
      {/* Header */}
      <div className={`text-center border-b-2 border-slate-900 ${compact ? "pb-2.5 space-y-0.5" : "pb-5 space-y-1"}`}>
        <h1 className={`${compact ? "text-sm" : "text-xl"} font-black uppercase tracking-wider text-slate-900`}>
          Vivekananda College of Arts and Science
        </h1>
        <h2 className={`${compact ? "text-xs" : "text-base"} font-bold text-slate-700`}>
          {targetPaper.examType} Examination — {targetPaper.academicYear || "2025-2026"}
        </h2>
        <div className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 ${compact ? "pt-1.5 mt-1.5 text-[10px]" : "pt-3 mt-3 text-xs"} font-bold text-slate-700 border-t border-slate-200 font-sans`}>
          <span>Subject: {targetPaper.subjectCode} – {targetPaper.subjectName}</span>
          <span>Department: {targetPaper.department}</span>
          <span>Year: {yearLabel}</span>
          <span>Semester: {targetPaper.semester}</span>
          <span>Duration: {targetPaper.duration}</span>
          <span>Max Marks: {targetPaper.totalMarks}</span>
        </div>
      </div>

      {targetPaper.instructions && (
        <div className={`border border-slate-300 rounded-xl ${compact ? "p-2 text-[10px]" : "p-3.5 text-xs"} bg-slate-50/70 font-sans`}>
          <strong className="block mb-0.5">Instructions:</strong>
          {targetPaper.instructions.split("\n").map((l, i) => <span key={i} className="block text-slate-700">{l}</span>)}
        </div>
      )}

      {/* Sections */}
      {(targetPaper.sections || []).map((sec, si) => {
        const tot = (sec.questions || []).reduce((a, q) => a + Number(q.marks || 0), 0);
        return (
          <div key={si} className={`${compact ? "space-y-2 pt-1" : "space-y-4 pt-2"}`}>
            <div className="border-b border-slate-800 pb-0.5 flex justify-between items-end gap-2">
              <h3 className={`font-black ${compact ? "text-[11px]" : "text-sm"} uppercase tracking-wider text-slate-900`}>
                {sec.sectionLabel} {sec.instructions && <span className={`font-normal normal-case text-slate-500 ${compact ? "text-[10px]" : "text-xs"}`}>— {sec.instructions}</span>}
              </h3>
              <span className={`${compact ? "text-[10px]" : "text-xs"} font-bold text-slate-700 shrink-0`}>({tot} Marks)</span>
            </div>

            <div className={`${compact ? "space-y-2" : "space-y-4"}`}>
              {(sec.questions || []).map((q, qi) => (
                <div key={qi} className={`flex items-start ${compact ? "gap-2 text-[11px] leading-snug" : "gap-3 text-xs leading-relaxed"}`}>
                  <span className={`font-black text-slate-900 shrink-0 ${compact ? "w-5" : "w-6"}`}>{q.questionNo}.</span>
                  <div className={`flex-1 ${compact ? "space-y-1" : "space-y-2"}`}>
                    <div className="text-slate-900 font-medium">
                      {q.text || <span className="italic text-slate-400">Empty question statement</span>}
                    </div>

                    {/* MCQ Options Display */}
                    {q.type === "MCQ" && q.options?.length > 0 && (
                      <div className={`grid grid-cols-2 ${compact ? "gap-1 pt-0.5" : "gap-2 pt-1"} font-sans`}>
                        {q.options.map((opt, oi) => (
                          <div key={oi} className={`flex items-center gap-1 ${compact ? "text-[10px]" : "text-xs"} text-slate-700`}>
                            <span className="font-bold">({String.fromCharCode(97 + oi)})</span>
                            <span>{opt}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Table Display */}
                    {q.hasTable && q.tableData?.headers?.length > 0 && (
                      <div className={`${compact ? "pt-1" : "pt-2"} font-sans overflow-x-auto`}>
                        <table className={`border-collapse border border-slate-400 ${compact ? "text-[10px]" : "text-xs"}`}>
                          <thead>
                            <tr className="bg-slate-100">
                              {q.tableData.headers.map((h, hi) => (
                                <th key={hi} className={`border border-slate-400 ${compact ? "px-2 py-0.5" : "px-3 py-1"} font-bold text-slate-800`}>
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {(q.tableData.rows || []).map((row, ri) => (
                              <tr key={ri}>
                                {row.map((cell, ci) => (
                                  <td key={ci} className={`border border-slate-400 ${compact ? "px-2 py-0.5" : "px-3 py-1"} text-center text-slate-700`}>
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Image / Diagram Display */}
                    {q.hasImage && q.imageUrl && (
                      <div className={`${compact ? "pt-1" : "pt-2"} font-sans`}>
                        <img src={q.imageUrl} alt="Diagram" className={`${compact ? "max-w-[180px] max-h-28" : "max-w-xs max-h-48"} border border-slate-300 rounded-lg p-1 bg-white`} />
                        {q.imageCaption && (
                          <p className={`${compact ? "text-[10px]" : "text-[11px]"} text-slate-500 italic mt-1 font-sans`}>{q.imageCaption}</p>
                        )}
                      </div>
                    )}
                  </div>
                  <span className={`font-bold italic text-slate-600 shrink-0 self-start ${compact ? "ml-1 text-[10px]" : "ml-2"}`}>[{q.marks}M]</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// PREVIEW & PRINT COMPONENT
function PreviewView({ paper, papers = [], onBack }) {
  const [printLayout, setPrintLayout] = useState("2up"); // "2up" (Left & Right sets on 1 A4 sheet) | "single" (1 A4 portrait)
  const [rightPaperId, setRightPaperId] = useState("SAME");

  const rightPaper = useMemo(() => {
    if (rightPaperId === "SAME") return paper;
    return papers.find(p => p._id === rightPaperId) || paper;
  }, [paper, papers, rightPaperId]);

  const buildPaperBodyHtml = (targetPaper) => {
    const sectionsHtml = (targetPaper.sections || []).map(sec => {
      const tot = (sec.questions || []).reduce((a, q) => a + Number(q.marks || 0), 0);
      const qsHtml = (sec.questions || []).map(q => {
        let extraContent = "";

        if (q.type === "MCQ" && q.options?.length) {
          extraContent += `<div class="mcq-grid">${q.options.map((opt, oi) => `<span>(${String.fromCharCode(97 + oi)}) ${escapePaperHtml(opt)}</span>`).join("")}</div>`;
        }

        if (q.hasTable && q.tableData?.headers?.length) {
          extraContent += `
            <table class="q-table">
              <thead>
                <tr>${q.tableData.headers.map(h => `<th>${escapePaperHtml(h)}</th>`).join("")}</tr>
              </thead>
              <tbody>
                ${(q.tableData.rows || []).map(row => `<tr>${row.map(cell => `<td>${escapePaperHtml(cell)}</td>`).join("")}</tr>`).join("")}
              </tbody>
            </table>
          `;
        }

        if (q.hasImage && q.imageUrl) {
          extraContent += `
            <div class="q-image-box">
              <img src="${q.imageUrl}" class="q-img" />
              ${q.imageCaption ? `<div class="q-caption">${escapePaperHtml(q.imageCaption)}</div>` : ""}
            </div>
          `;
        }

        return `
          <div class="question-row">
            <span class="q-no">${escapePaperHtml(q.questionNo)}.</span>
            <div class="q-body">
              <div class="q-text">${escapePaperHtml(q.text)}</div>
              ${extraContent}
            </div>
            <span class="q-marks">[${escapePaperHtml(q.marks)}M]</span>
          </div>
        `;
      }).join("");

      return `
        <div class="section-block">
          <div class="section-heading">${escapePaperHtml(sec.sectionLabel)}${sec.instructions ? " — " + escapePaperHtml(sec.instructions) : ""} (${tot} Marks)</div>
          ${qsHtml}
        </div>
      `;
    }).join("");

    const instHtml = targetPaper.instructions
      ? `<div class="instructions-box"><strong>Instructions:</strong><br/>${escapePaperHtml(targetPaper.instructions).replace(/\n/g, "<br/>")}</div>`
      : "";
    const yearVal = targetPaper.year || (targetPaper.semester <= 2 ? 1 : targetPaper.semester <= 4 ? 2 : targetPaper.semester <= 6 ? 3 : 4);

    return `
      <div class="inst-header">
        <div class="college-name">Vivekananda College of Arts and Science</div>
        <div class="exam-title">${escapePaperHtml(targetPaper.examType)} Examination — ${escapePaperHtml(targetPaper.academicYear || "2025-2026")}</div>
        <table class="meta-table">
          <tr>
            <td>Subject: ${escapePaperHtml(targetPaper.subjectCode)} – ${escapePaperHtml(targetPaper.subjectName)}</td>
            <td style="text-align: right;">Department: ${escapePaperHtml(targetPaper.department || "-")}</td>
          </tr>
          <tr>
            <td>Year: ${escapePaperHtml(yearVal)} | Semester: ${escapePaperHtml(targetPaper.semester)}</td>
            <td style="text-align: right;">Duration: ${escapePaperHtml(targetPaper.duration)} | Max. Marks: ${escapePaperHtml(targetPaper.totalMarks)}</td>
          </tr>
        </table>
      </div>
      ${instHtml}
      ${sectionsHtml}
    `;
  };

  const handlePrint = async () => {
    const w = window.open("", "_blank");
    if (!w) {
      alert("Please allow popups to print question paper.");
      return;
    }

    const isTwoUp = printLayout === "2up";
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title></title>
        <style>
          @page {
            size: ${isTwoUp ? "A4 landscape" : "A4 portrait"};
            margin: 0;
          }
          * {
            box-sizing: border-box;
          }
          .print-page {
            width: ${isTwoUp ? "297mm" : "210mm"};
            height: ${isTwoUp ? "210mm" : "297mm"};
            overflow: hidden;
            background: #fff;
          }
          body {
            font-family: 'Times New Roman', serif;
            margin: 0;
            padding: 0;
            color: #111;
            line-height: ${isTwoUp ? "1.28" : "1.4"};
            background: #fff;
          }
          .two-up-sheet {
            display: grid;
            grid-template-columns: 1fr 1fr;
            width: 287mm;
            height: 200mm;
            margin: 5mm auto;
            align-items: start;
          }
          .paper-half {
            padding: 2mm 4.5mm;
            min-width: 0;
            height: 200mm;
            overflow: hidden;
          }
          .paper-frame {
            width: 186mm;
            height: 273mm;
            margin: 12mm auto;
            overflow: hidden;
          }
          .paper-content {
            display: flow-root;
            transform-origin: top left;
          }
          .paper-half-left {
            border-right: 1px dashed #64748b;
            padding-right: 5mm;
          }
          .paper-half-right {
            padding-left: 5mm;
          }
          .inst-header {
            text-align: center;
            border-bottom: ${isTwoUp ? "1.5px" : "2px"} solid #111;
            padding-bottom: ${isTwoUp ? "5px" : "12px"};
            margin-bottom: ${isTwoUp ? "8px" : "18px"};
          }
          .college-name {
            font-size: ${isTwoUp ? "13.5px" : "20px"};
            font-weight: bold;
            text-transform: uppercase;
            margin: 0;
          }
          .exam-title {
            font-size: ${isTwoUp ? "11px" : "16px"};
            font-weight: bold;
            margin: ${isTwoUp ? "2px 0" : "4px 0"};
          }
          .meta-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: ${isTwoUp ? "4px" : "10px"};
            font-size: ${isTwoUp ? "9.5px" : "13px"};
            font-weight: bold;
          }
          .meta-table td { padding: ${isTwoUp ? "1.5px 2px" : "4px"}; }
          .instructions-box {
            border: 1px solid #333;
            padding: ${isTwoUp ? "4px 7px" : "10px"};
            margin: ${isTwoUp ? "6px 0" : "15px 0"};
            font-size: ${isTwoUp ? "9px" : "12.5px"};
          }
          .section-block { margin: ${isTwoUp ? "8px 0" : "25px 0"}; }
          .section-heading {
            font-weight: bold;
            font-size: ${isTwoUp ? "10.5px" : "14.5px"};
            border-bottom: 1px solid #333;
            padding-bottom: ${isTwoUp ? "2px" : "4px"};
            margin-bottom: ${isTwoUp ? "6px" : "14px"};
            text-transform: uppercase;
          }
          .question-row {
            display: flex;
            gap: ${isTwoUp ? "5px" : "10px"};
            margin-bottom: ${isTwoUp ? "6px" : "16px"};
            font-size: ${isTwoUp ? "9.5px" : "14px"};
            page-break-inside: avoid;
            break-inside: avoid;
          }
          .q-no { font-weight: bold; min-width: ${isTwoUp ? "18px" : "25px"}; }
          .q-body { flex: 1; min-width: 0; }
          .q-text { font-size: ${isTwoUp ? "9.5px" : "14px"}; }
          .q-marks { font-weight: bold; font-style: italic; min-width: ${isTwoUp ? "30px" : "45px"}; text-align: right; }
          .mcq-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: ${isTwoUp ? "2px 6px" : "6px"};
            margin-top: ${isTwoUp ? "3px" : "8px"};
            font-size: ${isTwoUp ? "9px" : "13px"};
          }
          .q-table {
            width: auto;
            min-width: ${isTwoUp ? "50%" : "60%"};
            margin: ${isTwoUp ? "4px 0" : "10px 0"};
            border-collapse: collapse;
            font-size: ${isTwoUp ? "8.5px" : "12.5px"};
          }
          .q-table th, .q-table td {
            border: 1px solid #333;
            padding: ${isTwoUp ? "2px 5px" : "5px 10px"};
            text-align: center;
          }
          .q-table th { background: #f2f2f2; }
          .q-image-box { margin: ${isTwoUp ? "4px 0" : "10px 0"}; }
          .q-img {
            max-width: ${isTwoUp ? "170px" : "320px"};
            max-height: ${isTwoUp ? "105px" : "220px"};
            object-fit: contain;
            border: 1px solid #ccc;
          }
          .q-caption { font-size: ${isTwoUp ? "8.5px" : "11.5px"}; font-style: italic; color: #555; margin-top: 2px; }
          @media print {
            body { margin: 0; }
          }
        </style>
      </head>
      <body>
        ${isTwoUp ? `
          <div class="print-page">
            <div class="two-up-sheet">
              <div class="paper-half paper-half-left">
                <div class="paper-content">${buildPaperBodyHtml(paper)}</div>
              </div>
              <div class="paper-half paper-half-right">
                <div class="paper-content">${buildPaperBodyHtml(rightPaper)}</div>
              </div>
            </div>
          </div>
        ` : `<div class="print-page"><div class="paper-frame"><div class="paper-content">${buildPaperBodyHtml(paper)}</div></div></div>`}
      </body>
      </html>
    `;
    w.document.open();
    w.document.write(html);
    w.document.close();

    let printed = false;
    const fitPaperContents = () => {
      w.document.querySelectorAll(".paper-content").forEach(content => {
        const frame = content.parentElement;
        if (!frame) return;
        const frameStyles = w.getComputedStyle(frame);
        const availableHeight = frame.clientHeight
          - parseFloat(frameStyles.paddingTop)
          - parseFloat(frameStyles.paddingBottom);
        if (availableHeight <= 0 || content.scrollHeight <= 0) return;

        let scale = 1;
        for (let attempt = 0; attempt < 5; attempt += 1) {
          content.style.width = `${100 / scale}%`;
          content.style.transform = `scale(${scale})`;
          const nextScale = Math.min(1, availableHeight / content.scrollHeight);
          if (Math.abs(nextScale - scale) < 0.005) {
            scale = nextScale;
            break;
          }
          scale = nextScale;
        }

        content.style.width = `${100 / scale}%`;
        content.style.transform = `scale(${scale})`;
      });
    };
    const runPrint = async () => {
      if (printed) return;
      printed = true;

      try {
        const images = Array.from(w.document.images || []);
        await Promise.race([
          Promise.all(images.map(img => img.complete
            ? Promise.resolve()
            : new Promise(resolve => {
              img.addEventListener("load", resolve, { once: true });
              img.addEventListener("error", resolve, { once: true });
            }))),
          new Promise(resolve => setTimeout(resolve, 5000))
        ]);
        if (w.document.fonts?.ready) await w.document.fonts.ready;

        fitPaperContents();
        const page = w.document.querySelector(".print-page");
        if (!page) throw new Error("Could not find the question-paper page to print.");

        const canvas = await html2canvas(page, {
          backgroundColor: "#ffffff",
          scale: 3,
          useCORS: true
        });
        const pdf = new jsPDF({
          orientation: isTwoUp ? "landscape" : "portrait",
          unit: "mm",
          format: "a4"
        });
        pdf.addImage(
          canvas,
          "PNG",
          0,
          0,
          isTwoUp ? 297 : 210,
          isTwoUp ? 210 : 297
        );

        const pdfUrl = URL.createObjectURL(pdf.output("blob"));
        w.document.open();
        w.document.write(`
          <!DOCTYPE html>
          <html>
            <head>
              <title></title>
              <style>
                html, body { width: 100%; height: 100%; margin: 0; overflow: hidden; }
                iframe { display: block; width: 100%; height: 100%; border: 0; }
              </style>
            </head>
            <body><iframe title="Question paper PDF"></iframe></body>
          </html>
        `);
        w.document.close();

        const pdfFrame = w.document.querySelector("iframe");
        if (!pdfFrame) throw new Error("Could not open the question-paper PDF preview.");
        w.addEventListener("beforeunload", () => URL.revokeObjectURL(pdfUrl), { once: true });
        pdfFrame.addEventListener("load", () => {
          setTimeout(() => {
            pdfFrame.contentWindow.focus();
            pdfFrame.contentWindow.print();
          }, 500);
        }, { once: true });
        pdfFrame.src = pdfUrl;
      } catch (error) {
        console.error("Could not prepare question paper for printing:", error);
        w.close();
        alert("Could not prepare the question paper for printing. Please try again.");
      }
    };
    setTimeout(runPrint, 250);
  };

  return (
    <div className="h-full flex flex-col bg-slate-100 overflow-hidden pb-12">
      {/* Top Header */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-xs">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
          <div>
            <h2 className="font-extrabold text-slate-900 text-base">{paper.subjectName}</h2>
            <p className="text-xs text-slate-500">{paper.subjectCode} · {paper.department} · Year {paper.year || (paper.semester <= 2 ? 1 : paper.semester <= 4 ? 2 : paper.semester <= 6 ? 3 : 4)} · {paper.examType}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Print Layout Toggle: 2 Student Sets on 1 A4 Sheet vs Single A4 Portrait */}
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
            <button
              type="button"
              onClick={() => setPrintLayout("2up")}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${printLayout === "2up" ? "bg-indigo-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"}`}
            >
              2 Sets / A4 Sheet (Left &amp; Right)
            </button>
            <button
              type="button"
              onClick={() => setPrintLayout("single")}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${printLayout === "single" ? "bg-slate-900 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"}`}
            >
              1 Set / A4 Portrait
            </button>
          </div>

          {printLayout === "2up" && (
            <div className="flex items-center gap-1.5 bg-indigo-50/70 border border-indigo-200 rounded-xl px-2.5 py-1.5">
              <span className="text-[11px] font-bold text-indigo-800 whitespace-nowrap">Right Set:</span>
              <select
                value={rightPaperId}
                onChange={(e) => setRightPaperId(e.target.value)}
                className="bg-white border border-indigo-200 rounded-lg px-2 py-0.5 text-[11px] font-bold text-slate-800 max-w-[200px] cursor-pointer focus:outline-none"
              >
                <option value="SAME">Same Paper (2 Student Copies)</option>
                {papers.filter(p => p._id && p._id !== paper._id).map(p => (
                  <option key={p._id} value={p._id}>
                    {p.subjectCode} – {p.subjectName} ({p.examType})
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            onClick={handlePrint}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/20 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{printLayout === "2up" ? "Print 2-Up on A4" : "Print / Save PDF"}</span>
          </button>
        </div>
      </div>

      {/* Visual Paper Sheet */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {printLayout === "2up" ? (
          <div className="max-w-7xl mx-auto space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 px-2">
              <span>A4 Landscape — Left Side (Student Set 1)</span>
              <span className="text-indigo-600">✂ Cut along dashed center line</span>
              <span>Right Side (Student Set 2)</span>
            </div>
            <div className="bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x-2 divide-dashed divide-slate-300">
              <div className="min-w-0">
                <QuestionPaperSheet targetPaper={paper} compact />
              </div>
              <div className="min-w-0">
                <QuestionPaperSheet targetPaper={rightPaper} compact />
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white max-w-4xl mx-auto rounded-3xl shadow-xl border border-slate-200 overflow-hidden">
            <QuestionPaperSheet targetPaper={paper} compact={false} />
          </div>
        )}
      </div>
    </div>
  );
}
