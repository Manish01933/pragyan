import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Activity,
  CheckCircle2,
  Clock,
  Cpu,
  Eye,
  Gauge,
  Loader2,
  Pin,
  PinOff,
  RefreshCw,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { OpenRouterAdminOverview, OpenRouterFreeModelEntry } from '../types/openRouter';

interface AdminOpenRouterTabProps {
  user: User | null;
}

function formatContext(ctx: number): string {
  if (!ctx) return '—';
  if (ctx >= 1_000_000) return `${(ctx / 1_000_000).toFixed(1)}M`;
  if (ctx >= 1_000) return `${Math.round(ctx / 1_000)}K`;
  return String(ctx);
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return 'Never';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function AdminOpenRouterTab({ user }: AdminOpenRouterTabProps) {
  const [overview, setOverview] = useState<OpenRouterAdminOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [benchmarking, setBenchmarking] = useState(false);
  const [pinningId, setPinningId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'new' | 'fast' | 'vision'>('all');

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    if (!user) throw new Error('Admin sign-in required.');
    const token = await user.getIdToken();
    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
  }, [user]);

  const loadOverview = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/openrouter/admin/models', { headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not load OpenRouter free models.');
      setOverview(data as OpenRouterAdminOverview);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load model catalog.');
    } finally {
      setLoading(false);
    }
  }, [user, getAuthHeaders]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSync = async () => {
    setSyncing(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/openrouter/admin/sync', {
        method: 'POST',
        headers,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Sync failed.');
      setOverview(data.overview as OpenRouterAdminOverview);
      const addedCount = data?.syncLog?.newlyAddedIds?.length || 0;
      const total = data?.syncLog?.totalFreeModels || 0;
      setNoticeMsg(
        data?.syncLog?.error
          ? `Sync warning: ${data.syncLog.error}`
          : addedCount > 0
          ? `Added ${addedCount} new free model(s)! Total active free models: ${total}.`
          : `Catalog up to date (${total} active free models).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Model sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleBenchmark = async () => {
    setBenchmarking(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/openrouter/admin/benchmark', {
        method: 'POST',
        headers,
        body: JSON.stringify({ maxModels: 12 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Speed test failed.');
      setOverview(data.overview as OpenRouterAdminOverview);
      const fastest = data?.result?.fastestModelId;
      const ms = data?.result?.fastestLatencyMs;
      setNoticeMsg(
        fastest
          ? `Speed test complete (${data.result.succeeded}/${data.result.benchmarked} responded). #1 Fastest: ${fastest}${ms ? ` (${ms} ms)` : ''}.`
          : `Speed test completed (${data.result.succeeded}/${data.result.benchmarked} responded).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Speed benchmark failed.');
    } finally {
      setBenchmarking(false);
    }
  };

  const handleTogglePin = async (modelId: string | null) => {
    setPinningId(modelId ?? '__auto__');
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/openrouter/admin/prefer', {
        method: 'POST',
        headers,
        body: JSON.stringify({ modelId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not update preference.');
      setOverview(data.overview as OpenRouterAdminOverview);
      setNoticeMsg(
        modelId
          ? `Pinned ${modelId} as 1st preference (auto-falls back if unavailable).`
          : 'Auto-Speed mode enabled — fastest healthy free model is automatically #1.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Preference update failed.');
    } finally {
      setPinningId(null);
    }
  };

  const filteredModels = useMemo(() => {
    const list = overview?.models || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((m) => {
      if (filterMode === 'new' && !m.isNew) return false;
      if (filterMode === 'fast' && m.avgLatencyMs === null) return false;
      if (filterMode === 'vision' && !m.supportsVision) return false;
      if (!q) return true;
      return m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q);
    });
  }, [overview?.models, searchQuery, filterMode]);

  const status = overview?.status;
  const now = Date.now();

  const renderStatusBadge = (m: OpenRouterFreeModelEntry) => {
    if (m.cooldownUntil > now) {
      const secs = Math.max(1, Math.round((m.cooldownUntil - now) / 1000));
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-950/50 px-2 py-0.5 text-[10px] font-semibold text-rose-200">
          Cooldown {secs}s
        </span>
      );
    }
    if (m.avgLatencyMs !== null) {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-950/50 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
          <CheckCircle2 className="h-3 w-3" />
          Measured
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
        Ready
      </span>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#04141b]">
      {/* Header Controls & KPI Bar */}
      <div className="space-y-3 border-b border-teal-900/70 bg-[#051a22] px-4 py-3 sm:px-6">
        {!status?.configured && status && (
          <div className="rounded-xl border border-amber-500/45 bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-100">
            <strong className="font-bold text-amber-300">Server Secret Needed:</strong> Add{' '}
            <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[11px] text-amber-200">
              OPENROUTER_API_KEY
            </code>{' '}
            in AI Studio <strong>Settings → Secrets</strong> to activate live free-model routing and
            speed tests. Catalog auto-discovery is already active.
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl border border-teal-900/80 bg-[#041016] px-3 py-2">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase text-slate-400">
              <Cpu className="h-3 w-3 text-emerald-400" />
              Free Models
            </p>
            <p className="mt-0.5 font-display text-lg font-extrabold text-white">
              {status?.activeFreeModels ?? '—'}
            </p>
          </div>
          <div className="rounded-xl border border-teal-900/80 bg-[#041016] px-3 py-2">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase text-slate-400">
              <Zap className="h-3 w-3 text-amber-400" />
              #1 Fastest Model
            </p>
            <p
              className="mt-0.5 truncate font-mono text-xs font-bold text-amber-300"
              title={status?.preferredModelId || 'None'}
            >
              {status?.preferredModelId
                ? status.preferredModelId.replace(/:free$/, '')
                : 'Syncing...'}
            </p>
            {status?.preferredLatencyMs !== null && status?.preferredLatencyMs !== undefined && (
              <p className="text-[10px] text-emerald-300">{status.preferredLatencyMs} ms avg</p>
            )}
          </div>
          <div className="rounded-xl border border-teal-900/80 bg-[#041016] px-3 py-2">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase text-slate-400">
              <Activity className="h-3 w-3 text-sky-400" />
              Healthy Ready
            </p>
            <p className="mt-0.5 font-display text-lg font-extrabold text-sky-300">
              {status?.healthyCount ?? '—'}
            </p>
          </div>
          <div className="rounded-xl border border-teal-900/80 bg-[#041016] px-3 py-2">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase text-slate-400">
              <Sparkles className="h-3 w-3 text-amber-300" />
              New (Auto-Added)
            </p>
            <p className="mt-0.5 font-display text-lg font-extrabold text-emerald-300">
              {status?.newlyAddedCount ?? 0}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleSync()}
            disabled={syncing || loading}
            className="flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Discovering...' : 'Sync Free Models'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleBenchmark()}
            disabled={benchmarking || !status?.configured}
            title={
              status?.configured
                ? 'Ping free models to rank fastest as 1st preference'
                : 'Add OPENROUTER_API_KEY in Secrets to enable speed tests'
            }
            className="flex h-8 items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            {benchmarking ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Gauge className="h-3.5 w-3.5" />
            )}
            <span>{benchmarking ? 'Testing Speed...' : 'Speed Test & Rank'}</span>
          </button>

          {status?.pinnedModelId && (
            <button
              type="button"
              onClick={() => void handleTogglePin(null)}
              disabled={pinningId === '__auto__'}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-950/40 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-900/50"
            >
              <PinOff className="h-3.5 w-3.5" />
              <span>Reset to Auto-Fastest</span>
            </button>
          )}

          <div className="relative ml-auto min-w-[180px] flex-1 sm:max-w-[260px]">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search free model..."
              className="h-8 w-full rounded-lg border border-teal-900 bg-[#041016] pr-3 pl-8 text-xs text-white placeholder-slate-500 outline-none focus:border-amber-400"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'fast', 'new', 'vision'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterMode(mode)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  filterMode === mode
                    ? 'bg-teal-800 text-amber-200'
                    : 'border border-teal-900/70 bg-[#041016] text-slate-300 hover:text-white'
                }`}
              >
                {mode === 'all'
                  ? 'All'
                  : mode === 'fast'
                  ? 'Speed Measured'
                  : mode === 'new'
                  ? 'Newly Added'
                  : 'Vision'}
              </button>
            ))}
          </div>
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3 text-slate-500" />
            Auto-syncs every {status?.autoSyncIntervalHours || 6}h · Last sync:{' '}
            {formatTimestamp(status?.lastSyncedAt || null)}
          </span>
        </div>

        {errorMsg && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-1.5 text-xs text-rose-200">
            {errorMsg}
          </p>
        )}
        {noticeMsg && (
          <p className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-1.5 text-xs text-emerald-200">
            {noticeMsg}
          </p>
        )}
      </div>

      {/* Ranked Free Models List */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-6">
        {loading && !overview ? (
          <div className="flex h-40 items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
            <span>Loading free OpenRouter models...</span>
          </div>
        ) : filteredModels.length === 0 ? (
          <div className="flex h-40 flex-col items-center justify-center gap-2 text-center text-xs text-slate-400">
            <Cpu className="h-8 w-8 text-slate-600" />
            <p>No free models matched your filter.</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-teal-900/70 bg-[#041016]">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-teal-900/70 bg-[#061c24] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="px-3 py-2.5">Rank</th>
                  <th className="px-3 py-2.5">Free Model</th>
                  <th className="px-3 py-2.5">Context</th>
                  <th className="px-3 py-2.5">Speed (Avg / Last)</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Preference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-teal-950/70">
                {filteredModels.map((m) => (
                  <tr
                    key={m.id}
                    className={`transition-colors hover:bg-teal-950/35 ${
                      m.rank === 1 ? 'bg-amber-950/15' : ''
                    }`}
                  >
                    <td className="px-3 py-2.5 font-mono font-bold">
                      <span
                        className={`inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 text-[11px] ${
                          m.rank === 1
                            ? 'bg-amber-500 text-slate-950'
                            : m.rank <= 3
                            ? 'bg-emerald-900/70 text-emerald-200'
                            : 'bg-slate-900 text-slate-300'
                        }`}
                      >
                        #{m.rank}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-white">{m.name}</span>
                        {m.isNew && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
                            New
                          </span>
                        )}
                        {m.supportsVision && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-sky-300">
                            <Eye className="h-2.5 w-2.5" />
                            Vision
                          </span>
                        )}
                        {m.isPinned && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                            <Pin className="h-2.5 w-2.5" />
                            Pinned
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">{m.id}</p>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-300">
                      {formatContext(m.contextLength)}
                    </td>
                    <td className="px-3 py-2.5 font-mono">
                      {m.avgLatencyMs !== null ? (
                        <span className="text-emerald-300">
                          {m.avgLatencyMs} ms
                          {m.lastLatencyMs !== null ? (
                            <span className="text-slate-500"> / {m.lastLatencyMs} ms</span>
                          ) : null}
                        </span>
                      ) : (
                        <span className="text-slate-500">Unprobed</span>
                      )}
                      {m.successCount + m.failCount > 0 && (
                        <p className="text-[10px] text-slate-500">
                          {m.successCount} ok · {m.failCount} err
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2.5">{renderStatusBadge(m)}</td>
                    <td className="px-3 py-2.5 text-right">
                      {m.isPinned ? (
                        <button
                          type="button"
                          onClick={() => void handleTogglePin(null)}
                          disabled={pinningId === '__auto__'}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-amber-400/50 bg-amber-950/40 px-2.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-900/50"
                        >
                          <PinOff className="h-3 w-3" />
                          Unpin
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleTogglePin(m.id)}
                          disabled={pinningId === m.id}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-teal-800 bg-[#051a22] px-2.5 text-[11px] font-semibold text-slate-200 hover:border-amber-400 hover:text-amber-200"
                        >
                          <Pin className="h-3 w-3" />
                          Set 1st
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Recent Auto-Discovery Sync History */}
        {(overview?.syncLogs?.length || 0) > 0 && (
          <div className="mt-4 rounded-xl border border-teal-900/70 bg-[#041016] p-3">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Recent Auto-Discovery Sync Logs
            </h4>
            <div className="mt-2 space-y-1.5">
              {overview!.syncLogs.slice(0, 6).map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-950/70 bg-[#061820] px-2.5 py-1.5 text-[11px]"
                >
                  <span className="font-mono text-slate-300">
                    {formatTimestamp(log.timestamp)} ·{' '}
                    <strong className="text-amber-200">{log.triggeredBy}</strong>
                  </span>
                  {log.error ? (
                    <span className="text-rose-300">{log.error}</span>
                  ) : (
                    <span className="text-emerald-300">
                      {log.totalFreeModels} free active
                      {log.newlyAddedIds.length > 0
                        ? ` · +${log.newlyAddedIds.length} new added`
                        : ''}
                      {log.removedCount > 0 ? ` · ${log.removedCount} retired` : ''}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
