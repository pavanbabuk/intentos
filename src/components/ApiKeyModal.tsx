import { useEffect, useState } from 'react';
import { KeyRound, Trash2, X } from 'lucide-react';

interface ApiKeyModalProps {
  open: boolean;
  currentKey: string;
  onSave: (key: string) => void;
  onClose: () => void;
}

export function ApiKeyModal({ open, currentKey, onSave, onClose }: ApiKeyModalProps) {
  const [draft, setDraft] = useState(currentKey);

  useEffect(() => {
    if (open) setDraft(currentKey);
  }, [open, currentKey]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[var(--bg-scrim)] p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Configure optional DeepSeek API key"
      onClick={onClose}
    >
      <div
        className="popover-in w-full max-w-[440px] rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-6 shadow-[var(--shadow-sheet)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[var(--accent-teal)]" />
            <h2 className="font-serif-editorial text-[21px] font-medium text-[var(--text-ink)]">
              Optional DeepSeek API Key
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-[13px] leading-relaxed text-[var(--text-secondary)]">
          IntentOS runs 100% locally with zero key required. Adding your own DeepSeek key unlocks live synthesis when pasting URLs or asking open-ended questions.
        </p>

        <div className="mt-4 space-y-2">
          <label
            htmlFor="deepseek-key-input"
            className="block text-[12px] font-medium text-[var(--text-secondary)]"
          >
            API Key (stored locally in this browser only, excluded from JSON exports)
          </label>
          <input
            id="deepseek-key-input"
            type="password"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="sk-..."
            autoComplete="off"
            className="font-mono-tabular w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-canvas)] px-3 py-2 text-[13px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)]"
          />
        </div>

        <div className="mt-5 flex items-center justify-between gap-2">
          {currentKey ? (
            <button
              type="button"
              onClick={() => {
                setDraft('');
                onSave('');
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-card)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove Key
            </button>
          ) : (
            <span className="text-[11px] text-[var(--text-muted)]">Never sent anywhere except DeepSeek</span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[var(--border-card)] px-3.5 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onSave(draft.trim());
                onClose();
              }}
              className="rounded-full bg-[var(--accent-teal)] px-4 py-1.5 text-[12px] font-medium text-white hover:bg-[var(--accent-teal-hover)]"
            >
              Save Locally
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
