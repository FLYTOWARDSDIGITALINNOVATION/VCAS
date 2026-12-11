import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  X,
  FileText,
  Loader2,
  AlertCircle,
  Eye,
  Check,
  Search
} from 'lucide-react';
import ModalPortal from './ModalPortal';
import { API_BASE } from '../apiConfig';

const VALID_EXTENSIONS = ['.xlsx', '.xls', '.csv'];

export default function ExcelFeeUploadModal({ isOpen, onClose, onSuccess }) {
  const fileInputRef = useRef(null);

  const [selectedFiles, setSelectedFiles] = useState([]);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [previewData, setPreviewData] = useState(null);
  const [uploadResult, setUploadResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [createMissing, setCreateMissing] = useState(true);
  const [previewFilter, setPreviewFilter] = useState('all'); // all | matched | unmatched
  const [previewSearch, setPreviewSearch] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!isPreviewing && !isUploading) return undefined;
    setElapsedSeconds(0);
    const timer = setInterval(() => setElapsedSeconds(prev => prev + 1), 1000);
    return () => clearInterval(timer);
  }, [isPreviewing, isUploading]);

  const filteredPreviewRows = useMemo(() => {
    const rows = previewData?.rows || [];
    const q = previewSearch.trim().toLowerCase();
    return rows.filter(r => {
      if (previewFilter === 'matched' && !r.matchedStudent) return false;
      if (previewFilter === 'unmatched' && r.matchedStudent) return false;
      if (!q) return true;
      return (
        String(r.name || '').toLowerCase().includes(q) ||
        String(r.matchedStudent?.name || '').toLowerCase().includes(q) ||
        String(r.matchedStudent?.rollNo || '').toLowerCase().includes(q) ||
        String(r.deptRaw || r.department || '').toLowerCase().includes(q) ||
        String(r.receiptNo || '').toLowerCase().includes(q)
      );
    });
  }, [previewData, previewFilter, previewSearch]);

  if (!isOpen) return null;

  const formatBytes = (bytes) => {
    if (!bytes) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  const processSelectedFiles = async (fileList) => {
    const valid = Array.from(fileList || []).filter(f => {
      const lower = (f.name || '').toLowerCase();
      return !lower.startsWith('~$') && VALID_EXTENSIONS.some(ext => lower.endsWith(ext));
    });

    if (valid.length === 0) {
      setErrorMessage('Please select a valid Excel (.xlsx, .xls) or CSV (.csv) file.');
      return;
    }

    setErrorMessage('');
    setUploadResult(null);
    setPreviewData(null);
    setSelectedFiles(valid);
    setIsPreviewing(true);

    try {
      const formData = new FormData();
      valid.forEach(f => formData.append('files', f));

      const res = await fetch(`${API_BASE}/students/fees/preview-excel`, {
        method: 'POST',
        body: formData
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Failed to parse fee files.');
      }
      setPreviewData(json.data);
    } catch (err) {
      console.error('Fee preview error:', err);
      setErrorMessage(err.message || 'Unable to parse the selected Excel/CSV file(s).');
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      processSelectedFiles(e.target.files);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processSelectedFiles(e.dataTransfer.files);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleUploadSubmit = async () => {
    if (selectedFiles.length === 0 || !Array.isArray(previewData?.importRows)) {
      setErrorMessage('Please select Excel or CSV file(s) first.');
      return;
    }

    setIsUploading(true);
    setErrorMessage('');
    setUploadProgress(30);

    try {
      setUploadProgress(65);
      const res = await fetch(`${API_BASE}/students/fees/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assignments: previewData.importRows,
          createMissing
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Failed to import fee records.');
      }

      setUploadProgress(100);
      setUploadResult(json.data);

      try {
        localStorage.removeItem('vcas_real_fee_records');
        localStorage.removeItem('vcas_saved_fee_payments');
      } catch (_) {}

      if (onSuccess) {
        await onSuccess(json.data);
      }
    } catch (err) {
      console.error('Fee upload error:', err);
      setErrorMessage(err.message || 'Error occurred while importing fees.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleReset = () => {
    setSelectedFiles([]);
    setPreviewData(null);
    setUploadResult(null);
    setErrorMessage('');
    setUploadProgress(0);
    setPreviewFilter('all');
    setPreviewSearch('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCloseModal = () => {
    handleReset();
    onClose();
  };

  const totalSize = selectedFiles.reduce((acc, f) => acc + (f.size || 0), 0);

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
        <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">

          {/* Header */}
          <div className="px-6 py-5 bg-gradient-to-r from-emerald-600 via-teal-700 to-slate-900 text-white flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center text-white border border-white/20 shadow-inner">
                <FileSpreadsheet className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-black tracking-tight">Bulk Import Fees via Excel / CSV</h2>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide bg-emerald-400/20 text-emerald-200 border border-emerald-400/30">
                    Auto-Match
                  </span>
                </div>
                <p className="text-xs text-emerald-100/90 font-medium mt-0.5">
                  Upload fee spreadsheets (.xlsx, .xls, .csv) to fill student fee fields automatically
                </p>
              </div>
            </div>

            <button
              onClick={handleCloseModal}
              disabled={isUploading}
              className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-all cursor-pointer disabled:opacity-50"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="p-6 overflow-y-auto space-y-5 flex-1 bg-slate-50/60">

            {errorMessage && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-3 shadow-xs">
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="font-bold">Import Error</p>
                  <p className="mt-0.5 text-rose-700">{errorMessage}</p>
                </div>
                <button onClick={() => setErrorMessage('')} className="text-rose-500 hover:text-rose-700 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {uploadResult && (
              <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 shadow-xs space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-sm">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-emerald-900">
                      Fee Import Completed Successfully!
                    </h3>
                    <p className="text-xs text-emerald-700 mt-0.5">
                      {uploadResult.updatedCount} existing students updated • {uploadResult.createdCount} new student fee records created • {uploadResult.skippedCount} skipped
                    </p>
                  </div>
                </div>

                {uploadResult.errors && uploadResult.errors.length > 0 && (
                  <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-800 space-y-1 max-h-32 overflow-y-auto">
                    <p className="font-bold flex items-center gap-1.5 text-amber-900">
                      <AlertTriangle className="w-4 h-4 text-amber-600" /> Row Warnings ({uploadResult.errors.length}):
                    </p>
                    {uploadResult.errors.map((err, idx) => (
                      <p key={idx} className="text-[11px]">
                        Row {err.row} ({err.name}): {err.error}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {!uploadResult && (
              <>
                {/* Template Banner */}
                <div className="p-4 rounded-2xl bg-blue-50/80 border border-blue-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-blue-950 uppercase tracking-wide">
                        College Fee Collection Sheet Format Supported
                      </h4>
                      <p className="text-xs text-blue-800/80 mt-0.5 leading-relaxed">
                        Automatically imports Original Fees, HSC Marks, Scholarships (Marks &amp; Others), Reg / Sem 1–6 Fees, Bus Fare, Bill Numbers &amp; Dates.
                      </p>
                    </div>
                  </div>

                </div>

                {/* Drop Zone */}
                <div
                  onDrop={handleDrop}
                  onDragOver={handleDragOver}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-3xl p-7 text-center cursor-pointer transition-all ${
                    selectedFiles.length > 0
                      ? 'border-emerald-400 bg-emerald-50/30'
                      : 'border-slate-300 hover:border-emerald-500 bg-white hover:bg-slate-50/70'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    multiple
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  {isPreviewing ? (
                    <div className="flex flex-col items-center justify-center py-4 space-y-3">
                      <Loader2 className="w-10 h-10 text-emerald-600 animate-spin" />
                      <p className="text-xs font-bold text-slate-700">
                        Parsing Excel/CSV sheets and matching students...
                        {elapsedSeconds > 0 && <span className="ml-1 text-emerald-700">({elapsedSeconds}s)</span>}
                      </p>
                      <p className="text-[11px] text-slate-500 font-medium max-w-sm">
                        Large workbooks with many rows can take a little while. Please keep this window open.
                      </p>
                    </div>
                  ) : selectedFiles.length > 0 ? (
                    <div className="flex flex-col items-center justify-center py-2 space-y-2">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shadow-xs">
                        <Check className="w-7 h-7" />
                      </div>
                      <h4 className="text-sm font-extrabold text-slate-800">
                        {selectedFiles.length === 1
                          ? selectedFiles[0].name
                          : `${selectedFiles.length} Files Selected (${selectedFiles.map(f => f.name).slice(0, 3).join(', ')}${selectedFiles.length > 3 ? '...' : ''})`}
                      </h4>
                      <p className="text-xs text-slate-500 font-medium">
                        {formatBytes(totalSize)} • {previewData ? `${previewData.totalRows} student fee rows detected` : 'Ready'}
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleReset();
                        }}
                        className="text-xs font-bold text-rose-600 hover:text-rose-700 underline mt-1 cursor-pointer"
                      >
                        Change / Remove Files
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-3 space-y-3">
                      <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center">
                        <UploadCloud className="w-8 h-8" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-800">
                          Click to browse Excel / CSV files or drag &amp; drop
                        </h4>
                        <p className="text-xs text-slate-500 mt-1">
                          Supports multi-sheet workbooks (.xlsx, .xls), CSV files, and selecting multiple files
                        </p>
                      </div>
                      <div className="flex items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            fileInputRef.current?.click();
                          }}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>Select File(s)</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Preview Summary & Controls */}
                {previewData && (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      <div className="bg-white p-3.5 rounded-2xl border border-slate-200">
                        <p className="text-[10px] font-bold text-slate-400 uppercase">Total Parsed</p>
                        <p className="text-lg font-black text-slate-900 mt-0.5">{previewData.totalRows}</p>
                      </div>
                      <div className="bg-white p-3.5 rounded-2xl border border-emerald-200">
                        <p className="text-[10px] font-bold text-emerald-600 uppercase">Matched in DB</p>
                        <p className="text-lg font-black text-emerald-700 mt-0.5">{previewData.matchedCount}</p>
                      </div>
                      <div className="bg-white p-3.5 rounded-2xl border border-amber-200">
                        <p className="text-[10px] font-bold text-amber-600 uppercase">Unmatched / New</p>
                        <p className="text-lg font-black text-amber-700 mt-0.5">{previewData.unmatchedCount}</p>
                      </div>
                      <div className="bg-white p-3.5 rounded-2xl border border-slate-200">
                        <p className="text-[10px] font-bold text-slate-400 uppercase">Tuition + Bus Paid</p>
                        <p className="text-base font-black text-blue-700 mt-0.5">
                          ₹{((previewData.summary?.totalTuitionPaid || 0) + (previewData.summary?.totalTransportPaid || 0)).toLocaleString('en-IN')}
                        </p>
                      </div>
                      <div className="bg-white p-3.5 rounded-2xl border border-slate-200">
                        <p className="text-[10px] font-bold text-slate-400 uppercase">Total Balance</p>
                        <p className="text-base font-black text-rose-600 mt-0.5">
                          ₹{(previewData.summary?.totalPending || 0).toLocaleString('en-IN')}
                        </p>
                      </div>
                    </div>

                    {previewData.unmatchedCount > 0 && (
                      <label className="flex items-center gap-3 p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={createMissing}
                          onChange={(e) => setCreateMissing(e.target.checked)}
                          className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                        />
                        <div className="text-xs">
                          <span className="font-bold text-amber-950">
                            Create student fee records for {previewData.unmatchedCount} unmatched student(s)
                          </span>
                          <p className="text-[11px] text-amber-800/80">
                            When checked, students present in the Excel sheet who are not yet in the Student directory will also be created with all their fee details filled.
                          </p>
                        </div>
                      </label>
                    )}

                    {/* Preview Table */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                      <div className="px-4 py-3 bg-slate-100/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Eye className="w-4 h-4 text-slate-600" />
                          <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                            Fee Data Preview ({filteredPreviewRows.length} rows)
                          </h4>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              value={previewSearch}
                              onChange={(e) => setPreviewSearch(e.target.value)}
                              placeholder="Filter preview..."
                              className="pl-8 pr-3 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-medium focus:outline-none focus:border-emerald-500"
                            />
                          </div>
                          {['all', 'matched', 'unmatched'].map(tab => (
                            <button
                              key={tab}
                              type="button"
                              onClick={() => setPreviewFilter(tab)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize cursor-pointer ${
                                previewFilter === tab
                                  ? 'bg-slate-900 text-white'
                                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              {tab}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="max-h-72 overflow-auto">
                        <table className="w-full text-left border-collapse text-[11px]">
                          <thead>
                            <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 uppercase font-bold sticky top-0">
                              <th className="py-2 px-3">#</th>
                              <th className="py-2 px-3">Excel Name</th>
                              <th className="py-2 px-3">Matched DB Student</th>
                              <th className="py-2 px-3">Dept / Yr</th>
                              <th className="py-2 px-3 text-right">Schol.</th>
                              <th className="py-2 px-3 text-right">Tuition (Paid/Net)</th>
                              <th className="py-2 px-3 text-right">Bus (Paid/Total)</th>
                              <th className="py-2 px-3">Bill No</th>
                              <th className="py-2 px-3">Last Date</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                            {filteredPreviewRows.slice(0, 200).map((r) => (
                              <tr key={r.index} className="hover:bg-slate-50/80">
                                <td className="py-2 px-3 text-slate-400 font-mono">{r.index}</td>
                                <td className="py-2 px-3 font-bold text-slate-900">{r.name}</td>
                                <td className="py-2 px-3">
                                  {r.matchedStudent ? (
                                    <div>
                                      <span className="font-semibold text-emerald-700">{r.matchedStudent.name}</span>
                                      <span className="block text-[10px] text-slate-400 font-mono">
                                        {r.matchedStudent.rollNo || r.matchedStudent.regNo} • {r.matchType}
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                      {createMissing ? 'Will Create New' : 'Unmatched (Skip)'}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 px-3">
                                  <span className="font-semibold">{r.deptRaw || r.department}</span>
                                  <span className="block text-[10px] text-slate-400">{r.year}</span>
                                </td>
                                <td className="py-2 px-3 text-right text-indigo-700 font-semibold">
                                  {r.scholarshipAmount > 0 ? `₹${r.scholarshipAmount.toLocaleString('en-IN')}` : '—'}
                                </td>
                                <td className="py-2 px-3 text-right">
                                  <span className="font-bold text-emerald-700">₹{r.tuitionPaid.toLocaleString('en-IN')}</span>
                                  <span className="text-slate-400"> / ₹{r.tuitionTotal.toLocaleString('en-IN')}</span>
                                </td>
                                <td className="py-2 px-3 text-right">
                                  {r.transportTotal > 0 || r.transportPaid > 0 ? (
                                    <>
                                      <span className="font-bold text-blue-700">₹{r.transportPaid.toLocaleString('en-IN')}</span>
                                      <span className="text-slate-400"> / ₹{r.transportTotal.toLocaleString('en-IN')}</span>
                                    </>
                                  ) : '—'}
                                </td>
                                <td className="py-2 px-3 font-mono text-[10px] text-slate-600">{r.receiptNo || '—'}</td>
                                <td className="py-2 px-3 text-[10px] text-slate-500">{r.lastPaymentDate || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {filteredPreviewRows.length > 200 && (
                          <div className="p-2 text-center text-[11px] text-slate-500 bg-slate-50 border-t border-slate-200">
                            Showing first 200 of {filteredPreviewRows.length} rows (all {previewData.totalRows} rows will be imported).
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </>
            )}

            {isUploading && (
              <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 text-emerald-600 animate-spin" />
                    Importing student fee records into database...
                    {elapsedSeconds > 0 && <span className="text-slate-400 font-semibold">({elapsedSeconds}s)</span>}
                  </span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-600 transition-all duration-300"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

          </div>

          {/* Footer */}
          <div className="px-6 py-4 bg-white border-t border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={handleCloseModal}
                disabled={isUploading}
                type="button"
                className="px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 rounded-xl transition-all cursor-pointer disabled:opacity-50"
              >
                {uploadResult ? 'Done' : 'Cancel'}
              </button>

              {uploadResult ? (
                <button
                  onClick={handleCloseModal}
                  type="button"
                  className="px-5 py-2.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-md shadow-emerald-600/20 transition-all cursor-pointer flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Close &amp; View Fees</span>
                </button>
              ) : (
                <button
                  onClick={handleUploadSubmit}
                  disabled={!previewData || previewData.totalRows === 0 || isUploading || isPreviewing}
                  type="button"
                  className="px-6 py-2.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-md shadow-emerald-600/20 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Importing Fees...</span>
                    </>
                  ) : (
                    <>
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Import {previewData ? `${previewData.totalRows} Fee Records` : 'Excel File'}</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

        </div>
      </div>
    </ModalPortal>
  );
}
