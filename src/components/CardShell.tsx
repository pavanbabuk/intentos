import { useEffect, useRef, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Maximize2,
  Minimize2,
  Pin,
  PinOff,
  SquareArrowOutUpRight,
  X,
} from 'lucide-react';
import type { CameraState, CanvasNode, EdgeBranch, SurfaceTier } from '../core/types';

interface CardShellProps {
  node: CanvasNode;
  tier: SurfaceTier;
  isActive: boolean;
  isPulsing: boolean;
  isMobile: boolean;
  camera: CameraState;
  openBranchKeys: Set<string>;
  onFocus: (nodeId: string) => void;
  onTogglePin: (nodeId: string) => void;
  onDissolve: (nodeId: string) => void;
  onSetTier: (nodeId: string, tier: SurfaceTier) => void;
  onOpenBranch: (parent: CanvasNode, branch: EdgeBranch) => void;
  onMeasureHeight: (nodeId: string, height: number) => void;
  onSaveToolLocally?: (nodeId: string) => void;
  onKeepEphemeral?: (nodeId: string) => void;
  children: ReactNode;
}

export function CardShell({
  node,
  tier,
  isActive,
  isPulsing,
  isMobile,
  camera,
  openBranchKeys,
  onFocus,
  onTogglePin,
  onDissolve,
  onSetTier,
  onOpenBranch,
  onMeasureHeight,
  onSaveToolLocally,
  onKeepEphemeral,
  children,
}: CardShellProps) {
  const outerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = outerRef.current;
    if (!el || tier !== 'canvas') return;
    const observer = new ResizeObserver(() => {
      const h = Math.ceil(el.offsetHeight);
      if (h > 80) onMeasureHeight(node.id, h);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [node.id, onMeasureHeight, tier]);

  // Persistent mounted styling across all 3 tiers (zero subtree unmounting!)
  const style: React.CSSProperties = {
    viewTransitionName: `intentos-card-${node.id.replace(/[^a-zA-Z0-9-]/g, '')}`,
  };

  let containerClass = 'card-tier-transition flex flex-col ';

  const isFullBleedFog = tier === 'fullbleed' && node.kind === 'fog-clear-demo';

  if (tier === 'fullbleed') {
    containerClass += isFullBleedFog
      ? 'fixed inset-0 h-screen w-screen z-[50] bg-[#102124] text-[var(--text-ink)] overflow-hidden'
      : 'fixed inset-0 z-[50] bg-[var(--bg-canvas)] text-[var(--text-ink)] overflow-hidden';
  } else if (tier === 'sheet') {
    containerClass +=
      'fixed top-1/2 left-1/2 z-[45] w-[92vw] max-w-[1060px] h-[84vh] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] shadow-[var(--shadow-sheet)] overflow-hidden';
    if (!isMobile) {
      style.width = '78vw';
    }
  } else if (isMobile) {
    containerClass += `relative w-full rounded-2xl border bg-[var(--bg-card)] ${
      isActive
        ? 'border-[var(--accent-teal-border)] shadow-[var(--shadow-card-active)] opacity-100'
        : 'border-[var(--border-card)] shadow-[var(--shadow-card)] opacity-[0.78]'
    }`;
  } else {
    // Desktop Tier 1 canvas card — positioned in viewport coords directly so fixed Tier 2/3 never trap inside transformed parent
    style.width = `${node.width}px`;
    style.transform = `translate3d(${Math.round(camera.panX + node.x * camera.zoom)}px, ${Math.round(camera.panY + node.y * camera.zoom)}px, 0) scale(${camera.zoom})`;
    style.transformOrigin = '0 0';
    containerClass += `fixed top-0 left-0 ${isActive ? 'z-[20]' : 'z-[10]'} ${
      isActive ? 'opacity-100' : 'opacity-[0.55] saturate-[0.65] hover:opacity-[0.9] hover:saturate-100'
    }`;
  }

  const isExpanded = tier === 'sheet' || tier === 'fullbleed';
  const showRightBranches = !isMobile && node.branches.length > 0 && tier === 'canvas';

  return (
    <article
      ref={outerRef}
      data-node-id={node.id}
      data-node-card="true"
      data-tier={tier}
      data-active={isActive ? 'true' : 'false'}
      data-pinned={node.pinned ? 'true' : 'false'}
      style={style}
      className={containerClass}
      onMouseDown={() => {
        if (!isActive && tier === 'canvas') onFocus(node.id);
      }}
      onClick={() => {
        if (!isActive && tier === 'canvas') onFocus(node.id);
      }}
    >
      {/* True edge-to-edge Full-Bleed for Fog Clear: floating back pill only */}
      {isFullBleedFog && (
        <button
          type="button"
          data-testid="back-to-canvas-pill"
          onClick={() => onSetTier(node.id, 'canvas')}
          className="fixed top-4 left-4 z-[60] inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/50 px-3.5 py-1.5 text-[12px] font-medium text-white shadow-lg backdrop-blur-md transition hover:border-white/40 hover:bg-black/65"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Canvas · On-Device</span>
        </button>
      )}

      {/* Tier 3 Full-Bleed translucent top-left back pill (standard cards) */}
      {tier === 'fullbleed' && !isFullBleedFog && (
        <div className="flex items-center justify-between border-b border-[var(--border-card)] bg-[var(--bg-header)] px-4 py-3 backdrop-blur-md sm:px-6">
          <button
            type="button"
            data-testid="back-to-canvas-pill"
            onClick={() => onSetTier(node.id, 'canvas')}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--border-card)] bg-[var(--bg-pill)] px-3.5 py-1.5 text-[12px] font-medium text-[var(--text-ink)] shadow-[var(--shadow-card)] backdrop-blur-md transition hover:border-[var(--accent-teal-border)] hover:text-[var(--accent-teal)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Canvas · On-Device</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSetTier(node.id, 'sheet')}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-1 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              Sheet
            </button>
          </div>
        </div>
      )}

      {/* Main layout: editorial body + peekable right-edge branch rail on desktop canvas */}
      <div
        className={`flex min-h-0 flex-1 ${
          showRightBranches ? 'flex-row items-start gap-3' : 'flex-col'
        }`}
      >
        <div
          className={`flex min-h-0 min-w-0 flex-1 flex-col ${
            tier === 'canvas'
              ? `rounded-2xl border bg-[var(--bg-card)] ${
                  isActive
                    ? 'border-[var(--accent-teal-border)] shadow-[var(--shadow-card-active)]'
                    : 'border-[var(--border-card)] shadow-[var(--shadow-card)]'
                } ${isPulsing ? 'node-pulse' : ''}`
              : 'w-full h-full'
          }`}
        >
          {/* Card top bar (omitted in edge-to-edge Fog Clear full-bleed) */}
          {!isFullBleedFog && (
            <div
              className={`border-b border-[var(--border-card)]/75 ${
                isExpanded ? 'px-6 py-3.5 sm:px-8' : 'px-4 pt-3.5 pb-2.5 sm:px-5'
              }`}
            >
              <div
                className={`flex items-start justify-between gap-3 ${
                  tier === 'fullbleed' ? 'mx-auto w-full max-w-[1180px]' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-mono-tabular text-[10px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">
                      {node.eyebrow}
                    </span>
                    {node.pinned && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] px-1.5 py-0.5 font-mono-tabular text-[9.5px] font-semibold uppercase tracking-[0.05em] text-[var(--accent-teal-ink)]">
                        Pinned
                      </span>
                    )}
                  </div>
                  <h2
                    className={`font-serif-editorial mt-0.5 font-medium leading-[1.18] tracking-[-0.02em] text-[var(--text-ink)] ${
                      isExpanded ? 'text-[24px] sm:text-[27px]' : 'text-[19px] sm:text-[21px]'
                    }`}
                  >
                    {node.title}
                  </h2>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    data-testid={`pin-node-${node.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onTogglePin(node.id);
                    }}
                    title={node.pinned ? 'Unpin card' : 'Pin card (protected from auto-pruning)'}
                    aria-label={node.pinned ? 'Unpin card' : 'Pin card'}
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                      node.pinned
                        ? 'border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] text-[var(--accent-teal)]'
                        : 'border-transparent text-[var(--text-muted)] hover:border-[var(--border-card)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]'
                    }`}
                  >
                    {node.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                  </button>

                  {tier === 'canvas' && (
                    <button
                      type="button"
                      data-testid="expand-to-sheet"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSetTier(node.id, 'sheet');
                      }}
                      title="Expand to Focus Sheet"
                      aria-label="Expand to Focus Sheet"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
                    >
                      <SquareArrowOutUpRight className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {tier === 'sheet' && (
                    <>
                      <button
                        type="button"
                        data-testid="expand-to-fullbleed"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSetTier(node.id, 'fullbleed');
                        }}
                        title="Expand to Full-Bleed"
                        aria-label="Expand to Full-Bleed"
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border-card)] px-2 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
                      >
                        <Maximize2 className="h-3 w-3" />
                        <span className="hidden sm:inline">Full-Bleed</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSetTier(node.id, 'canvas');
                        }}
                        title="Return to Canvas (Esc)"
                        aria-label="Close focus sheet"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </>
                  )}

                  {tier === 'canvas' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDissolve(node.id);
                      }}
                      title="Move to Recent / Dissolved"
                      aria-label="Dissolve card"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {node.origin === 'ephemeral_generated' &&
                !node.graduationDismissed &&
                (node.pinned || (node.ephemeralInteractions ?? 0) >= 2) &&
                onSaveToolLocally &&
                onKeepEphemeral && (
                  <div
                    data-testid="graduation-banner"
                    className={`mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] px-3 py-2 text-[12px] ${
                      tier === 'fullbleed' ? 'mx-auto w-full max-w-[1180px]' : ''
                    }`}
                  >
                    <span className="font-medium text-[var(--accent-teal-ink)]">
                      Make &ldquo;{node.title}&rdquo; yours — saved on this device, launches instantly, works offline.
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="save-tool-locally-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSaveToolLocally(node.id);
                        }}
                        className="rounded-full bg-[var(--accent-teal)] px-3 py-1 text-[11px] font-medium text-white hover:bg-[var(--accent-teal-hover)]"
                      >
                        Save locally
                      </button>
                      <button
                        type="button"
                        data-testid="keep-ephemeral-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          onKeepEphemeral(node.id);
                        }}
                        className="rounded-full border border-[var(--accent-teal-border)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                      >
                        Not now
                      </button>
                    </div>
                  </div>
                )}
            </div>
          )}

          {/* Mounted interactive sub-app content */}
          <div
            className={
              isFullBleedFog
                ? 'relative h-full w-full overflow-hidden'
                : `intentos-scroll min-h-0 flex-1 ${
                    isExpanded ? 'overflow-y-auto px-6 py-4 sm:px-8' : 'px-4 py-3.5 sm:px-5'
                  }`
            }
          >
            <div className={isFullBleedFog ? 'h-full w-full' : tier === 'fullbleed' ? 'mx-auto max-w-[1180px]' : ''}>
              {children}

              {/* Branches tucked cleanly underneath on mobile or expanded tiers */}
              {!isFullBleedFog && !showRightBranches && node.branches.length > 0 && (
                <div className="mt-5 border-t border-[var(--border-card)] pt-3.5">
                  <div className="mb-2 font-mono-tabular text-[10px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Next Angles
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {node.branches.map((br) => {
                      const alreadyOpen = openBranchKeys.has(br.branchKey);
                      return (
                        <button
                          key={br.branchKey}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenBranch(node, br);
                          }}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition ${
                            alreadyOpen
                              ? 'border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] text-[var(--accent-teal-ink)]'
                              : 'border-[var(--border-card)] bg-[var(--bg-subtle)]/75 text-[var(--text-secondary)] hover:border-[var(--accent-teal-border)] hover:text-[var(--accent-teal)]'
                          }`}
                        >
                          <ArrowRight className="h-3 w-3 shrink-0" />
                          <span>{br.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Peekable right-edge branch cards (contained inside card bounding box = zero overlap!) */}
        {showRightBranches && (
          <aside
            aria-label="Peekable next branches"
            className="flex w-[180px] shrink-0 flex-col gap-2 pt-3"
          >
            <span className="px-1 font-mono-tabular text-[10px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Next Angles
            </span>
            {node.branches.map((br) => {
              const alreadyOpen = openBranchKeys.has(br.branchKey);
              return (
                <button
                  key={br.branchKey}
                  type="button"
                  data-branch-key={br.branchKey}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenBranch(node, br);
                  }}
                  className={`group rounded-xl border px-3 py-2 text-left text-[11.5px] font-medium leading-snug transition ${
                    alreadyOpen
                      ? 'border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] text-[var(--accent-teal-ink)] shadow-sm'
                      : 'border-[var(--border-card)] bg-[var(--bg-card)]/88 text-[var(--text-secondary)] shadow-[var(--shadow-card)] hover:border-[var(--accent-teal-border)] hover:bg-[var(--bg-card)] hover:text-[var(--text-ink)]'
                  }`}
                >
                  <span className="block font-mono-tabular text-[9.5px] text-[var(--accent-teal)]">
                    {alreadyOpen ? '↗ Open' : '→ Next:'}
                  </span>
                  <span className="mt-0.5 block">{br.label}</span>
                </button>
              );
            })}
          </aside>
        )}
      </div>
    </article>
  );
}
