import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileSearch,
  FileText,
  Globe,
  HardDrive,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  CURRICULUM_TYPES,
  STREAM_OPTIONS,
} from '../data/educationBoards';
import { GRADE_LEVELS } from '../types/classroom';
import type {
  CurriculumApprovalStatus,
  CurriculumBoardId,
  CurriculumDocumentRecord,
  CurriculumType,
  DiscoveredSourceCandidate,
  DiscoveryJobLog,
  DiscoveryNotification,
  DiscoveryReportStats,
  DiscoverySchedulerConfig,
  EducationBoardDef,
  StreamType,
} from '../types/curriculumEngine';

interface AdminCurriculumEngineTabProps {
  user: User | null;
}

interface OverviewPayload {
  stats: DiscoveryReportStats;
  boards: EducationBoardDef[];
  sessions: string[];
  candidates: DiscoveredSourceCandidate[];
  documents: CurriculumDocumentRecord[];
  notifications: DiscoveryNotification[];
  jobLogs: DiscoveryJobLog[];
  scheduler: DiscoverySchedulerConfig;
  pipelineRunning: boolean;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimestamp(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function trustBadge(tier: string) {
  if (tier === 'official_gov') {
    return (
      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 ring-1 ring-emerald-500/40">
        <ShieldCheck className="h-3 w-3" /> Official Gov
      </span>
    );
  }
  if (tier === 'official_board') {
    return (
      <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200 ring-1 ring-amber-500/40">
        <ShieldCheck className="h-3 w-3" /> Official Board
      </span>
    );
  }
  if (tier === 'educational') {
    return (
      <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
        Educational
      </span>
    );
  }
  return (
    <span className="rounded bg-slate-700/60 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
      External
    </span>
  );
}

function statusPill(status: CurriculumApprovalStatus) {
  const styles: Record<CurriculumApprovalStatus, string> = {
    approved: 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40',
    pending_review: 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/40',
    rejected: 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40',
    extracting: 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/40',
    downloaded: 'bg-teal-500/20 text-teal-200 ring-1 ring-teal-500/40',
    discovered: 'bg-slate-700/60 text-slate-200',
    downloading: 'bg-sky-500/20 text-sky-200',
    failed: 'bg-rose-500/20 text-rose-300',
  };
  const label: Record<CurriculumApprovalStatus, string> = {
    approved: 'Approved · Live',
    pending_review: 'Pending Review',
    rejected: 'Rejected',
    extracting: 'Extracting...',
    downloaded: 'Downloaded',
    discovered: 'Discovered',
    downloading: 'Downloading...',
    failed: 'Failed',
  };
  return (
    <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${styles[status]}`}>
      {label[status]}
    </span>
  );
}

export function AdminCurriculumEngineTab({ user }: AdminCurriculumEngineTabProps) {
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'review' | 'sources' | 'scheduler'>('review');
  const [idToken, setIdToken] = useState<string>('');

  // Discovery search form state
  const [boardId, setBoardId] = useState<CurriculumBoardId>('cbse');
  const [academicYear, setAcademicYear] = useState('2026-27');
  const [className, setClassName] = useState('Class 10');
  const [stream, setStream] = useState<StreamType>('General');
  const [subject, setSubject] = useState('Mathematics');
  const [curriculumType, setCurriculumType] = useState<CurriculumType>('official_syllabus');
  const [discovering, setDiscovering] = useState(false);
  const [runningPipeline, setRunningPipeline] = useState(false);
  const [downloadingUrl, setDownloadingUrl] = useState<string | null>(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [groundingSummary, setGroundingSummary] = useState<string | null>(null);

  // Document review state
  const [docStatusFilter, setDocStatusFilter] = useState<'ALL' | CurriculumApprovalStatus>('ALL');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [docActionBusy, setDocActionBusy] = useState<string | null>(null);
  const [previewTab, setPreviewTab] = useState<'extracted' | 'pdf'>('extracted');

  // Session & Board management state
  const [newSession, setNewSession] = useState('');
  const [newBoardName, setNewBoardName] = useState('');
  const [newBoardShort, setNewBoardShort] = useState('');
  const [newBoardDomain, setNewBoardDomain] = useState('');
  const [runningScheduler, setRunningScheduler] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const authFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      if (!user) throw new Error('Verified Admin login required.');
      const token = await user.getIdToken();
      setIdToken(token);
      const headers = new Headers(init.headers);
      headers.set('Authorization', `Bearer ${token}`);
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(url, { ...init, headers });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.error || `Request failed (${res.status})`);
      }
      return payload;
    },
    [user]
  );

  const loadOverview = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const payload = (await authFetch('/api/curriculum/admin/overview')) as OverviewPayload;
      setData(payload);
      if (payload.sessions.length > 0 && !payload.sessions.includes(academicYear)) {
        setAcademicYear(payload.sessions[0]);
      }
      setSelectedDocId((prev) =>
        prev && payload.documents.some((d) => d.id === prev)
          ? prev
          : payload.documents[0]?.id || null
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed loading curriculum engine.');
    } finally {
      setLoading(false);
    }
  }, [user, authFetch, academicYear]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const filteredDocs = useMemo(() => {
    const docs = data?.documents || [];
    if (docStatusFilter === 'ALL') return docs;
    return docs.filter((d) => d.approvalStatus === docStatusFilter);
  }, [data?.documents, docStatusFilter]);

  const selectedDoc = useMemo(() => {
    return (
      filteredDocs.find((d) => d.id === selectedDocId) ||
      filteredDocs[0] ||
      null
    );
  }, [filteredDocs, selectedDocId]);

  const unreadAlerts = useMemo(
    () => (data?.notifications || []).filter((n) => !n.read).length,
    [data?.notifications]
  );

  const handleDiscoverOnly = async () => {
    setDiscovering(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = (await authFetch('/api/curriculum/admin/discover', {
        method: 'POST',
        body: JSON.stringify({
          boardId,
          academicYear,
          className,
          stream,
          subject: subject.trim() || 'Mathematics',
          curriculumType,
        }),
      })) as { candidates: DiscoveredSourceCandidate[]; newCount: number; groundingSummary: string };
      setGroundingSummary(res.groundingSummary || null);
      setNoticeMsg(
        `Discovered ${res.candidates.length} grounded official source(s) (${res.newCount} new).`
      );
      setSubTab('sources');
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Discovery failed.');
    } finally {
      setDiscovering(false);
    }
  };

  const handleAutoPipeline = async () => {
    setRunningPipeline(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = (await authFetch('/api/curriculum/admin/run-pipeline', {
        method: 'POST',
        body: JSON.stringify({
          boardId,
          academicYear,
          className,
          subject: subject.trim() || 'Mathematics',
          curriculumType,
        }),
      })) as { log: DiscoveryJobLog };
      setNoticeMsg(
        `Pipeline completed: found ${res.log.foundCount}, downloaded ${res.log.downloadedCount}, duplicates skipped ${res.log.duplicateCount}, extracted ${res.log.extractedCount}. Check Review Queue.`
      );
      setSubTab('review');
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Auto pipeline failed.');
    } finally {
      setRunningPipeline(false);
    }
  };

  const handleDownloadCandidate = async (cand: DiscoveredSourceCandidate) => {
    setDownloadingUrl(cand.url);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = (await authFetch('/api/curriculum/admin/download', {
        method: 'POST',
        body: JSON.stringify({
          url: cand.url,
          sourcePageUrl: cand.sourcePageUrl,
          title: cand.title,
          boardId: cand.boardId,
          academicYear: cand.academicYear,
          className: cand.className,
          stream: cand.stream,
          subject: cand.subject,
          curriculumType: cand.curriculumType,
          autoExtract: true,
        }),
      })) as { duplicate?: boolean; document?: CurriculumDocumentRecord };
      setNoticeMsg(
        res.duplicate
          ? 'Duplicate PDF detected via SHA-256 hash — reused existing stored record.'
          : 'PDF verified, stored persistently, extracted, and placed in Pending Review.'
      );
      if (res.document?.id) {
        setSelectedDocId(res.document.id);
        setSubTab('review');
      }
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF download rejected or failed.');
    } finally {
      setDownloadingUrl(null);
    }
  };

  const handleUploadPdfFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMsg('Only PDF files are permitted for official syllabus import.');
      return;
    }
    if (file.size > 18 * 1024 * 1024) {
      setErrorMsg('PDF file exceeds 18 MB upload limit.');
      return;
    }
    setUploadingPdf(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read PDF file.'));
        reader.readAsDataURL(file);
      });
      const res = (await authFetch('/api/curriculum/admin/upload-pdf', {
        method: 'POST',
        body: JSON.stringify({
          pdfBase64: base64,
          fileName: file.name,
          title: `${boardId.toUpperCase()} ${className} ${subject} (${academicYear})`,
          boardId,
          academicYear,
          className,
          stream,
          subject: subject.trim() || 'General',
          curriculumType,
          autoExtract: true,
        }),
      })) as { duplicate?: boolean; document?: CurriculumDocumentRecord };
      setNoticeMsg(
        res.duplicate
          ? 'This exact PDF already exists in storage (SHA-256 match).'
          : 'PDF uploaded securely, extracted with AI, and queued for Admin approval.'
      );
      if (res.document?.id) {
        setSelectedDocId(res.document.id);
        setSubTab('review');
      }
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Manual PDF upload failed.');
    } finally {
      setUploadingPdf(false);
      e.target.value = '';
    }
  };

  const handleDocAction = async (
    docId: string,
    action: 'approve' | 'reject' | 'extract' | 'delete'
  ) => {
    setDocActionBusy(`${docId}:${action}`);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      if (action === 'delete') {
        await authFetch(`/api/curriculum/admin/documents/${encodeURIComponent(docId)}`, {
          method: 'DELETE',
        });
        setNoticeMsg('Document removed.');
        setSelectedDocId(null);
      } else if (action === 'reject') {
        await authFetch(`/api/curriculum/admin/documents/${encodeURIComponent(docId)}/reject`, {
          method: 'POST',
          body: JSON.stringify({ reason: rejectReason.trim() || undefined }),
        });
        setRejectReason('');
        setNoticeMsg('Document rejected and excluded from Professor Nova.');
      } else if (action === 'approve') {
        await authFetch(`/api/curriculum/admin/documents/${encodeURIComponent(docId)}/approve`, {
          method: 'POST',
        });
        setNoticeMsg('Approved! Professor Nova can now teach from this verified syllabus via RAG.');
      } else {
        await authFetch(`/api/curriculum/admin/documents/${encodeURIComponent(docId)}/extract`, {
          method: 'POST',
        });
        setNoticeMsg('Re-extracted chapters & topics. Review before approving.');
      }
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setDocActionBusy(null);
    }
  };

  const handleAddSession = async () => {
    if (!newSession.trim()) return;
    setErrorMsg(null);
    try {
      await authFetch('/api/curriculum/admin/sessions', {
        method: 'POST',
        body: JSON.stringify({ session: newSession.trim() }),
      });
      setAcademicYear(newSession.trim());
      setNewSession('');
      setNoticeMsg(`Academic session ${newSession.trim()} added.`);
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed adding session.');
    }
  };

  const handleAddBoard = async () => {
    if (!newBoardName.trim() || !newBoardShort.trim()) return;
    setErrorMsg(null);
    try {
      await authFetch('/api/curriculum/admin/boards', {
        method: 'POST',
        body: JSON.stringify({
          name: newBoardName.trim(),
          shortName: newBoardShort.trim(),
          officialDomains: newBoardDomain.trim() ? [newBoardDomain.trim()] : [],
          supportsStreams: true,
        }),
      });
      setNewBoardName('');
      setNewBoardShort('');
      setNewBoardDomain('');
      setNoticeMsg('Custom education board added.');
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed adding board.');
    }
  };

  const handleToggleBoard = async (id: CurriculumBoardId, enabled: boolean) => {
    try {
      await authFetch(`/api/curriculum/admin/boards/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled }),
      });
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed updating board.');
    }
  };

  const handleUpdateScheduler = async (patch: Partial<DiscoverySchedulerConfig>) => {
    try {
      await authFetch('/api/curriculum/admin/scheduler', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setNoticeMsg('Auto-update discovery scheduler saved.');
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed saving scheduler.');
    }
  };

  const handleRunSchedulerNow = async () => {
    setRunningScheduler(true);
    setErrorMsg(null);
    try {
      await authFetch('/api/curriculum/admin/scheduler/run-now', { method: 'POST' });
      setNoticeMsg('Scheduled discovery sweep completed.');
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Scheduler sweep failed.');
    } finally {
      setRunningScheduler(false);
    }
  };

  const handleMarkAlertsRead = async () => {
    try {
      await authFetch('/api/curriculum/admin/notifications/read-all', { method: 'POST' });
      await loadOverview();
    } catch {
      // ignore
    }
  };

  const stats = data?.stats;
  const boards = data?.boards || [];
  const sessions = data?.sessions || ['2026-27', '2025-26'];

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Top Reporting Strip & Discovery Form */}
      <div className="space-y-3 border-b border-amber-500/20 bg-[#071f26] px-4 py-3 sm:px-6">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          <div className="rounded-xl border border-teal-800/60 bg-[#04141b] px-2.5 py-2">
            <p className="text-[9px] font-semibold uppercase text-teal-300/80">Sources Checked</p>
            <p className="mt-0.5 font-display text-base font-extrabold text-white">
              {stats?.sourcesChecked ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-teal-800/60 bg-[#04141b] px-2.5 py-2">
            <p className="text-[9px] font-semibold uppercase text-sky-300/80">Discovered</p>
            <p className="mt-0.5 font-display text-base font-extrabold text-sky-200">
              {stats?.documentsDiscovered ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-teal-800/60 bg-[#04141b] px-2.5 py-2">
            <p className="text-[9px] font-semibold uppercase text-teal-300/80">PDFs Stored</p>
            <p className="mt-0.5 font-display text-base font-extrabold text-teal-200">
              {stats?.pdfsDownloaded ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-amber-500/35 bg-[#04141b] px-2.5 py-2">
            <p className="text-[9px] font-semibold uppercase text-amber-300">Pending Review</p>
            <p className="mt-0.5 font-display text-base font-extrabold text-amber-300">
              {stats?.awaitingApproval ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-500/35 bg-[#04141b] px-2.5 py-2">
            <p className="text-[9px] font-semibold uppercase text-emerald-300">Approved Live</p>
            <p className="mt-0.5 font-display text-base font-extrabold text-emerald-300">
              {stats?.approvedCount ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-rose-500/30 bg-[#04141b] px-2.5 py-2">
            <p className="text-[9px] font-semibold uppercase text-rose-300">Failed</p>
            <p className="mt-0.5 font-display text-base font-extrabold text-rose-300">
              {stats?.failedDownloads ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-teal-800/60 bg-[#04141b] px-2.5 py-2">
            <p className="flex items-center gap-1 text-[9px] font-semibold uppercase text-slate-300">
              <HardDrive className="h-2.5 w-2.5" /> Storage
            </p>
            <p className="mt-0.5 font-display text-sm font-bold text-white">
              {formatBytes(stats?.totalStorageBytes ?? 0)}
            </p>
          </div>
        </div>

        {/* Discovery Controls */}
        <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
          <select
            value={boardId}
            onChange={(e) => setBoardId(e.target.value as CurriculumBoardId)}
            aria-label="Education Board"
            className="h-9 rounded-lg border border-teal-700/70 bg-[#04141b] px-2.5 text-xs text-white focus:border-amber-400 focus:outline-none"
          >
            {(boards.length > 0 ? boards : [{ id: 'cbse', shortName: 'CBSE' } as EducationBoardDef]).map(
              (b) => (
                <option key={b.id} value={b.id}>
                  {b.shortName}
                </option>
              )
            )}
          </select>

          <select
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            aria-label="Academic Session"
            className="h-9 rounded-lg border border-teal-700/70 bg-[#04141b] px-2.5 text-xs text-amber-200 focus:border-amber-400 focus:outline-none"
          >
            {sessions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={className}
            onChange={(e) => setClassName(e.target.value)}
            aria-label="Class Level"
            className="h-9 rounded-lg border border-teal-700/70 bg-[#04141b] px-2.5 text-xs text-white focus:border-amber-400 focus:outline-none"
          >
            {GRADE_LEVELS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <select
            value={stream}
            onChange={(e) => setStream(e.target.value as StreamType)}
            aria-label="Stream"
            className="h-9 rounded-lg border border-teal-700/70 bg-[#04141b] px-2.5 text-xs text-white focus:border-amber-400 focus:outline-none"
          >
            {STREAM_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject (e.g. Mathematics)"
            className="h-9 rounded-lg border border-teal-700/70 bg-[#04141b] px-2.5 text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
          />

          <select
            value={curriculumType}
            onChange={(e) => setCurriculumType(e.target.value as CurriculumType)}
            aria-label="Curriculum Type"
            className="h-9 rounded-lg border border-teal-700/70 bg-[#04141b] px-2.5 text-xs text-white focus:border-amber-400 focus:outline-none"
          >
            {CURRICULUM_TYPES.map((ct) => (
              <option key={ct.id} value={ct.id}>
                {ct.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={discovering || runningPipeline}
            onClick={() => void handleDiscoverOnly()}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-500/15 px-3 text-xs font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
          >
            {discovering ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Globe className="h-3.5 w-3.5" />}
            <span>Discover Official Sources</span>
          </button>

          <button
            type="button"
            disabled={runningPipeline || discovering}
            onClick={() => void handleAutoPipeline()}
            className="flex h-9 items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            {runningPipeline ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>Auto Discover + Download + Extract</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf"
            onChange={(e) => void handleUploadPdfFile(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploadingPdf}
            onClick={() => fileInputRef.current?.click()}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-teal-700 bg-[#04141b] px-3 text-xs font-semibold text-teal-100 hover:border-amber-400 disabled:opacity-50"
          >
            {uploadingPdf ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            <span>Import PDF Manually</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadOverview()}
            className="ml-auto flex h-9 items-center gap-1.5 rounded-lg border border-teal-800 bg-[#04141b] px-3 text-xs font-semibold text-slate-200 hover:border-amber-400"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('review')}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              subTab === 'review'
                ? 'bg-amber-500 text-slate-950'
                : 'border border-teal-800/80 bg-[#04141b] text-slate-200 hover:border-amber-400/50'
            }`}
          >
            Review Queue & Approved ({data?.documents.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('sources')}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              subTab === 'sources'
                ? 'bg-amber-500 text-slate-950'
                : 'border border-teal-800/80 bg-[#04141b] text-slate-200 hover:border-amber-400/50'
            }`}
          >
            Discovered Sources ({data?.candidates.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('scheduler')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              subTab === 'scheduler'
                ? 'bg-amber-500 text-slate-950'
                : 'border border-teal-800/80 bg-[#04141b] text-slate-200 hover:border-amber-400/50'
            }`}
          >
            <Bell className="h-3.5 w-3.5" />
            <span>Boards, Sessions & Auto-Update</span>
            {unreadAlerts > 0 && (
              <span className="rounded bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {unreadAlerts}
              </span>
            )}
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}
        {noticeMsg && (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-xs text-emerald-200">
            {noticeMsg}
          </div>
        )}
      </div>

      {/* SUB-TAB 1: REVIEW QUEUE & APPROVED */}
      {subTab === 'review' && (
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[360px_1fr]">
          <div className="overflow-y-auto border-b border-teal-900 bg-[#04141b] p-3 lg:border-r lg:border-b-0">
            <div className="mb-2 flex items-center gap-2">
              <select
                value={docStatusFilter}
                onChange={(e) =>
                  setDocStatusFilter(e.target.value as 'ALL' | CurriculumApprovalStatus)
                }
                className="h-8 flex-1 rounded-lg border border-teal-800 bg-[#071f26] px-2 text-xs text-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="pending_review">Pending Review</option>
                <option value="approved">Approved Live</option>
                <option value="rejected">Rejected</option>
                <option value="failed">Failed</option>
              </select>
            </div>

            {filteredDocs.length === 0 ? (
              <div className="flex h-44 flex-col items-center justify-center gap-2 px-4 text-center text-xs text-slate-400">
                <FileSearch className="h-7 w-7 text-teal-600" />
                <p className="font-semibold text-slate-200">No syllabus documents yet</p>
                <p>
                  Run &ldquo;Auto Discover + Download + Extract&rdquo; above or upload an official
                  PDF to review and approve for Professor Nova.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredDocs.map((doc) => {
                  const active = selectedDoc?.id === doc.id;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setSelectedDocId(doc.id)}
                      className={`w-full rounded-xl border p-2.5 text-left transition-colors ${
                        active
                          ? 'border-amber-400 bg-amber-500/12'
                          : 'border-teal-900 bg-[#071f26]/80 hover:border-teal-600'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="line-clamp-1 text-xs font-bold text-white">{doc.title}</p>
                        <span className="shrink-0 font-mono text-[10px] text-amber-300">
                          v{doc.version}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-teal-200">
                        {doc.boardName} · {doc.academicYear} · {doc.className} · {doc.subject}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {statusPill(doc.approvalStatus)}
                        {doc.missingAlerts.length > 0 && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            {doc.missingAlerts.length} alert{doc.missingAlerts.length > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Review Panel */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#061820]">
            {selectedDoc ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-900 bg-[#04141b] px-4 py-2.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {trustBadge(selectedDoc.trustTier)}
                      {statusPill(selectedDoc.approvalStatus)}
                      <span className="font-mono text-[10px] text-slate-400">
                        {formatBytes(selectedDoc.fileSizeBytes)} · SHA:{' '}
                        {selectedDoc.sha256Hash.slice(0, 10)}
                      </span>
                    </div>
                    <h3 className="mt-1 truncate text-xs font-bold text-white">
                      {selectedDoc.title}
                    </h3>
                    <a
                      href={selectedDoc.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] text-amber-300 hover:underline"
                    >
                      <ExternalLink className="h-2.5 w-2.5" />
                      <span className="max-w-[340px] truncate">{selectedDoc.sourceUrl}</span>
                    </a>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="flex overflow-hidden rounded-lg border border-teal-700 bg-[#071f26] text-[11px]">
                      <button
                        type="button"
                        onClick={() => setPreviewTab('extracted')}
                        className={`px-2.5 py-1 font-semibold ${
                          previewTab === 'extracted'
                            ? 'bg-amber-500 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        Extracted Syllabus
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewTab('pdf')}
                        className={`px-2.5 py-1 font-semibold ${
                          previewTab === 'pdf'
                            ? 'bg-amber-500 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        PDF Preview
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={Boolean(docActionBusy)}
                      onClick={() => void handleDocAction(selectedDoc.id, 'extract')}
                      className="flex h-8 items-center gap-1 rounded-lg border border-teal-700 bg-[#071f26] px-2.5 text-[11px] font-semibold text-teal-100 hover:border-amber-400 disabled:opacity-50"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Re-extract</span>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(docActionBusy)}
                      onClick={() => void handleDocAction(selectedDoc.id, 'approve')}
                      className="flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-[11px] font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Approve for Nova</span>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(docActionBusy)}
                      onClick={() => void handleDocAction(selectedDoc.id, 'delete')}
                      aria-label="Delete syllabus document"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-teal-800 bg-[#071f26] text-slate-400 hover:border-rose-500 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Reject reason bar */}
                {selectedDoc.approvalStatus !== 'rejected' && (
                  <div className="flex flex-wrap items-center gap-2 border-b border-teal-900/70 bg-[#071f26]/60 px-4 py-2">
                    <input
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Optional rejection reason (e.g. outdated session or incomplete PDF)..."
                      className="h-8 flex-1 rounded-lg border border-teal-800 bg-[#04141b] px-2.5 text-xs text-white placeholder-slate-500 focus:border-rose-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={Boolean(docActionBusy)}
                      onClick={() => void handleDocAction(selectedDoc.id, 'reject')}
                      className="flex h-8 items-center gap-1 rounded-lg border border-rose-500/50 bg-rose-500/15 px-3 text-[11px] font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                )}

                <div className="flex-1 overflow-y-auto p-4">
                  {previewTab === 'pdf' ? (
                    idToken ? (
                      <iframe
                        src={`/api/curriculum/admin/pdf/${encodeURIComponent(
                          selectedDoc.id
                        )}?token=${encodeURIComponent(idToken)}`}
                        title={`PDF Preview: ${selectedDoc.title}`}
                        className="h-full min-h-[520px] w-full rounded-xl border border-teal-800 bg-white"
                      />
                    ) : (
                      <div className="p-6 text-center text-xs text-slate-400">
                        Loading authenticated PDF preview...
                      </div>
                    )
                  ) : (
                    <div className="space-y-4">
                      {selectedDoc.missingAlerts.length > 0 && (
                        <div className="space-y-1.5 rounded-xl border border-amber-500/40 bg-amber-950/30 p-3">
                          <h4 className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                            <AlertTriangle className="h-4 w-4" /> Missing Chapter & Verification Alerts
                          </h4>
                          {selectedDoc.missingAlerts.map((alert, idx) => (
                            <p key={idx} className="text-[11px] text-amber-100">
                              <span className="font-mono uppercase text-amber-400">
                                [{alert.severity}]
                              </span>{' '}
                              {alert.message}
                            </p>
                          ))}
                        </div>
                      )}

                      {!selectedDoc.extracted ? (
                        <div className="rounded-xl border border-teal-900 bg-[#04141b] p-6 text-center text-xs text-slate-300">
                          <FileText className="mx-auto mb-2 h-8 w-8 text-teal-500" />
                          <p>No structured syllabus extracted yet. Click Re-extract above.</p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-teal-800 bg-[#04141b] p-3 text-xs">
                            <div>
                              <span className="text-slate-400">Confidence:</span>{' '}
                              <span className="font-bold text-amber-300">
                                {Math.round(selectedDoc.extracted.sourceConfidence * 100)}%
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400">Chapters:</span>{' '}
                              <span className="font-bold text-white">
                                {selectedDoc.extracted.chapters.length}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400">Model:</span>{' '}
                              <span className="font-mono text-teal-300">
                                {selectedDoc.extracted.extractionModel}
                              </span>
                            </div>
                          </div>

                          {selectedDoc.extracted.chapters.map((ch) => (
                            <div
                              key={`${ch.chapterNumber}-${ch.title}`}
                              className="rounded-xl border border-teal-900 bg-[#071f26]/70 p-3.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <h5 className="text-xs font-bold text-white">
                                  <span className="font-mono text-amber-300">
                                    Ch {ch.chapterNumber}.
                                  </span>{' '}
                                  {ch.title}
                                </h5>
                                <div className="flex items-center gap-2 text-[10px] text-teal-300">
                                  <span>{ch.unit}</span>
                                  {ch.pageRef && (
                                    <span className="font-mono text-amber-200">{ch.pageRef}</span>
                                  )}
                                </div>
                              </div>
                              {ch.summary && (
                                <p className="mt-1 text-[11px] text-slate-300">{ch.summary}</p>
                              )}
                              {ch.learningObjectives.length > 0 && (
                                <div className="mt-2">
                                  <p className="text-[10px] font-bold uppercase text-amber-300">
                                    Learning Objectives
                                  </p>
                                  <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-[11px] text-slate-200">
                                    {ch.learningObjectives.slice(0, 5).map((obj, i) => (
                                      <li key={i}>{obj}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                              {ch.topics.length > 0 && (
                                <div className="mt-2 space-y-1">
                                  <p className="text-[10px] font-bold uppercase text-teal-300">
                                    Topics & Subtopics
                                  </p>
                                  {ch.topics.map((t, i) => (
                                    <div
                                      key={i}
                                      className="rounded-lg border border-teal-900/80 bg-[#04141b] px-2.5 py-1.5 text-[11px]"
                                    >
                                      <p className="font-semibold text-white">
                                        {t.title}
                                        {t.pageRef ? (
                                          <span className="ml-2 font-mono text-[10px] text-amber-300">
                                            ({t.pageRef})
                                          </span>
                                        ) : null}
                                      </p>
                                      {t.subtopics.length > 0 && (
                                        <p className="mt-0.5 text-[10px] text-slate-300">
                                          {t.subtopics.map((s) => s.title).join(' · ')}
                                        </p>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-xs text-slate-400">
                <FileSearch className="mb-2 h-10 w-10 text-teal-700" />
                <p className="font-semibold text-slate-200">
                  Select a downloaded syllabus to review & approve
                </p>
                <p className="mt-1">
                  Professor Nova strictly teaches from Admin-Approved syllabus documents only.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: DISCOVERED SOURCES */}
      {subTab === 'sources' && (
        <div className="flex-1 overflow-y-auto bg-[#04141b] p-4">
          {groundingSummary && (
            <div className="mb-4 rounded-xl border border-amber-500/30 bg-[#071f26] p-3 text-[11px] text-slate-200">
              <p className="mb-1 font-bold text-amber-300">Latest Search Grounding Summary</p>
              <p className="whitespace-pre-line">{groundingSummary}</p>
            </div>
          )}

          {(data?.candidates || []).length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center gap-2 text-center text-xs text-slate-400">
              <Globe className="h-8 w-8 text-teal-600" />
              <p className="font-semibold text-slate-200">No official sources discovered yet</p>
              <p>Choose a board, session, class, and subject above, then click Discover Official Sources.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {(data?.candidates || []).map((cand) => (
                <div
                  key={cand.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-teal-900 bg-[#071f26]/85 p-3 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {trustBadge(cand.trustTier)}
                      {cand.isPdfCandidate && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                          PDF
                        </span>
                      )}
                      {cand.citationVerified && (
                        <span className="rounded bg-teal-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-teal-200">
                          Search Citation
                        </span>
                      )}
                      <span className="font-mono text-[10px] text-slate-400">{cand.domain}</span>
                    </div>
                    <p className="truncate text-xs font-bold text-white">{cand.title}</p>
                    <p className="text-[11px] text-teal-200">
                      {cand.boardName} · {cand.academicYear} · {cand.className} · {cand.subject}
                    </p>
                    <a
                      href={cand.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] text-amber-300 hover:underline"
                    >
                      <ExternalLink className="h-2.5 w-2.5" />
                      <span className="max-w-[460px] truncate">{cand.url}</span>
                    </a>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {cand.linkedDocumentId ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDocId(cand.linkedDocumentId!);
                          setSubTab('review');
                        }}
                        className="flex h-8 items-center gap-1 rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-3 text-[11px] font-bold text-emerald-200"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>View in Review</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={downloadingUrl === cand.url}
                        onClick={() => void handleDownloadCandidate(cand)}
                        className="flex h-8 items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                      >
                        {downloadingUrl === cand.url ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        <span>Download & Extract</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: BOARDS, SESSIONS, AUTO-UPDATE SCHEDULER & ALERTS */}
      {subTab === 'scheduler' && (
        <div className="flex-1 space-y-5 overflow-y-auto bg-[#04141b] p-4">
          {/* Scheduler Card */}
          <section className="rounded-xl border border-amber-500/35 bg-[#071f26] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="flex items-center gap-1.5 text-sm font-bold text-white">
                  <Clock className="h-4 w-4 text-amber-400" />
                  Automatic Board Update Discovery Scheduler
                </h4>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  Periodically checks official board portals for new academic sessions or revised
                  syllabi and alerts admins (never auto-publishes).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void handleUpdateScheduler({ enabled: !(data?.scheduler.enabled ?? false) })
                  }
                  className={`h-8 rounded-lg px-3 text-xs font-bold ${
                    data?.scheduler.enabled
                      ? 'bg-emerald-600 text-white'
                      : 'border border-teal-700 bg-[#04141b] text-slate-200'
                  }`}
                >
                  {data?.scheduler.enabled ? 'Auto-Check ON' : 'Auto-Check OFF'}
                </button>
                <button
                  type="button"
                  disabled={runningScheduler}
                  onClick={() => void handleRunSchedulerNow()}
                  className="flex h-8 items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  {runningScheduler ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  <span>Run Check Now</span>
                </button>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-teal-200">
              <label className="flex items-center gap-2">
                Interval (hours):
                <input
                  type="number"
                  min={1}
                  max={168}
                  value={data?.scheduler.intervalHours ?? 24}
                  onChange={(e) =>
                    void handleUpdateScheduler({ intervalHours: Number(e.target.value) || 24 })
                  }
                  className="h-7 w-16 rounded border border-teal-700 bg-[#04141b] px-2 text-center text-white"
                />
              </label>
              <span>Last run: {formatTimestamp(data?.scheduler.lastRunAt)}</span>
              <span>Next run: {formatTimestamp(data?.scheduler.nextScheduledRunAt)}</span>
            </div>
          </section>

          {/* Notifications */}
          <section className="rounded-xl border border-teal-900 bg-[#071f26]/70 p-4">
            <div className="mb-2 flex items-center justify-between">
              <h4 className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                <Bell className="h-4 w-4" /> Discovery Alerts ({data?.notifications.length ?? 0})
              </h4>
              {unreadAlerts > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAlertsRead()}
                  className="text-[11px] font-semibold text-teal-300 hover:underline"
                >
                  Mark all read
                </button>
              )}
            </div>
            {(data?.notifications || []).length === 0 ? (
              <p className="text-xs text-slate-400">No new alerts yet.</p>
            ) : (
              <div className="max-h-48 space-y-1.5 overflow-y-auto">
                {(data?.notifications || []).map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-lg border px-3 py-2 text-[11px] ${
                      n.read
                        ? 'border-teal-900/60 bg-[#04141b] text-slate-300'
                        : 'border-amber-500/40 bg-amber-950/25 text-amber-100'
                    }`}
                  >
                    <p className="font-bold text-white">{n.title}</p>
                    <p>{n.message}</p>
                    <p className="mt-0.5 text-[10px] text-slate-400">{formatTimestamp(n.createdAt)}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Academic Sessions & Boards */}
          <div className="grid gap-4 md:grid-cols-2">
            <section className="rounded-xl border border-teal-900 bg-[#071f26]/70 p-4">
              <h4 className="text-xs font-bold text-amber-300">Academic Sessions</h4>
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={newSession}
                  onChange={(e) => setNewSession(e.target.value)}
                  placeholder="e.g. 2027-28"
                  className="h-8 flex-1 rounded-lg border border-teal-800 bg-[#04141b] px-2.5 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => void handleAddSession()}
                  className="flex h-8 items-center gap-1 rounded-lg bg-amber-500 px-3 text-xs font-bold text-slate-950"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {sessions.map((s) => (
                  <span
                    key={s}
                    className="rounded border border-teal-700 bg-[#04141b] px-2.5 py-1 font-mono text-[11px] text-amber-200"
                  >
                    {s}
                  </span>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-teal-900 bg-[#071f26]/70 p-4">
              <h4 className="text-xs font-bold text-amber-300">Education Boards</h4>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                <input
                  type="text"
                  value={newBoardShort}
                  onChange={(e) => setNewBoardShort(e.target.value)}
                  placeholder="Code (e.g. BIHAR)"
                  className="h-8 rounded-lg border border-teal-800 bg-[#04141b] px-2 text-xs text-white"
                />
                <input
                  type="text"
                  value={newBoardName}
                  onChange={(e) => setNewBoardName(e.target.value)}
                  placeholder="Board name"
                  className="h-8 rounded-lg border border-teal-800 bg-[#04141b] px-2 text-xs text-white"
                />
                <input
                  type="text"
                  value={newBoardDomain}
                  onChange={(e) => setNewBoardDomain(e.target.value)}
                  placeholder="Domain (gov.in)"
                  className="h-8 rounded-lg border border-teal-800 bg-[#04141b] px-2 text-xs text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleAddBoard()}
                className="mt-2 flex h-8 items-center gap-1 rounded-lg bg-amber-500 px-3 text-xs font-bold text-slate-950"
              >
                <Plus className="h-3.5 w-3.5" /> Add Board
              </button>
              <div className="mt-3 max-h-40 space-y-1 overflow-y-auto">
                {boards.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between rounded-lg border border-teal-900 bg-[#04141b] px-2.5 py-1.5 text-[11px]"
                  >
                    <span className="truncate font-semibold text-white">
                      {b.shortName} · {b.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleToggleBoard(b.id, !b.enabled)}
                      className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                        b.enabled
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-700 text-slate-300'
                      }`}
                    >
                      {b.enabled ? 'Active' : 'Off'}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
