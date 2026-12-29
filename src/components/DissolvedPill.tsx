import { useEffect, useRef, useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import type { CanvasNode } from '../core/types';

interface DissolvedPillProps {
  dissolvedNodes: CanvasNode[];
  onRestoreNode: (nodeId: string) => void;
}

export function DissolvedPill({ dissolvedNodes, onRestoreNode }: DissolvedPillProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [open]);

  if (dissolvedNodes.length === 0) return null;

  const latest = dissolvedNodes[0];

  return (
    <div ref={wrapRef} className="fixed right-4 bottom-[136px] z-[36] sm:bottom-5">
      {open && (
        <div
          role="dialog"
          aria-label="Recent dissolved cards"
          className="popover-in mb-2 w-72 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] p-2 shadow-[var(--shadow-sheet)]"
        >
          <div className="px-2 py-1 font-mono-tabular text-[10px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">
            Safe Auto-Pruned / Dissolved
          </div>
          <ul className="mt-1 max-h-56 space-y-1 overflow-y-auto">
            {dissolvedNodes.map((dn) => (
              <li
                key={dn.id}
                className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-subtle)]"
              >
                <div className="min-w-0">
                  <div className="truncate text-[12px] font-medium text-[var(--text-ink)]">
                    {dn.title}
                  </div>
                  <div className="font-mono-tabular text-[10px] text-[var(--text-muted)]">
                    {dn.eyebrow}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onRestoreNode(dn.id);
                    if (dissolvedNodes.length <= 1) setOpen(false);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-teal-ink)] hover:brightness-95"
                >
                  <RotateCcw className="h-3 w-3" />
                  Restore
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div
        data-testid="dissolved-pill"
        className="inline-flex items-center overflow-hidden rounded-full border border-[var(--border-card)] bg-[var(--bg-pill)] text-[12px] font-medium text-[var(--text-ink)] shadow-[var(--shadow-card)] backdrop-blur-md"
      >
        <button
          type="button"
          onClick={() => {
            if (dissolvedNodes.length === 1) {
              onRestoreNode(latest.id);
            } else {
              setOpen((o) => !o);
            }
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 transition hover:bg-[var(--bg-subtle)]"
        >
          <History className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
          <span className="font-mono-tabular text-[11.5px]">
            Recent / Dissolved ({dissolvedNodes.length})
          </span>
        </button>
        <span className="h-4 w-px bg-[var(--border-card)]" aria-hidden="true" />
        <button
          type="button"
          data-testid="restore-dissolved-btn"
          onClick={() => onRestoreNode(latest.id)}
          className="px-3 py-1.5 text-[11.5px] font-semibold text-[var(--accent-teal)] transition hover:bg-[var(--accent-teal-soft)]"
        >
          Restore
        </button>
      </div>
    </div>
  );
}
