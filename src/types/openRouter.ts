export interface OpenRouterFreeModelEntry {
  id: string;
  name: string;
  description?: string;
  contextLength: number;
  maxCompletionTokens?: number;
  supportsVision: boolean;
  supportsJson: boolean;
  supportsTools: boolean;
  isMetaRouter: boolean;
  firstSeenAt: string;
  lastSeenAt: string;
  isNew: boolean;
  active: boolean; // false if removed from OpenRouter catalog
  avgLatencyMs: number | null;
  lastLatencyMs: number | null;
  lastProbeAt: string | null;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastErrorMessage: string | null;
  successCount: number;
  failCount: number;
  consecutiveFailures: number;
  cooldownUntil: number; // unix ms
  rank: number;
  isPinned: boolean;
}

export interface OpenRouterSyncLog {
  id: string;
  triggeredBy: 'startup' | 'scheduled' | 'manual';
  timestamp: string;
  totalFreeModels: number;
  newlyAddedIds: string[];
  removedCount: number;
  error?: string;
}

export interface OpenRouterPublicStatus {
  configured: boolean;
  totalFreeModels: number;
  activeFreeModels: number;
  healthyCount: number;
  preferredModelId: string | null;
  preferredModelName: string | null;
  preferredLatencyMs: number | null;
  pinnedModelId: string | null;
  lastSyncedAt: string | null;
  lastBenchmarkedAt: string | null;
  newlyAddedCount: number;
  autoSyncIntervalHours: number;
}

export interface OpenRouterAdminOverview {
  status: OpenRouterPublicStatus;
  models: OpenRouterFreeModelEntry[];
  syncLogs: OpenRouterSyncLog[];
}
