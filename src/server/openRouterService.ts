import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  OpenRouterAdminOverview,
  OpenRouterFreeModelEntry,
  OpenRouterPublicStatus,
  OpenRouterSyncLog,
} from '../types/openRouter.ts';

const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models';
const OPENROUTER_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DATA_DIR = path.resolve(process.cwd(), 'data');
const REGISTRY_FILE = path.join(DATA_DIR, 'openrouter_free_models.json');
const DEFAULT_SYNC_INTERVAL_HOURS = 6;
const NEW_MODEL_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

interface PersistedRegistry {
  version: 1;
  pinnedModelId: string | null;
  lastSyncedAt: string | null;
  lastBenchmarkedAt: string | null;
  autoSyncIntervalHours: number;
  models: Record<string, OpenRouterFreeModelEntry>;
  syncLogs: OpenRouterSyncLog[];
}

interface RawOpenRouterModel {
  id?: string;
  name?: string;
  description?: string;
  context_length?: number;
  top_provider?: {
    max_completion_tokens?: number | null;
  };
  pricing?: {
    prompt?: string | number;
    completion?: string | number;
  };
  architecture?: {
    input_modalities?: string[];
    output_modalities?: string[];
  };
  supported_parameters?: string[];
}

// Fast well-known free model families used strictly as an initial tie-breaker before live latency stats exist
const INITIAL_SPEED_HINTS: RegExp[] = [
  /gemini.*flash/i,
  /lightning/i,
  /gemma.*(?:26b|27b|12b|9b|4b)/i,
  /lfm-?\d.*(?:1\.7b|3b|7b|8b)/i,
  /llama-?3\.[123].*(?:8b|3b|1b|70b)/i,
  /qwen.*(?:7b|8b|14b|32b|coder|flash)/i,
  /mistral.*(?:7b|small|nemo)/i,
  /deepseek.*(?:chat|v3)/i,
  /^openrouter\/free$/i,
];

let registryCache: PersistedRegistry | null = null;
let syncTimer: NodeJS.Timeout | null = null;
let isSyncing = false;
let isBenchmarking = false;

function getOpenRouterApiKey(): string {
  const key = (process.env.OPENROUTER_API_KEY || '').trim();
  return key;
}

export function isOpenRouterConfigured(): boolean {
  return getOpenRouterApiKey().length > 10;
}

function createEmptyRegistry(): PersistedRegistry {
  return {
    version: 1,
    pinnedModelId: null,
    lastSyncedAt: null,
    lastBenchmarkedAt: null,
    autoSyncIntervalHours: DEFAULT_SYNC_INTERVAL_HOURS,
    models: {},
    syncLogs: [],
  };
}

function loadRegistry(): PersistedRegistry {
  if (registryCache) return registryCache;
  try {
    if (fs.existsSync(REGISTRY_FILE)) {
      const raw = fs.readFileSync(REGISTRY_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedRegistry>;
      registryCache = {
        version: 1,
        pinnedModelId:
          typeof parsed.pinnedModelId === 'string' && parsed.pinnedModelId.trim()
            ? parsed.pinnedModelId.trim()
            : null,
        lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
        lastBenchmarkedAt:
          typeof parsed.lastBenchmarkedAt === 'string' ? parsed.lastBenchmarkedAt : null,
        autoSyncIntervalHours:
          typeof parsed.autoSyncIntervalHours === 'number' && parsed.autoSyncIntervalHours >= 1
            ? parsed.autoSyncIntervalHours
            : DEFAULT_SYNC_INTERVAL_HOURS,
        models: parsed.models && typeof parsed.models === 'object' ? parsed.models : {},
        syncLogs: Array.isArray(parsed.syncLogs) ? parsed.syncLogs.slice(0, 30) : [],
      };
      return registryCache;
    }
  } catch (err) {
    console.error('[openRouter] Failed to load registry, starting fresh:', err);
  }
  registryCache = createEmptyRegistry();
  return registryCache;
}

function saveRegistry(reg: PersistedRegistry): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${REGISTRY_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(reg, null, 2), 'utf-8');
    fs.renameSync(tmpFile, REGISTRY_FILE);
  } catch (err) {
    console.error('[openRouter] Failed to persist free model registry:', err);
  }
}

function isFreeChatModel(raw: RawOpenRouterModel): boolean {
  if (!raw?.id || typeof raw.id !== 'string') return false;
  const id = raw.id.trim();
  if (!id) return false;

  const promptPrice = Number(raw.pricing?.prompt ?? NaN);
  const completionPrice = Number(raw.pricing?.completion ?? NaN);
  const zeroPriced =
    Number.isFinite(promptPrice) &&
    Number.isFinite(completionPrice) &&
    promptPrice === 0 &&
    completionPrice === 0;
  const taggedFree = id.endsWith(':free') || id === 'openrouter/free';

  if (!taggedFree && !zeroPriced) {
    return false;
  }

  // Filter out non-chat media/embedding/audio/music/video models; keep text-generating chat models
  const outputMods = Array.isArray(raw.architecture?.output_modalities)
    ? raw.architecture!.output_modalities.map((m) => String(m).toLowerCase())
    : [];
  if (outputMods.length > 0 && !outputMods.includes('text')) {
    return false;
  }
  if (/embed|moderation|whisper|tts|rerank|guard|lyria|music|imagen|veo|sora|audio|video/i.test(id)) {
    return false;
  }
  if (/^~.+:free$/i.test(id)) {
    // Skip duplicate tilde-prefixed experimental aliases when concrete models are already listed
    return false;
  }

  return true;
}

function getSpeedHintIndex(modelId: string): number {
  const idx = INITIAL_SPEED_HINTS.findIndex((re) => re.test(modelId));
  return idx === -1 ? INITIAL_SPEED_HINTS.length + 1 : idx;
}

function getRankedModelsInternal(reg: PersistedRegistry): OpenRouterFreeModelEntry[] {
  const now = Date.now();
  const activeModels = Object.values(reg.models).filter((m) => m.active);

  activeModels.sort((a, b) => {
    // 1. Admin pinned model always first (if active & not in active cooldown)
    const aPinnedHealthy = reg.pinnedModelId === a.id && a.cooldownUntil <= now;
    const bPinnedHealthy = reg.pinnedModelId === b.id && b.cooldownUntil <= now;
    if (aPinnedHealthy !== bPinnedHealthy) return aPinnedHealthy ? -1 : 1;

    // 2. Healthy models before cooldown models
    const aCool = a.cooldownUntil > now;
    const bCool = b.cooldownUntil > now;
    if (aCool !== bCool) return aCool ? 1 : -1;

    // 3. Models with measured latency rank strictly fastest-first
    const aHasSpeed = a.avgLatencyMs !== null && Number.isFinite(a.avgLatencyMs);
    const bHasSpeed = b.avgLatencyMs !== null && Number.isFinite(b.avgLatencyMs);
    if (aHasSpeed && bHasSpeed) {
      // Slight penalty per consecutive failure so flaky models drop quickly
      const aScore = (a.avgLatencyMs as number) + a.consecutiveFailures * 1200;
      const bScore = (b.avgLatencyMs as number) + b.consecutiveFailures * 1200;
      if (aScore !== bScore) return aScore - bScore;
    }
    if (aHasSpeed !== bHasSpeed) return aHasSpeed ? -1 : 1;

    // 4. Tie-break unprobed models by fast-family heuristic, then avoid slow meta-router ahead of direct fast models
    const aHint = getSpeedHintIndex(a.id);
    const bHint = getSpeedHintIndex(b.id);
    if (aHint !== bHint) return aHint - bHint;

    if (a.isMetaRouter !== b.isMetaRouter) return a.isMetaRouter ? 1 : -1;
    return (b.contextLength || 0) - (a.contextLength || 0);
  });

  return activeModels.map((entry, idx) => ({
    ...entry,
    isNew: now - Date.parse(entry.firstSeenAt) < NEW_MODEL_WINDOW_MS,
    isPinned: reg.pinnedModelId === entry.id,
    rank: idx + 1,
  }));
}

/**
 * Fetches OpenRouter's live public catalog and automatically adds ALL free models
 * (including any newly launched free models in the future).
 */
export async function syncOpenRouterFreeModels(
  triggeredBy: 'startup' | 'scheduled' | 'manual' = 'manual'
): Promise<OpenRouterSyncLog> {
  if (isSyncing) {
    const reg = loadRegistry();
    return {
      id: `sync_skip_${Date.now()}`,
      triggeredBy,
      timestamp: new Date().toISOString(),
      totalFreeModels: Object.values(reg.models).filter((m) => m.active).length,
      newlyAddedIds: [],
      removedCount: 0,
      error: 'Sync already in progress.',
    };
  }

  isSyncing = true;
  const reg = loadRegistry();
  const nowIso = new Date().toISOString();
  const newlyAddedIds: string[] = [];
  let removedCount = 0;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    const apiKey = getOpenRouterApiKey();
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const res = await fetch(OPENROUTER_MODELS_URL, {
      method: 'GET',
      headers,
      signal: controller.signal,
    }).finally(() => clearTimeout(timeout));

    if (!res.ok) {
      throw new Error(`OpenRouter catalog HTTP ${res.status}`);
    }

    const payload = (await res.json()) as { data?: RawOpenRouterModel[] };
    const rawList = Array.isArray(payload?.data) ? payload.data : [];
    const seenIds = new Set<string>();

    for (const raw of rawList) {
      if (!isFreeChatModel(raw)) continue;
      const id = String(raw.id).trim();
      seenIds.add(id);

      const inputMods = Array.isArray(raw.architecture?.input_modalities)
        ? raw.architecture!.input_modalities.map((m) => String(m).toLowerCase())
        : [];
      const supportedParams = Array.isArray(raw.supported_parameters)
        ? raw.supported_parameters.map((p) => String(p).toLowerCase())
        : [];

      const existing = reg.models[id];
      if (!existing) {
        newlyAddedIds.push(id);
        reg.models[id] = {
          id,
          name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : id,
          description:
            typeof raw.description === 'string' ? raw.description.trim().slice(0, 220) : undefined,
          contextLength: Number(raw.context_length) || 0,
          maxCompletionTokens:
            typeof raw.top_provider?.max_completion_tokens === 'number'
              ? raw.top_provider.max_completion_tokens
              : undefined,
          supportsVision: inputMods.includes('image'),
          supportsJson:
            supportedParams.includes('response_format') ||
            supportedParams.includes('structured_outputs'),
          supportsTools: supportedParams.includes('tools'),
          isMetaRouter: id === 'openrouter/free',
          firstSeenAt: nowIso,
          lastSeenAt: nowIso,
          isNew: true,
          active: true,
          avgLatencyMs: null,
          lastLatencyMs: null,
          lastProbeAt: null,
          lastSuccessAt: null,
          lastErrorAt: null,
          lastErrorMessage: null,
          successCount: 0,
          failCount: 0,
          consecutiveFailures: 0,
          cooldownUntil: 0,
          rank: 999,
          isPinned: reg.pinnedModelId === id,
        };
      } else {
        existing.name =
          typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : existing.name;
        existing.contextLength = Number(raw.context_length) || existing.contextLength;
        existing.supportsVision = inputMods.includes('image');
        existing.supportsJson =
          supportedParams.includes('response_format') ||
          supportedParams.includes('structured_outputs');
        existing.supportsTools = supportedParams.includes('tools');
        existing.lastSeenAt = nowIso;
        existing.active = true;
      }
    }

    // Mark models no longer listed on OpenRouter as inactive (never delete telemetry history silently)
    for (const entry of Object.values(reg.models)) {
      if (entry.active && !seenIds.has(entry.id)) {
        entry.active = false;
        removedCount += 1;
        if (reg.pinnedModelId === entry.id) {
          reg.pinnedModelId = null;
        }
      }
    }

    reg.lastSyncedAt = nowIso;
    const totalFreeModels = seenIds.size;
    const log: OpenRouterSyncLog = {
      id: `sync_${crypto.randomBytes(4).toString('hex')}`,
      triggeredBy,
      timestamp: nowIso,
      totalFreeModels,
      newlyAddedIds: newlyAddedIds.slice(0, 50),
      removedCount,
    };
    reg.syncLogs = [log, ...reg.syncLogs].slice(0, 30);
    saveRegistry(reg);

    if (newlyAddedIds.length > 0) {
      console.log(
        `[openRouter] Discovered ${newlyAddedIds.length} new free model(s) (total active free: ${totalFreeModels}).`
      );
    }
    return log;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to fetch OpenRouter model catalog.';
    const log: OpenRouterSyncLog = {
      id: `sync_err_${crypto.randomBytes(4).toString('hex')}`,
      triggeredBy,
      timestamp: nowIso,
      totalFreeModels: Object.values(reg.models).filter((m) => m.active).length,
      newlyAddedIds: [],
      removedCount: 0,
      error: msg,
    };
    reg.syncLogs = [log, ...reg.syncLogs].slice(0, 30);
    saveRegistry(reg);
    console.warn(`[openRouter] Catalog sync warning (${triggeredBy}):`, msg);
    return log;
  } finally {
    isSyncing = false;
  }
}

function recordModelSuccess(modelId: string, latencyMs: number): void {
  const reg = loadRegistry();
  const entry = reg.models[modelId];
  if (!entry) return;
  const clamped = Math.max(50, Math.round(latencyMs));
  entry.lastLatencyMs = clamped;
  entry.avgLatencyMs =
    entry.avgLatencyMs === null
      ? clamped
      : Math.round(entry.avgLatencyMs * 0.65 + clamped * 0.35);
  entry.lastSuccessAt = new Date().toISOString();
  entry.lastProbeAt = entry.lastSuccessAt;
  entry.successCount += 1;
  entry.consecutiveFailures = 0;
  entry.cooldownUntil = 0;
  entry.lastErrorMessage = null;
  saveRegistry(reg);
}

function recordModelFailure(modelId: string, status: number, reason: string): void {
  const reg = loadRegistry();
  const entry = reg.models[modelId];
  if (!entry) return;
  entry.failCount += 1;
  entry.consecutiveFailures += 1;
  entry.lastErrorAt = new Date().toISOString();
  entry.lastProbeAt = entry.lastErrorAt;
  entry.lastErrorMessage = reason.slice(0, 180);

  // Adaptive circuit breaker cooldown
  let cooldownMs = 45 * 1000;
  if (status === 404 || status === 410) {
    cooldownMs = 15 * 60 * 1000;
  } else if (status === 429) {
    cooldownMs = 90 * 1000;
  } else if (entry.consecutiveFailures >= 3) {
    cooldownMs = 3 * 60 * 1000;
  }
  entry.cooldownUntil = Date.now() + cooldownMs;
  saveRegistry(reg);
}

/**
 * Benchmarks up to `maxModels` active free models with a tiny 1-token prompt to rank
 * the genuinely fastest responding model as #1 preference.
 */
export async function benchmarkFreeModels(maxModels = 10): Promise<{
  benchmarked: number;
  succeeded: number;
  fastestModelId: string | null;
  fastestLatencyMs: number | null;
}> {
  const apiKey = getOpenRouterApiKey();
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is not configured in server Secrets.');
  }
  if (isBenchmarking) {
    throw new Error('A speed benchmark is already running. Please wait a few seconds.');
  }

  isBenchmarking = true;
  try {
    const reg = loadRegistry();
    let ranked = getRankedModelsInternal(reg);
    if (ranked.length === 0) {
      await syncOpenRouterFreeModels('manual');
      ranked = getRankedModelsInternal(loadRegistry());
    }

    // Prioritize unprobed models + top known contenders for a fair, fast sweep
    const unprobed = ranked.filter((m) => m.lastProbeAt === null && !m.isMetaRouter);
    const contenders = ranked.filter((m) => m.lastProbeAt !== null && !m.isMetaRouter);
    const candidates = [...unprobed.slice(0, 6), ...contenders.slice(0, 6)]
      .filter((m, idx, arr) => arr.findIndex((x) => x.id === m.id) === idx)
      .slice(0, Math.min(14, Math.max(1, maxModels)));

    let succeeded = 0;
    const appOrigin = process.env.APP_URL || 'https://gurugyan-ai.local';

    // Run in small parallel batches of 3 to avoid tripping OpenRouter RPM burst limits
    for (let i = 0; i < candidates.length; i += 3) {
      const batch = candidates.slice(i, i + 3);
      await Promise.all(
        batch.map(async (model) => {
          const started = Date.now();
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 7500);
          try {
            const res = await fetch(OPENROUTER_CHAT_URL, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
                'HTTP-Referer': appOrigin,
                'X-Title': 'GURUGYAN AI Classroom',
              },
              body: JSON.stringify({
                model: model.id,
                messages: [{ role: 'user', content: 'Reply OK' }],
                max_tokens: 4,
                temperature: 0,
              }),
              signal: controller.signal,
            });
            const latency = Date.now() - started;
            if (!res.ok) {
              const errText = await res.text().catch(() => '');
              recordModelFailure(model.id, res.status, `HTTP ${res.status}: ${errText.slice(0, 90)}`);
              return;
            }
            const json = (await res.json()) as {
              choices?: Array<{ message?: { content?: string } }>;
            };
            const content = json.choices?.[0]?.message?.content;
            if (typeof content === 'string' && content.trim().length > 0) {
              recordModelSuccess(model.id, latency);
              succeeded += 1;
            } else {
              recordModelFailure(model.id, 502, 'Empty response from model probe');
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Probe timeout/error';
            recordModelFailure(model.id, 408, msg);
          } finally {
            clearTimeout(timer);
          }
        })
      );
    }

    const updated = loadRegistry();
    updated.lastBenchmarkedAt = new Date().toISOString();
    saveRegistry(updated);

    const freshRanked = getRankedModelsInternal(updated);
    const fastest = freshRanked.find((m) => m.avgLatencyMs !== null) || freshRanked[0] || null;

    return {
      benchmarked: candidates.length,
      succeeded,
      fastestModelId: fastest?.id || null,
      fastestLatencyMs: fastest?.avgLatencyMs ?? null,
    };
  } finally {
    isBenchmarking = false;
  }
}

export function setPinnedOpenRouterModel(modelId: string | null): OpenRouterPublicStatus {
  const reg = loadRegistry();
  if (modelId === null || modelId === '') {
    reg.pinnedModelId = null;
  } else {
    const clean = modelId.trim();
    if (!reg.models[clean] || !reg.models[clean].active) {
      throw new Error('Selected model is not in the active free models catalog.');
    }
    reg.pinnedModelId = clean;
    reg.models[clean].cooldownUntil = 0;
  }
  saveRegistry(reg);
  return getOpenRouterPublicStatus();
}

export function getOpenRouterPublicStatus(): OpenRouterPublicStatus {
  const reg = loadRegistry();
  const ranked = getRankedModelsInternal(reg);
  const now = Date.now();
  const healthy = ranked.filter((m) => m.cooldownUntil <= now);
  const preferred = healthy[0] || ranked[0] || null;

  return {
    configured: isOpenRouterConfigured(),
    totalFreeModels: Object.keys(reg.models).length,
    activeFreeModels: ranked.length,
    healthyCount: healthy.length,
    preferredModelId: preferred?.id || null,
    preferredModelName: preferred?.name || null,
    preferredLatencyMs: preferred?.avgLatencyMs ?? null,
    pinnedModelId: reg.pinnedModelId,
    lastSyncedAt: reg.lastSyncedAt,
    lastBenchmarkedAt: reg.lastBenchmarkedAt,
    newlyAddedCount: ranked.filter((m) => m.isNew).length,
    autoSyncIntervalHours: reg.autoSyncIntervalHours,
  };
}

export function getOpenRouterAdminOverview(): OpenRouterAdminOverview {
  const reg = loadRegistry();
  return {
    status: getOpenRouterPublicStatus(),
    models: getRankedModelsInternal(reg),
    syncLogs: reg.syncLogs,
  };
}

function extractBalancedJson(raw: string): string {
  const stripped = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const start = stripped.indexOf('{');
  const end = stripped.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('Model did not return a JSON object.');
  }
  return stripped.slice(start, end + 1);
}

/**
 * Generates structured JSON using the fastest healthy OpenRouter free model first,
 * automatically cascading through the next fastest free models on failure/timeout/rate-limit.
 */
export async function generateOpenRouterJson(opts: {
  systemInstruction: string;
  userPrompt: string;
  maxTokens?: number;
  temperature?: number;
  maxAttempts?: number;
  validator?: (parsed: Record<string, unknown>) => boolean;
}): Promise<{ text: string; modelId: string; latencyMs: number }> {
  const apiKey = getOpenRouterApiKey();
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is not configured.');
  }

  let ranked = getRankedModelsInternal(loadRegistry());
  if (ranked.length === 0) {
    await syncOpenRouterFreeModels('startup');
    ranked = getRankedModelsInternal(loadRegistry());
  }

  const now = Date.now();
  const healthy = ranked.filter((m) => m.cooldownUntil <= now);
  const pool = healthy.length > 0 ? healthy : ranked;
  const maxAttempts = Math.min(4, Math.max(1, opts.maxAttempts ?? 3));
  const candidates = pool.slice(0, maxAttempts);

  if (candidates.length === 0) {
    throw new Error('No free OpenRouter models available in catalog.');
  }

  const appOrigin = process.env.APP_URL || 'https://gurugyan-ai.local';
  const errors: string[] = [];

  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    const started = Date.now();
    const controller = new AbortController();
    const timeoutMs = i === 0 ? 14000 : 18000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const body: Record<string, unknown> = {
        model: model.id,
        messages: [
          {
            role: 'system',
            content: `${opts.systemInstruction}\n\nIMPORTANT: Return ONLY a single valid JSON object. No markdown fences, no extra prose outside JSON.`,
          },
          { role: 'user', content: opts.userPrompt },
        ],
        temperature: opts.temperature ?? 0.35,
        max_tokens: opts.maxTokens ?? 2600,
      };
      if (model.supportsJson) {
        body.response_format = { type: 'json_object' };
      }

      const res = await fetch(OPENROUTER_CHAT_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': appOrigin,
          'X-Title': 'GURUGYAN AI Classroom',
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const latencyMs = Date.now() - started;

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        const msg = `HTTP ${res.status}: ${errBody.slice(0, 120)}`;
        recordModelFailure(model.id, res.status, msg);
        errors.push(`${model.id} -> ${msg}`);
        continue;
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawContent = json.choices?.[0]?.message?.content;
      if (typeof rawContent !== 'string' || !rawContent.trim()) {
        recordModelFailure(model.id, 502, 'Empty completion content');
        errors.push(`${model.id} -> empty content`);
        continue;
      }

      const cleanedJson = extractBalancedJson(rawContent);
      const parsed = JSON.parse(cleanedJson) as Record<string, unknown>;
      if (opts.validator && !opts.validator(parsed)) {
        recordModelFailure(model.id, 422, 'JSON missing required schema fields');
        errors.push(`${model.id} -> schema validation failed`);
        continue;
      }

      recordModelSuccess(model.id, latencyMs);
      return {
        text: JSON.stringify(parsed),
        modelId: model.id,
        latencyMs,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      recordModelFailure(model.id, 408, msg);
      errors.push(`${model.id} -> ${msg}`);
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(`All OpenRouter free model attempts failed: ${errors.join(' | ')}`);
}

/**
 * Starts background automatic discovery of ALL OpenRouter free models on boot
 * and re-syncs periodically so future free models are added automatically.
 */
export function startOpenRouterModelSync(): void {
  if (syncTimer) return;
  const reg = loadRegistry();
  const intervalMs = Math.max(1, reg.autoSyncIntervalHours || DEFAULT_SYNC_INTERVAL_HOURS) * 60 * 60 * 1000;

  // Initial non-blocking discovery shortly after boot
  const bootTimer = setTimeout(() => {
    void syncOpenRouterFreeModels('startup').then(async () => {
      if (isOpenRouterConfigured()) {
        try {
          await benchmarkFreeModels(8);
        } catch (err) {
          console.warn('[openRouter] Initial speed probe skipped:', err instanceof Error ? err.message : err);
        }
      }
    });
  }, 1200);
  bootTimer.unref?.();

  syncTimer = setInterval(() => {
    void syncOpenRouterFreeModels('scheduled').then(async (log) => {
      if (isOpenRouterConfigured() && log.newlyAddedIds.length > 0) {
        try {
          await benchmarkFreeModels(Math.min(6, log.newlyAddedIds.length + 2));
        } catch {
          // Non-fatal; live requests also measure latency automatically
        }
      }
    });
  }, intervalMs);
  syncTimer.unref?.();
}
