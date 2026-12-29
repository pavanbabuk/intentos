export interface SubAppTelemetryRecord {
  launches: number;
  pins: number;
  quickDissolves: number; // closed or dissolved in < 5,000ms
  lastUsedAt: number;
}

export interface AnonymizedRankEvent {
  subAppId: string | null;
  score: number;
  route: string;
  durationMs: number;
  noMatch: boolean;
  timestamp: number;
}

export interface TelemetryStore {
  schemaVersion: 1;
  updatedAt: number;
  apps: Record<string, SubAppTelemetryRecord>;
  rankEvents?: AnonymizedRankEvent[];
}

export interface AlphaSessionSummary {
  app: 'IntentOS v2 (Private Alpha)';
  schemaVersion: 1;
  exportedAt: string;
  privacyNote: 'Anonymized numeric stats only. Excludes URLs, queries, node content, and API keys.';
  session: {
    theme: 'light' | 'dark';
    viewportBucket: 'mobile' | 'desktop';
    openNodeCount: number;
    pinnedNodeCount: number;
    dissolvedNodeCount: number;
  };
  subApps: Record<
    string,
    {
      launches: number;
      pins: number;
      quickDissolves: number;
      pinRate: number;
      quickDissolveRate: number;
      usageScore: number;
    }
  >;
  rankingStats: {
    totalEvaluations: number;
    noMatchCount: number;
    avgScore: number;
    avgDurationMs: number;
    recentEvents: AnonymizedRankEvent[];
  };
}

export const TELEMETRY_STORAGE_KEY = 'intentos:telemetry:v1';
export const QUICK_DISSOLVE_THRESHOLD_MS = 5000;
const HALF_LIFE_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const MAX_RANK_EVENTS = 50;

export function createEmptyTelemetry(): TelemetryStore {
  return {
    schemaVersion: 1,
    updatedAt: Date.now(),
    apps: {},
    rankEvents: [],
  };
}

export function loadTelemetry(): TelemetryStore {
  if (typeof window === 'undefined') return createEmptyTelemetry();
  try {
    const raw = window.localStorage.getItem(TELEMETRY_STORAGE_KEY);
    if (!raw) return createEmptyTelemetry();
    const parsed = JSON.parse(raw) as Partial<TelemetryStore>;
    if (!parsed || parsed.schemaVersion !== 1 || !parsed.apps || typeof parsed.apps !== 'object') {
      return createEmptyTelemetry();
    }
    return {
      schemaVersion: 1,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      apps: parsed.apps,
      rankEvents: Array.isArray(parsed.rankEvents) ? parsed.rankEvents.slice(-MAX_RANK_EVENTS) : [],
    };
  } catch {
    return createEmptyTelemetry();
  }
}

export function saveTelemetry(store: TelemetryStore): void {
  if (typeof window === 'undefined') return;
  try {
    const next: TelemetryStore = {
      ...store,
      schemaVersion: 1,
      updatedAt: Date.now(),
    };
    window.localStorage.setItem(TELEMETRY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearTelemetry(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TELEMETRY_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

function getOrInitRecord(store: TelemetryStore, subAppId: string): SubAppTelemetryRecord {
  const existing = store.apps[subAppId];
  if (existing) return existing;
  return { launches: 0, pins: 0, quickDissolves: 0, lastUsedAt: 0 };
}

export function recordLaunch(store: TelemetryStore, subAppId: string, now = Date.now()): TelemetryStore {
  const prev = getOrInitRecord(store, subAppId);
  return {
    ...store,
    updatedAt: now,
    apps: {
      ...store.apps,
      [subAppId]: {
        ...prev,
        launches: prev.launches + 1,
        lastUsedAt: now,
      },
    },
  };
}

export function recordPin(
  store: TelemetryStore,
  subAppId: string,
  pinned: boolean,
  now = Date.now()
): TelemetryStore {
  const prev = getOrInitRecord(store, subAppId);
  return {
    ...store,
    updatedAt: now,
    apps: {
      ...store.apps,
      [subAppId]: {
        ...prev,
        pins: Math.max(0, prev.pins + (pinned ? 1 : -1)),
        lastUsedAt: now,
      },
    },
  };
}

export function recordDissolve(
  store: TelemetryStore,
  subAppId: string,
  openedAtMs: number,
  now = Date.now()
): { store: TelemetryStore; wasQuickDissolve: boolean } {
  const elapsed = now - openedAtMs;
  const wasQuickDissolve = elapsed >= 0 && elapsed < QUICK_DISSOLVE_THRESHOLD_MS;
  if (!wasQuickDissolve) {
    return { store, wasQuickDissolve: false };
  }
  const prev = getOrInitRecord(store, subAppId);
  return {
    wasQuickDissolve: true,
    store: {
      ...store,
      updatedAt: now,
      apps: {
        ...store.apps,
        [subAppId]: {
          ...prev,
          quickDissolves: prev.quickDissolves + 1,
          lastUsedAt: now,
        },
      },
    },
  };
}

/**
 * Records an anonymized ranking evaluation (no query text, no URLs, no PII).
 */
export function recordRankEvent(
  store: TelemetryStore,
  event: Omit<AnonymizedRankEvent, 'timestamp'>,
  now = Date.now()
): TelemetryStore {
  const prevEvents = Array.isArray(store.rankEvents) ? store.rankEvents : [];
  const nextEvents = [
    ...prevEvents,
    {
      subAppId: event.subAppId,
      score: Number(event.score.toFixed(1)),
      route: event.route,
      durationMs: Number(event.durationMs.toFixed(3)),
      noMatch: event.noMatch,
      timestamp: now,
    },
  ].slice(-MAX_RANK_EVENTS);

  return {
    ...store,
    updatedAt: now,
    rankEvents: nextEvents,
  };
}

/**
 * Computes personal usage & feedback score on a 0..20 scale.
 * Unseen tools start at a neutral 10 so native sub-apps are never starved on first run.
 * Quick dissolves (<5s) apply a clear penalty; pins and decayed reuses boost up to 20.
 */
export function computeUsageScore(
  subAppId: string,
  store: TelemetryStore,
  now = Date.now()
): { score: number; pinRate: number; decayedReuse: number; quickDissolveRate: number } {
  const rec = store.apps[subAppId];
  if (!rec || rec.launches === 0) {
    return { score: 10, pinRate: 0, decayedReuse: 0, quickDissolveRate: 0 };
  }

  const denom = Math.max(1, rec.launches);
  const pinRate = Math.max(0, Math.min(1, rec.pins / denom));
  const quickDissolveRate = Math.max(0, Math.min(1, rec.quickDissolves / denom));

  const ageMs = Math.max(0, now - (rec.lastUsedAt || now));
  const decayFactor = Math.pow(0.5, ageMs / HALF_LIFE_MS);
  const decayedReuse = rec.launches * decayFactor;

  const reuseBonus = Math.min(5, Math.log2(1 + decayedReuse) * 2.2);
  const pinBonus = pinRate * 5;
  const dissolvePenalty = quickDissolveRate * 10;

  const raw = 10 + reuseBonus + pinBonus - dissolvePenalty;
  const score = Number(Math.max(0, Math.min(20, raw)).toFixed(2));
  return {
    score,
    pinRate: Number(pinRate.toFixed(2)),
    decayedReuse: Number(decayedReuse.toFixed(2)),
    quickDissolveRate: Number(quickDissolveRate.toFixed(2)),
  };
}

/**
 * Builds an anonymized Alpha Session Summary containing strictly numeric stats
 * and ranking scores (zero user URLs, queries, card text, or API keys).
 */
export function buildAlphaSessionSummary(params: {
  store: TelemetryStore;
  theme: 'light' | 'dark';
  viewportBucket: 'mobile' | 'desktop';
  openNodeCount: number;
  pinnedNodeCount: number;
  dissolvedNodeCount: number;
  now?: number;
}): AlphaSessionSummary {
  const { store, theme, viewportBucket, openNodeCount, pinnedNodeCount, dissolvedNodeCount } = params;
  const now = params.now ?? Date.now();

  const subApps: AlphaSessionSummary['subApps'] = {};
  for (const [id, rec] of Object.entries(store.apps)) {
    const usage = computeUsageScore(id, store, now);
    subApps[id] = {
      launches: rec.launches,
      pins: rec.pins,
      quickDissolves: rec.quickDissolves,
      pinRate: usage.pinRate,
      quickDissolveRate: usage.quickDissolveRate,
      usageScore: usage.score,
    };
  }

  const events = Array.isArray(store.rankEvents) ? store.rankEvents : [];
  const totalEvaluations = events.length;
  const noMatchCount = events.filter((e) => e.noMatch).length;
  const avgScore =
    totalEvaluations > 0
      ? Number((events.reduce((s, e) => s + e.score, 0) / totalEvaluations).toFixed(1))
      : 0;
  const avgDurationMs =
    totalEvaluations > 0
      ? Number((events.reduce((s, e) => s + e.durationMs, 0) / totalEvaluations).toFixed(2))
      : 0;

  return {
    app: 'IntentOS v2 (Private Alpha)',
    schemaVersion: 1,
    exportedAt: new Date(now).toISOString(),
    privacyNote:
      'Anonymized numeric stats only. Excludes URLs, queries, node content, and API keys.',
    session: {
      theme,
      viewportBucket,
      openNodeCount,
      pinnedNodeCount,
      dissolvedNodeCount,
    },
    subApps,
    rankingStats: {
      totalEvaluations,
      noMatchCount,
      avgScore,
      avgDurationMs,
      recentEvents: events.slice(-20),
    },
  };
}

export async function exportAlphaSessionSummary(
  summary: AlphaSessionSummary
): Promise<{ copiedToClipboard: boolean }> {
  const json = JSON.stringify(summary, null, 2);

  let copiedToClipboard = false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(json);
      copiedToClipboard = true;
    } catch {
      copiedToClipboard = false;
    }
  }

  if (typeof document !== 'undefined') {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'intentos-alpha-summary-v1.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return { copiedToClipboard };
}
