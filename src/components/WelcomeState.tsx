import { ArrowUpRight, Aperture } from 'lucide-react';
import type { NodeKind } from '../core/types';

interface WelcomeStateProps {
  onLaunchStarter: (kind: NodeKind) => void;
}

const STARTERS: Array<{
  kind: NodeKind;
  title: string;
  subtitle: string;
  tag: string;
  svg: React.ReactNode;
}> = [
  {
    kind: 'gpu-compare',
    title: 'Compare Cloud GPUs (H100)',
    subtitle: 'Realized $/1M tokens, utilization break-even curves, and egress gotchas.',
    tag: 'Live TCO Model',
    svg: (
      <svg viewBox="0 0 64 26" className="h-6 w-16" fill="none" aria-hidden="true">
        <rect x="0" y="3" width="38" height="4" rx="2" fill="var(--accent-teal)" fillOpacity="0.88" />
        <rect x="0" y="11" width="52" height="4" rx="2" fill="var(--chart-secondary)" fillOpacity="0.45" />
        <rect x="0" y="19" width="28" height="4" rx="2" fill="var(--chart-secondary)" fillOpacity="0.3" />
      </svg>
    ),
  },
  {
    kind: 'battery-compare',
    title: 'LFP vs. Solid-State Batteries',
    subtitle: 'Energy density, sub-zero discharge, and cycle retention across C-rates.',
    tag: 'Dynamic Curve',
    svg: (
      <svg viewBox="0 0 64 26" className="h-6 w-16" fill="none" aria-hidden="true">
        <path d="M2 5 C20 6, 36 9, 62 15" stroke="var(--accent-teal)" strokeWidth="2" strokeLinecap="round" />
        <path d="M2 6 C22 10, 40 16, 62 23" stroke="var(--chart-secondary)" strokeWidth="1.5" strokeDasharray="3 3" />
      </svg>
    ),
  },
  {
    kind: 'csv-simulator',
    title: 'Local CSV Grid / Sensitivity Simulator',
    subtitle: 'Edit rows inline or drop any CSV to simulate margin & break-even shifts.',
    tag: 'Editable Grid',
    svg: (
      <svg viewBox="0 0 64 26" className="h-6 w-16" fill="none" aria-hidden="true">
        <rect x="1" y="2" width="62" height="22" rx="4" stroke="var(--border-strong)" strokeWidth="1" />
        <line x1="1" y1="9" x2="63" y2="9" stroke="var(--border-subtle)" strokeWidth="1" />
        <line x1="1" y1="16" x2="63" y2="16" stroke="var(--border-subtle)" strokeWidth="1" />
        <line x1="22" y1="2" x2="22" y2="24" stroke="var(--border-subtle)" strokeWidth="1" />
        <line x1="43" y1="2" x2="43" y2="24" stroke="var(--border-subtle)" strokeWidth="1" />
        <rect x="45" y="11" width="14" height="3" rx="1.5" fill="var(--accent-teal)" />
      </svg>
    ),
  },
];

export function WelcomeState({ onLaunchStarter }: WelcomeStateProps) {
  return (
    <main className="flex min-h-full w-full items-center justify-center px-4 pt-20 pb-32 sm:px-6">
      <div className="w-full max-w-[920px] rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] px-6 py-10 shadow-[var(--shadow-card)] sm:px-10 sm:py-12">
        <div className="mx-auto max-w-[600px] text-center">
          <h1 className="font-serif-editorial text-[clamp(2rem,4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.025em] text-[var(--text-ink)]">
            Think on a quiet, living canvas.
          </h1>
          <p className="mt-3 text-[14.5px] leading-relaxed text-[var(--text-secondary)]">
            Explore comparisons, live sensitivity models, and source contradictions—100% locally in your browser with no API key required.
          </p>
        </div>

        <div className="mt-9 grid grid-cols-1 gap-4 md:grid-cols-3">
          {STARTERS.map((starter) => (
            <button
              key={starter.kind}
              type="button"
              data-testid={`starter-${starter.kind}`}
              onClick={() => onLaunchStarter(starter.kind)}
              className="group flex flex-col justify-between rounded-xl border border-[var(--border-card)] bg-[var(--bg-canvas)]/70 p-4 text-left transition duration-150 hover:border-[var(--accent-teal-border)] hover:bg-[var(--bg-card)] hover:shadow-[var(--shadow-card)]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  {starter.svg}
                  <ArrowUpRight className="h-4 w-4 text-[var(--text-muted)] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent-teal)]" />
                </div>
                <h2 className="mt-4 font-serif-editorial text-[19px] font-medium leading-snug tracking-[-0.015em] text-[var(--text-ink)]">
                  {starter.title}
                </h2>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                  {starter.subtitle}
                </p>
              </div>
              <div className="mt-4 font-mono-tabular text-[11px] font-medium text-[var(--accent-teal)]">
                {starter.tag} →
              </div>
            </button>
          ))}
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            data-testid="launcher-fog-demo"
            onClick={() => onLaunchStarter('fog-clear-demo')}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--border-card)] bg-[var(--bg-subtle)]/75 px-3.5 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-teal-border)] hover:bg-[var(--bg-card)] hover:text-[var(--accent-teal-ink)]"
          >
            <Aperture className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
            Fog Clear Camera Demo
          </button>
        </div>
      </div>
    </main>
  );
}
