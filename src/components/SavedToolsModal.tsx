import { Download, Play, Trash2, X } from 'lucide-react';
import type { SavedToolEntry } from '../core/savedTools';

interface SavedToolsModalProps {
  open: boolean;
  tools: SavedToolEntry[];
  onClose: () => void;
  onLaunch: (tool: SavedToolEntry) => void;
  onDelete: (toolId: string) => void;
  onExportAll: () => void;
}

export function SavedToolsModal({
  open,
  tools,
  onClose,
  onLaunch,
  onDelete,
  onExportAll,
}: SavedToolsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[var(--bg-scrim)] p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Saved generated sub-apps"
      onClick={onClose}
    >
      <div
        className="popover-in w-full max-w-[520px] rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-5 shadow-[var(--shadow-sheet)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-serif-editorial text-[22px] font-medium text-[var(--text-ink)]">
              Saved Local Sub-Apps
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
              Graduated tools stored on-device (<code className="font-mono-tabular text-[11.5px]">schemaVersion: 1</code>) and ranked locally in &lt;15ms.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Saved Tools"
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {tools.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-6 text-center text-[13px] text-[var(--text-muted)]">
            No graduated tools yet. Pin or interact with any synthesized micro-app to save it locally.
          </div>
        ) : (
          <ul className="intentos-scroll mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
            {tools.map((tool) => (
              <li
                key={tool.manifest.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-canvas)]/70 p-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-[13px] font-semibold text-[var(--text-ink)]">
                      {tool.manifest.name}
                    </span>
                    <span className="rounded-full border border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] px-1.5 py-0.5 font-mono-tabular text-[9.5px] font-medium text-[var(--accent-teal-ink)]">
                      {tool.manifest.origin}
                    </span>
                  </div>
                  <div className="font-mono-tabular mt-0.5 truncate text-[10.5px] text-[var(--text-muted)]">
                    {tool.tierKind === 'sandboxed' ? 'Tier B Sandbox' : 'Tier A Parametric'} · Triggers: {tool.manifest.triggers.slice(0, 3).join(', ')}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onLaunch(tool);
                      onClose();
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--accent-teal)] px-3 text-[11.5px] font-medium text-white hover:bg-[var(--accent-teal-hover)]"
                  >
                    <Play className="h-3 w-3" />
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(tool.manifest.id)}
                    aria-label={`Delete ${tool.manifest.name}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-card)] text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border-card)] pt-3">
          <button
            type="button"
            disabled={tools.length === 0}
            onClick={onExportAll}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-card)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Export Saved Tools JSON
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[var(--border-card)] px-3.5 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
