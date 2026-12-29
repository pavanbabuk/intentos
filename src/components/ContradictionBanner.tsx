import { AlertTriangle } from 'lucide-react';
import type { Citation, Contradiction } from '../core/types';

interface ContradictionBannerProps {
  contradiction: Contradiction;
  citations: Citation[];
  onOpenWhy: (citation: Citation, anchor: HTMLElement) => void;
}

export function ContradictionBanner({
  contradiction,
  citations,
  onOpenWhy,
}: ContradictionBannerProps) {
  const citation = contradiction.citationId
    ? citations.find((c) => c.id === contradiction.citationId)
    : undefined;

  return (
    <div
      role="note"
      className="rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-bg)] p-3 text-[var(--accent-amber-ink)]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-amber-icon)]"
            aria-hidden="true"
          />
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.06em] opacity-80">
                Contradiction / Hidden Gotcha
              </span>
            </div>
            <p className="text-[12.5px] font-semibold leading-snug">{contradiction.headline}</p>
            <p className="text-[11.5px] leading-snug opacity-90">{contradiction.summary}</p>
          </div>
        </div>
        {citation && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenWhy(citation, e.currentTarget);
            }}
            className="shrink-0 rounded-full border border-[var(--accent-amber-border)] bg-[var(--bg-card)]/60 px-2 py-0.5 text-[11px] font-medium text-[var(--accent-amber-ink)] transition hover:bg-[var(--bg-card)]"
          >
            Why?
          </button>
        )}
      </div>

      {(contradiction.leftDetail || contradiction.rightDetail) && (
        <div className="mt-2 grid grid-cols-1 gap-2 border-t border-[var(--accent-amber-border)]/70 pt-2 sm:grid-cols-2">
          <div className="text-[11.5px] leading-snug">
            <div className="font-semibold opacity-95">{contradiction.leftLabel}</div>
            <div className="mt-0.5 opacity-85">{contradiction.leftDetail}</div>
          </div>
          <div className="text-[11.5px] leading-snug">
            <div className="font-semibold opacity-95">{contradiction.rightLabel}</div>
            <div className="mt-0.5 opacity-85">{contradiction.rightDetail}</div>
          </div>
        </div>
      )}
    </div>
  );
}
