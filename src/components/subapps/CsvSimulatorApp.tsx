import { useMemo, useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import type { CanvasNode, Citation } from '../../core/types';
import { parseCsvToRows, serializeRowsToCsv, type CsvRow } from '../../core/csv';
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

export function CsvSimulatorApp({ node, tier, onOpenWhy }: CsvSimulatorAppProps) {
  const [datasetName, setDatasetName] = useState('SaaS & Hardware Tier Mix.csv');
  const [rows, setRows] = useState<CsvRow[]>(DEFAULT_ROWS);
  const [growthPct, setGrowthPct] = useState(12);
  const [churnPct, setChurnPct] = useState(4);
  const [marginShiftBps, setMarginShiftBps] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const metrics = useMemo(() => {
    const shiftFrac = marginShiftBps / 10000;
    const tierStats = rows.map((r) => {
      const revenue = r.units * r.pricePerUnit;
      const directCost = r.units * (r.cogsPerUnit + r.supportPerUnit);
      const adjContribution = revenue * (1 + shiftFrac) - directCost;
      const marginPct = revenue > 0 ? (adjContribution / revenue) * 100 : 0;
      return { ...r, revenue, directCost, adjContribution, marginPct };
    });

    const totalRev = tierStats.reduce((s, t) => s + t.revenue, 0);
    const totalContrib = tierStats.reduce((s, t) => s + t.adjContribution, 0);
    const blendedMarginPct = totalRev > 0 ? (totalContrib / totalRev) * 100 : 0;

    // 12-month cash trajectory
    const monthlyGrowth = (growthPct - churnPct) / 100 / 3;
    const points = Array.from({ length: 12 }, (_, i) => {
      const mult = Math.pow(1 + monthlyGrowth, i);
      const mRev = totalRev * mult;
      const mContrib = totalContrib * mult - 6000; // modest fixed ops line
      return {
        xLabel: `M${i + 1}`,
        primary: Math.round(mContrib),
        secondary: Math.round(mRev * 0.28),
      };
    });

    return { tierStats, totalRev, totalContrib, blendedMarginPct, points };
  }, [rows, growthPct, churnPct, marginShiftBps]);

  const updateCell = (id: string, key: 'units' | 'pricePerUnit' | 'cogsPerUnit' | 'supportPerUnit', value: string) => {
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)]/55 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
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
            </div>
            <div className="font-mono-tabular text-[19px] font-semibold text-[var(--accent-teal)]">
              {metrics.blendedMarginPct.toFixed(1)}%{' '}
              <span className="text-[12px] font-normal text-[var(--text-secondary)]">
                blended margin · ${Math.round(metrics.totalContrib).toLocaleString()}/mo
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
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

      {/* Sliders */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px]">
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
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px]">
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
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px]">
            <label htmlFor={`csv-m-${node.id}`} className="font-medium text-[var(--text-secondary)]">
              Margin Shift
            </label>
            <span className="font-mono-tabular text-[var(--text-ink)]">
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

      {/* Editable Grid */}
      <div className="overflow-x-auto rounded-xl border border-[var(--border-card)]">
        <table className="w-full min-w-[440px] border-collapse text-left text-[12px]">
          <thead className="bg-[var(--bg-subtle)] text-[10.5px] uppercase tracking-[0.04em] text-[var(--text-muted)]">
            <tr>
              <th className="px-3 py-2 font-medium">Segment</th>
              <th className="px-2 py-2 text-right font-medium">Units</th>
              <th className="px-2 py-2 text-right font-medium">Price ($)</th>
              <th className="px-2 py-2 text-right font-medium">COGS ($)</th>
              <th className="px-2 py-2 text-right font-medium">Support ($)</th>
              <th className="px-3 py-2 text-right font-medium">Margin</th>
            </tr>
          </thead>
          <tbody>
            {metrics.tierStats.map((row) => (
              <tr key={row.id} className="border-t border-[var(--border-card)] bg-[var(--bg-card)]">
                <td className="px-3 py-1.5 font-medium text-[var(--text-ink)]">{row.segment}</td>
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
                  className={`font-mono-tabular px-3 py-1.5 text-right font-medium ${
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
