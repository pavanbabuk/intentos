import { useRef, useState } from 'react';
import { FileUp, Send } from 'lucide-react';
import type { CanvasNode, Citation } from '../../core/types';
import { RangeComparisonChart } from '../charts/RangeComparisonChart';
import { ContradictionBanner } from '../ContradictionBanner';

interface SynthesisBranchAppProps {
  node: CanvasNode;
  onOpenWhy: (citation: Citation, anchor: HTMLElement) => void;
  onSubmitManualText?: (nodeId: string, text: string, sourceLabel?: string) => void;
}

export function SynthesisBranchApp({
  node,
  onOpenWhy,
  onSubmitManualText,
}: SynthesisBranchAppProps) {
  const payload = node.payload;
  const [pasteText, setPasteText] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  if (!payload) return null;

  const handleFilePick = async (file: File | undefined) => {
    if (!file || !onSubmitManualText) return;
    const text = await file.text();
    if (text.trim()) {
      onSubmitManualText(node.id, text, file.name);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-[13.5px] leading-relaxed text-[var(--text-secondary)]">{payload.subtitle}</p>

      {payload.errorMessage && (
        <div className="rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-bg)] px-3.5 py-2.5 text-[12.5px] text-[var(--accent-amber-ink)]">
          {payload.errorMessage}
        </div>
      )}

      {payload.needsManualInput && onSubmitManualText && (
        <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 p-3.5">
          <div className="text-[12px] font-medium text-[var(--text-ink)]">
            {payload.blockedUrl
              ? `Direct fetch unavailable for ${payload.blockedUrl}`
              : 'Paste article text or drop a .csv / .md / .txt file'}
          </div>
          <p className="text-[11.5px] text-[var(--text-muted)]">
            Paywalled or cross-origin pages cannot be read directly from the browser. Paste the excerpt below or attach a local file to continue without dead-ending.
          </p>
          <textarea
            value={pasteText}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => setPasteText(e.target.value)}
            rows={4}
            placeholder="Paste article text, notes, or CSV rows here..."
            className="w-full rounded-lg border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-[12.5px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)]"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!pasteText.trim()}
              onClick={(e) => {
                e.stopPropagation();
                onSubmitManualText(node.id, pasteText, 'Pasted text');
                setPasteText('');
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-teal)] px-3.5 py-1.5 text-[12px] font-medium text-white transition hover:bg-[var(--accent-teal-hover)] disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" />
              Synthesize Pasted Text
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.md,.txt,text/csv,text/markdown,text/plain"
              className="hidden"
              onChange={(e) => {
                void handleFilePick(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                fileRef.current?.click();
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              <FileUp className="h-3.5 w-3.5" />
              Attach .csv / .md / .txt
            </button>
          </div>
        </div>
      )}

      {payload.summaryBullets.length > 0 && (
        <ul className="space-y-2 text-[13px] leading-relaxed text-[var(--text-ink)]">
          {payload.summaryBullets.map((bullet, idx) => {
            const cit = bullet.citationId
              ? node.citations.find((c) => c.id === bullet.citationId)
              : undefined;
            return (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-teal)]" />
                <span>
                  {bullet.text}{' '}
                  {cit && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenWhy(cit, e.currentTarget);
                      }}
                      className="inline-flex items-center rounded px-1 py-0.5 text-[10.5px] font-medium text-[var(--text-muted)] underline decoration-dotted underline-offset-2 hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-teal)]"
                    >
                      Why?
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {payload.steps && payload.steps.length > 0 && (
        <ol className="space-y-2 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)]/45 p-3.5 text-[12.5px] leading-relaxed text-[var(--text-ink)]">
          {payload.steps.map((step, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span className="font-mono-tabular mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-teal-soft)] text-[10.5px] font-semibold text-[var(--accent-teal-ink)]">
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      )}

      {payload.metrics && (
        <RangeComparisonChart
          title={payload.metrics.title}
          direction={payload.metrics.direction}
          items={payload.metrics.items}
          citations={node.citations}
          onOpenWhy={onOpenWhy}
        />
      )}

      {(payload.contradiction || node.contradiction) && (
        <ContradictionBanner
          contradiction={(payload.contradiction || node.contradiction)!}
          citations={node.citations}
          onOpenWhy={onOpenWhy}
        />
      )}

      {payload.originNote && (
        <p className="font-mono-tabular text-[10.5px] text-[var(--text-muted)]">{payload.originNote}</p>
      )}
    </div>
  );
}
