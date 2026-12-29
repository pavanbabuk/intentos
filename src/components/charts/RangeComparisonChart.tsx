import type { Citation, MetricBarItem } from '../../core/types';

interface RangeComparisonChartProps {
  title: string;
  direction: 'higher' | 'lower';
  items: MetricBarItem[];
  citations: Citation[];
  bestId?: string;
  onOpenWhy: (citation: Citation, anchor: HTMLElement) => void;
}

export function RangeComparisonChart({
  title,
  direction,
  items,
  citations,
  bestId,
  onOpenWhy,
}: RangeComparisonChartProps) {
  if (items.length === 0) return null;

  // Bars are strictly proportional to raw value (never inverted!)
  const maxVal = Math.max(...items.map((it) => Math.max(0, it.value)), 0.0001);
  const computedBest = items.reduce((best, item) => {
    if (direction === 'higher') return item.value > best.value ? item : best;
    return item.value < best.value ? item : best;
  }, items[0]);
  const winnerId = bestId ?? computedBest.id;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[11.5px] font-medium tracking-[0.02em] text-[var(--text-secondary)]">
          {title}
        </h3>
        <span className="font-mono-tabular text-[10.5px] text-[var(--text-muted)]">
          {direction === 'higher' ? 'Higher is better ↑' : 'Lower is better ↓'}
        </span>
      </div>

      <div className="space-y-2">
        {items.map((item) => {
          const isBest = item.id === winnerId;
          // Proportional width (clamped only to keep tiny nonzero bars visible as a 2px tick)
          const pct = Math.max(0, Math.min(100, (item.value / maxVal) * 100));
          const citation = item.citationId
            ? citations.find((c) => c.id === item.citationId)
            : undefined;
          const formatted =
            item.displayValue ??
            `${item.value.toLocaleString(undefined, { maximumFractionDigits: 2 })}${
              item.unit ? ` ${item.unit}` : ''
            }`;

          return (
            <div key={item.id} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[12.5px]">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate font-medium text-[var(--text-ink)]">
                    {item.label}
                  </span>
                  {isBest && (
                    <span className="inline-flex shrink-0 items-center rounded-full border border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] px-1.5 py-0.5 text-[9.5px] font-medium leading-none text-[var(--accent-teal-ink)]">
                      Best
                    </span>
                  )}
                  {citation && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenWhy(citation, e.currentTarget);
                      }}
                      className="inline-flex shrink-0 items-center rounded px-1 py-0.5 text-[10px] font-medium text-[var(--text-muted)] underline decoration-dotted underline-offset-2 transition hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-teal)]"
                      aria-label={`Why: ${citation.label}`}
                    >
                      Why?
                    </button>
                  )}
                </div>
                <span
                  className={`font-mono-tabular shrink-0 text-[11.5px] font-medium ${
                    isBest ? 'text-[var(--accent-teal)]' : 'text-[var(--text-ink)]'
                  }`}
                >
                  {formatted}
                </span>
              </div>

              <svg
                viewBox="0 0 100 6"
                preserveAspectRatio="none"
                className="block h-[6px] w-full overflow-hidden rounded-full"
                role="img"
                aria-label={`${item.label}: ${formatted}`}
              >
                <rect x="0" y="0" width="100" height="6" rx="3" fill="var(--chart-track)" />
                <rect
                  x="0"
                  y="0"
                  width={Math.max(pct, item.value > 0 ? 1.5 : 0)}
                  height="6"
                  rx="3"
                  fill={isBest ? 'var(--accent-teal)' : 'var(--chart-secondary)'}
                  fillOpacity={isBest ? 0.92 : 0.45}
                  style={{ transition: 'width 240ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                />
              </svg>
            </div>
          );
        })}
      </div>
    </div>
  );
}
