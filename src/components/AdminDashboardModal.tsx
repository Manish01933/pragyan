import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Cpu,
  Download,
  FileDown,
  FileText,
  Loader2,
  Lock,
  LogIn,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { StudentRegistration, TeachingLanguage } from '../types/classroom';
import {
  deleteStudentRegistrationFromCloud,
  fetchAllStudentRegistrationsForAdmin,
  getTodayIsoDate,
  isAdminUser,
} from '../lib/firebase';
import {
  downloadPdfBlob,
  generateDateBatchPdf,
  generateStudentIdPdf,
} from '../lib/studentIdPdf';
import { AdminCurriculumEngineTab } from './AdminCurriculumEngineTab';
import { AdminOpenRouterTab } from './AdminOpenRouterTab';

interface AdminDashboardModalProps {
  open: boolean;
  onClose: () => void;
  language: TeachingLanguage;
  user: User | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

function formatDateHeading(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(dt.getTime())) return isoDate;
  const today = getTodayIsoDate();
  const pretty = dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  return isoDate === today ? `${pretty} (Today)` : pretty;
}

function formatTimeShort(ms: number): string {
  const dt = new Date(ms);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function AdminDashboardModal({
  open,
  onClose,
  language,
  user,
  onSignIn,
  onSignOut,
}: AdminDashboardModalProps) {
  const isHindi = language === 'Hindi';
  const authorized = isAdminUser(user);

  const [records, setRecords] = useState<StudentRegistration[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState<string>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [batchLoadingDate, setBatchLoadingDate] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [previewMode, setPreviewMode] = useState<'image' | 'pdf'>('image');
  const [activeAdminTab, setActiveAdminTab] = useState<'students' | 'curriculum' | 'ai_models'>('students');

  const loadRegistrations = useCallback(async () => {
    if (!authorized) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await fetchAllStudentRegistrationsForAdmin();
      setRecords(list);
      setSelectedId((prev) =>
        prev && list.some((r) => r.id === prev) ? prev : list[0]?.id || null
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not load student registration records.'
      );
    } finally {
      setLoading(false);
    }
  }, [authorized]);

  useEffect(() => {
    if (open && authorized) {
      void loadRegistrations();
    }
  }, [open, authorized, loadRegistrations]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (selectedDate !== 'ALL' && r.registrationDate !== selectedDate) return false;
      if (!q) return true;
      return (
        r.studentName.toLowerCase().includes(q) ||
        r.studentIdCode.toLowerCase().includes(q) ||
        r.schoolName.toLowerCase().includes(q) ||
        r.className.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        r.state.toLowerCase().includes(q) ||
        r.mobileNo.toLowerCase().includes(q) ||
        r.fatherName.toLowerCase().includes(q) ||
        r.motherName.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, selectedDate]);

  // Group records by registrationDate (newest date first)
  const dateGroups = useMemo(() => {
    const map = new Map<string, StudentRegistration[]>();
    for (const r of filteredRecords) {
      const arr = map.get(r.registrationDate) || [];
      arr.push(r);
      map.set(r.registrationDate, arr);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredRecords]);

  // All unique dates for date selector pills
  const allDatesSummary = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of records) {
      counts.set(r.registrationDate, (counts.get(r.registrationDate) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [records]);

  const todayCount = useMemo(() => {
    const today = getTodayIsoDate();
    return records.filter((r) => r.registrationDate === today).length;
  }, [records]);

  const uniqueSchoolsCount = useMemo(() => {
    return new Set(records.map((r) => r.schoolName.trim().toLowerCase()).filter(Boolean)).size;
  }, [records]);

  const selectedRecord = useMemo(() => {
    return (
      filteredRecords.find((r) => r.id === selectedId) ||
      filteredRecords[0] ||
      null
    );
  }, [filteredRecords, selectedId]);

  const selectedPdf = useMemo(() => {
    if (!open || !authorized || !selectedRecord) return null;
    try {
      return generateStudentIdPdf(selectedRecord);
    } catch {
      return null;
    }
  }, [open, authorized, selectedRecord]);

  useEffect(() => {
    return () => {
      if (selectedPdf?.url) {
        URL.revokeObjectURL(selectedPdf.url);
      }
    };
  }, [selectedPdf]);

  if (!open) return null;

  const handleDownloadDateBatchPdf = (dateKey: string, items: StudentRegistration[]) => {
    if (items.length === 0) return;
    setBatchLoadingDate(dateKey);
    window.setTimeout(() => {
      try {
        const res = generateDateBatchPdf(dateKey, items);
        downloadPdfBlob(res.blob, res.filename);
        URL.revokeObjectURL(res.url);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'PDF generation failed.');
      } finally {
        setBatchLoadingDate(null);
      }
    }, 30);
  };

  const handleConfirmDelete = async (regId: string) => {
    setDeletingId(regId);
    setErrorMsg(null);
    try {
      await deleteStudentRegistrationFromCloud(regId);
      setRecords((prev) => prev.filter((r) => r.id !== regId));
      setConfirmDeleteId(null);
      if (selectedId === regId) setSelectedId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleAdminSignIn = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    try {
      await onSignIn();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-In failed.');
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="GuruGyan AI Admin Dashboard"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-2 backdrop-blur-sm sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-amber-500/35 bg-slate-950 text-slate-100 shadow-2xl">
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/95 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white sm:text-lg">
                {activeAdminTab === 'ai_models'
                  ? 'Admin Portal · Free AI Models (OpenRouter)'
                  : activeAdminTab === 'curriculum'
                  ? 'Admin Portal · Autonomous Syllabus Engine'
                  : isHindi
                  ? 'Admin पोर्टल · Student ID PDF फ़ॉर्म'
                  : 'Admin Portal · Student ID PDFs'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {activeAdminTab === 'ai_models'
                  ? 'Auto-discovered free models ranked fastest-first with automatic future model syncing'
                  : activeAdminTab === 'curriculum'
                  ? 'Official board discovery, verified PDF storage, AI extraction & Nova RAG approval'
                  : isHindi
                  ? 'तारीख के अनुसार सभी छात्रों के रजिस्ट्रेशन फ़ॉर्म देखें व PDF डाउनलोड करें'
                  : 'Date-wise student registration forms in official A4 PDF format'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {authorized && activeAdminTab === 'students' && (
              <button
                type="button"
                onClick={() => void loadRegistrations()}
                disabled={loading}
                aria-label="Refresh student records"
                className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs font-semibold text-slate-200 hover:border-amber-400 hover:text-white disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Admin Portal"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Auth Gate */}
        {!authorized ? (
          <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
            <div className="max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/35">
                <Lock className="h-7 w-7" />
              </div>
              <h3 className="font-display text-lg font-bold text-white">
                {user ? 'Admin Access Required' : 'Admin Sign-In Required'}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                {user
                  ? 'The currently signed-in Google account is not authorized to view student personal details. Please sign in with the authorized Admin Google account.'
                  : 'Student ID registration PDFs contain personal student details. Sign in with your authorized Admin Google account to access date-wise records.'}
              </p>
              {errorMsg && (
                <p className="mt-3 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
                  {errorMsg}
                </p>
              )}
              <div className="mt-5 flex flex-col gap-2">
                {user ? (
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    className="h-10 rounded-xl border border-slate-700 bg-slate-950 text-xs font-semibold text-slate-200 hover:border-rose-400 hover:text-rose-200"
                  >
                    Sign Out ({user.email})
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={() => void handleAdminSignIn()}
                    className="flex h-10 items-center justify-center gap-2 rounded-xl bg-amber-500 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
                  >
                    {signingIn ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <LogIn className="h-4 w-4" />
                    )}
                    <span>Sign in with Admin Google Account</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* Primary Admin Section Tabs */}
            <div className="flex flex-wrap items-center gap-2 border-b border-teal-900/80 bg-[#051a22] px-4 py-2 sm:px-6">
              <button
                type="button"
                onClick={() => setActiveAdminTab('students')}
                className={`flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors ${
                  activeAdminTab === 'students'
                    ? 'bg-amber-500 text-slate-950'
                    : 'border border-teal-800 bg-[#04141b] text-slate-200 hover:border-amber-400/50'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Student ID PDFs ({records.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveAdminTab('curriculum')}
                className={`flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors ${
                  activeAdminTab === 'curriculum'
                    ? 'bg-amber-500 text-slate-950'
                    : 'border border-teal-800 bg-[#04141b] text-slate-200 hover:border-amber-400/50'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Syllabus Discovery & Approval</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveAdminTab('ai_models')}
                className={`flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors ${
                  activeAdminTab === 'ai_models'
                    ? 'bg-amber-500 text-slate-950'
                    : 'border border-teal-800 bg-[#04141b] text-slate-200 hover:border-amber-400/50'
                }`}
              >
                <Cpu className="h-3.5 w-3.5" />
                <span>Free AI Models</span>
              </button>
            </div>

            {activeAdminTab === 'curriculum' ? (
              <AdminCurriculumEngineTab user={user} />
            ) : activeAdminTab === 'ai_models' ? (
              <AdminOpenRouterTab user={user} />
            ) : (
              <>
            {/* Stats + Filter Toolbar */}
            <div className="space-y-3 border-b border-slate-800 bg-slate-900/60 px-4 py-3 sm:px-6">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2">
                  <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase text-slate-400">
                    <Users className="h-3 w-3 text-sky-400" />
                    Total Students
                  </p>
                  <p className="mt-0.5 font-display text-lg font-extrabold text-white">
                    {records.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2">
                  <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase text-slate-400">
                    <CalendarDays className="h-3 w-3 text-emerald-400" />
                    Filled Today
                  </p>
                  <p className="mt-0.5 font-display text-lg font-extrabold text-emerald-300">
                    {todayCount}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2">
                  <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase text-slate-400">
                    <FileText className="h-3 w-3 text-amber-400" />
                    Active Dates
                  </p>
                  <p className="mt-0.5 font-display text-lg font-extrabold text-amber-300">
                    {allDatesSummary.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2">
                  <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase text-slate-400">
                    <ShieldCheck className="h-3 w-3 text-sky-400" />
                    Schools
                  </p>
                  <p className="mt-0.5 font-display text-lg font-extrabold text-sky-300">
                    {uniqueSchoolsCount}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search student name, ID, class, school, city, mobile..."
                    className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 pr-3 pl-9 text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <select
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="h-9 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs font-medium text-amber-200 focus:border-amber-400 focus:outline-none"
                >
                  <option value="ALL">All Dates ({records.length})</option>
                  {allDatesSummary.map(([dateKey, count]) => (
                    <option key={dateKey} value={dateKey}>
                      {formatDateHeading(dateKey)} — {count} student{count > 1 ? 's' : ''}
                    </option>
                  ))}
                </select>
                {selectedDate !== 'ALL' && filteredRecords.length > 0 && (
                  <button
                    type="button"
                    disabled={batchLoadingDate === selectedDate}
                    onClick={() => handleDownloadDateBatchPdf(selectedDate, filteredRecords)}
                    className="flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
                  >
                    {batchLoadingDate === selectedDate ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileDown className="h-3.5 w-3.5" />
                    )}
                    <span>Download All ({selectedDate}) PDF</span>
                  </button>
                )}
              </div>

              {errorMsg && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
                  {errorMsg}
                </div>
              )}
            </div>

            {/* Split View: Date-wise Student List | Live A4 PDF Preview */}
            <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[360px_1fr]">
              {/* Left: Date-grouped Student Forms List */}
              <div className="overflow-y-auto border-b border-slate-800 bg-slate-950 p-3 lg:border-r lg:border-b-0">
                {loading && records.length === 0 ? (
                  <div className="flex h-40 flex-col items-center justify-center gap-2 text-xs text-slate-400">
                    <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
                    <span>Loading student registrations...</span>
                  </div>
                ) : dateGroups.length === 0 ? (
                  <div className="flex h-40 flex-col items-center justify-center gap-1.5 px-4 text-center text-xs text-slate-400">
                    <FileText className="h-6 w-6 text-slate-600" />
                    <p className="font-semibold text-slate-300">No registration forms found</p>
                    <p>When students fill out the Student ID form, their PDFs will appear here date-wise.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {dateGroups.map(([dateKey, groupItems]) => (
                      <div key={dateKey} className="space-y-1.5">
                        <div className="sticky top-0 z-10 flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5">
                          <span className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
                            <CalendarDays className="h-3.5 w-3.5" />
                            <span>{formatDateHeading(dateKey)}</span>
                            <span className="text-slate-400">({groupItems.length})</span>
                          </span>
                          <button
                            type="button"
                            disabled={batchLoadingDate === dateKey}
                            onClick={() => handleDownloadDateBatchPdf(dateKey, groupItems)}
                            title="Download all forms from this date as one PDF"
                            className="flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/20"
                          >
                            {batchLoadingDate === dateKey ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Download className="h-3 w-3" />
                            )}
                            <span>Day PDF</span>
                          </button>
                        </div>

                        {groupItems.map((reg) => {
                          const active = selectedRecord?.id === reg.id;
                          return (
                            <button
                              key={reg.id}
                              type="button"
                              onClick={() => {
                                setSelectedId(reg.id);
                                setConfirmDeleteId(null);
                              }}
                              className={`w-full rounded-xl border p-2.5 text-left transition-colors ${
                                active
                                  ? 'border-amber-400 bg-amber-500/12'
                                  : 'border-slate-800 bg-slate-900/70 hover:border-slate-600'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-bold text-white">
                                    {reg.studentName}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-sky-300">
                                    {reg.className} · Age {reg.age} · {reg.city}
                                  </p>
                                </div>
                                <span className="shrink-0 font-mono text-[10px] text-amber-300">
                                  {formatTimeShort(reg.createdAtMs)}
                                </span>
                              </div>
                              <p className="mt-1 truncate text-[10px] text-slate-400">
                                {reg.schoolName} · {reg.studentIdCode}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Right: Live A4 PDF Form Viewer */}
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-slate-900/70">
                {selectedRecord && selectedPdf ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950/80 px-4 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-white">
                          {selectedPdf.filename}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {selectedRecord.registrationDate} · {selectedRecord.mobileNo}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="flex overflow-hidden rounded-lg border border-slate-700 bg-slate-900 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setPreviewMode('image')}
                            className={`px-2.5 py-1 font-semibold ${
                              previewMode === 'image'
                                ? 'bg-sky-500 text-slate-950'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            Form View
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewMode('pdf')}
                            className={`px-2.5 py-1 font-semibold ${
                              previewMode === 'pdf'
                                ? 'bg-sky-500 text-slate-950'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            PDF View
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => downloadPdfBlob(selectedPdf.blob, selectedPdf.filename)}
                          className="flex h-8 items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-bold text-slate-950 hover:bg-amber-400"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download PDF</span>
                        </button>

                        {confirmDeleteId === selectedRecord.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={deletingId === selectedRecord.id}
                              onClick={() => void handleConfirmDelete(selectedRecord.id)}
                              className="h-8 rounded-lg bg-rose-600 px-2.5 text-[11px] font-bold text-white hover:bg-rose-500"
                            >
                              {deletingId === selectedRecord.id ? '...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="h-8 rounded-lg border border-slate-700 px-2 text-[11px] text-slate-300"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(selectedRecord.id)}
                            aria-label="Delete registration"
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-950 text-slate-400 hover:border-rose-500/60 hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto bg-slate-800/60 p-3 sm:p-5">
                      {previewMode === 'pdf' ? (
                        <iframe
                          src={selectedPdf.url}
                          title={`PDF ${selectedRecord.studentName}`}
                          className="h-full min-h-[560px] w-full rounded-xl border border-slate-700 bg-white shadow-xl"
                        />
                      ) : (
                        <img
                          src={selectedPdf.previewDataUrl}
                          alt={`Student ID PDF form for ${selectedRecord.studentName}`}
                          className="mx-auto w-full max-w-[660px] rounded-lg border border-slate-600 bg-white shadow-2xl"
                        />
                      )}
                    </div>
                  </>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-xs text-slate-400">
                    <FileText className="mb-2 h-10 w-10 text-slate-600" />
                    <p className="font-semibold text-slate-300">Select a student form to view PDF</p>
                  </div>
                )}
              </div>
            </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
