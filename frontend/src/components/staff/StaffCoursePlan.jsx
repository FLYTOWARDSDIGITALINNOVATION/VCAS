import React, { useState, useEffect } from 'react';
import { BACKEND_URL, getKnownDepartments } from '../../apiConfig';
import {
  hoursToMinutes,
  minutesToHours,
  formatDuration,
  normalizeDateValue,
  formatDateForPrint,
  getTopicPlannedDates,
  formatTopicPlannedDates,
  getTopicExecutionDates,
  formatTopicExecutionDates
} from '../../utils/coursePlanUtils';
import {
  Calendar,
  BookOpen,
  Plus,
  Trash2,
  Save,
  Printer,
  FileSpreadsheet,
  CheckCircle2,
  Clock,
  AlertCircle,
  HelpCircle,
  Sparkles,
  Layers,
  ChevronDown,
  CheckSquare,
  BarChart3,
  TrendingUp,
  CircleDot
} from 'lucide-react';

const API_BASE = BACKEND_URL;

const hasInvalidTopicDates = (topics) => topics.some(topic =>
  getTopicPlannedDates(topic).some(value => {
    const date = String(value || '').trim();
    return date !== '' && !normalizeDateValue(date);
  }) ||
  getTopicExecutionDates(topic).some(value => {
    const date = String(value || '').trim();
    return date !== '' && !normalizeDateValue(date);
  })
);

function PlanDateInput({ value, onChange, ariaLabel, className = '' }) {
  const normalizedValue = normalizeDateValue(value);
  const displayValue = normalizedValue ? formatDateForPrint(normalizedValue) : (value || '');
  const [draft, setDraft] = useState(displayValue);

  useEffect(() => {
    setDraft(displayValue);
  }, [displayValue]);

  return (
    <div className={`flex items-center justify-center gap-1 ${className}`}>
      <input
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          const typedValue = draft.trim();
          const normalized = normalizeDateValue(typedValue);
          onChange(typedValue ? (normalized || typedValue) : '');
          if (normalized) setDraft(formatDateForPrint(normalized));
        }}
        placeholder="DD.MM.YYYY"
        aria-label={ariaLabel}
        className="min-w-0 w-full p-1 bg-transparent border-0 font-semibold text-center text-sm focus:ring-1 focus:ring-blue-500 rounded"
      />
      <span className="relative w-5 h-5 shrink-0 print:hidden" title="Select date from calendar">
        <Calendar className="w-4 h-4 absolute inset-0 m-auto text-slate-500 pointer-events-none" />
        <input
          type="date"
          value={normalizedValue}
          aria-label={`Choose ${ariaLabel.toLowerCase()}`}
          onChange={(e) => {
            onChange(e.target.value);
            setDraft(e.target.value ? formatDateForPrint(e.target.value) : '');
          }}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
      </span>
    </div>
  );
}

// Compact Hrs / Min input used inside the action plan table
function DurationInput({ value, onChange, ariaLabel }) {
  const totalMinutes = hoursToMinutes(value);
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;

  const emit = (nextHrs, nextMins) => {
    const safeHrs = Math.max(0, Number(nextHrs) || 0);
    const safeMins = Math.min(59, Math.max(0, Number(nextMins) || 0));
    onChange(minutesToHours(safeHrs * 60 + safeMins));
  };

  return (
    <div className="flex items-center justify-center gap-0.5 print:hidden">
      <input
        type="number"
        min="0"
        max="99"
        inputMode="numeric"
        value={hrs === 0 ? '' : hrs}
        placeholder="0"
        aria-label={`${ariaLabel} hours`}
        title="Hours"
        onChange={(e) => emit(e.target.value === '' ? 0 : parseInt(e.target.value, 10), mins)}
        className="w-7 p-0.5 bg-transparent border-0 font-bold text-center text-sm focus:ring-1 focus:ring-blue-500 rounded [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
      />
      <span className="text-[9px] font-bold text-slate-500">h</span>
      <input
        type="number"
        min="0"
        max="59"
        inputMode="numeric"
        value={mins === 0 ? '' : mins}
        placeholder="0"
        aria-label={`${ariaLabel} minutes`}
        title="Minutes"
        onChange={(e) => emit(hrs, e.target.value === '' ? 0 : parseInt(e.target.value, 10))}
        className="w-7 p-0.5 bg-transparent border-0 font-semibold text-center text-sm focus:ring-1 focus:ring-blue-500 rounded [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
      />
      <span className="text-[9px] font-bold text-slate-500">m</span>
    </div>
  );
}

export default function StaffCoursePlan({ staffUser }) {
  const staffId = staffUser?.staffId || staffUser?._id || staffUser?.id || staffUser?.username || 'STF001';
  const staffName = staffUser?.name || staffUser?.fullName || 'Faculty Member';
  const department = staffUser?.department || staffUser?.dept || 'Computer Science';
  const isHod = Boolean(
    staffUser?.isHod ||
    String(staffUser?.role || '').toUpperCase().includes('HOD') ||
    String(staffUser?.designation || '').toUpperCase().includes('HOD')
  );

  const [activeTab, setActiveTab] = useState('course_plan'); // 'course_plan' | 'portion_completion'
  const [coursePlans, setCoursePlans] = useState([]);
  const [departments, setDepartments] = useState(() => getKnownDepartments());
  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/api/departments`)
      .then(res => res.ok ? res.json() : null)
      .then(json => {
        if (active && json?.success && Array.isArray(json.data)) {
          const names = json.data.map(d => d.name).filter(Boolean);
          if (names.length) setDepartments(names);
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);
  const [selectedPlanId, setSelectedPlanId] = useState('NEW');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const selectedPlan = coursePlans.find(plan => plan._id === selectedPlanId);
  const canEditSelectedPlan = selectedPlanId === 'NEW' || !isHod ||
    String(selectedPlan?.staffId || '').trim().toUpperCase() === String(staffId || '').trim().toUpperCase();

  // Clean empty plan state - boxes start completely empty for staff to add
  const createEmptyPlan = () => ({
    academicYear: '2026-2027',
    yearSemester: 'I / I',
    subjectName: '',
    subjectCode: '',
    department: department,
    status: 'In Progress',
    topics: [
      {
        sNo: 1,
        plannedDate: '',
        plannedDates: [''],
        noOfHours: '',
        topic: '',
        executionDate: '',
        executionDates: [''],
        executionHours: '',
        deviation: '',
        sign: 'Pending',
        status: 'Pending'
      }
    ]
  });

  const [planForm, setPlanForm] = useState(createEmptyPlan());

  const loadPlanIntoState = (plan) => {
    if (!plan) return;
    setSelectedPlanId(plan._id);
    try {
      localStorage.setItem(`vcas_course_plan_${staffId}`, plan._id);
    } catch (e) {}

    setPlanForm({
      academicYear: plan.academicYear || '2026-2027',
      yearSemester: plan.yearSemester || 'I / I',
      subjectName: plan.subjectName || '',
      subjectCode: plan.subjectCode || '',
      department: plan.department || department,
      status: plan.status || 'In Progress',
      topics: (plan.topics && plan.topics.length > 0)
        ? plan.topics.map(t => ({
            sNo: t.sNo,
            plannedDate: normalizeDateValue(t.plannedDate),
            plannedDates: (Array.isArray(t.plannedDates) && t.plannedDates.length > 0)
              ? t.plannedDates.map(normalizeDateValue)
              : (normalizeDateValue(t.plannedDate) ? [normalizeDateValue(t.plannedDate)] : ['']),
            noOfHours: t.noOfHours ?? '',
            topic: t.topic || '',
            executionDate: normalizeDateValue(t.executionDate),
            executionDates: (Array.isArray(t.executionDates) && t.executionDates.length > 0)
              ? t.executionDates.map(normalizeDateValue)
              : (normalizeDateValue(t.executionDate) ? [normalizeDateValue(t.executionDate)] : ['']),
            executionHours: t.executionHours ?? '',
            deviation: t.deviation || '',
            sign: t.sign || t.status || 'Pending',
            status: t.status || t.sign || 'Pending'
          }))
        : [{ sNo: 1, plannedDate: '', plannedDates: [''], noOfHours: '', topic: '', executionDate: '', executionDates: [''], executionHours: '', deviation: '', sign: 'Pending', status: 'Pending' }]
    });
  };

  // Fetch all plans for this faculty
  const fetchPlans = async (targetIdToSelect) => {
    try {
      setLoading(true);
      const res = await fetch(
        isHod
          ? `${API_BASE}/api/course-plans?department=${encodeURIComponent(department)}`
          : `${API_BASE}/api/course-plans/${staffId}`
      );
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setCoursePlans(data.data);
        if (data.data.length > 0) {
          const cachedPlanId = targetIdToSelect || localStorage.getItem(`vcas_course_plan_${staffId}`) || selectedPlanId;
          const matchedPlan = data.data.find(p => p._id === cachedPlanId);
          if (matchedPlan) {
            loadPlanIntoState(matchedPlan);
          } else if (selectedPlanId === 'NEW' && !targetIdToSelect) {
            loadPlanIntoState(data.data[0]);
          }
        }
      }
    } catch (err) {
      console.error('Failed to load course plans', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlans();
  }, [staffId, department, isHod]);

  const handleStartNewPlan = () => {
    setSelectedPlanId('NEW');
    try {
      localStorage.removeItem(`vcas_course_plan_${staffId}`);
    } catch (e) {}
    setPlanForm(createEmptyPlan());
    setSuccessMsg('');
    setErrorMsg('');
  };

  // Add Row
  const handleAddRow = () => {
    if (!canEditSelectedPlan) {
      setErrorMsg('Read-only: this course plan belongs to another faculty member.');
      return;
    }
    setPlanForm(prev => {
      const nextSNo = prev.topics.length + 1;
      return {
        ...prev,
        topics: [
          ...prev.topics,
          {
            sNo: nextSNo,
            plannedDate: '',
            plannedDates: [''],
            noOfHours: '',
            topic: '',
            executionDate: '',
            executionDates: [''],
            executionHours: '',
            deviation: '',
            sign: 'Pending',
            status: 'Pending'
          }
        ]
      };
    });
  };

  // Remove Row
  const handleRemoveRow = (index) => {
    setPlanForm(prev => {
      const updated = prev.topics.filter((_, i) => i !== index).map((t, idx) => ({
        ...t,
        sNo: idx + 1
      }));
      return { ...prev, topics: updated.length > 0 ? updated : [
        { sNo: 1, plannedDate: '', plannedDates: [''], noOfHours: '', topic: '', executionDate: '', executionDates: [''], executionHours: '', deviation: '', sign: 'Pending', status: 'Pending' }
      ]};
    });
  };

  // Update Topic Field
  const handleTopicChange = (index, field, value) => {
    if (field === 'sign' || field === 'status') {
      handleStatusChangeInActionPlan(index, value);
      return;
    }
    setPlanForm(prev => {
      const updated = [...prev.topics];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, topics: updated };
    });
  };

  const handlePlannedDateChange = (topicIndex, dateIndex, value) => {
    setPlanForm(prev => {
      const updated = [...prev.topics];
      const dates = [...getTopicPlannedDates(updated[topicIndex])];
      dates[dateIndex] = value;
      updated[topicIndex] = {
        ...updated[topicIndex],
        plannedDates: dates,
        plannedDate: dates.find(date => String(date || '').trim()) || ''
      };
      return { ...prev, topics: updated };
    });
  };

  const handleAddPlannedDate = (topicIndex) => {
    setPlanForm(prev => {
      const updated = [...prev.topics];
      const dates = [...getTopicPlannedDates(updated[topicIndex]), ''];
      updated[topicIndex] = { ...updated[topicIndex], plannedDates: dates };
      return { ...prev, topics: updated };
    });
  };

  const handleRemovePlannedDate = (topicIndex, dateIndex) => {
    setPlanForm(prev => {
      const updated = [...prev.topics];
      const dates = getTopicPlannedDates(updated[topicIndex]).filter((_, index) => index !== dateIndex);
      const nextDates = dates.length > 0 ? dates : [''];
      updated[topicIndex] = {
        ...updated[topicIndex],
        plannedDates: nextDates,
        plannedDate: nextDates.find(date => String(date || '').trim()) || ''
      };
      return { ...prev, topics: updated };
    });
  };

  const handleExecutionDateChange = (topicIndex, dateIndex, value) => {
    setPlanForm(prev => {
      const updated = [...prev.topics];
      const dates = [...getTopicExecutionDates(updated[topicIndex])];
      dates[dateIndex] = value;
      updated[topicIndex] = {
        ...updated[topicIndex],
        executionDates: dates,
        executionDate: dates.find(date => String(date || '').trim()) || ''
      };
      return { ...prev, topics: updated };
    });
  };

  const handleAddExecutionDate = (topicIndex) => {
    setPlanForm(prev => {
      const updated = [...prev.topics];
      const dates = [...getTopicExecutionDates(updated[topicIndex]), ''];
      updated[topicIndex] = { ...updated[topicIndex], executionDates: dates };
      return { ...prev, topics: updated };
    });
  };

  const handleRemoveExecutionDate = (topicIndex, dateIndex) => {
    setPlanForm(prev => {
      const updated = [...prev.topics];
      const dates = getTopicExecutionDates(updated[topicIndex]).filter((_, index) => index !== dateIndex);
      const nextDates = dates.length > 0 ? dates : [''];
      updated[topicIndex] = {
        ...updated[topicIndex],
        executionDates: nextDates,
        executionDate: nextDates.find(date => String(date || '').trim()) || ''
      };
      return { ...prev, topics: updated };
    });
  };

  // Status Change in Action Plan and Portion Completion with backend persistence
  const handleStatusChangeInActionPlan = async (index, newStatus) => {
    if (hasInvalidTopicDates(planForm.topics)) {
      setErrorMsg('Please enter valid planned and execution dates (DD.MM.YYYY or YYYY-MM-DD).');
      return;
    }

    const today = new Date();
    const dd = String(today.getDate()).padStart(2, '0');
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const yyyy = today.getFullYear();
    const todayStr = `${yyyy}-${mm}-${dd}`;

    const updatedTopics = planForm.topics.map((item, idx) => {
      if (idx !== index) return item;
      const executionDates = getTopicExecutionDates(item).filter(date => String(date || '').trim());
      const nextExecutionDate = (newStatus === 'Completed' || newStatus === 'Signed') && executionDates.length === 0 ? todayStr : (executionDates[0] || item.executionDate || '');
      return {
        ...item,
        sign: newStatus,
        status: newStatus,
        executionDate: nextExecutionDate,
        executionDates: nextExecutionDate ? [nextExecutionDate, ...executionDates.filter(date => date !== nextExecutionDate)] : [''],
        executionHours: (newStatus === 'Completed' || newStatus === 'Signed') && (!item.executionHours || Number(item.executionHours) === 0) ? (Number(item.noOfHours) || 0) : item.executionHours
      };
    });

    setPlanForm(prev => ({ ...prev, topics: updatedTopics }));

    // If an existing plan is selected, auto-save to backend immediately so reload retains it
    if (selectedPlanId && selectedPlanId !== 'NEW') {
      try {
        const sanitized = updatedTopics.map(t => ({
          ...t,
          sNo: Number(t.sNo) || 1,
          plannedDate: String(t.plannedDate || ''),
          plannedDates: getTopicPlannedDates(t).map(date => String(date || '').trim()).filter(Boolean),
          noOfHours: t.noOfHours === '' ? 0 : (Number(t.noOfHours) || 0),
          topic: String(t.topic || ''),
          executionDate: String(t.executionDate || ''),
          executionDates: getTopicExecutionDates(t).map(date => String(date || '').trim()).filter(Boolean),
          executionHours: t.executionHours === '' ? 0 : (Number(t.executionHours) || 0),
          deviation: String(t.deviation || ''),
          sign: t.sign || t.status || 'Pending',
          status: t.status || t.sign || 'Pending'
        }));
        const res = await fetch(`${API_BASE}/api/course-plans/${selectedPlanId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ topics: sanitized })
        });
        const data = await res.json();
        if (data.success) {
          setSuccessMsg(`Status updated to "${newStatus}" and saved!`);
          setTimeout(() => setSuccessMsg(''), 2500);
          setCoursePlans(prev => prev.map(p => p._id === selectedPlanId ? { ...p, topics: sanitized } : p));
        }
      } catch (err) {
        console.warn('Auto-save status failed:', err);
      }
    }
  };

  // Quick Portion Completion Status Update with automatic backend persistence
  const handleUpdatePortionStatus = async (index, newStatus) => {
    await handleStatusChangeInActionPlan(index, newStatus);
  };

  // Save / Update Plan
  const handleSavePlan = async () => {
    if (!canEditSelectedPlan) {
      setErrorMsg('Read-only: HODs can view course plans from their department but cannot edit another faculty member\'s plan.');
      return;
    }
    if (!planForm.subjectName || !planForm.subjectName.trim()) {
      setErrorMsg('Please enter the Subject Name for this Course Plan.');
      return;
    }

    if (hasInvalidTopicDates(planForm.topics)) {
      setErrorMsg('Please enter valid planned and execution dates (DD.MM.YYYY or YYYY-MM-DD).');
      return;
    }

    try {
      setSaving(true);
      setErrorMsg('');
      setSuccessMsg('');

      const sanitizedTopics = (planForm.topics && planForm.topics.length > 0)
        ? planForm.topics.map((t, idx) => ({
            sNo: Number(t.sNo) || (idx + 1),
            plannedDate: String(t.plannedDate || ''),
            plannedDates: getTopicPlannedDates(t).map(date => String(date || '').trim()).filter(Boolean),
            noOfHours: (t.noOfHours === '' || t.noOfHours === null || t.noOfHours === undefined) ? 0 : Math.max(0, Number(t.noOfHours) || 0),
            topic: String(t.topic || ''),
            executionDate: String(t.executionDate || ''),
            executionDates: getTopicExecutionDates(t).map(date => String(date || '').trim()).filter(Boolean),
            executionHours: (t.executionHours === '' || t.executionHours === null || t.executionHours === undefined) ? 0 : Math.max(0, Number(t.executionHours) || 0),
            deviation: String(t.deviation || ''),
            sign: t.sign || t.status || 'Pending',
            status: t.status || t.sign || 'Pending'
          }))
        : [{ sNo: 1, plannedDate: '', plannedDates: [''], noOfHours: 0, topic: '', executionDate: '', executionDates: [''], executionHours: 0, deviation: '', sign: 'Pending', status: 'Pending' }];

      const payload = {
        staffId: staffId || 'STF001',
        staffName: staffName || 'Faculty Member',
        department: planForm.department || department,
        subjectName: planForm.subjectName.trim(),
        subjectCode: (planForm.subjectCode || '').trim(),
        academicYear: planForm.academicYear || '2026-2027',
        yearSemester: planForm.yearSemester || 'I / I',
        status: planForm.status || 'In Progress',
        topics: sanitizedTopics
      };

      const isNew = selectedPlanId === 'NEW';
      const endpoint = isNew ? `${API_BASE}/api/course-plans` : `${API_BASE}/api/course-plans/${selectedPlanId}`;
      const method = isNew ? 'POST' : 'PUT';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok && data.success) {
        setSuccessMsg(isNew ? 'Course Plan created and saved!' : 'Course Plan updated successfully!');
        const savedId = (data.data && data.data._id) ? data.data._id : selectedPlanId;
        setSelectedPlanId(savedId);
        try {
          localStorage.setItem(`vcas_course_plan_${staffId}`, savedId);
        } catch (e) {}
        await fetchPlans(savedId);
      } else {
        setErrorMsg(data.message || `Failed to save Course Plan (Status: ${res.status})`);
      }
    } catch (err) {
      console.error('Course plan save error:', err);
      setErrorMsg('Server connection error. Please ensure the backend server is active.');
    } finally {
      setSaving(false);
    }
  };

  // Delete Plan
  const handleDeletePlan = async () => {
    if (selectedPlanId === 'NEW') return;
    if (!canEditSelectedPlan) {
      setErrorMsg('Read-only: this course plan cannot be deleted.');
      return;
    }
    if (!window.confirm(`Are you sure you want to delete the Course Plan for "${planForm.subjectName}"?`)) return;

    try {
      setLoading(true);
      const res = await fetch(`${API_BASE}/api/course-plans/${selectedPlanId}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setSuccessMsg('Course Plan removed.');
        try {
          localStorage.removeItem(`vcas_course_plan_${staffId}`);
        } catch (e) {}
        handleStartNewPlan();
        await fetchPlans();
      }
    } catch (err) {
      setErrorMsg('Could not delete course plan.');
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const totalPlannedMinutes = planForm.topics.reduce((sum, t) => sum + hoursToMinutes(t.noOfHours), 0);
  const totalExecutionMinutes = planForm.topics.reduce((sum, t) => sum + hoursToMinutes(t.executionHours), 0);
  
  // Portion Completion Metrics
  const totalTopics = planForm.topics.filter(t => t.topic.trim()).length || planForm.topics.length;
  const completedTopics = planForm.topics.filter(t => t.sign === 'Completed' || t.sign === 'Signed').length;
  const inProgressTopics = planForm.topics.filter(t => t.sign === 'In Progress').length;
  const pendingTopics = Math.max(0, totalTopics - completedTopics - inProgressTopics);
  const completionPercentage = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 print:max-w-none print:p-0 print:space-y-0">
      <style>{`
        @media print {
          aside, header, nav, #staff-sidebar, .sidebar {
            display: none !important;
          }
          body, #root, #staff-content-scroll-container, .h-screen {
            height: auto !important;
            overflow: visible !important;
            background: white !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          #staff-content-scroll-container > main {
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
            padding: 0 !important;
          }
          .action-plan-print-area {
            width: 100% !important;
            max-width: none !important;
            break-inside: auto;
          }
          .action-plan-heading {
            padding-bottom: 0.35rem !important;
            margin-bottom: 0.45rem !important;
          }
          .action-plan-heading h2 {
            font-size: 11pt !important;
            line-height: 1.2 !important;
          }
          .action-plan-heading p {
            font-size: 8pt !important;
            line-height: 1.15 !important;
          }
          .action-plan-metadata {
            gap: 0.2rem 0.5rem !important;
            padding: 0.35rem !important;
            margin-bottom: 0.45rem !important;
            border-radius: 0.25rem !important;
          }
          .action-plan-metadata > div,
          .action-plan-metadata > div > span,
          .action-plan-metadata input,
          .action-plan-metadata select {
            min-height: 0 !important;
            font-size: 8pt !important;
            line-height: 1.15 !important;
          }
          .action-plan-table-scroll {
            overflow: visible !important;
            border: 0 !important;
            border-radius: 0 !important;
            margin-bottom: 0 !important;
          }
          .action-plan-signature-column {
            display: table-cell !important;
            width: 11% !important;
            overflow-wrap: anywhere !important;
          }
          .action-plan-table {
            width: 100% !important;
            table-layout: fixed;
            border-collapse: collapse !important;
          }
          .action-plan-table th,
          .action-plan-table td {
            border: 1px solid #0f172a !important;
            padding: 0.15rem 0.25rem !important;
            font-size: 8pt !important;
            line-height: 1.15 !important;
            overflow-wrap: anywhere !important;
          }
          .action-plan-table th:nth-child(4),
          .action-plan-table td:nth-child(4) {
            width: 24% !important;
          }
          .action-plan-table th:nth-child(7),
          .action-plan-table td:nth-child(7) {
            width: 13% !important;
          }
          .action-plan-table th:nth-child(8),
          .action-plan-table td:nth-child(8) {
            width: 11% !important;
          }
          .action-plan-table .action-plan-actions-column {
            width: 0 !important;
            padding-left: 0 !important;
            padding-right: 0 !important;
            border: 0 !important;
            overflow: hidden;
          }
          .action-plan-table textarea {
            height: 2rem !important;
            min-height: 2rem !important;
            resize: none !important;
            overflow: hidden !important;
            font-size: 10pt !important;
            line-height: 1.2 !important;
          }
          .action-plan-table tbody tr {
            break-inside: avoid;
            page-break-inside: avoid;
          }
          .action-plan-signatures {
            display: grid !important;
            grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
            position: static !important;
            visibility: visible !important;
            color: #0f172a !important;
            break-inside: avoid;
            page-break-inside: avoid;
            gap: 1rem !important;
            margin-top: 2.75rem !important;
            padding-top: 1rem !important;
            min-height: 5rem !important;
          }
          .action-plan-signatures > div {
            display: block !important;
            text-align: center !important;
            visibility: visible !important;
            color: #0f172a !important;
            border: 0 !important;
            min-height: 4.5rem !important;
            padding: 0 !important;
          }
          .action-plan-signature-line {
            display: block !important;
            width: 3rem !important;
            border-top: 1px solid #0f172a !important;
            margin: 0 auto 0.2rem !important;
          }
          .action-plan-status-select {
            width: 100% !important;
            min-width: 0 !important;
            max-width: 100% !important;
            padding-left: 0.2rem !important;
            padding-right: 0.2rem !important;
            font-size: 8pt !important;
          }
          @page {
            size: portrait;
            margin: 8mm;
          }
        }
      `}</style>
      {/* Top Banner & Control Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-slate-200/90 shadow-sm print:hidden">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-3 py-0.5 rounded-full text-[11px] font-black bg-blue-50 text-blue-700 border border-blue-200">
              ACADEMIC ACTION PLAN
            </span>
            <span className="text-xs text-slate-400 font-bold">•</span>
            <span className="text-xs font-semibold text-slate-500">Date, Topic, Hours</span>
          </div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-blue-600" />
            Course Plan & Portion Completion
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {isHod
              ? `View all course plans in ${department} and manage your own course plans`
              : 'Manage semester syllabus action plans and track real-time topic portion completion status'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          {/* Plan Selector */}
          <div className="relative min-w-[200px]">
            <select
              value={selectedPlanId}
              onChange={(e) => {
                const val = e.target.value;
                if (val === 'NEW') {
                  handleStartNewPlan();
                } else {
                  const found = coursePlans.find(p => p._id === val);
                  if (found) loadPlanIntoState(found);
                }
              }}
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold py-2.5 px-3 rounded-xl focus:bg-white focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="NEW">+ Create New Course Plan</option>
              {coursePlans.map(plan => (
                <option key={plan._id} value={plan._id}>
                  {plan.subjectName} ({plan.yearSemester}){isHod ? ` - ${plan.staffName || plan.staffId || 'Faculty'}` : ''}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleStartNewPlan}
            className="px-3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
          >
            <Printer className="w-4 h-4 text-slate-600" />
            Print Plan
          </button>

          {canEditSelectedPlan && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSavePlan}
              className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer shadow-md shadow-blue-500/20 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Plan'}
            </button>
          )}
          {isHod && !canEditSelectedPlan && (
            <span className="px-3 py-2.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-700 text-xs font-black">
              View Only
            </span>
          )}
        </div>
      </div>

      {/* Tabs: Course Plan Register vs Portion Completion Tracker */}
      <div className="flex gap-2 p-1.5 bg-slate-100/90 rounded-2xl border border-slate-200 print:hidden w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('course_plan')}
          className={`py-2 px-4 rounded-xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === 'course_plan'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Course Plan (Action Plan)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('portion_completion')}
          className={`py-2 px-4 rounded-xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === 'portion_completion'
              ? 'bg-[#0f1e3c] text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span>Portion Completion Status ({completionPercentage}%)</span>
        </button>
      </div>

      {/* Notifications */}
      {errorMsg && (
        <div className="p-3.5 bg-red-50 text-red-700 border border-red-200 rounded-2xl text-xs font-semibold flex items-center gap-2 print:hidden animate-fadeIn">
          <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-2xl text-xs font-semibold flex items-center gap-2 print:hidden animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────── */}
      {/* VIEW 1: OFFICIAL ACTION PLAN / COURSE PLAN (DATE, TOPIC, HRS)   */}
      {/* ─────────────────────────────────────────────────────────────── */}
      {activeTab === 'course_plan' && (
        <div className={`action-plan-print-area bg-white rounded-3xl border border-slate-300 p-6 sm:p-10 shadow-lg text-slate-900 print:border-none print:shadow-none print:p-0 ${canEditSelectedPlan ? '' : 'pointer-events-none opacity-95'}`}>
          
          {/* Header Block matching the Physical Register */}
          <div className="action-plan-heading text-center border-b-2 border-slate-900 pb-5 mb-5 space-y-1">
            <h2 className="text-base sm:text-xl font-black uppercase tracking-wider text-slate-900">
              VIVEKANANDA COLLEGE OF ARTS AND SCIENCE
            </h2>
            <p className="text-xs sm:text-sm font-bold uppercase tracking-wide text-slate-800">
              VELLALANKULAM – 627856
            </p>
            <p className="text-xs sm:text-sm font-black uppercase tracking-wide text-blue-900">
              DEPARTMENT OF {planForm.department || department}
            </p>
            <div className="pt-2">
              <span className="inline-block px-4 py-1 border-2 border-slate-900 rounded-lg text-sm sm:text-base font-extrabold tracking-widest uppercase bg-slate-50">
                ACTION PLAN
              </span>
            </div>
          </div>

          {/* Metadata Grid */}
          <div className="action-plan-metadata grid grid-cols-1 md:grid-cols-2 gap-y-3.5 gap-x-6 text-sm font-semibold border-2 border-slate-900 rounded-xl p-4 sm:p-5 mb-6 bg-slate-50/50">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-slate-900 min-w-[150px] text-sm sm:text-base">Name of the Faculty:</span>
              <span className="font-black text-blue-950 uppercase text-sm sm:text-base">{staffName}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-slate-900 min-w-[140px] text-sm sm:text-base">Academic Year:</span>
              <input
                type="text"
                value={planForm.academicYear}
                onChange={(e) => setPlanForm({ ...planForm, academicYear: e.target.value })}
                placeholder="2026-2027"
                className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-bold w-40 focus:outline-none focus:border-blue-600 print:border-none print:p-0"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-slate-900 min-w-[150px] text-sm sm:text-base">Subject Name:</span>
              <input
                type="text"
                required
                value={planForm.subjectName}
                onChange={(e) => setPlanForm({ ...planForm, subjectName: e.target.value })}
                placeholder="Enter Subject Name..."
                className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-bold flex-1 focus:outline-none focus:border-blue-600 print:border-none print:p-0"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-slate-900 min-w-[140px] text-sm sm:text-base">Year / Semester:</span>
              <input
                type="text"
                value={planForm.yearSemester}
                onChange={(e) => setPlanForm({ ...planForm, yearSemester: e.target.value })}
                placeholder="I / I"
                className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-bold w-32 focus:outline-none focus:border-blue-600 print:border-none print:p-0"
              />
            </div>
            <div className="flex items-center gap-2 print:hidden">
              <span className="font-extrabold text-slate-900 min-w-[150px] text-sm sm:text-base">Plan Status:</span>
              <select
                value={planForm.status || 'In Progress'}
                onChange={(e) => setPlanForm({ ...planForm, status: e.target.value })}
                className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-bold text-slate-800 focus:outline-none focus:border-blue-600 print:border-none print:p-0 cursor-pointer"
              >
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Pending">Pending</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-slate-900 min-w-[140px] text-sm sm:text-base">Department:</span>
              <select
                aria-label="Department"
                value={planForm.department || ''}
                onChange={(e) => setPlanForm({ ...planForm, department: e.target.value })}
                className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-bold min-w-0 flex-1 focus:outline-none focus:border-blue-600 print:border-none print:p-0 cursor-pointer"
              >
                {Array.from(new Set([...departments, department, planForm.department].filter(Boolean))).sort().map(name => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Action Plan Table Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3 print:hidden">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-slate-700">Course Plan Topics:</span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-blue-100 text-blue-800">
                {planForm.topics.length} Entries
              </span>
              <span className="text-xs font-medium text-slate-500">
                ({completedTopics} Completed, {inProgressTopics} In Progress, {pendingTopics} Pending)
              </span>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleSavePlan}
              className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer shadow-xs disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Plan'}
            </button>
          </div>

          {/* ── COURSE PLAN TABLE (DATE, TOPIC, HRS) ───────────────── */}
          <div className="action-plan-table-scroll overflow-x-auto rounded-xl border-2 border-slate-900 mb-6">
            <table className="action-plan-table w-full border-collapse text-left text-sm">
              <thead>
                <tr className="bg-slate-100 text-slate-900 font-extrabold border-b-2 border-slate-900 uppercase tracking-tight text-sm text-center">
                  <th className="py-2.5 px-2 border-r border-slate-400 w-12">S.No</th>
                  <th className="py-2.5 px-3 border-r border-slate-400 w-28">Planned Dates</th>
                  <th className="py-2.5 px-2 border-r border-slate-400 w-24">
                    No. Of Hours
                    <span className="block text-[10px] font-bold normal-case text-slate-500">(Hrs / Min)</span>
                  </th>
                  <th className="py-2.5 px-4 border-r border-slate-400 text-left">TOPIC</th>
                  <th className="py-2.5 px-3 border-r border-slate-400 w-28">Execution Dates</th>
                  <th className="py-2.5 px-2 border-r border-slate-400 w-24">
                    No. Of Hours
                    <span className="block text-[10px] font-bold normal-case text-slate-500">(Hrs / Min)</span>
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-400 w-36">DEVIATION</th>
                  <th className="action-plan-signature-column py-2.5 px-3 border-r border-slate-400 w-32">STATUS</th>
                  <th className="action-plan-actions-column py-2.5 px-2 w-12"><span className="print:hidden">Action</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300 font-medium">
                {planForm.topics.map((t, idx) => (
                  <tr key={idx} className="hover:bg-blue-50/40 transition-colors">
                    {/* S.No */}
                    <td className="py-2 px-2 text-center font-bold border-r border-slate-300 bg-slate-50/50 text-sm">
                      {t.sNo || idx + 1}
                    </td>

                    {/* Planned Date */}
                    <td className="py-1 px-2 border-r border-slate-300">
                      <span className="hidden print:block font-semibold text-center text-sm">{formatTopicPlannedDates(t)}</span>
                      <div className="print:hidden space-y-1">
                        {getTopicPlannedDates(t).map((date, dateIndex) => (
                          <div key={dateIndex} className="flex items-center justify-center gap-1">
                            <PlanDateInput
                              value={date || ''}
                              onChange={(value) => handlePlannedDateChange(idx, dateIndex, value)}
                              ariaLabel={`planned date ${dateIndex + 1} for row ${idx + 1}`}
                              className="min-w-[112px]"
                            />
                            {getTopicPlannedDates(t).length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemovePlannedDate(idx, dateIndex)}
                                title="Remove date"
                                className="p-1 text-red-500 hover:bg-red-50 rounded"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => handleAddPlannedDate(idx)}
                          title="Add another planned date"
                          className="mx-auto flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold text-blue-600 hover:bg-blue-50 rounded"
                        >
                          <Plus className="w-3 h-3" />
                          Add Date
                        </button>
                      </div>
                    </td>

                    {/* Planned No. Of Hours */}
                    <td className="py-1 px-1 border-r border-slate-300 text-center">
                      <span className="hidden print:inline-block font-bold text-sm">{formatDuration(t.noOfHours) || '--'}</span>
                      <DurationInput
                        value={t.noOfHours}
                        onChange={(val) => handleTopicChange(idx, 'noOfHours', val)}
                        ariaLabel={`Planned duration for row ${idx + 1}`}
                      />
                    </td>

                    {/* TOPIC */}
                    <td className="py-1 px-3 border-r border-slate-300">
                      <span className="hidden print:block w-full font-semibold text-[10pt] leading-relaxed">
                        {t.topic || '--'}
                      </span>
                      <textarea
                        rows={2}
                        value={t.topic}
                        onChange={(e) => handleTopicChange(idx, 'topic', e.target.value)}
                        placeholder=""
                        className="w-full p-1.5 bg-transparent border-0 font-semibold text-lg leading-relaxed focus:ring-1 focus:ring-blue-500 rounded resize-y print:hidden"
                      />
                    </td>

                    {/* Execution Date */}
                    <td className="py-1 px-2 border-r border-slate-300">
                      <span className="hidden print:block font-semibold text-center text-sm">{formatTopicExecutionDates(t)}</span>
                      <div className="print:hidden space-y-1">
                        {getTopicExecutionDates(t).map((date, dateIndex) => (
                          <div key={dateIndex} className="flex items-center justify-center gap-1">
                            <PlanDateInput
                              value={date || ''}
                              onChange={(value) => handleExecutionDateChange(idx, dateIndex, value)}
                              ariaLabel={`execution date ${dateIndex + 1} for row ${idx + 1}`}
                              className="min-w-[112px]"
                            />
                            {getTopicExecutionDates(t).length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveExecutionDate(idx, dateIndex)}
                                title="Remove execution date"
                                className="p-1 text-red-500 hover:bg-red-50 rounded"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => handleAddExecutionDate(idx)}
                          title="Add another execution date"
                          className="mx-auto flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold text-blue-600 hover:bg-blue-50 rounded"
                        >
                          <Plus className="w-3 h-3" />
                          Add Date
                        </button>
                      </div>
                    </td>

                    {/* Execution Hours */}
                    <td className="py-1 px-1 border-r border-slate-300 text-center">
                      <span className="hidden print:inline-block font-semibold text-sm">{formatDuration(t.executionHours) || '--'}</span>
                      <DurationInput
                        value={t.executionHours}
                        onChange={(val) => handleTopicChange(idx, 'executionHours', val)}
                        ariaLabel={`Execution duration for row ${idx + 1}`}
                      />
                    </td>

                    {/* DEVIATION */}
                    <td className="py-1 px-2 border-r border-slate-300">
                      <input
                        type="text"
                        value={t.deviation}
                        onChange={(e) => handleTopicChange(idx, 'deviation', e.target.value)}
                        placeholder=""
                        className="w-full p-1 bg-transparent border-0 text-slate-700 text-sm focus:ring-1 focus:ring-blue-500 rounded"
                      />
                    </td>

                    {/* SIGNATURE / STATUS */}
                    <td className="action-plan-signature-column py-1 px-2 border-r border-slate-300 text-center">
                      <span className="hidden print:block font-bold text-sm">
                        {t.sign || t.status || 'Pending'}
                      </span>
                      <select
                        value={t.sign || t.status || 'Pending'}
                        onChange={(e) => handleTopicChange(idx, 'sign', e.target.value)}
                        aria-label={`Signature status for row ${idx + 1}`}
                        className="action-plan-status-select print:hidden w-full p-1 bg-transparent border-0 text-sm font-bold text-center focus:ring-1 focus:ring-blue-500 rounded cursor-pointer"
                      >
                        <option value="Pending">Pending</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                        <option value="Signed">Signed</option>
                      </select>
                    </td>

                    {/* Delete Row Button */}
                    <td className="action-plan-actions-column py-1 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(idx)}
                        className="text-slate-400 hover:text-red-600 p-1 rounded-lg transition-colors cursor-pointer print:hidden"
                        title="Remove row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}

                {/* Total Summary Row */}
                <tr className="bg-slate-100 font-extrabold border-t-2 border-slate-900 text-slate-900">
                  <td colSpan={2} className="py-2.5 px-3 text-right uppercase tracking-wider border-r border-slate-400">
                    Total Planned Hours:
                  </td>
                  <td className="py-2.5 px-2 text-center border-r border-slate-400 text-blue-900 font-black">
                    {totalPlannedMinutes > 0 ? formatDuration(totalPlannedMinutes / 60) : '--'}
                  </td>
                  <td className="py-2.5 px-3 text-right uppercase tracking-wider border-r border-slate-400">
                    Total Executed Hours:
                  </td>
                  <td className="border-r border-slate-400"></td>
                  <td className="py-2.5 px-2 text-center border-r border-slate-400 text-emerald-900 font-black">
                    {totalExecutionMinutes > 0 ? formatDuration(totalExecutionMinutes / 60) : '--'}
                  </td>
                  <td colSpan={2} className="py-2.5 px-3 text-xs text-slate-500 italic">
                    {totalExecutionMinutes >= totalPlannedMinutes && totalPlannedMinutes > 0 ? '✓ Syllabus fully executed on schedule' : totalPlannedMinutes > 0 ? `Pending execution: ${formatDuration(Math.max(0, totalPlannedMinutes - totalExecutionMinutes) / 60)}` : ''}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Action Buttons: Add Topic & Save Plan on Course Plan side */}
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden mb-6">
            {canEditSelectedPlan && (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleAddRow}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer border border-slate-300 shadow-xs"
                >
                  <Plus className="w-4 h-4 text-blue-600" />
                  Add Topic Entry
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSavePlan}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer shadow-md shadow-blue-500/25 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Save Course Plan (Action Plan)'}
                </button>
              </div>
            )}

            {selectedPlanId !== 'NEW' && canEditSelectedPlan && (
              <button
                type="button"
                onClick={handleDeletePlan}
                className="text-xs text-red-600 hover:text-red-700 font-bold flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-red-50 transition-all cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete This Plan
              </button>
            )}
          </div>

          {/* Signature Footer matching Register */}
          <div className="action-plan-signatures grid grid-cols-3 gap-6 pt-12 text-center text-xs sm:text-sm font-extrabold text-slate-900 uppercase">
            <div>
              <span className="action-plan-signature-line block w-16 border-t border-slate-900 mb-2 mx-auto" aria-hidden="true" />
              <span className="block">Signature of Faculty</span>
            </div>
            <div>
              <span className="action-plan-signature-line block w-16 border-t border-slate-900 mb-2 mx-auto" aria-hidden="true" />
              <span className="block">Head of Department (HOD)</span>
            </div>
            <div>
              <span className="action-plan-signature-line block w-16 border-t border-slate-900 mb-2 mx-auto" aria-hidden="true" />
              <span className="block">Principal</span>
            </div>
          </div>

        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────── */}
      {/* VIEW 2: PORTION COMPLETION TRACKER & STATUS UPDATE              */}
      {/* ─────────────────────────────────────────────────────────────── */}
      {activeTab === 'portion_completion' && (
        <div className={`space-y-6 ${canEditSelectedPlan ? '' : 'pointer-events-none opacity-95'}`}>
          {/* Progress Overview Card */}
          <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
              <div>
                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-indigo-600" />
                  Syllabus Portion Completion Overview
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Subject: <span className="font-bold text-slate-800">{planForm.subjectName || 'Current Plan'}</span> • Year/Sem: <span className="font-bold text-slate-800">{planForm.yearSemester}</span>
                </p>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-2xl font-black text-indigo-600">{completionPercentage}%</span>
                <span className="text-xs font-bold text-slate-400">Completed</span>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="w-full bg-slate-100 rounded-full h-3.5 overflow-hidden mb-4 p-0.5 border border-slate-200">
              <div
                className="bg-gradient-to-r from-blue-600 via-indigo-600 to-emerald-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, completionPercentage))}%` }}
              />
            </div>

            {/* Metrics Chips */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-center">
                <span className="text-slate-400 font-bold block text-[10px] uppercase">Total Topics</span>
                <span className="text-base font-black text-slate-800">{totalTopics}</span>
              </div>
              <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-200 text-center">
                <span className="text-emerald-700 font-bold block text-[10px] uppercase">Completed</span>
                <span className="text-base font-black text-emerald-800">{completedTopics}</span>
              </div>
              <div className="p-3 bg-amber-50 rounded-2xl border border-amber-200 text-center">
                <span className="text-amber-700 font-bold block text-[10px] uppercase">In Progress</span>
                <span className="text-base font-black text-amber-800">{inProgressTopics}</span>
              </div>
              <div className="p-3 bg-rose-50 rounded-2xl border border-rose-200 text-center">
                <span className="text-rose-700 font-bold block text-[10px] uppercase">Pending</span>
                <span className="text-base font-black text-rose-800">{pendingTopics}</span>
              </div>
            </div>
          </div>

          {/* Interactive Portion Status Table */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h4 className="font-extrabold text-slate-900 text-sm">Topic-wise Portion Completion Status</h4>
                <p className="text-xs text-slate-400">Update status directly using the quick action buttons</p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={handleSavePlan}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Portion Status'}
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 uppercase font-black text-xs">
                  <tr>
                    <th className="py-3.5 px-4 w-12 text-center">S.No</th>
                    <th className="py-3.5 px-4">Topic / Syllabus Module</th>
                    <th className="py-3.5 px-3 text-center w-24">Planned Hrs</th>
                    <th className="py-3.5 px-3 text-center w-28">Planned Dates</th>
                    <th className="py-3.5 px-3 text-center w-28">Execution Dates</th>
                    <th className="py-3.5 px-3 text-center w-32">Status</th>
                    <th className="py-3.5 px-4 text-center w-52">Quick Status Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {planForm.topics.map((t, idx) => {
                    const isCompleted = t.sign === 'Completed' || t.sign === 'Signed';
                    const isInProgress = t.sign === 'In Progress';
                    const isPending = !isCompleted && !isInProgress;

                    return (
                      <tr key={idx} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3 px-4 text-center font-bold text-slate-600 text-sm">{t.sNo || idx + 1}</td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900 text-sm">{t.topic || <span className="text-slate-400 italic font-normal">Topic not specified</span>}</p>
                          {t.deviation && (
                            <p className="text-xs text-amber-600 font-semibold mt-0.5">Deviation: {t.deviation}</p>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-slate-800 text-sm">{formatDuration(t.noOfHours) || '--'}</td>
                        <td className="py-3 px-3 text-center font-semibold text-slate-700 text-sm">{formatTopicPlannedDates(t)}</td>
                        <td className="py-3 px-3 text-center font-semibold text-slate-700">
                          <span className="block mb-1">{formatTopicExecutionDates(t)}</span>
                          {getTopicExecutionDates(t).map((date, dateIndex) => (
                            <div key={dateIndex} className="flex items-center justify-center gap-1 mb-1">
                              <PlanDateInput
                                value={date || ''}
                                onChange={(value) => handleExecutionDateChange(idx, dateIndex, value)}
                                ariaLabel={`execution date ${dateIndex + 1} for row ${idx + 1}`}
                                className="w-32"
                              />
                              {getTopicExecutionDates(t).length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveExecutionDate(idx, dateIndex)}
                                  title="Remove execution date"
                                  className="p-1 text-red-500 hover:bg-red-50 rounded"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => handleAddExecutionDate(idx)}
                            title="Add another execution date"
                            className="mx-auto flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold text-blue-600 hover:bg-blue-50 rounded"
                          >
                            <Plus className="w-3 h-3" />
                            Add Date
                          </button>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-black uppercase ${
                            isCompleted
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : isInProgress
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}>
                            {t.sign || 'Pending'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleUpdatePortionStatus(idx, 'Completed')}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-black cursor-pointer transition-all ${
                                isCompleted
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                              }`}
                            >
                              ✓ Done
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdatePortionStatus(idx, 'In Progress')}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-black cursor-pointer transition-all ${
                                isInProgress
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200'
                              }`}
                            >
                              ⏳ In Progress
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdatePortionStatus(idx, 'Pending')}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-black cursor-pointer transition-all ${
                                isPending
                                  ? 'bg-slate-600 text-white'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                              }`}
                            >
                              Pending
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
