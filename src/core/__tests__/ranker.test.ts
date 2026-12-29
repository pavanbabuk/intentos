import { beforeAll, describe, expect, it } from 'vitest';
import { NO_MATCH_MESSAGE, rankSubApps, type EnvironmentCapabilities } from '../ranker';
import { SUB_APP_REGISTRY, type SubAppManifest } from '../subapp';
import {
  buildAlphaSessionSummary,
  createEmptyTelemetry,
  recordDissolve,
  recordLaunch,
  recordPin,
  recordRankEvent,
} from '../telemetry';
import { mapVisibilityToDehaze, stateBus } from '../stateBus';

const DEFAULT_ENV: EnvironmentCapabilities = {
  camera: true,
  webgpu: true,
  network: true,
};

interface GoldenCase {
  id: number;
  query: string;
  hasCsvAttachment?: boolean;
  expectedTopId: string | null;
  expectedBand: 'direct_75+' | 'primary_75+' | 'secondary_50_74' | 'nomatch_lt50';
}

const GOLDEN_QUERIES: GoldenCase[] = [
  // 1-4: Hardware & Comparator Matrix (>= 75)
  { id: 1, query: 'compare H100 cloud gpu pricing', expectedTopId: 'core.comparator', expectedBand: 'primary_75+' },
  { id: 2, query: 'LFP vs solid-state battery benchmark', expectedTopId: 'core.comparator', expectedBand: 'primary_75+' },
  { id: 3, query: 'compare https://example.com/a vs https://example.com/b', expectedTopId: 'core.comparator', expectedBand: 'primary_75+' },
  { id: 4, query: 'side by side vendor pricing matrix', expectedTopId: 'core.comparator', expectedBand: 'primary_75+' },

  // 5-8: Sensitivity Curve Simulator (>= 75)
  { id: 5, query: 'sensitivity curve for churn 5% margin shift', expectedTopId: 'core.sensitivity', expectedBand: 'primary_75+' },
  { id: 6, query: 'simulate utilization break-even 65%', expectedTopId: 'core.sensitivity', expectedBand: 'primary_75+' },
  { id: 7, query: 'parametric forecast retention curve 2000 cycles', expectedTopId: 'core.sensitivity', expectedBand: 'primary_75+' },
  { id: 8, query: 'what-if stress test scenario at 12%', expectedTopId: 'core.sensitivity', expectedBand: 'primary_75+' },

  // 9-12: Local CSV / Data Grid (direct launch >= 75)
  { id: 9, query: 'open csv', expectedTopId: 'core.csv_grid', expectedBand: 'direct_75+' },
  { id: 10, query: 'parse unit economics csv data grid', expectedTopId: 'core.csv_grid', expectedBand: 'direct_75+' },
  { id: 11, query: 'sort and filter spreadsheet table rows', expectedTopId: 'core.csv_grid', expectedBand: 'direct_75+' },
  { id: 12, query: 'analyze attached file', hasCsvAttachment: true, expectedTopId: 'core.csv_grid', expectedBand: 'direct_75+' },

  // 13-15: Fog Clear Camera / Optics (direct launch Full-Bleed >= 75)
  { id: 13, query: 'clear fog', expectedTopId: 'core.fog_clear', expectedBand: 'direct_75+' },
  { id: 14, query: 'fog camera', expectedTopId: 'core.fog_clear', expectedBand: 'direct_75+' },
  { id: 15, query: 'optical dehaze lens demo', expectedTopId: 'core.fog_clear', expectedBand: 'direct_75+' },

  // 16-17: Secondary band (50-74) — partial/soft match
  { id: 16, query: 'evaluate rollout options this quarter', expectedTopId: 'core.comparator', expectedBand: 'secondary_50_74' },
  { id: 17, query: 'explore margin notes from meeting', expectedTopId: 'core.sensitivity', expectedBand: 'secondary_50_74' },

  // 18-20: Unknown queries (< 50 -> noMatch: true)
  { id: 18, query: 'best sourdough bread hydration recipe', expectedTopId: null, expectedBand: 'nomatch_lt50' },
  { id: 19, query: 'translate haiku poetry into spanish', expectedTopId: null, expectedBand: 'nomatch_lt50' },
  { id: 20, query: 'recommend quiet hiking trails near lake', expectedTopId: null, expectedBand: 'nomatch_lt50' },
];

describe('Local Sub-App Ranking Engine (20-query golden suite)', () => {
  beforeAll(() => {
    // Warm V8 JIT once so per-query latency reflects steady-state interactive speed (<15ms budget)
    rankSubApps('warm up query', { env: DEFAULT_ENV });
  });

  it.each(GOLDEN_QUERIES)(
    '#$id "$query" routes to $expectedBand ($expectedTopId)',
    ({ query, hasCsvAttachment, expectedTopId, expectedBand }) => {
      const res = rankSubApps(query, {
        hasCsvAttachment,
        env: DEFAULT_ENV,
      });

      expect(res.durationMs).toBeLessThan(15);

      if (expectedBand === 'nomatch_lt50') {
        expect(res.noMatch).toBe(true);
        expect(res.top?.score ?? 0).toBeLessThan(50);
        expect(res.noMatchMessage).toBe(NO_MATCH_MESSAGE);
        return;
      }

      expect(res.noMatch).toBe(false);
      expect(res.top?.manifest.id).toBe(expectedTopId);

      if (expectedBand === 'direct_75+') {
        expect(res.top!.score).toBeGreaterThanOrEqual(75);
        expect(res.route).toBe('direct_launch');
      } else if (expectedBand === 'primary_75+') {
        expect(res.top!.score).toBeGreaterThanOrEqual(75);
        expect(res.route).toBe('primary_cta');
      } else {
        expect(res.top!.score).toBeGreaterThanOrEqual(50);
        expect(res.top!.score).toBeLessThan(75);
        expect(res.route).toBe('secondary_pill');
      }
    }
  );

  it('penalizes quick-dissolve (< 5s) and boosts pinned/reused tools', () => {
    const baseTime = 1_700_000_000_000;
    let tel = createEmptyTelemetry();
    const baseline = rankSubApps('compare vendor pricing matrix', {
      telemetry: tel,
      env: DEFAULT_ENV,
      now: baseTime,
    }).top!.score;

    // Launch + quick dissolve twice in 1.2s
    tel = recordLaunch(tel, 'core.comparator', baseTime);
    tel = recordDissolve(tel, 'core.comparator', baseTime, baseTime + 1200).store;
    tel = recordLaunch(tel, 'core.comparator', baseTime + 2000);
    tel = recordDissolve(tel, 'core.comparator', baseTime + 2000, baseTime + 3100).store;

    const penalized = rankSubApps('compare vendor pricing matrix', {
      telemetry: tel,
      env: DEFAULT_ENV,
      now: baseTime + 5000,
    }).ranked.find((r) => r.manifest.id === 'core.comparator')!.score;

    expect(penalized).toBeLessThan(baseline);

    // Now test pin + reuse boost on a clean telemetry store
    let pinTel = createEmptyTelemetry();
    pinTel = recordLaunch(pinTel, 'core.comparator', baseTime);
    pinTel = recordPin(pinTel, 'core.comparator', true, baseTime + 1000);
    const boosted = rankSubApps('compare vendor pricing matrix', {
      telemetry: pinTel,
      env: DEFAULT_ENV,
      now: baseTime + 5000,
    }).ranked.find((r) => r.manifest.id === 'core.comparator')!.score;

    expect(boosted).toBeGreaterThan(baseline);
  });

  it('Stage A disqualifies manifests requiring unavailable camera, webgpu, or network', () => {
    const extraManifests: SubAppManifest[] = [
      ...SUB_APP_REGISTRY,
      {
        id: 'ext.webgpu_shader',
        name: 'WebGPU Shader Lab',
        origin: 'native',
        defaultTier: 'fullbleed',
        triggers: ['shader', 'webgpu', 'compare gpu'],
        inputSchema: { prompt: { type: 'string', label: 'Prompt' } },
        acceptedPayloads: ['text'],
        capabilitiesRequired: ['webgpu'],
        outputsStateKeys: [],
        supportsProvenance: false,
        executionSpeed: 'local_fast',
      },
      {
        id: 'ext.camera_live',
        name: 'Live Camera Filter',
        origin: 'native',
        defaultTier: 'fullbleed',
        triggers: ['camera', 'fog camera'],
        inputSchema: { feed: { type: 'boolean', label: 'Feed' } },
        acceptedPayloads: ['camera'],
        capabilitiesRequired: ['camera'],
        outputsStateKeys: [],
        supportsProvenance: false,
        executionSpeed: 'local_fast',
      },
      {
        id: 'ext.cloud_crawler',
        name: 'Cloud Crawler',
        origin: 'native',
        defaultTier: 'canvas',
        triggers: ['crawl', 'urls'],
        inputSchema: { urls: { type: 'urls', label: 'URLs' } },
        acceptedPayloads: ['urls', 'text'],
        capabilitiesRequired: ['network'],
        outputsStateKeys: [],
        supportsProvenance: true,
        executionSpeed: 'cloud',
      },
    ];

    const res = rankSubApps('fog camera webgpu shader crawl', {
      manifests: extraManifests,
      env: { camera: false, webgpu: false, network: false },
    });

    const dqIds = res.disqualified.map((d) => d.manifest.id);
    expect(dqIds).toContain('ext.webgpu_shader');
    expect(dqIds).toContain('ext.camera_live');
    expect(dqIds).toContain('ext.cloud_crawler');
    expect(res.ranked.some((r) => r.manifest.id === 'ext.webgpu_shader')).toBe(false);
  });

  it('publishes live updates through the typed State Bus and maps visibility to dehaze presets', () => {
    stateBus.reset();
    let seenBps = 0;
    const unsub = stateBus.subscribe('sensitivity.marginShiftBps', (payload) => {
      seenBps = payload.value;
    });

    stateBus.publish('sensitivity.marginShiftBps', {
      value: 250,
      sourceNodeId: 'sen-1',
      sourceLabel: 'Sensitivity Simulator',
      updatedAt: Date.now(),
    });
    expect(seenBps).toBe(250);
    expect(stateBus.getSnapshot('sensitivity.marginShiftBps')?.value).toBe(250);
    unsub();

    expect(mapVisibilityToDehaze(85).dehazePreset).toBe('light');
    expect(mapVisibilityToDehaze(55).dehazePreset).toBe('medium');
    expect(mapVisibilityToDehaze(25).dehazePreset).toBe('heavy');
  });

  it('builds an anonymized Alpha Session Summary containing zero URLs, queries, or API keys', () => {
    const baseTime = 1_700_000_000_000;
    let tel = createEmptyTelemetry();
    tel = recordLaunch(tel, 'core.comparator', baseTime);
    tel = recordPin(tel, 'core.comparator', true, baseTime + 100);
    tel = recordRankEvent(
      tel,
      { subAppId: 'core.comparator', score: 88, route: 'primary_cta', durationMs: 0.4, noMatch: false },
      baseTime + 200
    );
    tel = recordRankEvent(
      tel,
      { subAppId: null, score: 34, route: 'none', durationMs: 0.2, noMatch: true },
      baseTime + 300
    );

    const summary = buildAlphaSessionSummary({
      store: tel,
      theme: 'light',
      viewportBucket: 'desktop',
      openNodeCount: 2,
      pinnedNodeCount: 1,
      dissolvedNodeCount: 0,
      now: baseTime + 1000,
    });

    const serialized = JSON.stringify(summary);
    expect(summary.schemaVersion).toBe(1);
    expect(summary.subApps['core.comparator']?.launches).toBe(1);
    expect(summary.rankingStats.totalEvaluations).toBe(2);
    expect(summary.rankingStats.noMatchCount).toBe(1);
    expect(serialized).not.toMatch(/https?:\/\//i);
    expect(serialized).not.toMatch(/sk-[a-z0-9]/i);
    expect(serialized).not.toContain('query');
    expect(serialized).not.toContain('apiKey');
  });
});
