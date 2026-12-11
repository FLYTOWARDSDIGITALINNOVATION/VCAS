import React, { useState, useEffect, useMemo } from 'react';
import { API_BASE, getKnownDepartments } from '../apiConfig';
import {
  formatDuration,
  formatTopicPlannedDates,
  formatTopicExecutionDates,
  getCoursePlanStats,
  downloadCoursePlanPdf
} from '../utils/coursePlanUtils';
import {
  BookOpen,
  Search,
  Filter,
  Eye,
  Download,
  FileSpreadsheet,
  Printer,
  ArrowLeft,
  CheckCircle2,
  Clock,
  TrendingUp,
  Layers,
  User,
  Building2,
  Calendar,
  RefreshCw,
  BarChart3,
  Lock
} from 'lucide-react';

function resolveIsSuperAdmin(user) {
  let stored = {};
  try {
    stored = JSON.parse(sessionStorage.getItem('vcas_user') || '{}') || {};
  } catch {
    stored = {};
  }
  return Boolean(
    user?.role === 'Super Admin' ||
    user?.role === 'SuperAdmin' ||
    user?.isSuperAdmin === true ||
    stored?.role === 'Super Admin' ||
    stored?.role === 'SuperAdmin' ||
    stored?.isSuperAdmin === true
  );
}

export default function CoursePlanManagement({ user, studentMode = false, studentIdentifier = '' }) {
  const currentUser = user || JSON.parse(sessionStorage.getItem('vcas_user') || '{}');
  const isSuperAdmin = !studentMode && resolveIsSuperAdmin(currentUser);
  const isHod = !studentMode && Boolean(
    currentUser?.isHod ||
    String(currentUser?.role || '').toUpperCase().includes('HOD') ||
    String(currentUser?.designation || '').toUpperCase().includes('HOD')
  );
  const hodDepartment = String(currentUser?.department || currentUser?.dept || '').trim();

  const [plans, setPlans] = useState([]);
  const [departments, setDepartments] = useState(() => getKnownDepartments());
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState(
    isHod && hodDepartment ? hodDepartment : 'All Departments'
  );
  const [selectedStaff, setSelectedStaff] = useState('All Staff');
  const [selectedYear, setSelectedYear] = useState('All Years');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [staffDirectory, setStaffDirectory] = useState([]);

  // Detail View State
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [detailTab, setDetailTab] = useState('action_plan'); // 'action_plan' | 'portion_completion'

  const fetchData = async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      const plansUrl = studentMode && studentIdentifier
        ? `${API_BASE}/course-plans/student/${encodeURIComponent(studentIdentifier)}`
        : isHod && hodDepartment
          ? `${API_BASE}/course-plans?department=${encodeURIComponent(hodDepartment)}`
          : `${API_BASE}/course-plans`;

      const [plansRes, deptsRes, staffRes] = await Promise.allSettled([
        fetch(plansUrl),
        studentMode ? Promise.resolve({ ok: false }) : fetch(`${API_BASE}/departments`),
        studentMode ? Promise.resolve({ ok: false }) : fetch(`${API_BASE}/staff`)
      ]);

      if (plansRes.status === 'fulfilled' && plansRes.value.ok) {
        const json = await plansRes.value.json();
        if (json.success && Array.isArray(json.data)) {
          setPlans(json.data);
        } else {
          setPlans([]);
        }
      } else {
        setErrorMsg('Unable to load course plans from the server.');
      }

      if (deptsRes.status === 'fulfilled' && deptsRes.value.ok) {
        const deptJson = await deptsRes.value.json();
        if (deptJson.success && Array.isArray(deptJson.data)) {
          const names = deptJson.data.map((d) => d.name).filter(Boolean);
          if (names.length > 0) setDepartments(names);
        }
      }

      if (staffRes.status === 'fulfilled' && staffRes.value.ok) {
        const staffJson = await staffRes.value.json();
        const list = Array.isArray(staffJson?.data)
          ? staffJson.data
          : Array.isArray(staffJson?.staff)
            ? staffJson.staff
            : Array.isArray(staffJson)
              ? staffJson
              : [];
        setStaffDirectory(list);
      }
    } catch (err) {
      setErrorMsg('Server connection error while loading course plans.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [studentMode, studentIdentifier]);

  const departmentOptions = useMemo(() => {
    const fromPlans = plans.map((p) => p.department).filter(Boolean);
    const options = isHod && hodDepartment
      ? [hodDepartment]
      : [...departments, ...fromPlans];
    return Array.from(new Set(options.filter(Boolean))).sort();
  }, [departments, plans, isHod, hodDepartment]);

  const academicYearOptions = useMemo(() => {
    const years = plans.map((p) => p.academicYear).filter(Boolean);
    return Array.from(new Set(years)).sort().reverse();
  }, [plans]);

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

    plans.forEach((p) => {
      const id = String(p.staffId || '').trim();
      const name = String(p.staffName || '').trim();
      const dept = String(p.department || '').trim().toLowerCase();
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
  }, [plans, staffDirectory, selectedDept]);

  const filteredPlans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return plans.filter((plan) => {
      if (isHod && hodDepartment) {
        const planDept = String(plan.department || '').trim().toLowerCase();
        const hodDept = hodDepartment.toLowerCase();
        if (!planDept || !(planDept === hodDept || planDept.includes(hodDept) || hodDept.includes(planDept))) {
          return false;
        }
      }
      if (selectedDept !== 'All Departments' && (plan.department || '').toLowerCase() !== selectedDept.toLowerCase()) {
        return false;
      }
      if (selectedStaff !== 'All Staff') {
        const planStaffKey = String(plan.staffId || plan.staffName || '').trim().toUpperCase();
        if (planStaffKey !== selectedStaff) return false;
      }
      if (selectedYear !== 'All Years' && (plan.academicYear || '') !== selectedYear) {
        return false;
      }
      if (selectedStatus !== 'All' && (plan.status || 'In Progress') !== selectedStatus) {
        return false;
      }
      if (!q) return true;
      return (
        String(plan.subjectName || '').toLowerCase().includes(q) ||
        String(plan.subjectCode || '').toLowerCase().includes(q) ||
        String(plan.staffName || '').toLowerCase().includes(q) ||
        String(plan.staffId || '').toLowerCase().includes(q) ||
        String(plan.department || '').toLowerCase().includes(q)
      );
    });
  }, [plans, selectedDept, selectedStaff, selectedYear, selectedStatus, searchQuery, isHod, hodDepartment]);

  const overviewStats = useMemo(() => {
    const total = plans.length;
    let completed = 0;
    let inProgress = 0;
    let pctSum = 0;

    plans.forEach((p) => {
      const s = getCoursePlanStats(p);
      pctSum += s.completionPercentage;
      if (p.status === 'Completed' || s.completionPercentage === 100) {
        completed += 1;
      } else {
        inProgress += 1;
      }
    });

    return {
      total,
      completed,
      inProgress,
      avgCompletion: total > 0 ? Math.round(pctSum / total) : 0
    };
  }, [plans]);

  // ── DETAIL VIEW FOR SELECTED COURSE PLAN ─────────────────────────────
  if (selectedPlan) {
    const stats = getCoursePlanStats(selectedPlan);
    const topics = Array.isArray(selectedPlan.topics) ? selectedPlan.topics : [];

    return (
      <div className="space-y-6 animate-fadeIn print:space-y-0">
        <style>{`
          @media print {
            aside, header, nav, .print\\:hidden { display: none !important; }
            body, #root, #main-content-scroll-container, .h-screen {
              height: auto !important;
              overflow: visible !important;
              background: white !important;
              padding: 0 !important;
              margin: 0 !important;
            }
            .course-plan-print-card {
              border: none !important;
              box-shadow: none !important;
              padding: 0 !important;
            }
            @page { size: portrait; margin: 10mm; }
          }
        `}</style>

        {/* Top Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs print:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedPlan(null);
                setDetailTab('action_plan');
              }}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Course Plans</span>
            </button>

            <span className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border flex items-center gap-1 ${
              isSuperAdmin
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}>
              {isSuperAdmin ? (
                <>
                  <Download className="w-3 h-3" />
                  <span>Super Admin • Download Enabled</span>
                </>
              ) : (
                <>
                  <Lock className="w-3 h-3" />
                  <span>{studentMode ? 'Student • View Only' : 'Principal / Admin • View Only'}</span>
                </>
              )}
            </span>
          </div>

          {isSuperAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => downloadCoursePlanPdf(selectedPlan)}
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download PDF</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print</span>
              </button>
            </div>
          )}
        </div>

        {/* Sub-tabs: Action Plan vs Portion Completion */}
        <div className="flex gap-2 p-1.5 bg-slate-100 rounded-2xl border border-slate-200 w-fit print:hidden">
          <button
            type="button"
            onClick={() => setDetailTab('action_plan')}
            className={`py-2 px-4 rounded-xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer ${
              detailTab === 'action_plan'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Action Plan Register</span>
          </button>
          <button
            type="button"
            onClick={() => setDetailTab('portion_completion')}
            className={`py-2 px-4 rounded-xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer ${
              detailTab === 'portion_completion'
                ? 'bg-[#0f1e3c] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>Portion Completion ({stats.completionPercentage}%)</span>
          </button>
        </div>

        {/* View 1: Action Plan Register (Read-Only) */}
        {detailTab === 'action_plan' && (
          <div className="course-plan-print-card bg-white rounded-3xl border border-slate-300 p-6 sm:p-8 shadow-sm text-slate-900 space-y-6">
            <div className="text-center border-b-2 border-slate-900 pb-4 space-y-1">
              <h2 className="text-base sm:text-xl font-black uppercase tracking-wider text-slate-900">
                VIVEKANANDA COLLEGE OF ARTS AND SCIENCE
              </h2>
              <p className="text-xs sm:text-sm font-bold uppercase tracking-wide text-slate-800">
                VELLALANKULAM – 627856
              </p>
              <p className="text-xs sm:text-sm font-black uppercase tracking-wide text-blue-900">
                DEPARTMENT OF {selectedPlan.department || 'GENERAL'}
              </p>
              <div className="pt-2">
                <span className="inline-block px-4 py-1 border-2 border-slate-900 rounded-lg text-sm font-extrabold tracking-widest uppercase bg-slate-50">
                  ACTION PLAN
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-y-3 gap-x-6 text-sm font-semibold border-2 border-slate-900 rounded-xl p-4 bg-slate-50/50">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-slate-700 min-w-[140px]">Name of the Faculty:</span>
                <span className="font-black text-blue-950 uppercase">{selectedPlan.staffName || selectedPlan.staffId || '—'}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-slate-700 min-w-[140px]">Academic Year:</span>
                <span className="font-bold text-slate-900">{selectedPlan.academicYear || '—'}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-slate-700 min-w-[140px]">Subject Name:</span>
                <span className="font-bold text-slate-900">
                  {selectedPlan.subjectName || '—'}
                  {selectedPlan.subjectCode ? ` (${selectedPlan.subjectCode})` : ''}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-slate-700 min-w-[140px]">Year / Semester:</span>
                <span className="font-bold text-slate-900">{selectedPlan.yearSemester || '—'}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-slate-700 min-w-[140px]">Plan Status:</span>
                <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-black bg-blue-100 text-blue-800">
                  {selectedPlan.status || 'In Progress'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-slate-700 min-w-[140px]">Portion Progress:</span>
                <span className="font-black text-emerald-700">
                  {stats.completionPercentage}% ({stats.completedTopics}/{stats.totalTopics} Topics)
                </span>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border-2 border-slate-900">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-100 text-slate-900 font-extrabold border-b-2 border-slate-900 uppercase text-center">
                    <th className="py-2.5 px-2 border-r border-slate-400 w-12">S.No</th>
                    <th className="py-2.5 px-3 border-r border-slate-400 w-28">Planned Dates</th>
                    <th className="py-2.5 px-2 border-r border-slate-400 w-24">Planned Hrs</th>
                    <th className="py-2.5 px-3 border-r border-slate-400 text-left">TOPIC</th>
                    <th className="py-2.5 px-3 border-r border-slate-400 w-28">Execution Dates</th>
                    <th className="py-2.5 px-2 border-r border-slate-400 w-24">Executed Hrs</th>
                    <th className="py-2.5 px-3 border-r border-slate-400 w-36">DEVIATION</th>
                    <th className="py-2.5 px-3 w-28">STATUS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-300 font-medium">
                  {topics.length > 0 ? topics.map((t, idx) => {
                    const topicStatus = t.sign || t.status || 'Pending';
                    return (
                      <tr key={t._id || idx} className="hover:bg-slate-50">
                        <td className="py-2.5 px-2 text-center font-bold border-r border-slate-300 bg-slate-50/50">
                          {t.sNo || idx + 1}
                        </td>
                        <td className="py-2.5 px-2 text-center font-semibold border-r border-slate-300">
                          {formatTopicPlannedDates(t)}
                        </td>
                        <td className="py-2.5 px-2 text-center font-bold border-r border-slate-300">
                          {formatDuration(t.noOfHours) || '--'}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-300 font-semibold text-slate-900 whitespace-pre-wrap">
                          {t.topic || '--'}
                        </td>
                        <td className="py-2.5 px-2 text-center font-semibold border-r border-slate-300">
                          {formatTopicExecutionDates(t)}
                        </td>
                        <td className="py-2.5 px-2 text-center font-bold border-r border-slate-300">
                          {formatDuration(t.executionHours) || '--'}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-300 text-slate-700">
                          {t.deviation || '—'}
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-black uppercase ${
                            topicStatus === 'Completed' || topicStatus === 'Signed'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : topicStatus === 'In Progress'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}>
                            {topicStatus}
                          </span>
                        </td>
                      </tr>
                    );
                  }) : (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400 italic">
                        No topics recorded in this course plan yet.
                      </td>
                    </tr>
                  )}
                  <tr className="bg-slate-100 font-extrabold border-t-2 border-slate-900 text-slate-900">
                    <td colSpan={2} className="py-2.5 px-3 text-right uppercase border-r border-slate-400">
                      Total Planned Hours:
                    </td>
                    <td className="py-2.5 px-2 text-center border-r border-slate-400 text-blue-900 font-black">
                      {stats.totalPlannedMinutes > 0 ? formatDuration(stats.totalPlannedMinutes / 60) : '--'}
                    </td>
                    <td className="py-2.5 px-3 text-right uppercase border-r border-slate-400">
                      Total Executed Hours:
                    </td>
                    <td className="border-r border-slate-400"></td>
                    <td className="py-2.5 px-2 text-center border-r border-slate-400 text-emerald-900 font-black">
                      {stats.totalExecutionMinutes > 0 ? formatDuration(stats.totalExecutionMinutes / 60) : '--'}
                    </td>
                    <td colSpan={2} className="py-2.5 px-3 text-xs text-slate-600 italic">
                      {stats.completedTopics}/{stats.totalTopics} topics completed
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-3 gap-6 pt-10 text-center text-xs sm:text-sm font-extrabold text-slate-900 uppercase">
              <div>
                <span className="block w-20 border-t border-slate-900 mb-2 mx-auto" />
                <span>Signature of Faculty</span>
              </div>
              <div>
                <span className="block w-20 border-t border-slate-900 mb-2 mx-auto" />
                <span>Head of Department (HOD)</span>
              </div>
              <div>
                <span className="block w-20 border-t border-slate-900 mb-2 mx-auto" />
                <span>Principal</span>
              </div>
            </div>
          </div>
        )}

        {/* View 2: Portion Completion Summary (Read-Only) */}
        {detailTab === 'portion_completion' && (
          <div className="space-y-6">
            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                <div>
                  <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-indigo-600" />
                    <span>Syllabus Portion Completion Overview</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Faculty: <span className="font-bold text-slate-800">{selectedPlan.staffName || selectedPlan.staffId}</span> • Subject: <span className="font-bold text-slate-800">{selectedPlan.subjectName}</span> ({selectedPlan.yearSemester})
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-black text-indigo-600">{stats.completionPercentage}%</span>
                  <span className="text-xs font-bold text-slate-400">Completed</span>
                </div>
              </div>

              <div className="w-full bg-slate-100 rounded-full h-3.5 overflow-hidden mb-4 p-0.5 border border-slate-200">
                <div
                  className="bg-gradient-to-r from-blue-600 via-indigo-600 to-emerald-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${stats.completionPercentage}%` }}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-center">
                  <span className="text-slate-400 font-bold block text-[10px] uppercase">Total Topics</span>
                  <span className="text-base font-black text-slate-800">{stats.totalTopics}</span>
                </div>
                <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-200 text-center">
                  <span className="text-emerald-700 font-bold block text-[10px] uppercase">Completed</span>
                  <span className="text-base font-black text-emerald-800">{stats.completedTopics}</span>
                </div>
                <div className="p-3 bg-amber-50 rounded-2xl border border-amber-200 text-center">
                  <span className="text-amber-700 font-bold block text-[10px] uppercase">In Progress</span>
                  <span className="text-base font-black text-amber-800">{stats.inProgressTopics}</span>
                </div>
                <div className="p-3 bg-rose-50 rounded-2xl border border-rose-200 text-center">
                  <span className="text-rose-700 font-bold block text-[10px] uppercase">Pending</span>
                  <span className="text-base font-black text-rose-800">{stats.pendingTopics}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── OVERVIEW LIST OF ALL COURSE PLANS ────────────────────────────────
  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Course Plans &amp; Action Plans
            </h1>
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
              isSuperAdmin
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}>
              {isSuperAdmin ? 'Downloadable' : 'View Only'}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            {studentMode
              ? 'View syllabus action plans and portion completion progress for your attending subjects (read-only access).'
              : isHod
                ? `View course plans and portion completion progress for the ${hodDepartment} department (read-only access).`
              : isSuperAdmin
                ? 'Review faculty syllabus action plans, monitor portion completion across departments, and download official PDF copies.'
                : 'View faculty syllabus action plans and portion completion progress across all departments (read-only access).'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={fetchData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Course Plans</p>
            <p className="text-xl font-black text-slate-900">{overviewStats.total}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Completed Plans</p>
            <p className="text-xl font-black text-emerald-700">{overviewStats.completed}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">In Progress</p>
            <p className="text-xl font-black text-amber-700">{overviewStats.inProgress}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Avg Portion Done</p>
            <p className="text-xl font-black text-indigo-700">{overviewStats.avgCompletion}%</p>
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      {!studentMode && (
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by subject, code, faculty name, staff ID, or department..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
            <Filter className="w-3.5 h-3.5" />
            <span>Filters:</span>
          </div>

          {!studentMode && (
            <select
              value={selectedDept}
              onChange={(e) => {
                setSelectedDept(e.target.value);
                setSelectedStaff('All Staff');
              }}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              {!isHod && <option value="All Departments">All Departments</option>}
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
            <option value="All Years">All Academic Years</option>
            {academicYearOptions.map((yr) => (
              <option key={yr} value={yr}>{yr}</option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value="All">All Statuses</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
            <option value="Pending">Pending</option>
          </select>
        </div>
      </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-semibold text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* Course Plans Grid */}
      {loading ? (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-16 text-center text-slate-400 text-xs font-semibold">
          Loading course plans...
        </div>
      ) : filteredPlans.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-14 text-center space-y-2">
          <Layers className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="text-sm font-extrabold text-slate-700">No Course Plans Found</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {plans.length === 0
              ? (studentMode
                  ? 'Course plans for your attending subjects will appear here once your faculty create and save their syllabus action plans.'
                  : 'Faculty course plans will appear here once staff members create and save their syllabus action plans.')
              : 'No course plans match your current search or filter criteria.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredPlans.map((plan) => {
            const stats = getCoursePlanStats(plan);
            const planStatus = plan.status || 'In Progress';

            return (
              <div
                key={plan._id}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100 mb-1.5">
                        <Building2 className="w-3 h-3" />
                        <span className="truncate">{plan.department || 'General'}</span>
                      </span>
                      <h3 className="text-sm font-extrabold text-slate-900 leading-snug line-clamp-2">
                        {plan.subjectName || 'Untitled Subject'}
                      </h3>
                      {plan.subjectCode && (
                        <span className="text-[11px] font-mono font-bold text-slate-500">
                          {plan.subjectCode}
                        </span>
                      )}
                    </div>

                    <span className={`shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                      planStatus === 'Completed'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : planStatus === 'Pending'
                          ? 'bg-slate-100 text-slate-600 border border-slate-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}>
                      {planStatus}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-bold text-slate-800 truncate">
                        {plan.staffName || plan.staffId || 'Faculty'}
                      </span>
                      {plan.staffId && (
                        <span className="text-[10px] font-mono text-slate-400">({plan.staffId})</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{plan.academicYear || '—'} • Year/Sem: <strong>{plan.yearSemester || '—'}</strong></span>
                    </div>
                  </div>

                  {/* Portion Progress */}
                  <div className="pt-1 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-500">
                        Portion Completion ({stats.completedTopics}/{stats.totalTopics} topics)
                      </span>
                      <span className="font-black text-indigo-700">{stats.completionPercentage}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-blue-600 to-emerald-500 rounded-full transition-all"
                        style={{ width: `${stats.completionPercentage}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Planned: <strong>{formatDuration(stats.totalPlannedMinutes / 60, { short: true }) || '--'}</strong></span>
                      <span>Executed: <strong>{formatDuration(stats.totalExecutionMinutes / 60, { short: true }) || '--'}</strong></span>
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPlan(plan);
                      setDetailTab('action_plan');
                    }}
                    className="flex-1 py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{isSuperAdmin ? 'View Plan' : 'View Only'}</span>
                  </button>

                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => downloadCoursePlanPdf(plan)}
                      title="Download Action Plan PDF"
                      className="py-2 px-3 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PDF</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
