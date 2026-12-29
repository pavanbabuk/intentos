import { useEffect, useRef } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type { ActiveCitationState } from '../core/types';

interface WhyPopoverProps {
  active: ActiveCitationState | null;
  isMobile: boolean;
  onClose: () => void;
}

export function WhyPopover({ active, isMobile, onClose }: WhyPopoverProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!active) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const timer = window.setTimeout(() => {
      window.addEventListener('pointerdown', handlePointerDown);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [active, onClose]);

  if (!active) return null;

  const { citation, anchorRect } = active;
  const isExternal = /^https?:\/\//i.test(citation.url);

  if (isMobile) {
    return (
      <div
        className="fixed inset-0 z-[70] flex items-end bg-[var(--bg-scrim)] backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-label={`Source citation: ${citation.sourceTitle}`}
      >
        <div
          ref={panelRef}
          className="bottom-sheet-in w-full rounded-t-2xl border-t border-[var(--border-card)] bg-[var(--bg-card)] p-5 shadow-[var(--shadow-sheet)]"
        >
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-subtle)]" />
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-teal)]">
                Why? · Provenance
              </span>
              <h4 className="mt-1 text-[15px] font-semibold text-[var(--text-ink)]">
                {citation.sourceTitle}
              </h4>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
              aria-label="Close citation"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <blockquote className="mt-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] p-3 text-[13px] leading-relaxed text-[var(--text-ink)]">
            “{citation.quote}”
          </blockquote>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--text-muted)]">
            <span className="font-mono-tabular truncate">{citation.url}</span>
            {isExternal && (
              <a
                href={citation.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[var(--accent-teal)] hover:underline"
              >
                Open source
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
          {citation.note && (
            <p className="mt-2 text-[11.5px] text-[var(--text-muted)]">{citation.note}</p>
          )}
        </div>
      </div>
    );
  }

  // Desktop viewport-clamped floating popover right beside the metric/claim
  const popW = 340;
  const popH = 220;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  let left = anchorRect.right + 10;
  if (left + popW > vw - 16) {
    left = Math.max(16, anchorRect.left - popW - 10);
  }
  let top = anchorRect.top - 12;
  if (top + popH > vh - 16) {
    top = Math.max(16, vh - popH - 16);
  }

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={`Source citation: ${citation.sourceTitle}`}
      className="popover-in fixed z-[70] w-[340px] max-w-[calc(100vw-32px)] rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] p-4 shadow-[var(--shadow-sheet)]"
      style={{ top, left }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-teal)]">
              Why?
            </span>
            {citation.isLocalReference && (
              <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                Local Ref
              </span>
            )}
          </div>
          <h4 className="mt-1 text-[13px] font-semibold leading-snug text-[var(--text-ink)]">
            {citation.sourceTitle}
          </h4>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
          aria-label="Close citation"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <blockquote className="mt-2.5 border-l-2 border-[var(--accent-teal)] pl-3 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
        “{citation.quote}”
      </blockquote>

      <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <span className="font-mono-tabular truncate">{citation.url}</span>
        {isExternal && (
          <a
            href={citation.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1 font-medium text-[var(--accent-teal)] hover:underline"
          >
            Source
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
      {citation.note && (
        <p className="mt-1.5 text-[11px] leading-snug text-[var(--text-muted)]">{citation.note}</p>
      )}
    </div>
  );
}
