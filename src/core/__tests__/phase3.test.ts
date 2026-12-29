import { beforeAll, describe, expect, it } from 'vitest';
import { rankSubApps, type EnvironmentCapabilities } from '../ranker';
import { SUB_APP_REGISTRY } from '../subapp';
import {
  composeLocalParametricSpec,
  evaluateParametricSpec,
  validateParametricToolSpec,
} from '../synthesizer/parametricComposer';
import {
  buildOklchContrastSpec,
  buildRegexTesterSpec,
  buildSandboxedSrcDoc,
  isVisualWidgetIntent,
  SANDBOX_CSP,
  SANDBOX_IFRAME_ATTRS,
} from '../synthesizer/sandboxedApp';
import { createEmptySavedTools, deleteSavedTool, upsertSavedTool } from '../savedTools';

const ENV: EnvironmentCapabilities = { camera: true, webgpu: true, network: true };

describe('Phase 3: Auto-Tool Synthesis & Graduation Loop', () => {
  beforeAll(() => {
    rankSubApps('warm up phase 3', { env: ENV });
  });

  it('triggers synthesis (noMatch: true) when score < 50 instead of dead-ending', () => {
    const res = rankSubApps('startup runway burn calculator', { env: ENV });
    expect(res.noMatch).toBe(true);
    expect(res.top?.score ?? 0).toBeLessThan(50);

    const spec = composeLocalParametricSpec('startup runway burn calculator');
    expect(spec.formulaKind).toBe('runway');
    const validation = validateParametricToolSpec(spec);
    expect(validation.ok).toBe(true);
  });

  it('validates clean Tier A specs and rejects malformed specs strictly', () => {
    const good = composeLocalParametricSpec('mortgage loan break-even 6.5%');
    expect(validateParametricToolSpec(good).ok).toBe(true);

    const evaluated = evaluateParametricSpec(good, { principal: 500, rate: 6.5, termYears: 30, extraMonthly: 200 });
    expect(evaluated.curvePoints.length).toBeGreaterThan(2);
    expect(evaluated.barItems.length).toBe(3);

    // Reject bad schemaVersion, min >= max, duplicate slider id, invalid formulaKind, unsafe URL
    const badSpec = {
      ...good,
      schemaVersion: 2,
      formulaKind: 'arbitrary_eval',
      sliders: [
        { id: 'dup', label: 'A', min: 100, max: 50, step: 1, defaultValue: 75 },
        { id: 'dup', label: 'B', min: 0, max: 10, step: 0, defaultValue: 20 },
      ],
      provenance: [
        { id: 'x', label: 'Bad', sourceTitle: 'Bad', url: 'javascript:alert(1)', quote: 'nope' },
      ],
    };

    const res = validateParametricToolSpec(badSpec);
    expect(res.ok).toBe(false);
    expect(res.errors.length).toBeGreaterThanOrEqual(4);
    expect(res.errors.some((e) => e.includes('schemaVersion'))).toBe(true);
    expect(res.errors.some((e) => e.includes('min must be strictly less'))).toBe(true);
    expect(res.errors.some((e) => e.includes('duplicate slider id'))).toBe(true);
    expect(res.errors.some((e) => e.includes('unsupported protocol'))).toBe(true);
  });

  it('enforces hard Tier B sandbox attrs, strict CSP connect-src none, and strips external tags', () => {
    expect(SANDBOX_CSP).toContain("connect-src 'none'");
    expect(SANDBOX_CSP).toContain("default-src 'none'");
    expect(SANDBOX_IFRAME_ATTRS).toBe('allow-scripts');
    expect(SANDBOX_IFRAME_ATTRS).not.toContain('allow-same-origin');
    expect(SANDBOX_IFRAME_ATTRS).not.toContain('allow-top-navigation');
    expect(SANDBOX_IFRAME_ATTRS).not.toContain('allow-forms');

    expect(isVisualWidgetIntent('interactive oklch contrast checker')).toBe(true);
    expect(isVisualWidgetIntent('regex visual tester')).toBe(true);
    expect(isVisualWidgetIntent('startup runway burn calculator')).toBe(false);

    const oklch = buildOklchContrastSpec('interactive oklch contrast checker');
    const regex = buildRegexTesterSpec('regex visual tester');
    const malicious = {
      ...oklch,
      htmlBody:
        '<meta http-equiv="Content-Security-Policy" content="default-src *" /><script src="https://evil.example/x.js"></script><link rel="stylesheet" href="https://evil.example/x.css" /><div>ok</div>',
    };
    const doc = buildSandboxedSrcDoc(malicious);
    expect(doc).toContain(`content="${SANDBOX_CSP}"`);
    expect(doc).not.toContain('evil.example');
    expect(buildSandboxedSrcDoc(regex)).toContain('intentos:ready');
  });

  it('graduates an ephemeral tool into saved_generated and ranks it #1 locally in < 15ms', () => {
    const query = 'mortgage amortization payoff schedule';
    const before = rankSubApps(query, { manifests: SUB_APP_REGISTRY, env: ENV });
    expect(before.noMatch).toBe(true);
    expect(rankSubApps('interactive oklch contrast checker', { manifests: SUB_APP_REGISTRY, env: ENV }).noMatch).toBe(true);
    expect(rankSubApps('regex visual tester', { manifests: SUB_APP_REGISTRY, env: ENV }).noMatch).toBe(true);

    const spec = composeLocalParametricSpec(query);
    let store = createEmptySavedTools();
    store = upsertSavedTool(store, {
      tierKind: 'parametric',
      parametricSpec: spec,
      interactionCount: 2,
    });

    expect(store.tools.length).toBe(1);
    expect(store.tools[0].manifest.origin).toBe('saved_generated');

    const after = rankSubApps(query, {
      manifests: [...SUB_APP_REGISTRY, ...store.tools.map((t) => t.manifest)],
      env: ENV,
    });

    expect(after.noMatch).toBe(false);
    expect(after.top?.manifest.id).toBe(spec.id);
    expect(after.top?.manifest.origin).toBe('saved_generated');
    expect(after.top!.score).toBeGreaterThanOrEqual(75);
    expect(after.durationMs).toBeLessThan(15);

    // Deleting removes it cleanly from future ranking
    store = deleteSavedTool(store, spec.id);
    expect(store.tools.length).toBe(0);
  });
});
