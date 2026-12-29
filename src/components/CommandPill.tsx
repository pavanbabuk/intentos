import { useRef, useState } from 'react';
import { ArrowUp, Loader2, Paperclip, Search, X } from 'lucide-react';
import type { FetchStage } from '../core/types';

interface CommandPillProps {
  inputRef: React.RefObject<HTMLInputElement | null>;
  activeNodeTitle: string | null;
  fetchStage: FetchStage;
  onSubmitPrompt: (text: string) => void;
  onCancel?: () => void;
  onSteer: (kind: 'go-deeper' | 'counterpoints' | 'steps', label: string) => void;
  onAttachFile: (file: File) => void;
}

const STEERING_CHIPS: Array<{ kind: 'go-deeper' | 'counterpoints' | 'steps'; label: string }> = [
  { kind: 'go-deeper', label: 'Go Deeper' },
  { kind: 'counterpoints', label: 'Counterpoints' },
  { kind: 'steps', label: 'Just the Steps' },
];

/** Steering chips name the card they act on, so scope is never ambiguous. */
export function scopedChipLabel(label: string, activeNodeTitle: string | null): string {
  if (!activeNodeTitle) return label;
  const scope =
    activeNodeTitle.length > 22 ? `${activeNodeTitle.slice(0, 22).trimEnd()}…` : activeNodeTitle;
  return `${label} · ${scope}`;
}

const STAGE_LABELS: Record<FetchStage, string> = {
  idle: '',
  reading: 'Reading sources…',
  extracting: 'Extracting metrics…',
  checking: 'Checking contradictions…',
  repairing: 'Repairing structured JSON…',
  synth_nomatch: 'No native tool matched…',
  synth_composing: 'Composing custom micro-app…',
  synth_verifying: 'Verifying sandbox…',
  done: 'Synthesis ready',
  error: 'Source unavailable — fallback opened',
};

export function CommandPill({
  inputRef,
  activeNodeTitle,
  fetchStage,
  onSubmitPrompt,
  onCancel,
  onSteer,
  onAttachFile,
}: CommandPillProps) {
  const [value, setValue] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const isBusy =
    fetchStage === 'reading' ||
    fetchStage === 'extracting' ||
    fetchStage === 'checking' ||
    fetchStage === 'repairing' ||
    fetchStage === 'synth_nomatch' ||
    fetchStage === 'synth_composing' ||
    fetchStage === 'synth_verifying';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || isBusy) return;
    onSubmitPrompt(trimmed);
    setValue('');
  };

  return (
    <div className="pointer-events-none fixed right-0 bottom-4 left-0 z-[34] flex flex-col items-center gap-2 px-3 sm:bottom-5">
      {/* Live staged progress pill */}
      {isBusy && (
        <div
          role="status"
          aria-live="polite"
          data-testid="progress-pill"
          className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[var(--accent-teal-border)] bg-[var(--bg-pill)] px-3.5 py-1.5 text-[12px] font-medium text-[var(--accent-teal-ink)] shadow-[var(--shadow-card)] backdrop-blur-md"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-teal)]" />
          <span className="font-mono-tabular text-[11px]">{STAGE_LABELS[fetchStage]}</span>
          {onCancel && (
            <button
              type="button"
              data-testid="cancel-synthesis-btn"
              onClick={onCancel}
              aria-label="Cancel synthesis"
              className="ml-1 inline-flex items-center gap-0.5 rounded-full border border-[var(--border-card)] bg-[var(--bg-card)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
            >
              <X className="h-2.5 w-2.5" />
              Cancel
            </button>
          )}
        </div>
      )}

      {/* Spotlight-style floating command pill */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) onAttachFile(file);
        }}
        className={`pointer-events-auto w-full max-w-[660px] rounded-2xl border bg-[var(--bg-pill)] p-2 shadow-[var(--shadow-pill)] backdrop-blur-xl transition ${
          dragOver
            ? 'border-[var(--accent-teal)] ring-2 ring-[var(--accent-teal)]/25'
            : 'border-[var(--border-card)]'
        }`}
      >
        <form onSubmit={handleSubmit} className="flex items-center gap-2 px-1.5">
          <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            ref={inputRef}
            id="command-pill-input"
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Ask, paste links, drop CSV, or steer..."
            aria-label="Ask, paste links, drop CSV, or steer"
            className="h-9 min-w-0 flex-1 bg-transparent text-[13.5px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />

          <input
            ref={fileRef}
            type="file"
            accept=".csv,.md,.txt,text/csv,text/markdown,text/plain"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onAttachFile(file);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            title="Attach .csv, .md, or .txt"
            aria-label="Attach CSV, Markdown, or text file"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
          >
            <Paperclip className="h-4 w-4" />
          </button>

          <kbd className="hidden rounded-md border border-[var(--border-card)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono-tabular text-[10px] text-[var(--text-muted)] sm:inline-block">
            ⌘K
          </kbd>

          <button
            type="submit"
            disabled={!value.trim() || isBusy}
            aria-label="Send command"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-teal)] text-white transition hover:bg-[var(--accent-teal-hover)] disabled:opacity-35"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        </form>

        {/* 1-click steering chips */}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-card)]/70 px-1.5 pt-1.5">
          {STEERING_CHIPS.map((chip) => (
            <button
              key={chip.kind}
              type="button"
              onClick={() => onSteer(chip.kind, chip.label)}
              title={
                activeNodeTitle
                  ? `${chip.label} — applies to ${activeNodeTitle}`
                  : chip.label
              }
              className="max-w-full truncate rounded-full border border-[var(--border-card)] bg-[var(--bg-card)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-teal-border)] hover:bg-[var(--accent-teal-soft)] hover:text-[var(--accent-teal-ink)]"
            >
              {scopedChipLabel(chip.label, activeNodeTitle)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
