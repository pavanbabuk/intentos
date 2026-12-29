import { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, Link2, Loader2, Sparkles } from 'lucide-react';
import type { CanvasNode, Citation, ComparatorRowItem, FetchStage } from '../../core/types';
import {
  extractComparatorMatrixWithDeepSeek,
  isLikelyUrl,
  tryFetchReadableUrl,
} from '../../core/deepseek';
import { stateBus } from '../../core/stateBus';
import { RangeComparisonChart } from '../charts/RangeComparisonChart';

interface ComparatorMatrixAppProps {
  node: CanvasNode;
  tier: 'canvas' | 'sheet' | 'fullbleed';
  apiKey: string;
  onOpenWhy: (citation: Citation, anchor: HTMLElement) => void;
}

const DEFAULT_ROWS: ComparatorRowItem[] = [
  {
    id: 'opt-sqlite',
    option: 'SQLite (WAL Local)',
    priceMonthly: 0,
    capabilityScore: 84,
    latencyMs: 2,
    notes: 'Zero ops, single-file durability, ideal for local-first reads.',
    sourceUrl: 'local://comparator/storage-defaults',
  },
  {
    id: 'opt-pg',
    option: 'Managed Postgres',
    priceMonthly: 48,
    capabilityScore: 95,
    latencyMs: 19,
    notes: 'Strong ACID & extensions; requires pooling under serverless burst.',
    sourceUrl: 'local://comparator/storage-defaults',
  },
  {
    id: 'opt-dynamo',
    option: 'Serverless KV / NoSQL',
    priceMonthly: 26,
    capabilityScore: 76,
    latencyMs: 11,
    notes: 'Elastic writes; complex joins shift into application code.',
    sourceUrl: 'local://comparator/storage-defaults',
  },
];

type SortKey = 'capabilityScore' | 'priceMonthly' | 'latencyMs' | 'option';

function parsePastedOptionsLocally(raw: string): ComparatorRowItem[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^\|?[\s:-]+\|/.test(l));

  const parsed: ComparatorRowItem[] = [];
  for (let i = 0; i < lines.length && parsed.length < 6; i += 1) {
    const line = lines[i].replace(/^[-*•]\s*/, '');
    if (line.includes('|')) {
      const cols = line
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean);
      if (cols.length >= 2 && !/^(option|name|vendor|tool)$/i.test(cols[0])) {
        const priceNum = Number((cols[1] || '').replace(/[^0-9.]/g, ''));
        const scoreNum = Number((cols[2] || '').replace(/[^0-9.]/g, ''));
        const latNum = Number((cols[3] || '').replace(/[^0-9.]/g, ''));
        parsed.push({
          id: `p-${Date.now()}-${i}`,
          option: cols[0].slice(0, 40),
          priceMonthly: Number.isFinite(priceNum) ? priceNum : 0,
          capabilityScore: Number.isFinite(scoreNum) && scoreNum > 0 ? Math.min(100, scoreNum) : 78,
          latencyMs: Number.isFinite(latNum) && latNum > 0 ? latNum : 120,
          notes: cols.slice(4).join(' · ') || 'Parsed locally from table row',
        });
      }
      continue;
    }

    const colonIdx = line.indexOf(':');
    if (colonIdx > 1 && colonIdx < 42) {
      const name = line.slice(0, colonIdx).trim();
      const rest = line.slice(colonIdx + 1).trim();
      const priceMatch = rest.match(/\$\s?(\d+(?:\.\d+)?)/);
      const scoreMatch = rest.match(/(\d{2,3})\s*(?:\/100|pts|%)/i);
      const latMatch = rest.match(/(\d+(?:\.\d+)?)\s*ms/i);
      parsed.push({
        id: `p-${Date.now()}-${i}`,
        option: name,
        priceMonthly: priceMatch ? Number(priceMatch[1]) : 0,
        capabilityScore: scoreMatch ? Math.min(100, Number(scoreMatch[1])) : 75 + (i % 3) * 7,
        latencyMs: latMatch ? Number(latMatch[1]) : 25 + i * 18,
        notes: rest.slice(0, 96),
      });
    }
  }
  return parsed;
}

export function ComparatorMatrixApp({
  node,
  tier,
  apiKey,
  onOpenWhy,
}: ComparatorMatrixAppProps) {
  const [rows, setRows] = useState<ComparatorRowItem[]>(
    node.payload?.comparatorSeed && node.payload.comparatorSeed.length > 0
      ? node.payload.comparatorSeed
      : DEFAULT_ROWS
  );
  const [sortKey, setSortKey] = useState<SortKey>('capabilityScore');
  const [sortAsc, setSortAsc] = useState(false);
  const [inputText, setInputText] = useState('');
  const [stage, setStage] = useState<FetchStage>('idle');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const sortedRows = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      let diff = 0;
      if (sortKey === 'option') {
        diff = a.option.localeCompare(b.option);
      } else {
        diff = a[sortKey] - b[sortKey];
      }
      return sortAsc ? diff : -diff;
    });
    return copy;
  }, [rows, sortKey, sortAsc]);

  const bestOption = useMemo(() => {
    if (rows.length === 0) return null;
    return [...rows].sort((a, b) => b.capabilityScore - a.capabilityScore)[0];
  }, [rows]);

  // Publish live winner to State Bus
  useEffect(() => {
    if (!bestOption) return;
    stateBus.publish('comparator.winner', {
      label: bestOption.option,
      metricSummary: `${bestOption.capabilityScore}/100 · $${bestOption.priceMonthly}/mo`,
      sourceNodeId: node.id,
      updatedAt: Date.now(),
    });
  }, [bestOption, node.id]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((a) => !a);
    } else {
      setSortKey(key);
      setSortAsc(key === 'priceMonthly' || key === 'latencyMs' || key === 'option');
    }
  };

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) return;
    setStatusMsg(null);

    if (isLikelyUrl(trimmed)) {
      if (!apiKey) {
        setStatusMsg('No API key set — add a DeepSeek key for URL extraction via r.jina.ai, or paste markdown table/lines directly below.');
        return;
      }
      try {
        setStage('reading');
        const readable = await tryFetchReadableUrl(trimmed);
        const result = await extractComparatorMatrixWithDeepSeek({
          apiKey,
          sourceText: readable,
          sourceUrl: trimmed,
          onStage: setStage,
        });
        if (result.rows.length > 0) {
          setRows(result.rows.map((r, i) => ({ ...r, id: `url-${Date.now()}-${i}` })));
          setStatusMsg(
            result.usedRepairRetry
              ? `Extracted ${result.rows.length} rows via r.jina.ai (repaired JSON once)`
              : `Extracted ${result.rows.length} rows via r.jina.ai + DeepSeek`
          );
          setInputText('');
        } else {
          setStatusMsg('No comparable rows found — try pasting the comparison table text.');
        }
      } catch (err) {
        setStage('error');
        setStatusMsg(
          err instanceof Error
            ? `URL unavailable (${err.message}). Paste text/markdown below instead.`
            : 'URL unavailable. Paste text/markdown below instead.'
        );
      } finally {
        window.setTimeout(() => setStage('idle'), 600);
      }
      return;
    }

    // Local markdown/text parser (works 100% offline!)
    const localRows = parsePastedOptionsLocally(trimmed);
    if (localRows.length > 0) {
      setRows(localRows);
      setStatusMsg(`Parsed ${localRows.length} options locally (zero API calls).`);
      setInputText('');
      return;
    }

    if (apiKey) {
      try {
        setStage('extracting');
        const result = await extractComparatorMatrixWithDeepSeek({
          apiKey,
          sourceText: trimmed,
          onStage: setStage,
        });
        if (result.rows.length > 0) {
          setRows(result.rows.map((r, i) => ({ ...r, id: `ds-${Date.now()}-${i}` })));
          setStatusMsg(`Extracted ${result.rows.length} rows with DeepSeek.`);
          setInputText('');
        }
      } catch (err) {
        setStatusMsg(err instanceof Error ? err.message : 'Could not parse options.');
      } finally {
        window.setTimeout(() => setStage('idle'), 600);
      }
    } else {
      setStatusMsg('Paste lines like "Option A: $20/mo, 90/100, 18ms" or a markdown table with | separators.');
    }
  };

  const baseCit = node.citations[0];
  const isBusy = stage === 'reading' || stage === 'extracting' || stage === 'checking' || stage === 'repairing';
  const isWide = tier === 'sheet' || tier === 'fullbleed';

  return (
    <div className="space-y-3">
      {/* URL / Markdown paste bar */}
      <form onSubmit={(e) => void handleIngest(e)} className="flex flex-col gap-2 sm:flex-row">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)]/60 px-3 py-1.5">
          <Link2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          <input
            id={`cmp-input-${node.id}`}
            name={`cmp-input-${node.id}`}
            type="text"
            value={inputText}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Paste URL (r.jina.ai + DeepSeek) or Option: $price, score/100, ms"
            className="min-w-0 flex-1 bg-transparent text-[12px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={!inputText.trim() || isBusy}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-teal)] px-3.5 py-1.5 text-[12px] font-medium text-white transition hover:bg-[var(--accent-teal-hover)] disabled:opacity-45"
        >
          {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          <span>{isBusy ? 'Extracting…' : 'Compare'}</span>
        </button>
      </form>

      {statusMsg && (
        <p className="rounded-lg border border-[var(--border-card)] bg-[var(--bg-subtle)] px-3 py-1.5 text-[11.5px] text-[var(--text-secondary)]">
          {statusMsg}
        </p>
      )}

      {/* Sortable Matrix Table */}
      <div className="overflow-x-auto rounded-xl border border-[var(--border-card)]">
        <table className="w-full min-w-[460px] border-collapse text-left text-[12px]">
          <thead className="bg-[var(--bg-subtle)] text-[10.5px] uppercase tracking-[0.04em] text-[var(--text-muted)]">
            <tr>
              <th className="px-3 py-2 font-medium">
                <button type="button" onClick={(e) => { e.stopPropagation(); toggleSort('option'); }} className="inline-flex items-center gap-1 hover:text-[var(--text-ink)]">
                  Option <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-2 py-2 text-right font-medium">
                <button type="button" onClick={(e) => { e.stopPropagation(); toggleSort('capabilityScore'); }} className="inline-flex items-center gap-1 hover:text-[var(--text-ink)]">
                  Score <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-2 py-2 text-right font-medium">
                <button type="button" onClick={(e) => { e.stopPropagation(); toggleSort('priceMonthly'); }} className="inline-flex items-center gap-1 hover:text-[var(--text-ink)]">
                  $/mo <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-2 py-2 text-right font-medium">
                <button type="button" onClick={(e) => { e.stopPropagation(); toggleSort('latencyMs'); }} className="inline-flex items-center gap-1 hover:text-[var(--text-ink)]">
                  Latency <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-2 font-medium">Notes</th>
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((row) => {
              const isBest = bestOption?.id === row.id;
              return (
                <tr key={row.id} className="border-t border-[var(--border-card)] bg-[var(--bg-card)]">
                  <td className="px-3 py-2 font-medium text-[var(--text-ink)]">
                    <div className="flex items-center gap-1.5">
                      <span>{row.option}</span>
                      {isBest && (
                        <span className="rounded-full border border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] px-1.5 py-0.5 text-[9.5px] font-medium leading-none text-[var(--accent-teal-ink)]">
                          Best
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="font-mono-tabular px-2 py-2 text-right text-[var(--accent-teal)]">
                    {row.capabilityScore}/100
                  </td>
                  <td className="font-mono-tabular px-2 py-2 text-right text-[var(--text-ink)]">
                    ${row.priceMonthly}
                  </td>
                  <td className="font-mono-tabular px-2 py-2 text-right text-[var(--text-secondary)]">
                    {row.latencyMs} ms
                  </td>
                  <td className="max-w-[210px] truncate px-3 py-2 text-[11.5px] text-[var(--text-secondary)]" title={row.notes}>
                    {row.notes}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Honest proportional range bars */}
      <div className={`grid grid-cols-1 gap-4 md:grid-cols-2 ${isWide ? 'lg:gap-6' : ''}`}>
        <RangeComparisonChart
          title="Capability Score"
          direction="higher"
          bestId={bestOption?.id}
          citations={node.citations}
          onOpenWhy={onOpenWhy}
          items={sortedRows.map((r) => ({
            id: r.id,
            label: r.option,
            value: r.capabilityScore,
            unit: '/100',
            citationId: baseCit?.id,
          }))}
        />
        <RangeComparisonChart
          title="Latency Overhead"
          direction="lower"
          citations={node.citations}
          onOpenWhy={onOpenWhy}
          items={sortedRows.map((r) => ({
            id: `lat-${r.id}`,
            label: r.option,
            value: r.latencyMs,
            unit: 'ms',
          }))}
        />
      </div>
    </div>
  );
}
