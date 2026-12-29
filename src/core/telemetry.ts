export interface SubAppTelemetryRecord {
  launches: number;
  pins: number;
  quickDissolves: number; // closed or dissolved in < 5,000ms
  lastUsedAt: number;
}

export interface TelemetryStore {
  schemaVersion: 1;
  updatedAt: number;
  apps: Record<string, SubAppTelemetryRecord>;
}

export const TELEMETRY_STORAGE_KEY = 'intentos:telemetry:v1';
export const QUICK_DISSOLVE_THRESHOLD_MS = 5000;
const HALF_LIFE_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

export function createEmptyTelemetry(): TelemetryStore {
  return {
    schemaVersion: 1,
    updatedAt: Date.now(),
    apps: {},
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
