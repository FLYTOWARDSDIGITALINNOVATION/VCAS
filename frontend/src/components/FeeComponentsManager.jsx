import React, { useEffect, useState } from 'react';
import { API_BASE } from '../apiConfig';
import { Layers, Plus, Save, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import {
  FEE_COMPONENT_CONFIG,
  DEFAULT_COMPONENTS_BY_CATEGORY,
  getFeeComponents
} from '../utils/feeComponentUtils';

const readStoredUser = () => {
  try {
    return JSON.parse(sessionStorage.getItem('vcas_user') || '{}');
  } catch {
    return {};
  }
};

const isSuperAdminUser = (currentUser) => {
  const role = String(currentUser?.role || currentUser?.designation || '').toLowerCase();
  return currentUser?.isSuperAdmin === true ||
    ['super admin', 'superadmin', 'super-admin', 'super administrator', 'superadministrator'].includes(role) ||
    role.includes('superadmin') ||
    role.includes('super admin');
};

/**
 * Super Admin editor + Accountant read-only reference for the per-category
 * fee component catalogue (Exam / Transport / Tuition).
 */
export default function FeeComponentsManager({
  category,
  user,
  onComponentsLoaded,
  accent = 'cyan'
}) {
  const config = FEE_COMPONENT_CONFIG[category];
  const defaults = DEFAULT_COMPONENTS_BY_CATEGORY[category] || [];
  const currentUser = user || readStoredUser();
  const effectiveRole = (currentUser?.role || currentUser?.designation || 'Accountant').toString().trim();
  const isSuperAdmin = isSuperAdminUser(currentUser);

  const [components, setComponents] = useState(defaults);
  const [draft, setDraft] = useState(defaults);
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [loadError, setLoadError] = useState('');

  const loadComponents = () => {
    setLoadError('');
    fetch(`${API_BASE}/fee-structure`)
      .then(async res => {
        const json = await res.json();
        if (!res.ok || !json?.success || !json?.data) {
          throw new Error(json?.message || 'Unable to load the approved fee components.');
        }
        return json;
      })
      .then(json => {
        const list = getFeeComponents(json.data, category);
        setComponents(list);
        setDraft(list);
        if (onComponentsLoaded) onComponentsLoaded(list);
      })
      .catch(err => {
        console.error(`Unable to load ${config.sectionLabel} components:`, err);
        setLoadError(err.message || 'Unable to load the approved fee components.');
      });
  };

  useEffect(() => {
    loadComponents();
    const handleSync = () => loadComponents();
    window.addEventListener('vcas_feestructure_updated', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('vcas_feestructure_updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category]);

  const handleRowChange = (index, field, value) => {
    setDraft(prev => {
      const next = [...prev];
      next[index] = {
        ...next[index],
        [field]: field === 'amount'
          ? (value === '' ? '' : Math.max(0, parseFloat(value) || 0))
          : value
      };
      return next;
    });
  };

  const handleAddRow = () => {
    setDraft(prev => [...prev, { feeType: '', amount: 0 }]);
  };

  const handleDeleteRow = (index) => {
    setDraft(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleResetDefaults = () => {
    if (!window.confirm('Remove all fee components for this tab? Super Admin can add fresh rows afterwards.')) return;
    setDraft([]);
    setToast('Rows cleared locally. Click "Save Components" to persist the empty list.');
    setTimeout(() => setToast(''), 4000);
  };

  const handleSave = async () => {
    const seen = new Set();
    const valid = draft
      .map(item => ({
        feeType: String(item.feeType || '').trim(),
        amount: Math.max(0, Number(item.amount) || 0)
      }))
      .filter(item => {
        if (!item.feeType) return false;
        const key = item.feeType.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

    setIsSaving(true);
    try {
      const res = await fetch(`${API_BASE}/fee-structure`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          [config.feeStructureKey]: valid,
          updatedBy: currentUser?.name || 'Super Admin',
          updatedRole: effectiveRole
        })
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.message || 'Failed to save fee components.');

      setComponents(valid);
      setDraft(valid);
      if (onComponentsLoaded) onComponentsLoaded(valid);
      setToast('Fee components saved and synced with the Accountant portal.');
      setTimeout(() => setToast(''), 4000);
      window.dispatchEvent(new Event('vcas_feestructure_updated'));
    } catch (err) {
      alert(err.message || 'Unable to save fee components.');
    } finally {
      setIsSaving(false);
    }
  };

  const accentClasses = {
    cyan: { bg: 'bg-cyan-100', text: 'text-cyan-700', border: 'border-cyan-200', fill: 'bg-cyan-50/60', ring: 'focus:border-cyan-500' },
    emerald: { bg: 'bg-emerald-100', text: 'text-emerald-700', border: 'border-emerald-200', fill: 'bg-emerald-50/60', ring: 'focus:border-emerald-500' },
    blue: { bg: 'bg-blue-100', text: 'text-blue-700', border: 'border-blue-200', fill: 'bg-blue-50/60', ring: 'focus:border-blue-500' }
  }[accent] || { bg: 'bg-cyan-100', text: 'text-cyan-700', border: 'border-cyan-200', fill: 'bg-cyan-50/60', ring: 'focus:border-cyan-500' };

  return (
    <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className={`w-9 h-9 rounded-xl ${accentClasses.bg} ${accentClasses.text} flex items-center justify-center shrink-0 border ${accentClasses.border}`}>
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              {config.sectionLabel} Components
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {isSuperAdmin
                ? 'Add the fee fields accountants can pick (for example Arrear, Bus Stop / location, special fees). Each amount auto-fills in the dropdown.'
                : 'Fee fields and amounts are approved by Super Admin. Selecting one in the dropdown auto-fills the amount.'}
            </p>
          </div>
        </div>

        {isSuperAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 rounded-xl text-[11px] font-bold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl text-[11px] font-black shadow-sm cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving…' : 'Save Components'}</span>
            </button>
          </div>
        )}
      </div>

      {loadError && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700">
          {loadError} The fee dropdown may show standard options until the connection is restored.
        </p>
      )}

      {toast && (
        <div className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
          {toast}
        </div>
      )}

      {isSuperAdmin ? (
        <div className="space-y-3">
          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 text-[10px] uppercase">
                  <th className="p-2.5 w-9 text-center">#</th>
                  <th className="p-2.5">Fee Field / Particulars</th>
                  <th className="p-2.5 w-36">Amount (₹)</th>
                  <th className="p-2.5 w-12 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {draft.map((row, index) => (
                  <tr key={index} className="hover:bg-slate-50/60">
                    <td className="p-2 text-center font-bold text-slate-400">{index + 1}</td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={row.feeType}
                        onChange={e => handleRowChange(index, 'feeType', e.target.value)}
                        placeholder={category === 'transport' ? 'e.g. Bus Stop / Location' : category === 'exam' ? 'e.g. Arrear Exam Fee' : 'e.g. Arrear Tuition Fee'}
                        className={`w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-semibold ${accentClasses.ring} focus:bg-white focus:outline-none`}
                      />
                    </td>
                    <td className="p-2">
                      <div className="relative">
                        <span className="absolute left-2.5 top-2 text-slate-400 font-bold">₹</span>
                        <input
                          type="number"
                          min="0"
                          value={row.amount}
                          onChange={e => handleRowChange(index, 'amount', e.target.value)}
                          className={`w-full pl-6 pr-2 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold ${accentClasses.ring} focus:bg-white focus:outline-none font-mono`}
                        />
                      </div>
                    </td>
                    <td className="p-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleDeleteRow(index)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                        title="Delete row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            onClick={handleAddRow}
            className={`flex items-center gap-1.5 px-3 py-2 ${accentClasses.fill} hover:opacity-80 ${accentClasses.text} border-2 border-dashed ${accentClasses.border} rounded-xl text-[11px] font-bold cursor-pointer transition-all`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Add Fee Field</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {components.length === 0 && (
            <span className="text-[11px] text-slate-500 font-semibold">
              No fee fields configured yet. Super Admin will add them here.
            </span>
          )}
          {components.map((item, index) => (
            <span
              key={`${item.feeType}-${index}`}
              className="text-[10px] px-2.5 py-1 bg-white border border-slate-200 rounded-lg font-bold text-slate-700"
            >
              {item.feeType}: <strong className={accentClasses.text}>₹{Number(item.amount).toLocaleString('en-IN')}</strong>
            </span>
          ))}
          <span className="text-[10px] text-slate-400 font-semibold flex items-center gap-1 ml-1">
            <Sparkles className="w-3 h-3" /> Auto-fill enabled
          </span>
        </div>
      )}
    </div>
  );
}
