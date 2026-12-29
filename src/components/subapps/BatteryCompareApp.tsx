import { useMemo, useState } from 'react';
import type { CanvasNode, Citation } from '../../core/types';
import { RangeComparisonChart } from '../charts/RangeComparisonChart';
import { AreaCurveChart } from '../charts/AreaCurveChart';
import { FlowDiagramSvg } from '../charts/FlowDiagramSvg';
import { ContradictionBanner } from '../ContradictionBanner';

interface BatteryCompareAppProps {
  node: CanvasNode;
  tier: 'canvas' | 'sheet' | 'fullbleed';
  onOpenWhy: (citation: Citation, anchor: HTMLElement) => void;
}

export function BatteryCompareApp({ node, tier, onOpenWhy }: BatteryCompareAppProps) {
  const [ambientTempC, setAmbientTempC] = useState(20);
  const [chargeRateC, setChargeRateC] = useState(1.5);
  const [horizonCycles, setHorizonCycles] = useState(2000);

  const model = useMemo(() => {
    const coldPenalty = ambientTempC < 15 ? (15 - ambientTempC) * 0.0082 : 0;
    const solidColdPenalty = ambientTempC < 15 ? (15 - ambientTempC) * 0.0046 : 0;
    const cStress = Math.max(0, chargeRateC - 1) * 0.032;

    const lfpCellDensity = 185;
    const lfpPackDensity = Math.round(162 * (1 - coldPenalty * 0.7));
    const ssbCellDensity = 420;
    const ssbPackDensity = Math.round(308 * (1 - solidColdPenalty * 0.65));

    const lfpCost = 74;
    const ssbCost = 148;

    const retentionAt = (cycles: number, isSolid: boolean) => {
      const k = isSolid ? 0.000086 + cStress * 0.00065 : 0.000056 + cStress * 0.00034;
      const tempAccel = ambientTempC > 30 ? 1 + (ambientTempC - 30) * 0.018 : 1;
      const raw = 100 * Math.exp(-k * tempAccel * cycles);
      return Number(Math.max(48, Math.min(100, raw)).toFixed(1));
    };

    const cyclePoints = [0, 500, 1000, 1500, 2000, 2500, 3000, 3500, 4000].map((c) => ({
      xLabel: `${c === 0 ? '0' : `${c / 1000}k`}`,
      primary: retentionAt(c, false),
      secondary: retentionAt(c, true),
    }));

    const markerIndex = cyclePoints.findIndex((_, idx) => idx * 500 >= horizonCycles);
    const lfpAtHorizon = retentionAt(horizonCycles, false);
    const ssbAtHorizon = retentionAt(horizonCycles, true);
    const ionicFlow = Math.max(
      0.2,
      Math.min(1, (chargeRateC / 4.0) * (ambientTempC < 0 ? 0.62 : 1))
    );

    return {
      lfpCellDensity,
      lfpPackDensity,
      ssbCellDensity,
      ssbPackDensity,
      lfpCost,
      ssbCost,
      lfpAtHorizon,
      ssbAtHorizon,
      cyclePoints,
      markerIndex: markerIndex >= 0 ? markerIndex : cyclePoints.length - 1,
      ionicFlow,
    };
  }, [ambientTempC, chargeRateC, horizonCycles]);

  const coldCit = node.citations.find((c) => c.id === 'bat-cit-cold');
  const isWide = tier === 'sheet' || tier === 'fullbleed';

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)]/55 px-3.5 py-2.5">
        <div>
          <div className="text-[10.5px] text-[var(--text-muted)]">
            LFP Retained @ {horizonCycles} cyc
          </div>
          <div className="font-mono-tabular mt-0.5 text-[19px] font-semibold text-[var(--accent-teal)]">
            {model.lfpAtHorizon}%
          </div>
        </div>
        <div className="border-l border-[var(--border-card)] pl-3">
          <div className="text-[10.5px] text-[var(--text-muted)]">
            Solid-State Retained
          </div>
          <div className="font-mono-tabular mt-0.5 text-[19px] font-semibold text-[var(--text-ink)]">
            {model.ssbAtHorizon}%
          </div>
        </div>
      </div>

      {/* Interactive sliders */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11.5px]">
            <label htmlFor={`bat-temp-${node.id}`} className="font-medium text-[var(--text-secondary)]">
              Ambient Temp
            </label>
            <span className="font-mono-tabular font-medium text-[var(--text-ink)]">
              {ambientTempC}°C
            </span>
          </div>
          <input
            id={`bat-temp-${node.id}`}
            type="range"
            min={-20}
            max={45}
            step={1}
            value={ambientTempC}
            onChange={(e) => setAmbientTempC(Number(e.target.value))}
            className="intentos-slider"
          />
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11.5px]">
            <label htmlFor={`bat-c-${node.id}`} className="font-medium text-[var(--text-secondary)]">
              Fast-Charge Rate
            </label>
            <span className="font-mono-tabular font-medium text-[var(--text-ink)]">
              {chargeRateC.toFixed(1)}C
            </span>
          </div>
          <input
            id={`bat-c-${node.id}`}
            type="range"
            min={0.5}
            max={4.0}
            step={0.1}
            value={chargeRateC}
            onChange={(e) => setChargeRateC(Number(e.target.value))}
            className="intentos-slider"
          />
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11.5px]">
            <label htmlFor={`bat-cyc-${node.id}`} className="font-medium text-[var(--text-secondary)]">
              Horizon
            </label>
            <span className="font-mono-tabular font-medium text-[var(--text-ink)]">
              {horizonCycles.toLocaleString()}
            </span>
          </div>
          <input
            id={`bat-cyc-${node.id}`}
            type="range"
            min={500}
            max={4000}
            step={100}
            value={horizonCycles}
            onChange={(e) => setHorizonCycles(Number(e.target.value))}
            className="intentos-slider"
          />
        </div>
      </div>

      <div className={`grid grid-cols-1 gap-4 md:grid-cols-2 ${isWide ? 'lg:gap-6' : ''}`}>
        <div className="space-y-3">
          <RangeComparisonChart
            title="Usable Pack Density (Adjusted for Temp)"
            direction="higher"
            citations={node.citations}
            onOpenWhy={onOpenWhy}
            items={[
              { id: 'ssb-pack', label: 'Solid-State (Pack Est.)', value: model.ssbPackDensity, unit: 'Wh/kg', citationId: 'bat-cit-density' },
              { id: 'lfp-pack', label: 'LFP (CTB Pack Est.)', value: model.lfpPackDensity, unit: 'Wh/kg', citationId: 'bat-cit-cold' },
            ]}
          />
          <RangeComparisonChart
            title="Estimated Pack Cost"
            direction="lower"
            citations={node.citations}
            onOpenWhy={onOpenWhy}
            items={[
              { id: 'lfp-cost', label: 'LFP Mature Scale', value: model.lfpCost, unit: '$/kWh', citationId: 'bat-cit-cycles' },
              { id: 'ssb-cost', label: 'Solid-State Pilot', value: model.ssbCost, unit: '$/kWh' },
            ]}
          />
        </div>

        <div className="space-y-4">
          <AreaCurveChart
            title="Capacity Retention Curve"
            primaryLabel="LFP"
            secondaryLabel="Solid-State"
            points={model.cyclePoints}
            unitSuffix="%"
            markerIndex={model.markerIndex}
            markerLabel={`${horizonCycles}`}
          />
          <div className="space-y-1">
            <FlowDiagramSvg
              caption="Ion Transport Dynamics (tracks C-rate & temp)"
              intensity={model.ionicFlow}
              stages={[
                { label: 'Anode', metric: 'Li-Metal / Gr' },
                { label: 'Electrolyte', metric: `${ambientTempC}°C` },
                { label: 'Cathode', metric: `${chargeRateC.toFixed(1)}C Load` },
              ]}
            />
            {coldCit && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenWhy(coldCit, e.currentTarget);
                  }}
                  className="text-[10.5px] text-[var(--text-muted)] underline decoration-dotted underline-offset-2 hover:text-[var(--accent-teal)]"
                >
                  Why cold temp slows transport?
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
