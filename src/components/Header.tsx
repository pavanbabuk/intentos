import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ClipboardList,
  Download,
  KeyRound,
  LayoutGrid,
  Maximize2,
  Moon,
  RotateCcw,
  Sun,
} from 'lucide-react';
import type { ThemeMode } from '../core/types';

interface HeaderProps {
  theme: ThemeMode;
  hasNodes: boolean;
  hasApiKey: boolean;
  onToggleTheme: () => void;
  onTidy: () => void;
  onFit: () => void;
  onExportJson: () => void;
  onExportAlphaSummary: () => void;
  onOpenSavedTools: () => void;
  onResetWorkspace: () => void;
  onOpenApiKeyModal: () => void;
  onGoHome: () => void;
}

export function Header({
  theme,
  hasNodes,
  hasApiKey,
  onToggleTheme,
  onTidy,
  onFit,
  onExportJson,
  onExportAlphaSummary,
  onOpenSavedTools,
  onResetWorkspace,
  onOpenApiKeyModal,
  onGoHome,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  return (
    <header className="fixed top-0 right-0 left-0 z-30 flex h-14 items-center justify-between border-b border-[var(--border-card)]/75 bg-[var(--bg-header)] px-4 backdrop-blur-md sm:px-6">
      {/* Left: Mark + single quiet privacy pill */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onGoHome}
          className="flex shrink-0 items-center gap-2 rounded-lg px-1 py-0.5 text-[var(--text-ink)] transition hover:opacity-80"
          aria-label="IntentOS home"
        >
          <span
            aria-hidden="true"
            className="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)]"
          >
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none">
              <circle cx="8" cy="8" r="2.2" fill="var(--accent-teal)" />
              <circle cx="8" cy="8" r="6" stroke="var(--text-ink)" strokeOpacity="0.45" strokeWidth="1.2" />
            </svg>
          </span>
          <span className="font-serif-editorial text-[19px] font-medium leading-none tracking-[-0.02em]">
            intent<span className="italic text-[var(--accent-teal)]">OS</span>
          </span>
        </button>

        <span className="hidden items-center gap-1.5 rounded-full border border-[var(--border-card)] bg-[var(--bg-card)]/80 px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] sm:inline-flex">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-teal)]" aria-hidden="true" />
          Private · On-Device
        </span>
      </div>

      {/* Right: Quiet controls only — zero developer plumbing */}
      <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="Workspace actions">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'light' ? 'Switch to Deep Ink dark mode' : 'Switch to Warm Paper light mode'}
          title={theme === 'light' ? 'Deep Ink Dark Mode' : 'Warm Paper Light Mode'}
          data-testid="theme-toggle"
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-card)] bg-[var(--bg-card)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
        >
          {theme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
          <span className="hidden md:inline">{theme === 'light' ? 'Dark' : 'Light'}</span>
        </button>

        {hasNodes && (
          <>
            <button
              type="button"
              onClick={onFit}
              className="hidden h-8 items-center gap-1.5 rounded-full border border-[var(--border-card)] bg-[var(--bg-card)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)] sm:inline-flex"
            >
              <Maximize2 className="h-3 w-3" />
              <span>Fit (F)</span>
            </button>
          </>
        )}

        {/* Export / Reset Dropdown */}
        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border-card)] bg-[var(--bg-card)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
          >
            <span>More</span>
            <ChevronDown className="h-3 w-3" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="popover-in absolute top-10 right-0 z-50 w-56 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] p-1.5 shadow-[var(--shadow-sheet)]"
            >
              {hasNodes && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onTidy();
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
                >
                  <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span>Tidy layout</span>
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                data-testid="open-saved-tools-btn"
                onClick={() => {
                  onOpenSavedTools();
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
              >
                <Bookmark className="h-3.5 w-3.5 shrink-0 text-[var(--accent-teal)]" />
                <span>Your Sub-Apps</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onExportJson();
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
              >
                <Download className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                <span>Export JSON</span>
              </button>
              <button
                type="button"
                role="menuitem"
                data-testid="export-alpha-summary-btn"
                onClick={() => {
                  onExportAlphaSummary();
                  setMenuOpen(false);
                }}
                className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--bg-subtle)]"
              >
                <ClipboardList className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-teal)]" />
                <span className="min-w-0">
                  <span className="block text-[12.5px] font-medium text-[var(--text-ink)]">
                    Alpha Session Summary
                  </span>
                  <span className="block text-[10.5px] text-[var(--text-muted)]">
                    Anonymized stats only
                  </span>
                </span>
              </button>
              <div className="my-1 border-t border-[var(--border-card)]" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onResetWorkspace();
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                <span>Reset Workspace</span>
              </button>
            </div>
          )}
        </div>

        {/* Subtle [API Key] pill */}
        <button
          type="button"
          onClick={onOpenApiKeyModal}
          className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium transition ${
            hasApiKey
              ? 'border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] text-[var(--accent-teal-ink)]'
              : 'border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]'
          }`}
          title="Optional DeepSeek API key (stored locally only)"
        >
          <KeyRound className="h-3 w-3" />
          <span className="font-mono-tabular text-[11px]">
            {hasApiKey ? 'Key Set' : '[API Key]'}
          </span>
        </button>
      </nav>
    </header>
  );
}
