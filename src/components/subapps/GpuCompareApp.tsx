import { useMemo, useState } from 'react';
import type { CanvasNode, Citation } from '../../core/types';
import { RangeComparisonChart } from '../charts/RangeComparisonChart';
import { AreaCurveChart } from '../charts/AreaCurveChart';
import { FlowDiagramSvg } from '../charts/FlowDiagramSvg';
import { ContradictionBanner } from '../ContradictionBanner';

interface GpuCompareAppProps {
  node: CanvasNode;
  tier: 'canvas' | 'sheet' | 'fullbleed';
  onOpenWhy: (citation: Citation, anchor: HTMLElement) => void;
}

type Commitment = 'on-demand' | 'reserved-1yr' | 'spot';

const PROVIDERS = [
  { id: 'lambda', name: 'Lambda Cloud', baseHourly: 2.99, egressPremium: 0.04, tokPerSec: 2950, reservedMult: 0.72, spotMult: 0.66 },
  { id: 'runpod', name: 'RunPod Secure', baseHourly: 2.69, egressPremium: 0.06, tokPerSec: 2780, reservedMult: 0.76, spotMult: 0.59 },
  { id: 'coreweave', name: 'CoreWeave IB', baseHourly: 3.19, egressPremium: 0.03, tokPerSec: 3220, reservedMult: 0.69, spotMult: 0.64 },
  { id: 'hyperscaler', name: 'Hyperscaler (AWS/GCP)', baseHourly: 4.18, egressPremium: 0.14, tokPerSec: 3120, reservedMult: 0.67, spotMult: 0.58 },
];

export function GpuCompareApp({ node, tier, onOpenWhy }: GpuCompareAppProps) {
  const [utilization, setUtilization] = useState(65);
  const [monthlyHours, setMonthlyHours] = useState(500);
  const [commitment, setCommitment] = useState<Commitment>('on-demand');

  const computed = useMemo(() => {
    const utilFrac = utilization / 100;
    const isReserved = commitment === 'reserved-1yr';
    const isSpot = commitment === 'spot';

    const providerMetrics = PROVIDERS.map((p) => {
      const mult = isReserved ? p.reservedMult : isSpot ? p.spotMult : 1;
      // Reserved billed on full 730h commitment regardless of active utilization
      const billableHours = isReserved ? 730 : monthlyHours;
      const retryTax = isSpot ? 1.09 : 1;
      const hourlySticker = p.baseHourly * mult;
      const monthlyUsd = hourlySticker * billableHours * (1 + p.egressPremium) * retryTax;
      const deliveredHours = monthlyHours * utilFrac;
      const millionTokens = Math.max(0.1, (p.tokPerSec * 3600 * deliveredHours) / 1_000_000);
      const costPerMTok = monthlyUsd / millionTokens;
      return {
        ...p,
        hourlySticker,
        monthlyUsd,
        costPerMTok,
      };
    });

    const bestCost = [...providerMetrics].sort((a, b) => a.costPerMTok - b.costPerMTok)[0];

    const curvePoints = [20, 35, 50, 65, 80, 95, 100].map((u) => {
      const uf = u / 100;
      const avgBase = 3.05;
      // Elastic on-demand scales gently with burst provisioning; reserved bills flat
      const odMonthly = avgBase * monthlyHours * (0.68 + uf * 0.42) * 1.07;
      const resMonthly = avgBase * 0.7 * 730 * 1.05;
      return {
        xLabel: `${u}%`,
        primary: Math.round(odMonthly),
        secondary: Math.round(resMonthly),
      };
    });

    const markerIndex = curvePoints.reduce((best, pt, idx) => {
      const val = parseInt(pt.xLabel, 10);
      const bestVal = parseInt(curvePoints[best].xLabel, 10);
      return Math.abs(val - utilization) < Math.abs(bestVal - utilization) ? idx : best;
    }, 0);

    return { providerMetrics, bestCost, curvePoints, markerIndex };
  }, [utilization, monthlyHours, commitment]);

  const pricingCit = node.citations.find((c) => c.id === 'gpu-cit-pricing');
  const kvCit = node.citations.find((c) => c.id === 'gpu-cit-kv');
  const isWide = tier === 'sheet' || tier === 'fullbleed';
  const formatRate = (val: number) => `$${val.toFixed(val < 1 ? 3 : 2)}`;

  return (
    <div className="space-y-3">
      {/* Compact Hero KPI + Controls strip */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)]/55 px-3.5 py-2.5 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
            <span>Best Effective Rate</span>
            {pricingCit && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenWhy(pricingCit, e.currentTarget);
                }}
                className="text-[10.5px] underline decoration-dotted underline-offset-2 hover:text-[var(--accent-teal)]"
              >
                Why?
              </button>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5">
            <span className="font-mono-tabular text-[21px] font-semibold tracking-tight text-[var(--accent-teal)]">
              {formatRate(computed.bestCost.costPerMTok)}
            </span>
            <span className="text-[12px] text-[var(--text-secondary)]">
              / 1M output tok · {computed.bestCost.name}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 md:gap-5">
          <div className="text-left md:text-right">
            <div className="text-[10.5px] text-[var(--text-muted)]">Est. Monthly / GPU</div>
            <div className="font-mono-tabular text-[15px] font-semibold text-[var(--text-ink)]">
              ${Math.round(computed.bestCost.monthlyUsd).toLocaleString()}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Commitment mode">
            {(
              [
                { id: 'on-demand', label: 'On-Demand' },
                { id: 'reserved-1yr', label: '1-Yr Reserved' },
                { id: 'spot', label: 'Spot' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCommitment(opt.id);
                }}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                  commitment === opt.id
                    ? 'border-[var(--accent-teal)] bg-[var(--accent-teal-soft)] text-[var(--accent-teal-ink)]'
                    : 'border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11.5px]">
            <label htmlFor={`gpu-util-${node.id}`} className="font-medium text-[var(--text-secondary)]">
              Fleet Utilization
            </label>
            <span
              data-testid="gpu-utilization-value"
              className="font-mono-tabular font-medium text-[var(--text-ink)]"
            >
              {utilization}%
            </span>
          </div>
          <input
            id={`gpu-util-${node.id}`}
            data-testid="gpu-utilization-slider"
            type="range"
            min={20}
            max={100}
            step={1}
            value={utilization}
            onChange={(e) => setUtilization(Number(e.target.value))}
            className="intentos-slider"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11.5px]">
            <label htmlFor={`gpu-hours-${node.id}`} className="font-medium text-[var(--text-secondary)]">
              Active Hours / mo
            </label>
            <span className="font-mono-tabular font-medium text-[var(--text-ink)]">
              {monthlyHours} hrs
            </span>
          </div>
          <input
            id={`gpu-hours-${node.id}`}
            type="range"
            min={100}
            max={730}
            step={10}
            value={monthlyHours}
            onChange={(e) => setMonthlyHours(Number(e.target.value))}
            className="intentos-slider"
          />
        </div>
      </div>

      {/* 2-Column Editorial Bento Grid on md+ (fits entirely above Command Pill at 1440×900!) */}
      <div className={`grid grid-cols-1 gap-4 md:grid-cols-2 ${isWide ? 'lg:gap-6' : ''}`}>
        <div className="space-y-3">
          <RangeComparisonChart
            title="Realized Cost per 1M Output Tokens"
            direction="lower"
            bestId={computed.bestCost.id}
            citations={node.citations}
            onOpenWhy={onOpenWhy}
            items={computed.providerMetrics.map((p) => ({
              id: p.id,
              label: p.name,
              value: p.costPerMTok,
              unit: '',
              displayValue: `${formatRate(p.costPerMTok)}/M`,
              citationId: p.id === 'hyperscaler' ? 'gpu-cit-pricing' : undefined,
            }))}
          />
          <RangeComparisonChart
            title="Sustained Decode Throughput (70B FP8)"
            direction="higher"
            citations={node.citations}
            onOpenWhy={onOpenWhy}
            items={computed.providerMetrics.map((p) => ({
              id: `tput-${p.id}`,
              label: p.name,
              value: p.tokPerSec,
              unit: 'tok/s',
              citationId: p.id === 'coreweave' ? 'gpu-cit-tput' : undefined,
            }))}
          />
        </div>

        <div className="space-y-3">
          <AreaCurveChart
            title="Monthly Spend Break-Even vs. Utilization"
            primaryLabel="On-Demand"
            secondaryLabel="1-Yr Reserved"
            points={computed.curvePoints}
            unitPrefix="$"
            markerIndex={computed.markerIndex}
            markerLabel={`${utilization}%`}
          />
          <div className="space-y-1">
            <FlowDiagramSvg
              caption="H100 Inference Pipeline (speed tracks utilization)"
              intensity={utilization / 100}
              stages={[
                { label: 'HBM3e', metric: '3.35 TB/s' },
                { label: 'NVLink / IB', metric: `${Math.round(utilization * 0.9)} GB/s` },
                { label: 'KV Decode', metric: `${Math.round((utilization / 100) * 3220)} tok/s` },
              ]}
            />
            {kvCit && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenWhy(kvCit, e.currentTarget);
                  }}
                  className="text-[10.5px] text-[var(--text-muted)] underline decoration-dotted underline-offset-2 hover:text-[var(--accent-teal)]"
                >
                  Why HBM3e gates decode?
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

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
