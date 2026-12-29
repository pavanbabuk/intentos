import type { PayloadKind, SubAppManifest } from './subapp';
import { SUB_APP_REGISTRY } from './subapp';
import { computeUsageScore, createEmptyTelemetry, type TelemetryStore } from './telemetry';

export interface EnvironmentCapabilities {
  camera: boolean;
  webgpu: boolean;
  network: boolean;
}

export interface DetectedInput {
  rawQuery: string;
  normalizedQuery: string;
  tokens: string[];
  payloads: PayloadKind[];
  urls: string[];
  hasCsvAttachment: boolean;
  hasNumbers: boolean;
}

export interface ScoreBreakdown {
  semanticIntent: number; // 0..35
  inputDataFit: number; // 0..25
  personalUsage: number; // 0..20
  localSpeedBonus: number; // 0..10
  trustProvenance: number; // 0..10
  matchedTriggers: string[];
  usageDetails: {
    pinRate: number;
    decayedReuse: number;
    quickDissolveRate: number;
  };
}

export type RouteDecision = 'direct_launch' | 'primary_cta' | 'secondary_pill' | 'none';

export interface RankedSubApp {
  manifest: SubAppManifest;
  score: number; // 0..100
  disqualified: boolean;
  disqualifiedReason?: string;
  breakdown: ScoreBreakdown;
  route: RouteDecision;
}

export interface RankingResult {
  input: DetectedInput;
  ranked: RankedSubApp[];
  disqualified: RankedSubApp[];
  top: RankedSubApp | null;
  route: RouteDecision;
  noMatch: boolean;
  noMatchMessage?: string;
  durationMs: number;
}

export const NO_MATCH_MESSAGE =
  'No native sub-app matched (score < 50) — Auto-Tool Synthesis coming in Phase 3';

const URL_REGEX = /https?:\/\/[^\s,]+/gi;
const CSV_HINT_REGEX = /\.(csv|tsv)\b|(?:^|\n)[^,\n]+,[^,\n]+,[^,\n]+/i;
const NUMBER_REGEX = /(?:\$\s?\d|\d+(?:\.\d+)?\s?%|\b\d+(?:\.\d+)?\s?(?:bps|kwh|wh\/kg|gb|tb|hr|hrs|tok\/s|ms|x)\b|\b\d{2,}\b)/i;
const CAMERA_REGEX = /\b(camera|webcam|fog|lens|optical|condensation|dehaze)\b/i;

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'to', 'of', 'for', 'and', 'or', 'in', 'on', 'at', 'with', 'my', 'me', 'is', 'are', 'be', 'it', 'this', 'that', 'please', 'help', 'show', 'run', 'use', 'want', 'need',
]);

export function detectEnvironmentCapabilities(): EnvironmentCapabilities {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { camera: true, webgpu: false, network: true };
  }
  const hasCameraApi = Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');
  const hasWebGpu = Boolean('gpu' in navigator && (navigator as unknown as { gpu?: unknown }).gpu);
  const hasNetwork = typeof navigator.onLine === 'boolean' ? navigator.onLine : true;
  return {
    camera: hasCameraApi,
    webgpu: hasWebGpu,
    network: hasNetwork,
  };
}

export function detectInputPayload(
  rawQuery: string,
  options?: { hasCsvAttachment?: boolean; urls?: string[] }
): DetectedInput {
  const normalizedQuery = rawQuery.trim().toLowerCase();
  const extractedUrls = Array.from(
    new Set([...(options?.urls ?? []), ...(rawQuery.match(URL_REGEX) ?? [])])
  );
  const hasCsvAttachment = Boolean(options?.hasCsvAttachment) || CSV_HINT_REGEX.test(rawQuery);
  const hasNumbers = NUMBER_REGEX.test(rawQuery);
  const hasCameraHint = CAMERA_REGEX.test(rawQuery);

  const payloads: PayloadKind[] = [];
  if (extractedUrls.length > 0) payloads.push('urls');
  if (hasCsvAttachment || /\b(csv|tsv|spreadsheet|data grid)\b/i.test(rawQuery)) payloads.push('csv');
  if (hasCameraHint) payloads.push('camera');
  if (hasNumbers) payloads.push('numbers');
  if (normalizedQuery.length > 0) payloads.push('text');

  const rawTokens = normalizedQuery
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[^a-z0-9\-/]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));

  return {
    rawQuery,
    normalizedQuery,
    tokens: Array.from(new Set(rawTokens)),
    payloads,
    urls: extractedUrls,
    hasCsvAttachment,
    hasNumbers,
  };
}

function checkStageACapabilityFilter(
  manifest: SubAppManifest,
  input: DetectedInput,
  env: EnvironmentCapabilities
): { ok: boolean; reason?: string } {
  for (const cap of manifest.capabilitiesRequired) {
    if (cap === 'camera' && !env.camera) {
      return { ok: false, reason: 'Requires unavailable camera capability' };
    }
    if (cap === 'webgpu' && !env.webgpu) {
      return { ok: false, reason: 'Requires unavailable WebGPU capability' };
    }
    if (cap === 'network' && !env.network) {
      return { ok: false, reason: 'Requires network connectivity (currently offline)' };
    }
  }

  // Disqualify strictly specialized apps if inputSchema has zero payload overlap
  const overlap = manifest.acceptedPayloads.some((p) => input.payloads.includes(p));
  if (!overlap && input.payloads.length > 0) {
    return {
      ok: false,
      reason: `Input payload (${input.payloads.join(', ')}) does not match accepted schema (${manifest.acceptedPayloads.join(', ')})`,
    };
  }

  return { ok: true };
}

function isWordChar(code: number): boolean {
  return (code >= 48 && code <= 57) || (code >= 97 && code <= 122);
}

function hasPhraseMatch(haystack: string, needle: string): boolean {
  let idx = haystack.indexOf(needle);
  while (idx !== -1) {
    const beforeOk = idx === 0 || !isWordChar(haystack.charCodeAt(idx - 1));
    const end = idx + needle.length;
    const afterOk = end === haystack.length || !isWordChar(haystack.charCodeAt(end));
    if (beforeOk && afterOk) return true;
    idx = haystack.indexOf(needle, idx + 1);
  }
  return false;
}

function computeSemanticIntentScore(
  manifest: SubAppManifest,
  input: DetectedInput
): { score: number; matchedTriggers: string[] } {
  const q = input.normalizedQuery;
  const matched: string[] = [];
  let phraseStrength = 0;

  for (const trigger of manifest.triggers) {
    const lower = trigger.toLowerCase();
    if (hasPhraseMatch(q, lower)) {
      matched.push(trigger);
      phraseStrength += lower.includes(' ') ? 1.0 : 0.72;
    } else if (
      lower.length >= 4 &&
      input.tokens.some(
        (tok) => tok.length >= 4 && (tok.startsWith(lower) || lower.startsWith(tok))
      )
    ) {
      matched.push(trigger);
      phraseStrength += 0.45;
    }
  }

  // Pure URL input strongly implies comparator intent even without the word "compare"
  if (manifest.id === 'core.comparator' && input.urls.length > 0 && phraseStrength < 0.75) {
    matched.push('url-intent');
    phraseStrength += input.urls.length >= 2 ? 1.0 : 0.85;
  }

  // Pure CSV attachment strongly implies csv_grid intent
  if (manifest.id === 'core.csv_grid' && input.hasCsvAttachment && phraseStrength < 0.8) {
    matched.push('csv-file');
    phraseStrength += 1.0;
  }

  // Scale cleanly: 1 strong multi-word or 2 keyword hits saturates near 35 pts
  const score = Math.min(35, Number((Math.min(1.0, phraseStrength / 0.95) * 35).toFixed(2)));
  return { score, matchedTriggers: Array.from(new Set(matched)).slice(0, 6) };
}

function computeInputFitScore(manifest: SubAppManifest, input: DetectedInput): number {
  let fit = 0;

  // High-value exact payload matches (25 pts)
  if (manifest.id === 'core.csv_grid' && input.payloads.includes('csv')) {
    fit = 25;
  } else if (manifest.id === 'core.comparator' && input.payloads.includes('urls')) {
    fit = 25;
  } else if (manifest.id === 'core.fog_clear' && input.payloads.includes('camera')) {
    fit = 25;
  } else if (manifest.id === 'core.sensitivity' && input.payloads.includes('numbers')) {
    fit = 25;
  } else if (manifest.id === 'core.comparator' && input.payloads.includes('numbers')) {
    fit = 16;
  } else if (manifest.id === 'core.csv_grid' && input.payloads.includes('numbers')) {
    fit = 14;
  } else {
    // Check general text/domain payload compatibility
    const hasExactSpecial = manifest.acceptedPayloads.some(
      (p) => p !== 'text' && input.payloads.includes(p)
    );
    if (hasExactSpecial) {
      fit = 22;
    } else if (manifest.acceptedPayloads.includes('text')) {
      fit = 5;
    }
  }

  // If the query has a strong exact domain phrase hit (e.g. "sensitivity curve", "compare gpus"),
  // credit full conceptual input fit when generic text carries the implied structure.
  const hasDomainSignal =
    (manifest.id === 'core.comparator' && /\b(compare|versus|vs|matrix|benchmark|h100|battery|lfp|pricing)\b/i.test(input.normalizedQuery)) ||
    (manifest.id === 'core.sensitivity' && /\b(sensitivity|curve|simulator|simulate|parametric|break-?even|churn|stress test|what-?if|utilization|retention)\b/i.test(input.normalizedQuery)) ||
    (manifest.id === 'core.csv_grid' && /\b(csv|tsv|grid|spreadsheet|table|unit economics|cohort|dataset)\b/i.test(input.normalizedQuery)) ||
    (manifest.id === 'core.fog_clear' && /\b(clear fog|fog|camera|dehaze|optical|lens)\b/i.test(input.normalizedQuery)) ||
    ((manifest.origin === 'saved_generated' || manifest.origin === 'ephemeral_generated') &&
      manifest.triggers.some((t) => hasPhraseMatch(input.normalizedQuery, t.toLowerCase())));

  if (hasDomainSignal) {
    fit = Math.max(fit, 23);
  }

  return Math.min(25, fit);
}

function computeSpeedBonus(manifest: SubAppManifest): number {
  if (manifest.executionSpeed === 'local_fast') return 10;
  if (manifest.executionSpeed === 'hybrid') return 5;
  return 0;
}

function computeTrustScore(manifest: SubAppManifest): number {
  const base =
    manifest.origin === 'native' ? 9 : manifest.origin === 'saved_generated' ? 6 : 3;
  const provBonus = manifest.supportsProvenance ? 1 : 0;
  return Math.min(10, base + provBonus);
}

/**
 * Deterministic 2-stage local sub-app ranker (< 15ms, zero LLM calls).
 * Stage A: Hard capability + schema filter
 * Stage B: Weighted score (0–100) across Intent(35), InputFit(25), Usage(20), Speed(10), Trust(10)
 * Stage C: Threshold router (>=75 direct/primary, 50–74 secondary, <50 noMatch)
 */
export function rankSubApps(
  rawQuery: string,
  options?: {
    manifests?: SubAppManifest[];
    telemetry?: TelemetryStore;
    env?: EnvironmentCapabilities;
    hasCsvAttachment?: boolean;
    urls?: string[];
    now?: number;
  }
): RankingResult {
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const manifests = options?.manifests ?? SUB_APP_REGISTRY;
  const telemetry = options?.telemetry ?? createEmptyTelemetry();
  const env = options?.env ?? detectEnvironmentCapabilities();
  const now = options?.now ?? Date.now();

  const input = detectInputPayload(rawQuery, {
    hasCsvAttachment: options?.hasCsvAttachment,
    urls: options?.urls,
  });

  const eligible: RankedSubApp[] = [];
  const disqualified: RankedSubApp[] = [];

  for (const manifest of manifests) {
    const gate = checkStageACapabilityFilter(manifest, input, env);
    if (!gate.ok) {
      disqualified.push({
        manifest,
        score: 0,
        disqualified: true,
        disqualifiedReason: gate.reason,
        breakdown: {
          semanticIntent: 0,
          inputDataFit: 0,
          personalUsage: 0,
          localSpeedBonus: 0,
          trustProvenance: 0,
          matchedTriggers: [],
          usageDetails: { pinRate: 0, decayedReuse: 0, quickDissolveRate: 0 },
        },
        route: 'none',
      });
      continue;
    }

    const intent = computeSemanticIntentScore(manifest, input);
    const inputDataFit = computeInputFitScore(manifest, input);
    const usage = computeUsageScore(manifest.id, telemetry, now);
    const localSpeedBonus = computeSpeedBonus(manifest);
    const trustProvenance = computeTrustScore(manifest);

    // Avoid inflating pure unknown text queries that matched 0 triggers and no specialized payload
    const adjustedInputFit =
      intent.score === 0 &&
      !input.hasCsvAttachment &&
      input.urls.length === 0 &&
      !input.payloads.includes('camera') &&
      !input.hasNumbers
        ? Math.min(inputDataFit, 5)
        : inputDataFit;

    const total = Math.max(
      0,
      Math.min(
        100,
        Number(
          (
            intent.score +
            adjustedInputFit +
            usage.score +
            localSpeedBonus +
            trustProvenance
          ).toFixed(1)
        )
      )
    );

    const route: RouteDecision =
      total >= 75
        ? manifest.directLaunchOnHighConfidence && intent.score >= 22
          ? 'direct_launch'
          : 'primary_cta'
        : total >= 50
        ? 'secondary_pill'
        : 'none';

    eligible.push({
      manifest,
      score: total,
      disqualified: false,
      route,
      breakdown: {
        semanticIntent: intent.score,
        inputDataFit: adjustedInputFit,
        personalUsage: usage.score,
        localSpeedBonus,
        trustProvenance,
        matchedTriggers: intent.matchedTriggers,
        usageDetails: {
          pinRate: usage.pinRate,
          decayedReuse: usage.decayedReuse,
          quickDissolveRate: usage.quickDissolveRate,
        },
      },
    });
  }

  eligible.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.manifest.id.localeCompare(b.manifest.id);
  });

  const top = eligible[0] ?? null;
  const noMatch = !top || top.score < 50;
  const ended = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    input,
    ranked: eligible,
    disqualified,
    top,
    route: noMatch ? 'none' : top.route,
    noMatch,
    noMatchMessage: noMatch ? NO_MATCH_MESSAGE : undefined,
    durationMs: Number(Math.max(0, ended - started).toFixed(3)),
  };
}
