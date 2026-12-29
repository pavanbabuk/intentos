import { useEffect, useMemo, useState } from 'react';
import { Radio } from 'lucide-react';
import type { CanvasNode, Citation } from '../../core/types';
import { mapVisibilityToDehaze, stateBus } from '../../core/stateBus';
import { AreaCurveChart } from '../charts/AreaCurveChart';
import { FlowDiagramSvg } from '../charts/FlowDiagramSvg';

interface SensitivitySimulatorAppProps {
  node: CanvasNode;
  tier: 'canvas' | 'sheet' | 'fullbleed';
  onOpenWhy: (citation: Citation, anchor: HTMLElement) => void;
}

export function SensitivitySimulatorApp({
  node,
  tier,
  onOpenWhy,
}: SensitivitySimulatorAppProps) {
  const [baseline, setBaseline] = useState(120);
  const [marginShiftBps, setMarginShiftBps] = useState(0);
  const [visibilityPct, setVisibilityPct] = useState(55);

  const dehaze = useMemo(() => mapVisibilityToDehaze(visibilityPct), [visibilityPct]);

  // Live typed Pub/Sub State Bus publisher -> updates connected CSV Grid and Fog Clear cards!
  useEffect(() => {
    const now = Date.now();
    stateBus.publish('sensitivity.marginShiftBps', {
      value: marginShiftBps,
      sourceNodeId: node.id,
      sourceLabel: 'Sensitivity Simulator',
      updatedAt: now,
    });
    stateBus.publish('sensitivity.visibilityLevel', {
      value: visibilityPct,
      fogDensityPct: dehaze.fogDensityPct,
      dehazePreset: dehaze.dehazePreset,
      sourceNodeId: node.id,
      sourceLabel: 'Sensitivity Simulator',
      updatedAt: now,
    });
  }, [dehaze.dehazePreset, dehaze.fogDensityPct, marginShiftBps, node.id, visibilityPct]);

  const points = useMemo(() => {
    const shiftMult = 1 + marginShiftBps / 10000;
    const visFactor = 0.72 + (visibilityPct / 100) * 0.42;
    return ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9', 'M10', 'M11', 'M12'].map(
      (label, i) => {
        const growth = Math.pow(1.06, i);
        return {
          xLabel: label,
          primary: Number((baseline * growth * shiftMult * visFactor).toFixed(1)),
          secondary: Number((baseline * Math.pow(1.045, i)).toFixed(1)),
        };
      }
    );
  }, [baseline, marginShiftBps, visibilityPct]);

  const busCit = node.citations[0];
  const isWide = tier === 'sheet' || tier === 'fullbleed';
  const projectedEnd = points[points.length - 1]?.primary ?? 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)]/55 px-3.5 py-2.5">
        <div>
          <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-[var(--text-muted)]">
            <Radio className="h-3 w-3 text-[var(--accent-teal)]" />
            <span>Live State Bus Publisher</span>
            {busCit && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenWhy(busCit, e.currentTarget);
                }}
                className="underline decoration-dotted underline-offset-2 hover:text-[var(--accent-teal)]"
              >
                Why?
              </button>
            )}
          </div>
          <div className="font-mono-tabular mt-0.5 text-[19px] font-semibold text-[var(--accent-teal)]">
            ${projectedEnd.toLocaleString()}{' '}
            <span className="text-[12px] font-normal text-[var(--text-secondary)]">
              M12 projection · Dehaze: {dehaze.dehazePreset}
            </span>
          </div>
        </div>
        <span className="rounded-full border border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] px-2.5 py-0.5 font-mono-tabular text-[10.5px] font-medium text-[var(--accent-teal-ink)]">
          Broadcasting → CSV &amp; Fog
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <div className="flex justify-between text-[11.5px]">
            <label htmlFor={`sen-base-${node.id}`} className="font-medium text-[var(--text-secondary)]">
              Baseline ($k)
            </label>
            <span className="font-mono-tabular text-[var(--text-ink)]">${baseline}k</span>
          </div>
          <input
            id={`sen-base-${node.id}`}
            name={`sen-base-${node.id}`}
            type="range"
            min={20}
            max={400}
            step={10}
            value={baseline}
            onChange={(e) => setBaseline(Number(e.target.value))}
            className="intentos-slider"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11.5px]">
            <label htmlFor={`sen-margin-${node.id}`} className="font-medium text-[var(--text-secondary)]">
              Margin Shift
            </label>
            <span data-testid="sensitivity-margin-value" className="font-mono-tabular text-[var(--text-ink)]">
              {marginShiftBps >= 0 ? '+' : ''}
              {marginShiftBps} bps
            </span>
          </div>
          <input
            id={`sen-margin-${node.id}`}
            name={`sen-margin-${node.id}`}
            data-testid="sensitivity-margin-slider"
            type="range"
            min={-600}
            max={600}
            step={50}
            value={marginShiftBps}
            onChange={(e) => setMarginShiftBps(Number(e.target.value))}
            className="intentos-slider"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11.5px]">
            <label htmlFor={`sen-vis-${node.id}`} className="font-medium text-[var(--text-secondary)]">
              Visibility (Dehaze)
            </label>
            <span data-testid="sensitivity-visibility-value" className="font-mono-tabular text-[var(--text-ink)]">
              {visibilityPct}%
            </span>
          </div>
          <input
            id={`sen-vis-${node.id}`}
            name={`sen-vis-${node.id}`}
            data-testid="sensitivity-visibility-slider"
            type="range"
            min={10}
            max={100}
            step={1}
            value={visibilityPct}
            onChange={(e) => setVisibilityPct(Number(e.target.value))}
            className="intentos-slider"
          />
        </div>
      </div>

      <div className={`grid grid-cols-1 gap-4 md:grid-cols-2 ${isWide ? 'lg:gap-6' : ''}`}>
        <AreaCurveChart
          title="Parametric Sensitivity Curve (+12% Headroom)"
          primaryLabel="Scenario"
          secondaryLabel="Baseline"
          points={points}
          unitPrefix="$"
          unitSuffix="k"
        />
        <FlowDiagramSvg
          caption="Live State Bus Pipeline"
          intensity={Math.max(0.2, Math.min(1, visibilityPct / 100))}
          stages={[
            { label: 'Shift (bps)', metric: `${marginShiftBps >= 0 ? '+' : ''}${marginShiftBps}` },
            { label: 'CSV Grid', metric: 'Live Sync' },
            { label: 'Fog Preset', metric: dehaze.dehazePreset.toUpperCase() },
          ]}
        />
      </div>
    </div>
  );
}
