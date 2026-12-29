import type { CSSProperties } from 'react';

export interface FlowStage {
  label: string;
  metric: string;
}

interface FlowDiagramSvgProps {
  stages: FlowStage[];
  intensity: number; // 0.15 .. 1.0 mapped to animation speed & opacity
  caption?: string;
}

export function FlowDiagramSvg({ stages, intensity, caption }: FlowDiagramSvgProps) {
  const clamped = Math.max(0.15, Math.min(1, intensity));
  // Higher intensity = faster flow pulse (lower duration)
  const durationSec = (3.4 - clamped * 2.2).toFixed(2);
  const styleVar = { '--flow-duration': `${durationSec}s` } as CSSProperties;

  const boxW = 104;
  const gap = 36;
  const totalW = stages.length * boxW + Math.max(0, stages.length - 1) * gap;

  return (
    <div className="space-y-1.5">
      {caption && (
        <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
          <span>{caption}</span>
          <span className="font-mono-tabular">Flow rate {Math.round(clamped * 100)}%</span>
        </div>
      )}
      <div className="overflow-hidden rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)]/45 px-3 py-2.5">
        <svg
          viewBox={`0 0 ${totalW} 56`}
          className="block h-[54px] w-full"
          role="img"
          aria-label={caption || 'Reactive system flow diagram'}
          style={styleVar}
        >
          {stages.map((stage, i) => {
            const x = i * (boxW + gap);
            const hasNext = i < stages.length - 1;
            return (
              <g key={stage.label}>
                <rect
                  x={x + 0.5}
                  y={6.5}
                  width={boxW - 1}
                  height={43}
                  rx="8"
                  fill="var(--bg-card)"
                  stroke="var(--border-subtle)"
                  strokeWidth="1"
                />
                <text
                  x={x + boxW / 2}
                  y={24}
                  textAnchor="middle"
                  className="fill-[var(--text-muted)] text-[9px] font-medium"
                >
                  {stage.label}
                </text>
                <text
                  x={x + boxW / 2}
                  y={39}
                  textAnchor="middle"
                  className="font-mono-tabular fill-[var(--text-ink)] text-[10.5px] font-medium"
                >
                  {stage.metric}
                </text>

                {hasNext && (
                  <g>
                    <line
                      x1={x + boxW + 2}
                      y1={28}
                      x2={x + boxW + gap - 4}
                      y2={28}
                      stroke="var(--border-subtle)"
                      strokeWidth="1.5"
                    />
                    <line
                      x1={x + boxW + 2}
                      y1={28}
                      x2={x + boxW + gap - 4}
                      y2={28}
                      stroke="var(--accent-teal)"
                      strokeWidth="2"
                      strokeOpacity={0.45 + clamped * 0.5}
                      className="svg-flow-line"
                    />
                    <path
                      d={`M ${x + boxW + gap - 8} 24 L ${x + boxW + gap - 2} 28 L ${x + boxW + gap - 8} 32`}
                      fill="none"
                      stroke="var(--accent-teal)"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
