import { useEffect, useMemo, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { CanvasNode, Citation, SandboxedToolSpec, ThemeMode } from '../core/types';
import { buildSandboxedSrcDoc, SANDBOX_IFRAME_ATTRS } from '../core/synthesizer/sandboxedApp';
import { ParametricToolApp } from './subapps/ParametricToolApp';

interface SandboxedSubAppProps {
  node: CanvasNode;
  spec: SandboxedToolSpec;
  theme: ThemeMode;
  tier: 'canvas' | 'sheet' | 'fullbleed';
  onOpenWhy: (citation: Citation, anchor: HTMLElement) => void;
  onInteract?: () => void;
}

const BOOT_TIMEOUT_MS = 3000;

function getThemeTokens(theme: ThemeMode): Record<string, string> {
  if (theme === 'dark') {
    return {
      '--bg': '#0e1116',
      '--card': '#161b22',
      '--subtle': '#1d242e',
      '--border': '#262c36',
      '--ink': '#e6edf3',
      '--muted': '#8b98a8',
      '--teal': '#51b2af',
      '--teal-soft': '#152e2d',
    };
  }
  return {
    '--bg': '#f7f6f2',
    '--card': '#ffffff',
    '--subtle': '#f0eee8',
    '--border': '#e6e4dd',
    '--ink': '#1a1918',
    '--muted': '#5c5852',
    '--teal': '#1c6b69',
    '--teal-soft': '#e6f2f1',
  };
}

export function SandboxedSubApp({
  node,
  spec,
  theme,
  tier,
  onOpenWhy,
  onInteract,
}: SandboxedSubAppProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const readyRef = useRef(false);
  const savedStateRef = useRef<Record<string, unknown>>({});
  const [status, setStatus] = useState<'booting' | 'ready' | 'fallback'>('booting');
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);

  const srcDoc = useMemo(() => buildSandboxedSrcDoc(spec), [spec]);

  // 3-second boot watchdog + typed postMessage bridge
  useEffect(() => {
    readyRef.current = false;
    setStatus('booting');
    setFallbackReason(null);

    const watchdog = window.setTimeout(() => {
      if (!readyRef.current) {
        setStatus('fallback');
        setFallbackReason('Micro-app did not signal ready within 3 seconds.');
      }
    }, BOOT_TIMEOUT_MS);

    const handleMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const msg = event.data as { type?: string; payload?: Record<string, unknown> } | null;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'intentos:ready') {
        readyRef.current = true;
        window.clearTimeout(watchdog);
        setStatus('ready');
        iframeRef.current?.contentWindow?.postMessage(
          {
            type: 'intentos:init',
            theme: getThemeTokens(theme),
            state: savedStateRef.current,
          },
          '*'
        );
      } else if (msg.type === 'intentos:state-update') {
        if (msg.payload && typeof msg.payload === 'object') {
          savedStateRef.current = { ...savedStateRef.current, ...msg.payload };
        }
        onInteract?.();
      } else if (msg.type === 'intentos:error') {
        window.clearTimeout(watchdog);
        setStatus('fallback');
        const detail = typeof msg.payload?.message === 'string' ? msg.payload.message : 'Runtime error in sandbox';
        setFallbackReason(detail);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.clearTimeout(watchdog);
      window.removeEventListener('message', handleMessage);
    };
    // Intentionally exclude theme so theme changes send intentos:theme without reloading iframe
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [srcDoc]);

  // Sync theme tokens smoothly without losing iframe state
  useEffect(() => {
    if (status === 'ready') {
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'intentos:theme', theme: getThemeTokens(theme) },
        '*'
      );
    }
  }, [status, theme]);

  if (status === 'fallback') {
    return (
      <ParametricToolApp
        node={node}
        spec={spec.fallbackBrief}
        tier={tier}
        fallbackReason={fallbackReason || 'Sandbox unavailable'}
        onOpenWhy={onOpenWhy}
        onInteract={onInteract}
      />
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <span>{spec.subtitle}</span>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] px-2 py-0.5 font-mono-tabular text-[10px] font-medium text-[var(--accent-teal-ink)]">
          <ShieldCheck className="h-3 w-3" />
          Tier B · Strict CSP Sandbox
        </span>
      </div>

      <div className="overflow-hidden rounded-xl border border-[var(--border-card)] bg-[var(--bg-canvas)]">
        <iframe
          ref={iframeRef}
          title={spec.name}
          sandbox={SANDBOX_IFRAME_ATTRS}
          srcDoc={srcDoc}
          referrerPolicy="no-referrer"
          data-testid="sandboxed-iframe"
          className={`block w-full border-0 bg-transparent ${
            tier === 'fullbleed' ? 'h-[68vh] min-h-[380px]' : tier === 'sheet' ? 'h-[52vh] min-h-[360px]' : 'h-[360px]'
          }`}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10.5px] text-[var(--text-muted)]">
        <span className="font-mono-tabular">
          sandbox="allow-scripts" · connect-src 'none'
        </span>
        <div className="flex shrink-0 items-center gap-2.5">
          {node.citations.find((c) => c.rankBreakdown && c.rankBreakdown.length > 0) && (
            <button
              type="button"
              data-testid="rank-why-btn"
              onClick={(e) => {
                e.stopPropagation();
                const rankCit = node.citations.find((c) => c.rankBreakdown && c.rankBreakdown.length > 0);
                if (rankCit) onOpenWhy(rankCit, e.currentTarget);
              }}
              className="whitespace-nowrap underline decoration-dotted underline-offset-2 text-[var(--accent-teal)] hover:opacity-80"
            >
              Why this tool?
            </button>
          )}
          {node.citations[0] && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenWhy(node.citations[0], e.currentTarget);
              }}
              className="whitespace-nowrap underline decoration-dotted underline-offset-2 hover:text-[var(--accent-teal)]"
            >
              Why?
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
