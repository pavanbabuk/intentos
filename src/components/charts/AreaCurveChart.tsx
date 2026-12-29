import { useId, useMemo, useState } from 'react';

export interface AreaSeriesPoint {
  xLabel: string;
  primary: number;
  secondary?: number;
}

interface AreaCurveChartProps {
  title: string;
  primaryLabel: string;
  secondaryLabel?: string;
  points: AreaSeriesPoint[];
  unitPrefix?: string;
  unitSuffix?: string;
  markerIndex?: number;
  markerLabel?: string;
}

function formatTick(val: number, prefix = '', suffix = ''): string {
  if (Math.abs(val) >= 1000) {
    return `${prefix}${(val / 1000).toFixed(1)}k${suffix}`;
  }
  const rounded = Number.isInteger(val) ? val.toString() : val.toFixed(1);
  return `${prefix}${rounded}${suffix}`;
}

export function AreaCurveChart({
  title,
  primaryLabel,
  secondaryLabel,
  points,
  unitPrefix = '',
  unitSuffix = '',
  markerIndex,
  markerLabel,
}: AreaCurveChartProps) {
  const gradId = useId();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 500;
  const height = 148;
  const pad = { top: 18, right: 16, bottom: 24, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const { yMin, yMax, primaryLine, primaryArea, secondaryLine, ticks, coords } = useMemo(() => {
    const vals: number[] = [];
    for (const p of points) {
      vals.push(p.primary);
      if (typeof p.secondary === 'number') vals.push(p.secondary);
    }
    const rawMin = vals.length ? Math.min(...vals) : 0;
    const rawMax = vals.length ? Math.max(...vals) : 100;
    const min = rawMin < 0 ? rawMin * 1.1 : Math.max(0, rawMin > 55 ? Math.floor(rawMin * 0.85) : 0);
    // Exact +12% dynamic headroom above series max
    const span = Math.max(1, rawMax - min);
    const max = rawMax === 0 ? 10 : rawMax + span * 0.12;

    const toX = (i: number) =>
      pad.left + (points.length <= 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
    const toY = (v: number) => pad.top + plotH - ((v - min) / Math.max(0.0001, max - min)) * plotH;

    const pts = points.map((p, i) => ({
      x: toX(i),
      y1: toY(p.primary),
      y2: typeof p.secondary === 'number' ? toY(p.secondary) : null,
      raw: p,
    }));

    // Monotone cubic interpolation (eliminates horizontal S-wave ripples on linear trends)
    const buildPath = (arr: Array<{ x: number; y: number }>) => {
      const n = arr.length;
      if (n === 0) return '';
      if (n === 1) return `M ${arr[0].x} ${arr[0].y}`;
      if (n === 2) return `M ${arr[0].x.toFixed(2)} ${arr[0].y.toFixed(2)} L ${arr[1].x.toFixed(2)} ${arr[1].y.toFixed(2)}`;

      const dx: number[] = [];
      const dy: number[] = [];
      const m: number[] = [];
      for (let i = 0; i < n - 1; i += 1) {
        dx.push(Math.max(0.0001, arr[i + 1].x - arr[i].x));
        dy.push(arr[i + 1].y - arr[i].y);
        m.push(dy[i] / dx[i]);
      }

      const t = new Array<number>(n).fill(0);
      t[0] = m[0];
      t[n - 1] = m[n - 2];
      for (let i = 1; i < n - 1; i += 1) {
        if (m[i - 1] * m[i] <= 0) {
          t[i] = 0;
        } else {
          t[i] = (m[i - 1] + m[i]) / 2;
        }
      }

      let d = `M ${arr[0].x.toFixed(2)} ${arr[0].y.toFixed(2)}`;
      for (let i = 0; i < n - 1; i += 1) {
        const h = dx[i] / 3;
        const c1x = arr[i].x + h;
        const c1y = arr[i].y + t[i] * h;
        const c2x = arr[i + 1].x - h;
        const c2y = arr[i + 1].y - t[i + 1] * h;
        d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${arr[i + 1].x.toFixed(2)} ${arr[i + 1].y.toFixed(2)}`;
      }
      return d;
    };

    const pLine = buildPath(pts.map((p) => ({ x: p.x, y: p.y1 })));
    const pArea =
      pts.length > 0
        ? `${pLine} L ${pts[pts.length - 1].x.toFixed(2)} ${(pad.top + plotH).toFixed(2)} L ${pts[0].x.toFixed(2)} ${(pad.top + plotH).toFixed(2)} Z`
        : '';

    const secPts = pts
      .filter((p): p is typeof p & { y2: number } => p.y2 !== null)
      .map((p) => ({ x: p.x, y: p.y2 }));
    const sLine = secPts.length > 1 ? buildPath(secPts) : '';

    const tickValues = [min, min + (max - min) * 0.5, rawMax];
    const tList = tickValues.map((tv) => ({ value: tv, y: toY(tv) }));

    return {
      yMin: min,
      yMax: max,
      primaryLine: pLine,
      primaryArea: pArea,
      secondaryLine: sLine,
      ticks: tList,
      coords: pts,
    };
  }, [points, plotH, plotW]);

  const activeIdx = hoverIdx !== null ? hoverIdx : null;
  const activeCoord = activeIdx !== null ? coords[activeIdx] : null;
  const pinnedCoord =
    typeof markerIndex === 'number' && markerIndex >= 0 && markerIndex < coords.length
      ? coords[markerIndex]
      : null;

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[11.5px] font-medium tracking-[0.02em] text-[var(--text-secondary)]">
          {title}
        </h3>
        <div className="flex items-center gap-3 text-[10.5px] text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[2px] w-3 rounded bg-[var(--accent-teal)]" />
            {primaryLabel}
          </span>
          {secondaryLabel && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-[2px] w-3 rounded border-b border-dashed border-[var(--chart-secondary)]" />
              {secondaryLabel}
            </span>
          )}
        </div>
      </div>

      <div
        className="relative rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)]/50 p-2"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="block h-[138px] w-full overflow-visible"
          role="img"
          aria-label={title}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent-teal)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--accent-teal)" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal reference lines inside plot only */}
          {ticks.map((tick, idx) => (
            <g key={idx}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={tick.y}
                y2={tick.y}
                stroke="var(--chart-grid)"
                strokeWidth="1"
              />
              <text
                x={pad.left - 8}
                y={tick.y + 3.5}
                textAnchor="end"
                className="font-mono-tabular fill-[var(--text-muted)] text-[10px]"
              >
                {formatTick(tick.value, unitPrefix, unitSuffix)}
              </text>
            </g>
          ))}

          {/* Area & curves */}
          {primaryArea && <path d={primaryArea} fill={`url(#${gradId})`} />}
          {secondaryLine && (
            <path
              d={secondaryLine}
              fill="none"
              stroke="var(--chart-secondary)"
              strokeWidth="1.75"
              strokeDasharray="4 4"
            />
          )}
          {primaryLine && (
            <path
              d={primaryLine}
              fill="none"
              stroke="var(--accent-teal)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          )}

          {/* Active slider reference marker */}
          {pinnedCoord && !activeCoord && (
            <g>
              <line
                x1={pinnedCoord.x}
                x2={pinnedCoord.x}
                y1={pad.top}
                y2={pad.top + plotH}
                stroke="var(--accent-teal)"
                strokeOpacity="0.35"
                strokeDasharray="3 3"
              />
              <circle
                cx={pinnedCoord.x}
                cy={pinnedCoord.y1}
                r="4"
                fill="var(--accent-teal)"
                stroke="var(--bg-card)"
                strokeWidth="2"
              />
              {markerLabel && (
                <text
                  x={Math.min(width - pad.right - 4, Math.max(pad.left + 4, pinnedCoord.x))}
                  y={pad.top - 5}
                  textAnchor="middle"
                  className="font-mono-tabular fill-[var(--accent-teal)] text-[10px] font-medium"
                >
                  {markerLabel}
                </text>
              )}
            </g>
          )}

          {/* Hover crosshair */}
          {activeCoord && (
            <g>
              <line
                x1={activeCoord.x}
                x2={activeCoord.x}
                y1={pad.top}
                y2={pad.top + plotH}
                stroke="var(--text-muted)"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <circle
                cx={activeCoord.x}
                cy={activeCoord.y1}
                r="4.5"
                fill="var(--accent-teal)"
                stroke="var(--bg-card)"
                strokeWidth="2"
              />
              {activeCoord.y2 !== null && (
                <circle
                  cx={activeCoord.x}
                  cy={activeCoord.y2}
                  r="4"
                  fill="var(--chart-secondary)"
                  stroke="var(--bg-card)"
                  strokeWidth="2"
                />
              )}
            </g>
          )}

          {/* X-axis end & mid labels */}
          {coords.map((c, idx) => {
            const show =
              idx === 0 ||
              idx === coords.length - 1 ||
              idx === Math.floor((coords.length - 1) / 2);
            if (!show) return null;
            return (
              <text
                key={idx}
                x={c.x}
                y={height - 6}
                textAnchor={idx === 0 ? 'start' : idx === coords.length - 1 ? 'end' : 'middle'}
                className="font-mono-tabular fill-[var(--text-muted)] text-[10px]"
              >
                {c.raw.xLabel}
              </text>
            );
          })}

          {/* Invisible pointer hit strips */}
          {coords.map((c, idx) => {
            const stepW = coords.length > 1 ? plotW / (coords.length - 1) : plotW;
            return (
              <rect
                key={`hit-${idx}`}
                x={c.x - stepW / 2}
                y={pad.top}
                width={stepW}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(idx)}
                onClick={() => setHoverIdx(idx)}
              />
            );
          })}

          {/* Hidden bounds metadata for accessibility/tests */}
          <desc>{`Dynamic scale from ${yMin.toFixed(1)} to ${yMax.toFixed(1)} (+12% headroom)`}</desc>
        </svg>

        {activeCoord && (
          <div
            className="pointer-events-none absolute top-2 z-10 rounded-lg border border-[var(--border-card)] bg-[var(--bg-card)] px-2.5 py-1.5 shadow-[var(--shadow-card)]"
            style={{
              left: activeCoord.x > width * 0.6 ? undefined : `${Math.min(70, (activeCoord.x / width) * 100 + 3)}%`,
              right: activeCoord.x > width * 0.6 ? `${Math.max(4, ((width - activeCoord.x) / width) * 100 + 3)}%` : undefined,
            }}
          >
            <div className="font-mono-tabular text-[10px] font-medium text-[var(--text-muted)]">
              {activeCoord.raw.xLabel}
            </div>
            <div className="font-mono-tabular text-[11px] text-[var(--accent-teal)]">
              {primaryLabel}: {formatTick(activeCoord.raw.primary, unitPrefix, unitSuffix)}
            </div>
            {typeof activeCoord.raw.secondary === 'number' && secondaryLabel && (
              <div className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                {secondaryLabel}: {formatTick(activeCoord.raw.secondary, unitPrefix, unitSuffix)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
