import type { Citation, Contradiction, EdgeBranch, FetchStage, SynthesisPayload } from './types';
import { slugifyBranchKey } from './layout';

export interface DeepSeekSynthesisResult {
  title: string;
  eyebrow: string;
  payload: SynthesisPayload;
  citations: Citation[];
  branches: EdgeBranch[];
  usedRepairRetry: boolean;
}

const DEEPSEEK_ENDPOINT = 'https://api.deepseek.com/chat/completions';

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  // Strip markdown code fences if present
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error('Response did not contain valid JSON');
  }
}

function normalizeModelOutput(obj: unknown, sourceUrl?: string): DeepSeekSynthesisResult {
  const rec = (obj && typeof obj === 'object' ? obj : {}) as Record<string, unknown>;
  const title = typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim() : 'Synthesized Brief';
  const subtitle =
    typeof rec.subtitle === 'string' && rec.subtitle.trim()
      ? rec.subtitle.trim()
      : 'Extracted on-demand from provided context.';

  const rawCitations = Array.isArray(rec.citations) ? rec.citations : [];
  const citations: Citation[] = rawCitations
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .slice(0, 6)
    .map((c, idx) => ({
      id: typeof c.id === 'string' ? c.id : `cit-${idx + 1}`,
      label: typeof c.label === 'string' ? c.label : `Source ${idx + 1}`,
      sourceTitle: typeof c.sourceTitle === 'string' ? c.sourceTitle : 'Source excerpt',
      url: typeof c.url === 'string' ? c.url : sourceUrl || 'local://pasted-text',
      quote: typeof c.quote === 'string' ? c.quote : 'Referenced from supplied input.',
    }));

  const rawBullets = Array.isArray(rec.summaryBullets) ? rec.summaryBullets : [];
  const summaryBullets = rawBullets
    .slice(0, 5)
    .map((b) => {
      if (typeof b === 'string') return { text: b, citationId: citations[0]?.id };
      if (b && typeof b === 'object') {
        const br = b as Record<string, unknown>;
        return {
          text: typeof br.text === 'string' ? br.text : String(br),
          citationId: typeof br.citationId === 'string' ? br.citationId : citations[0]?.id,
        };
      }
      return { text: String(b) };
    });

  let contradiction: Contradiction | undefined;
  if (rec.contradiction && typeof rec.contradiction === 'object') {
    const cr = rec.contradiction as Record<string, unknown>;
    contradiction = {
      id: `contra-${Date.now()}`,
      headline: typeof cr.headline === 'string' ? cr.headline : 'Notable trade-off / source tension',
      summary: typeof cr.summary === 'string' ? cr.summary : '',
      leftLabel: typeof cr.leftLabel === 'string' ? cr.leftLabel : 'Claim A',
      leftDetail: typeof cr.leftDetail === 'string' ? cr.leftDetail : '',
      rightLabel: typeof cr.rightLabel === 'string' ? cr.rightLabel : 'Claim B',
      rightDetail: typeof cr.rightDetail === 'string' ? cr.rightDetail : '',
      citationId: citations[0]?.id,
    };
  }

  let metrics: SynthesisPayload['metrics'];
  if (rec.metrics && typeof rec.metrics === 'object') {
    const mr = rec.metrics as Record<string, unknown>;
    const items = Array.isArray(mr.items)
      ? mr.items
          .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
          .slice(0, 5)
          .map((it, i) => ({
            id: `m-${i}`,
            label: typeof it.label === 'string' ? it.label : `Metric ${i + 1}`,
            value: typeof it.value === 'number' && Number.isFinite(it.value) ? it.value : 0,
            unit: typeof it.unit === 'string' ? it.unit : '',
            citationId: citations[i % Math.max(1, citations.length)]?.id,
          }))
      : [];
    if (items.length > 0) {
      metrics = {
        title: typeof mr.title === 'string' ? mr.title : 'Extracted Metrics',
        direction: mr.direction === 'lower' ? 'lower' : 'higher',
        items,
      };
    }
  }

  const rawBranches = Array.isArray(rec.branches) ? rec.branches : [];
  const branches: EdgeBranch[] = rawBranches
    .filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
    .slice(0, 4)
    .map((label) => ({
      branchKey: slugifyBranchKey(label),
      label: label.trim(),
      kind: 'angle' as const,
    }));

  return {
    title,
    eyebrow: sourceUrl ? 'Live URL Synthesis' : 'DeepSeek Synthesis',
    citations,
    branches:
      branches.length > 0
        ? branches
        : [
            { branchKey: slugifyBranchKey(`${title} counterpoints`), label: 'Counterpoints', kind: 'counterpoints' },
            { branchKey: slugifyBranchKey(`${title} steps`), label: 'Just the Steps', kind: 'steps' },
          ],
    payload: {
      subtitle,
      originNote: sourceUrl ? `Source: ${sourceUrl}` : 'Generated via your local DeepSeek key',
      summaryBullets:
        summaryBullets.length > 0
          ? summaryBullets
          : [{ text: 'No structured bullets returned; inspect source text or refine query.' }],
      metrics,
      contradiction,
    },
    usedRepairRetry: false,
  };
}

async function callDeepSeekRaw(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const response = await fetch(DEEPSEEK_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'deepseek-chat',
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`DeepSeek API error (${response.status}): ${errText.slice(0, 140) || response.statusText}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('DeepSeek returned an empty response');
  }
  return content;
}

export function isLikelyUrl(input: string): boolean {
  const t = input.trim();
  return /^https?:\/\/\S+$/i.test(t);
}

/**
 * Attempts to fetch readable markdown/text from a URL in the browser.
 * Tries `https://r.jina.ai/<url>` first (CORS-friendly markdown extraction),
 * then falls back to direct fetch; callers show an inline paste/drop prompt if blocked.
 */
export async function tryFetchReadableUrl(url: string): Promise<string> {
  const tryEndpoint = async (target: string, timeoutMs: number): Promise<string> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(target, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const cleaned = text
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleaned.length < 100) {
        throw new Error('Insufficient readable text');
      }
      return cleaned.slice(0, 14000);
    } finally {
      window.clearTimeout(timer);
    }
  };

  try {
    return await tryEndpoint(`https://r.jina.ai/${url}`, 8000);
  } catch {
    return await tryEndpoint(url, 6000);
  }
}

export async function extractComparatorMatrixWithDeepSeek(params: {
  apiKey: string;
  sourceText: string;
  sourceUrl?: string;
  onStage: (stage: FetchStage) => void;
}): Promise<{
  rows: Array<{ option: string; priceMonthly: number; capabilityScore: number; latencyMs: number; notes: string; sourceUrl?: string }>;
  usedRepairRetry: boolean;
}> {
  const { apiKey, sourceText, sourceUrl, onStage } = params;
  onStage('extracting');
  const systemPrompt = `Extract options being compared into strict JSON:
{
  "rows": [
    {"option": string, "priceMonthly": number, "capabilityScore": number (0-100), "latencyMs": number, "notes": string}
  ]
}
Return 2 to 6 rows. Use reasonable estimates if a field is unspecified.`;
  const userPrompt = `Source (${sourceUrl || 'pasted text'}):\n${sourceText.slice(0, 10000)}`;
  const raw = await callDeepSeekRaw(apiKey, systemPrompt, userPrompt);

  const normalizeRows = (obj: unknown) => {
    const rec = (obj && typeof obj === 'object' ? obj : {}) as Record<string, unknown>;
    const arr = Array.isArray(rec.rows) ? rec.rows : [];
    return arr
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .slice(0, 6)
      .map((r) => ({
        option: typeof r.option === 'string' ? r.option : 'Option',
        priceMonthly: typeof r.priceMonthly === 'number' && Number.isFinite(r.priceMonthly) ? r.priceMonthly : 0,
        capabilityScore: typeof r.capabilityScore === 'number' && Number.isFinite(r.capabilityScore) ? Math.min(100, Math.max(0, r.capabilityScore)) : 70,
        latencyMs: typeof r.latencyMs === 'number' && Number.isFinite(r.latencyMs) ? r.latencyMs : 250,
        notes: typeof r.notes === 'string' ? r.notes : '',
        sourceUrl,
      }));
  };

  onStage('checking');
  try {
    const rows = normalizeRows(extractJsonObject(raw));
    onStage('done');
    return { rows, usedRepairRetry: false };
  } catch {
    onStage('repairing');
    const repaired = await callDeepSeekRaw(
      apiKey,
      'Repair malformed JSON into valid JSON object only.',
      raw.slice(0, 8000)
    );
    const rows = normalizeRows(extractJsonObject(repaired));
    onStage('done');
    return { rows, usedRepairRetry: true };
  }
}

export async function synthesizeWithDeepSeek(params: {
  apiKey: string;
  query: string;
  sourceUrl?: string;
  sourceText?: string;
  onStage: (stage: FetchStage) => void;
}): Promise<DeepSeekSynthesisResult> {
  const { apiKey, query, sourceUrl, sourceText, onStage } = params;

  onStage('extracting');
  const systemPrompt = `You are IntentOS, an analytical editorial synthesizer. Return ONLY valid JSON matching:
{
  "title": string (concise editorial headline),
  "subtitle": string (one crisp sentence),
  "summaryBullets": [{"text": string, "citationId": "cit-1"}],
  "metrics": {"title": string, "direction": "higher"|"lower", "items": [{"label": string, "value": number, "unit": string}]} | null,
  "contradiction": {"headline": string, "summary": string, "leftLabel": string, "leftDetail": string, "rightLabel": string, "rightDetail": string} | null,
  "citations": [{"id": "cit-1", "label": string, "sourceTitle": string, "url": string, "quote": string}],
  "branches": [string, string, string]
}
Keep numbers realistic and never invent fake URLs (use "${sourceUrl || 'local://input'}" if no external URL was supplied).`;

  const userContent = sourceText
    ? `Analyze this task/question: "${query}"\n\nSource text:\n${sourceText.slice(0, 10000)}`
    : `Analyze this topic carefully and include any real trade-offs or contradictions:\n"${query}"`;

  const firstRaw = await callDeepSeekRaw(apiKey, systemPrompt, userContent);

  onStage('checking');
  try {
    const parsed = extractJsonObject(firstRaw);
    const normalized = normalizeModelOutput(parsed, sourceUrl);
    onStage('done');
    return normalized;
  } catch {
    // Exactly 1 silent JSON repair retry
    onStage('repairing');
    const repairRaw = await callDeepSeekRaw(
      apiKey,
      'You repair malformed JSON into strict valid JSON only. Output ONLY the repaired JSON object, no commentary.',
      `Fix this JSON so it parses strictly:\n${firstRaw.slice(0, 8000)}`
    );
    const repairedParsed = extractJsonObject(repairRaw);
    const normalized = normalizeModelOutput(repairedParsed, sourceUrl);
    normalized.usedRepairRetry = true;
    onStage('done');
    return normalized;
  }
}
