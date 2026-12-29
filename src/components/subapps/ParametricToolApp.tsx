import { useMemo, useState } from 'react';
import { CheckSquare, Square } from 'lucide-react';
import type { CanvasNode, Citation, ParametricToolSpec } from '../../core/types';
import { evaluateParametricSpec } from '../../core/synthesizer/parametricComposer';
import { AreaCurveChart } from '../charts/AreaCurveChart';
import { RangeComparisonChart } from '../charts/RangeComparisonChart';
import { ContradictionBanner } from '../ContradictionBanner';

interface ParametricToolAppProps {
  node: CanvasNode;
  spec: ParametricToolSpec;
  tier: 'canvas' | 'sheet' | 'fullbleed';
  fallbackReason?: string;
  onOpenWhy: (citation: Citation, anchor: HTMLElement) => void;
  onInteract?: () => void;
}

export function ParametricToolApp({
  node,
  spec,
  tier,
  fallbackReason,
  onOpenWhy,
  onInteract,
}: ParametricToolAppProps) {
  const [values, setValues] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const s of spec.sliders) {
      init[s.id] = s.defaultValue;
    }
    return init;
  });
  const [checked, setChecked] = useState<Record<number, boolean>>({});

  const result = useMemo(() => evaluateParametricSpec(spec, values), [spec, values]);
  const allCitations = useMemo(
    () => [...spec.provenance, ...node.citations],
    [node.citations, spec.provenance]
  );
  const primaryCit = spec.provenance[0] || node.citations[0];
  const rankCit = node.citations.find((c) => c.rankBreakdown && c.rankBreakdown.length > 0);
  const isWide = tier === 'sheet' || tier === 'fullbleed';

  return (
    <div className="space-y-3">
      {fallbackReason && (
        <div
          role="status"
          className="rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-bg)] px-3 py-2 text-[11.5px] text-[var(--accent-amber-ink)]"
        >
          Sandboxed widget fell back to Evidence Brief: {fallbackReason}
        </div>
      )}

      {/* Hero KPI strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)]/55 px-3.5 py-2.5">
        <div>
          <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-[var(--text-muted)]">
            <span>{result.headlineLabel}</span>
            {primaryCit && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenWhy(primaryCit, e.currentTarget);
                }}
                className="underline decoration-dotted underline-offset-2 hover:text-[var(--accent-teal)]"
              >
                Why?
              </button>
            )}
          </div>
          <div className="font-mono-tabular mt-0.5 text-[20px] font-semibold text-[var(--accent-teal)]">
            {result.headlineValue}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {rankCit && (
            <button
              type="button"
              data-testid="rank-why-btn"
              onClick={(e) => {
                e.stopPropagation();
                onOpenWhy(rankCit, e.currentTarget);
              }}
              className="rounded-full border border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] px-2.5 py-0.5 font-mono-tabular text-[10px] font-medium text-[var(--accent-teal-ink)] hover:opacity-85"
            >
              Why this tool?
            </button>
          )}
          <span className="rounded-full border border-[var(--border-card)] bg-[var(--bg-card)] px-2.5 py-0.5 font-mono-tabular text-[10px] text-[var(--text-muted)]">
            Tier A · Parametric JSON
          </span>
        </div>
      </div>

      {/* Sliders */}
      <div className={`grid grid-cols-1 gap-3 ${spec.sliders.length >= 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'}`}>
        {spec.sliders.map((slider) => {
          const val = values[slider.id] ?? slider.defaultValue;
          return (
            <div key={slider.id} className="space-y-1">
              <div className="flex items-center justify-between gap-1 text-[11.5px]">
                <label
                  htmlFor={`param-${node.id}-${slider.id}`}
                  className="truncate font-medium text-[var(--text-secondary)]"
                >
                  {slider.label}
                </label>
                <span className="font-mono-tabular shrink-0 font-medium text-[var(--text-ink)]">
                  {slider.prefix || ''}
                  {val.toLocaleString()}
                  {slider.unit || ''}
                </span>
              </div>
              <input
                id={`param-${node.id}-${slider.id}`}
                name={`param-${node.id}-${slider.id}`}
                data-testid={`param-slider-${slider.id}`}
                type="range"
                min={slider.min}
                max={slider.max}
                step={slider.step}
                value={val}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setValues((prev) => ({ ...prev, [slider.id]: next }));
                  onInteract?.();
                }}
                className="intentos-slider"
              />
            </div>
          );
        })}
      </div>

      {/* Reactive SVG Curve + Proportional Range Bars */}
      <div className={`grid grid-cols-1 gap-4 md:grid-cols-2 ${isWide ? 'lg:gap-6' : ''}`}>
        <AreaCurveChart
          title={spec.curve.title}
          primaryLabel={spec.curve.primaryLabel}
          secondaryLabel={spec.curve.secondaryLabel}
          points={result.curvePoints}
          unitPrefix={spec.curve.unitPrefix}
          unitSuffix={spec.curve.unitSuffix}
        />
        <div className="space-y-3">
          <RangeComparisonChart
            title={spec.comparator.title}
            direction={spec.comparator.direction}
            items={result.barItems}
            citations={allCitations}
            onOpenWhy={onOpenWhy}
          />
          {spec.checklist.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)]/40 p-2.5">
              <div className="font-mono-tabular text-[10px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">
                Decision Checklist
              </div>
              <ul className="space-y-1">
                {spec.checklist.map((item, idx) => {
                  const done = Boolean(checked[idx]);
                  return (
                    <li key={idx}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setChecked((prev) => ({ ...prev, [idx]: !prev[idx] }));
                          onInteract?.();
                        }}
                        className="flex w-full items-start gap-2 rounded px-1 py-0.5 text-left text-[11.5px] leading-snug text-[var(--text-ink)] hover:bg-[var(--bg-card)]"
                      >
                        {done ? (
                          <CheckSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-teal)]" />
                        ) : (
                          <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                        )}
                        <span className={done ? 'line-through opacity-60' : ''}>{item}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Trade-Off Diff Banner */}
      <ContradictionBanner
        contradiction={spec.tradeOffDiff}
        citations={allCitations}
        onOpenWhy={onOpenWhy}
      />
    </div>
  );
}
