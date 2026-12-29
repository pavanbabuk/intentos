import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, Download, Filter, Radio, Upload } from 'lucide-react';
import type { CanvasNode, Citation } from '../../core/types';
import { parseCsvToRows, serializeRowsToCsv, type CsvRow } from '../../core/csv';
import { stateBus, useStateBusChannel } from '../../core/stateBus';
import { RangeComparisonChart } from '../charts/RangeComparisonChart';
import { AreaCurveChart } from '../charts/AreaCurveChart';
import { FlowDiagramSvg } from '../charts/FlowDiagramSvg';
import { ContradictionBanner } from '../ContradictionBanner';

interface CsvSimulatorAppProps {
  node: CanvasNode;
  tier: 'canvas' | 'sheet' | 'fullbleed';
  onOpenWhy: (citation: Citation, anchor: HTMLElement) => void;
}

const DEFAULT_ROWS: CsvRow[] = [
  { id: 'r1', segment: 'Starter', units: 420, pricePerUnit: 29, cogsPerUnit: 12, supportPerUnit: 19 },
  { id: 'r2', segment: 'Team Pro', units: 185, pricePerUnit: 89, cogsPerUnit: 21, supportPerUnit: 14 },
  { id: 'r3', segment: 'Growth', units: 64, pricePerUnit: 249, cogsPerUnit: 46, supportPerUnit: 28 },
  { id: 'r4', segment: 'Enterprise', units: 18, pricePerUnit: 890, cogsPerUnit: 138, supportPerUnit: 92 },
];

type SortCol = 'segment' | 'units' | 'pricePerUnit' | 'marginPct';

export function CsvSimulatorApp({ node, tier, onOpenWhy }: CsvSimulatorAppProps) {
  const initialParsed = useMemo(() => {
    if (node.payload?.initialCsvText) {
      const p = parseCsvToRows(node.payload.initialCsvText);
      if (p.rows.length > 0) return p.rows;
    }
    return DEFAULT_ROWS;
  }, [node.payload?.initialCsvText]);

  const [datasetName, setDatasetName] = useState(
    node.payload?.initialCsvName || 'SaaS & Hardware Tier Mix.csv'
  );
  const [rows, setRows] = useState<CsvRow[]>(initialParsed);
  const [filterQuery, setFilterQuery] = useState('');
  const [sortCol, setSortCol] = useState<SortCol>('marginPct');
  const [sortAsc, setSortAsc] = useState(false);
  const [growthPct, setGrowthPct] = useState(12);
  const [churnPct, setChurnPct] = useState(4);
  const [marginShiftBps, setMarginShiftBps] = useState(0);
  const [liveSyncEnabled, setLiveSyncEnabled] = useState(true);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Live State Bus subscription from Sensitivity Simulator
  const busMarginShift = useStateBusChannel('sensitivity.marginShiftBps');
  const busWinner = useStateBusChannel('comparator.winner');

  useEffect(() => {
    if (liveSyncEnabled && busMarginShift && busMarginShift.sourceNodeId !== node.id) {
      setMarginShiftBps(busMarginShift.value);
    }
  }, [busMarginShift, liveSyncEnabled, node.id]);

  const metrics = useMemo(() => {
    const shiftFrac = marginShiftBps / 10000;
    const allStats = rows.map((r) => {
      const revenue = r.units * r.pricePerUnit;
      const directCost = r.units * (r.cogsPerUnit + r.supportPerUnit);
      const adjContribution = revenue * (1 + shiftFrac) - directCost;
      const marginPct = revenue > 0 ? (adjContribution / revenue) * 100 : 0;
      return { ...r, revenue, directCost, adjContribution, marginPct };
    });

    const normFilter = filterQuery.trim().toLowerCase();
    const filtered = normFilter
      ? allStats.filter((r) => r.segment.toLowerCase().includes(normFilter))
      : allStats;

    const sorted = [...filtered].sort((a, b) => {
      const diff =
        sortCol === 'segment' ? a.segment.localeCompare(b.segment) : a[sortCol] - b[sortCol];
      return sortAsc ? diff : -diff;
    });

    const totalRev = allStats.reduce((s, t) => s + t.revenue, 0);
    const totalContrib = allStats.reduce((s, t) => s + t.adjContribution, 0);
    const totalUnits = allStats.reduce((s, t) => s + t.units, 0);
    const blendedMarginPct = totalRev > 0 ? (totalContrib / totalRev) * 100 : 0;
    const avgMarginPct =
      allStats.length > 0
        ? allStats.reduce((s, t) => s + t.marginPct, 0) / allStats.length
        : 0;
    const minMarginPct = allStats.length > 0 ? Math.min(...allStats.map((t) => t.marginPct)) : 0;
    const maxMarginPct = allStats.length > 0 ? Math.max(...allStats.map((t) => t.marginPct)) : 0;

    const monthlyGrowth = (growthPct - churnPct) / 100 / 3;
    const points = Array.from({ length: 12 }, (_, i) => {
      const mult = Math.pow(1 + monthlyGrowth, i);
      const mRev = totalRev * mult;
      const mContrib = totalContrib * mult - 6000;
      return {
        xLabel: `M${i + 1}`,
        primary: Math.round(mContrib),
        secondary: Math.round(mRev * 0.28),
      };
    });

    return {
      tierStats: sorted,
      allStats,
      totalRev,
      totalContrib,
      totalUnits,
      blendedMarginPct,
      avgMarginPct,
      minMarginPct,
      maxMarginPct,
      points,
    };
  }, [rows, filterQuery, sortCol, sortAsc, growthPct, churnPct, marginShiftBps]);

  useEffect(() => {
    stateBus.publish('csv.summary', {
      blendedMarginPct: Number(metrics.blendedMarginPct.toFixed(1)),
      rowCount: rows.length,
      datasetName,
      sourceNodeId: node.id,
      updatedAt: Date.now(),
    });
  }, [datasetName, metrics.blendedMarginPct, node.id, rows.length]);

  const toggleSort = (col: SortCol) => {
    if (sortCol === col) {
      setSortAsc((a) => !a);
    } else {
      setSortCol(col);
      setSortAsc(col === 'segment');
    }
  };

  const updateCell = (
    id: string,
    key: 'units' | 'pricePerUnit' | 'cogsPerUnit' | 'supportPerUnit',
    value: string
  ) => {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return;
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [key]: n } : r)));
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseCsvToRows(text);
      if (parsed.rows.length === 0) {
        setUploadError('CSV needs a header row and at least 1 data row.');
        return;
      }
      setRows(parsed.rows);
      setDatasetName(file.name);
      setUploadError(null);
    } catch {
      setUploadError('Could not read that file. Try UTF-8 CSV.');
    }
  };

  const handleExportCsv = () => {
    const blob = new Blob([serializeRowsToCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = datasetName.endsWith('.csv') ? datasetName : `${datasetName}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const sampleCit = node.citations.find((c) => c.id === 'csv-cit-sample');
  const isWide = tier === 'sheet' || tier === 'fullbleed';
  const isSynced = Boolean(liveSyncEnabled && busMarginShift && busMarginShift.sourceNodeId !== node.id);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)]/55 px-3.5 py-2.5">
        <div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <span className="truncate font-mono-tabular">{datasetName}</span>
            {sampleCit && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenWhy(sampleCit, e.currentTarget);
                }}
                className="text-[10.5px] underline decoration-dotted underline-offset-2 hover:text-[var(--accent-teal)]"
              >
                Why?
              </button>
            )}
            {isSynced && busMarginShift && (
              <span
                data-testid="csv-sync-badge"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] px-2 py-0.5 font-mono-tabular text-[10px] font-medium text-[var(--accent-teal-ink)]"
              >
                <Radio className="h-2.5 w-2.5" />
                Synced {busMarginShift.value >= 0 ? '+' : ''}
                {busMarginShift.value} bps
              </span>
            )}
          </div>
          <div className="font-mono-tabular text-[19px] font-semibold text-[var(--accent-teal)]">
            {metrics.blendedMarginPct.toFixed(1)}%{' '}
            <span className="text-[12px] font-normal text-[var(--text-secondary)]">
              blended margin · ${Math.round(metrics.totalContrib).toLocaleString()}/mo
              {busWinner ? ` · Leader: ${busWinner.label}` : ''}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLiveSyncEnabled((v) => !v);
            }}
            className={`rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition ${
              liveSyncEnabled
                ? 'border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] text-[var(--accent-teal-ink)]'
                : 'border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-muted)]'
            }`}
            title="Toggle live State Bus sync from Sensitivity Simulator"
          >
            {liveSyncEnabled ? 'Bus Sync On' : 'Bus Sync Off'}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              void handleFileChange(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              fileRef.current?.click();
            }}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-card)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <Upload className="h-3 w-3" />
            Load CSV
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleExportCsv();
            }}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-card)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <Download className="h-3 w-3" />
            CSV
          </button>
        </div>
      </div>

      {uploadError && (
        <p className="text-[12px] text-[var(--accent-amber-ink)]">{uploadError}</p>
      )}

      {/* Filter + Inline Numeric Summary Stats */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 rounded-lg border border-[var(--border-card)] bg-[var(--bg-card)] px-2.5 py-1">
          <Filter className="h-3 w-3 text-[var(--text-muted)]" />
          <input
            id={`csv-filter-${node.id}`}
            name={`csv-filter-${node.id}`}
            type="text"
            value={filterQuery}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Filter segments…"
            aria-label="Filter CSV segments"
            className="w-32 bg-transparent text-[11.5px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:outline-none sm:w-40"
          />
        </div>

        <div className="font-mono-tabular flex flex-wrap items-center gap-3 text-[10.5px] text-[var(--text-muted)]">
          <span>Units: <strong className="text-[var(--text-ink)]">{metrics.totalUnits.toLocaleString()}</strong></span>
          <span>Avg Margin: <strong className="text-[var(--text-ink)]">{metrics.avgMarginPct.toFixed(1)}%</strong></span>
          <span>Min: <strong className="text-[var(--accent-amber-ink)]">{metrics.minMarginPct.toFixed(1)}%</strong></span>
          <span>Max: <strong className="text-[var(--accent-teal)]">{metrics.maxMarginPct.toFixed(1)}%</strong></span>
        </div>
      </div>

      {/* Sliders */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11.5px]">
            <label htmlFor={`csv-g-${node.id}`} className="font-medium text-[var(--text-secondary)]">
              Growth / qtr
            </label>
            <span className="font-mono-tabular text-[var(--text-ink)]">{growthPct}%</span>
          </div>
          <input
            id={`csv-g-${node.id}`}
            type="range"
            min={0}
            max={30}
            step={1}
            value={growthPct}
            onChange={(e) => setGrowthPct(Number(e.target.value))}
            className="intentos-slider"
          />
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11.5px]">
            <label htmlFor={`csv-c-${node.id}`} className="font-medium text-[var(--text-secondary)]">
              Churn / qtr
            </label>
            <span className="font-mono-tabular text-[var(--text-ink)]">{churnPct.toFixed(1)}%</span>
          </div>
          <input
            id={`csv-c-${node.id}`}
            type="range"
            min={1}
            max={15}
            step={0.5}
            value={churnPct}
            onChange={(e) => setChurnPct(Number(e.target.value))}
            className="intentos-slider"
          />
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11.5px]">
            <label htmlFor={`csv-m-${node.id}`} className="font-medium text-[var(--text-secondary)]">
              Margin Shift
            </label>
            <span data-testid="csv-margin-shift-value" className="font-mono-tabular text-[var(--text-ink)]">
              {marginShiftBps >= 0 ? '+' : ''}
              {marginShiftBps} bps
            </span>
          </div>
          <input
            id={`csv-m-${node.id}`}
            type="range"
            min={-600}
            max={600}
            step={50}
            value={marginShiftBps}
            onChange={(e) => setMarginShiftBps(Number(e.target.value))}
            className="intentos-slider"
          />
        </div>
      </div>

      {/* Sortable Editable Grid */}
      <div className="overflow-x-auto rounded-xl border border-[var(--border-card)]">
        <table className="w-full min-w-[440px] border-collapse text-left text-[12px]">
          <thead className="bg-[var(--bg-subtle)] text-[10.5px] uppercase tracking-[0.04em] text-[var(--text-muted)]">
            <tr>
              <th className="px-3 py-1.5 font-medium">
                <button type="button" onClick={(e) => { e.stopPropagation(); toggleSort('segment'); }} className="inline-flex items-center gap-1 hover:text-[var(--text-ink)]">
                  Segment <ArrowUpDown className="h-2.5 w-2.5" />
                </button>
              </th>
              <th className="px-2 py-1.5 text-right font-medium">
                <button type="button" onClick={(e) => { e.stopPropagation(); toggleSort('units'); }} className="inline-flex items-center gap-1 hover:text-[var(--text-ink)]">
                  Units <ArrowUpDown className="h-2.5 w-2.5" />
                </button>
              </th>
              <th className="px-2 py-1.5 text-right font-medium">
                <button type="button" onClick={(e) => { e.stopPropagation(); toggleSort('pricePerUnit'); }} className="inline-flex items-center gap-1 hover:text-[var(--text-ink)]">
                  Price ($) <ArrowUpDown className="h-2.5 w-2.5" />
                </button>
              </th>
              <th className="px-2 py-1.5 text-right font-medium">COGS ($)</th>
              <th className="px-2 py-1.5 text-right font-medium">Support ($)</th>
              <th className="px-3 py-1.5 text-right font-medium">
                <button type="button" onClick={(e) => { e.stopPropagation(); toggleSort('marginPct'); }} className="inline-flex items-center gap-1 hover:text-[var(--text-ink)]">
                  Margin <ArrowUpDown className="h-2.5 w-2.5" />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {metrics.tierStats.map((row) => (
              <tr key={row.id} className="border-t border-[var(--border-card)] bg-[var(--bg-card)]">
                <td className="px-3 py-1 font-medium text-[var(--text-ink)]">{row.segment}</td>
                <td className="px-2 py-1 text-right">
                  <input
                    id={`csv-${row.id}-units`}
                    name={`csv-${row.id}-units`}
                    aria-label={`${row.segment} units`}
                    type="number"
                    min={0}
                    value={row.units}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => updateCell(row.id, 'units', e.target.value)}
                    className="font-mono-tabular w-16 rounded border border-transparent bg-transparent px-1 py-0.5 text-right text-[12px] text-[var(--text-ink)] hover:border-[var(--border-subtle)] focus:border-[var(--accent-teal)] focus:bg-[var(--bg-subtle)]"
                  />
                </td>
                <td className="px-2 py-1 text-right">
                  <input
                    id={`csv-${row.id}-price`}
                    name={`csv-${row.id}-price`}
                    aria-label={`${row.segment} price`}
                    type="number"
                    min={0}
                    value={row.pricePerUnit}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => updateCell(row.id, 'pricePerUnit', e.target.value)}
                    className="font-mono-tabular w-16 rounded border border-transparent bg-transparent px-1 py-0.5 text-right text-[12px] text-[var(--text-ink)] hover:border-[var(--border-subtle)] focus:border-[var(--accent-teal)] focus:bg-[var(--bg-subtle)]"
                  />
                </td>
                <td className="px-2 py-1 text-right">
                  <input
                    id={`csv-${row.id}-cogs`}
                    name={`csv-${row.id}-cogs`}
                    aria-label={`${row.segment} cogs`}
                    type="number"
                    min={0}
                    value={row.cogsPerUnit}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => updateCell(row.id, 'cogsPerUnit', e.target.value)}
                    className="font-mono-tabular w-16 rounded border border-transparent bg-transparent px-1 py-0.5 text-right text-[12px] text-[var(--text-ink)] hover:border-[var(--border-subtle)] focus:border-[var(--accent-teal)] focus:bg-[var(--bg-subtle)]"
                  />
                </td>
                <td className="px-2 py-1 text-right">
                  <input
                    id={`csv-${row.id}-support`}
                    name={`csv-${row.id}-support`}
                    aria-label={`${row.segment} support`}
                    type="number"
                    min={0}
                    value={row.supportPerUnit}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => updateCell(row.id, 'supportPerUnit', e.target.value)}
                    className="font-mono-tabular w-16 rounded border border-transparent bg-transparent px-1 py-0.5 text-right text-[12px] text-[var(--text-ink)] hover:border-[var(--border-subtle)] focus:border-[var(--accent-teal)] focus:bg-[var(--bg-subtle)]"
                  />
                </td>
                <td
                  className={`font-mono-tabular px-3 py-1 text-right font-medium ${
                    row.marginPct < 10 ? 'text-[var(--accent-amber-ink)]' : 'text-[var(--accent-teal)]'
                  }`}
                >
                  {row.marginPct.toFixed(1)}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={`grid grid-cols-1 gap-4 md:grid-cols-2 ${isWide ? 'lg:gap-6' : ''}`}>
        <RangeComparisonChart
          title="Contribution Margin % by Segment"
          direction="higher"
          citations={node.citations}
          onOpenWhy={onOpenWhy}
          items={metrics.tierStats.map((r) => ({
            id: r.id,
            label: r.segment,
            value: Math.max(0, Number(r.marginPct.toFixed(1))),
            unit: '%',
            displayValue: `${r.marginPct.toFixed(1)}%`,
          }))}
        />
        <AreaCurveChart
          title="12-Month Net Contribution vs. Target"
          primaryLabel="Net Contrib"
          secondaryLabel="28% Floor"
          points={metrics.points}
          unitPrefix="$"
        />
      </div>

      <FlowDiagramSvg
        caption="Revenue-to-Contribution Flow (local live recalculation)"
        intensity={Math.max(0.2, Math.min(1, metrics.blendedMarginPct / 85))}
        stages={[
          { label: 'Gross Rev', metric: `$${Math.round(metrics.totalRev).toLocaleString()}` },
          { label: 'COGS + Supp', metric: `$${Math.round(metrics.totalRev - metrics.totalContrib).toLocaleString()}` },
          { label: 'Net Margin', metric: `${metrics.blendedMarginPct.toFixed(1)}%` },
        ]}
      />

      {node.contradiction && (
        <ContradictionBanner
          contradiction={node.contradiction}
          citations={node.citations}
          onOpenWhy={onOpenWhy}
        />
      )}
    </div>
  );
}
