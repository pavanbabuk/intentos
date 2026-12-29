import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  clearWorkspace,
  createDefaultWorkspace,
  exportWorkspaceJson,
  loadApiKey,
  loadWorkspace,
  saveApiKey,
  saveWorkspace,
} from './core/storage';
import {
  buildScopedBranchKey,
  computeFitCamera,
  computeFocusCamera,
  DEFAULT_CARD_WIDTH,
  enforceUnpinnedCap,
  findOpenSlot,
  getNodeHeightEstimate,
  resolveOverlaps,
  slugifyBranchKey,
  tidyLayout,
} from './core/layout';
import { createBranchNode, createStarterNode, nextNodeId } from './core/starterData';
import { isLikelyUrl, synthesizeWithDeepSeek, tryFetchReadableUrl } from './core/deepseek';
import { rankSubApps } from './core/ranker';
import {
  buildAlphaSessionSummary,
  exportAlphaSessionSummary,
  loadTelemetry,
  recordDissolve,
  recordLaunch,
  recordPin,
  recordRankEvent,
  saveTelemetry,
  type TelemetryStore,
} from './core/telemetry';
import { SUB_APP_REGISTRY } from './core/subapp';
import {
  buildSavedToolManifest,
  deleteSavedTool,
  exportSavedToolsJson,
  loadSavedTools,
  saveSavedTools,
  upsertSavedTool,
  type SavedToolEntry,
  type SavedToolsStore,
} from './core/savedTools';
import {
  composeLocalParametricSpec,
  generateParametricSpecWithDeepSeek,
} from './core/synthesizer/parametricComposer';
import {
  composeLocalSandboxedSpec,
  isVisualWidgetIntent,
} from './core/synthesizer/sandboxedApp';
import { stateBus } from './core/stateBus';
import type {
  ActiveCitationState,
  CameraState,
  CanvasNode,
  Citation,
  EdgeBranch,
  FetchStage,
  NodeKind,
  RankScoreCitation,
  SurfaceTier,
  ThemeMode,
  WorkspaceState,
} from './core/types';
import { Header } from './components/Header';
import { WelcomeState } from './components/WelcomeState';
import { CommandPill } from './components/CommandPill';
import { CardShell } from './components/CardShell';
import { WhyPopover } from './components/WhyPopover';
import { DissolvedPill } from './components/DissolvedPill';
import { ApiKeyModal } from './components/ApiKeyModal';
import { SavedToolsModal } from './components/SavedToolsModal';
import { SandboxedSubApp } from './components/SandboxedSubApp';
import { GpuCompareApp } from './components/subapps/GpuCompareApp';
import { BatteryCompareApp } from './components/subapps/BatteryCompareApp';
import { CsvSimulatorApp } from './components/subapps/CsvSimulatorApp';
import { FogClearDemoApp } from './components/subapps/FogClearDemoApp';
import { ComparatorMatrixApp } from './components/subapps/ComparatorMatrixApp';
import { SensitivitySimulatorApp } from './components/subapps/SensitivitySimulatorApp';
import { ParametricToolApp } from './components/subapps/ParametricToolApp';
import { SynthesisBranchApp } from './components/subapps/SynthesisBranchApp';

interface ExpandedState {
  nodeId: string;
  tier: Exclude<SurfaceTier, 'canvas'>;
}

function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return isMobile;
}

interface ActiveViewTransition {
  finished: Promise<void>;
  ready?: Promise<void>;
  updateCallbackDone?: Promise<void>;
  skipTransition?: () => void;
}

let activeViewTransition: ActiveViewTransition | null = null;

function runWithViewTransition(update: () => void, forceSync = false): void {
  if (forceSync) {
    activeViewTransition?.skipTransition?.();
    activeViewTransition = null;
    flushSync(update);
    return;
  }

  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => ActiveViewTransition;
  };
  const reduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (typeof doc.startViewTransition === 'function' && !reduced) {
    try {
      activeViewTransition?.skipTransition?.();
      const vt = doc.startViewTransition(() => {
        flushSync(update);
      });
      activeViewTransition = vt;
      vt.ready?.catch(() => {});
      vt.updateCallbackDone?.catch(() => {});
      vt.finished
        .catch(() => {})
        .finally(() => {
          if (activeViewTransition === vt) activeViewTransition = null;
        });
      return;
    } catch {
      // Fallback cleanly
    }
  }
  flushSync(update);
}

export default function App() {
  const isMobile = useIsMobile();
  const initialRef = useRef<WorkspaceState | null>(null);
  if (!initialRef.current) {
    initialRef.current = loadWorkspace();
  }

  const [theme, setTheme] = useState<ThemeMode>(initialRef.current.theme);
  const [nodes, setNodes] = useState<CanvasNode[]>(initialRef.current.nodes);
  const [dissolvedNodes, setDissolvedNodes] = useState<CanvasNode[]>(
    initialRef.current.dissolvedNodes
  );
  const [activeNodeId, setActiveNodeId] = useState<string | null>(
    initialRef.current.activeNodeId
  );
  const [camera, setCamera] = useState<CameraState>(initialRef.current.camera);
  const [expanded, setExpanded] = useState<ExpandedState | null>(null);
  const [activeCitation, setActiveCitation] = useState<ActiveCitationState | null>(null);
  const [pulsingNodeId, setPulsingNodeId] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState<string>(() => loadApiKey());
  const [apiKeyModalOpen, setApiKeyModalOpen] = useState(false);
  const [savedTools, setSavedTools] = useState<SavedToolsStore>(() => loadSavedTools());
  const [savedToolsModalOpen, setSavedToolsModalOpen] = useState(false);
  const [fetchStage, setFetchStage] = useState<FetchStage>('idle');
  const [toast, setToast] = useState<string | null>(null);

  const tierRef = useRef<ExpandedState | null>(null);
  const activeCitationRef = useRef<ActiveCitationState | null>(null);
  const apiKeyModalOpenRef = useRef<boolean>(false);
  const savedToolsModalOpenRef = useRef<boolean>(false);
  const savedToolsRef = useRef<SavedToolsStore>(savedTools);
  const synthAbortRef = useRef<AbortController | null>(null);
  const telemetryRef = useRef<TelemetryStore>(loadTelemetry());
  tierRef.current = expanded;
  activeCitationRef.current = activeCitation;
  apiKeyModalOpenRef.current = apiKeyModalOpen;
  savedToolsModalOpenRef.current = savedToolsModalOpen;
  savedToolsRef.current = savedTools;

  useEffect(() => {
    saveSavedTools(savedTools);
  }, [savedTools]);
  const [windowDragOver, setWindowDragOver] = useState(false);

  const commandInputRef = useRef<HTMLInputElement>(null);
  const measuredHeightsRef = useRef<Record<string, number>>({});
  const measuredWidthsRef = useRef<Record<string, number>>({});
  const panDragRef = useRef<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const triggerPulse = useCallback((nodeId: string) => {
    setPulsingNodeId(nodeId);
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => setPulsingNodeId(null), 980);
  }, []);

  // Apply theme attribute to document root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Persist versioned workspace state (schemaVersion: 1; API key excluded)
  useEffect(() => {
    saveWorkspace({
      schemaVersion: 1,
      updatedAt: Date.now(),
      theme,
      nodes,
      dissolvedNodes,
      activeNodeId,
      camera,
    });
  }, [theme, nodes, dissolvedNodes, activeNodeId, camera]);

  const openBranchKeys = useMemo(() => new Set(nodes.map((n) => n.branchKey)), [nodes]);

  const syncDomMeasurements = useCallback((targetNodes: CanvasNode[]) => {
    if (typeof document === 'undefined') return;
    for (const n of targetNodes) {
      const el = document.querySelector<HTMLElement>(`[data-node-id="${n.id}"]`);
      if (el && el.dataset.tier === 'canvas') {
        const w = Math.ceil(el.offsetWidth);
        const h = Math.ceil(el.offsetHeight);
        if (w > 120) measuredWidthsRef.current[n.id] = w;
        if (h > 120) measuredHeightsRef.current[n.id] = h;
      }
    }
  }, []);

  const fitNodes = useCallback((targetNodes: CanvasNode[]) => {
    if (targetNodes.length === 0) {
      setCamera({ panX: 0, panY: 0, zoom: 1 });
      return;
    }
    syncDomMeasurements(targetNodes);
    const cam = computeFitCamera(
      targetNodes,
      window.innerWidth,
      window.innerHeight,
      measuredHeightsRef.current,
      measuredWidthsRef.current
    );
    setCamera(cam);
  }, [syncDomMeasurements]);

  // Re-fit on initial load when restoring saved nodes
  useEffect(() => {
    if (!isMobile && initialRef.current && initialRef.current.nodes.length > 0) {
      fitNodes(initialRef.current.nodes);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const focusAndDeduplicate = useCallback(
    (existing: CanvasNode, message?: string) => {
      setActiveNodeId(existing.id);
      if (!isMobile) {
        setCamera((prev) =>
          computeFocusCamera(
            existing,
            prev,
            window.innerWidth,
            window.innerHeight,
            measuredHeightsRef.current
          )
        );
      } else {
        const el = document.querySelector(`[data-node-id="${existing.id}"]`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      triggerPulse(existing.id);
      if (message) showToast(message);
    },
    [isMobile, showToast, triggerPulse]
  );

  const commitNewNode = useCallback(
    (node: CanvasNode, shouldFit = true, initialTier?: SurfaceTier) => {
      const combined = [...nodes, node];
      const { nodes: capped, dissolved, pruned } = enforceUnpinnedCap(combined, dissolvedNodes);
      // Automatically switch to clean 3-column bento grid at 5+ active nodes so none clip off-screen
      const resolved = isMobile
        ? capped
        : capped.length >= 5
        ? tidyLayout(capped, measuredHeightsRef.current)
        : resolveOverlaps(capped, measuredHeightsRef.current);

      telemetryRef.current = recordLaunch(telemetryRef.current, node.subAppId);
      saveTelemetry(telemetryRef.current);

      setNodes(resolved);
      setDissolvedNodes(dissolved);
      setActiveNodeId(node.id);
      if (initialTier && initialTier !== 'canvas') {
        const nextExp: ExpandedState = { nodeId: node.id, tier: initialTier };
        tierRef.current = nextExp;
        setExpanded(nextExp);
      }
      if (pruned.length > 0) {
        showToast(`Moved "${pruned[0].title.slice(0, 34)}…" to Recent / Dissolved`);
      }
      if (shouldFit && !isMobile) {
        window.requestAnimationFrame(() => {
          fitNodes(resolved);
        });
      }
    },
    [dissolvedNodes, fitNodes, isMobile, nodes, showToast]
  );

  const handleLaunchStarter = useCallback(
    (kind: NodeKind, opts?: { initialTier?: SurfaceTier; csvText?: string; csvName?: string }) => {
      const branchKey =
        kind === 'comparator-matrix'
          ? 'core-comparator-matrix'
          : kind === 'sensitivity-sim'
          ? 'core-sensitivity-sim'
          : `starter-${kind}`;
      const existing = nodes.find((n) => n.branchKey === branchKey);
      if (existing && !opts?.csvText) {
        focusAndDeduplicate(existing, 'Already open — focused existing card');
        if (opts?.initialTier && opts.initialTier !== 'canvas') {
          const nextExp: ExpandedState = { nodeId: existing.id, tier: opts.initialTier };
          tierRef.current = nextExp;
          setExpanded(nextExp);
        }
        return;
      }
      const parent = nodes.find((n) => n.id === activeNodeId);
      const slot = findOpenSlot(
        nodes,
        DEFAULT_CARD_WIDTH,
        640,
        measuredHeightsRef.current,
        parent
      );
      const newNode = createStarterNode(kind, slot.x, slot.y);
      if (opts?.csvText) {
        newNode.branchKey = slugifyBranchKey(`csv-${opts.csvName || Date.now()}`);
        newNode.payload = {
          ...(newNode.payload || { subtitle: '', summaryBullets: [] }),
          initialCsvText: opts.csvText,
          initialCsvName: opts.csvName,
        };
      }
      commitNewNode(newNode, true, opts?.initialTier);
    },
    [activeNodeId, commitNewNode, focusAndDeduplicate, nodes]
  );

  const handleLaunchSavedTool = useCallback(
    (entry: SavedToolEntry, extraRankCit?: Citation) => {
      const branchKey = `saved-${entry.manifest.id}`;
      // Match by branchKey OR subAppId so pinned/already-open cards (even graduated in-place) focus instead of duplicating
      const existing = nodes.find(
        (n) => n.branchKey === branchKey || n.subAppId === entry.manifest.id
      );
      if (existing) {
        focusAndDeduplicate(existing, `Already open — jumped to ${entry.manifest.name}`);
        return;
      }
      const parent = nodes.find((n) => n.id === activeNodeId);
      const slot = findOpenSlot(
        nodes,
        DEFAULT_CARD_WIDTH,
        entry.tierKind === 'sandboxed' ? 460 : 580,
        measuredHeightsRef.current,
        parent
      );
      const now = Date.now();
      const baseCitations = entry.parametricSpec?.provenance || [];
      const newNode: CanvasNode = {
        id: nextNodeId(entry.tierKind === 'sandboxed' ? 'sbx' : 'prm'),
        branchKey,
        kind: entry.tierKind === 'sandboxed' ? 'sandboxed-tool' : 'parametric-tool',
        subAppId: entry.manifest.id,
        origin: 'saved_generated',
        title: entry.manifest.name,
        eyebrow:
          entry.tierKind === 'sandboxed'
            ? 'Saved Micro-App · Tier B Sandbox'
            : 'Saved Micro-App · Tier A Parametric',
        x: slot.x,
        y: slot.y,
        width: DEFAULT_CARD_WIDTH,
        pinned: false,
        createdAt: now,
        openedAt: now,
        citations: extraRankCit ? [...baseCitations, extraRankCit] : baseCitations,
        branches: [],
        payload: {
          subtitle: entry.manifest.description || '',
          summaryBullets: [],
          parametricSpec: entry.parametricSpec,
          sandboxSpec: entry.sandboxSpec,
        },
      };
      commitNewNode(newNode, true, entry.manifest.defaultTier);
    },
    [activeNodeId, commitNewNode, focusAndDeduplicate, nodes]
  );

  const handleLaunchSubAppById = useCallback(
    (subAppId: string, opts?: { initialTier?: SurfaceTier }, extraRankCit?: Citation) => {
      const savedEntry = savedToolsRef.current.tools.find((t) => t.manifest.id === subAppId);
      if (savedEntry) {
        handleLaunchSavedTool(savedEntry, extraRankCit);
        return;
      }
      switch (subAppId) {
        case 'core.comparator':
          handleLaunchStarter('comparator-matrix', opts);
          break;
        case 'core.sensitivity':
          handleLaunchStarter('sensitivity-sim', opts);
          break;
        case 'core.csv_grid':
          handleLaunchStarter('csv-simulator', opts);
          break;
        case 'core.fog_clear':
          handleLaunchStarter('fog-clear-demo', { initialTier: opts?.initialTier ?? 'fullbleed' });
          break;
        default:
          handleLaunchStarter('gpu-compare', opts);
          break;
      }
    },
    [handleLaunchSavedTool, handleLaunchStarter]
  );

  const handleCancelSynthesis = useCallback(() => {
    synthAbortRef.current?.abort();
    synthAbortRef.current = null;
    setFetchStage('idle');
    showToast('Synthesis canceled');
  }, [showToast]);

  const handleNodeInteract = useCallback((nodeId: string) => {
    setNodes((prev) =>
      prev.map((n) =>
        n.id === nodeId && n.origin === 'ephemeral_generated'
          ? { ...n, ephemeralInteractions: (n.ephemeralInteractions ?? 0) + 1 }
          : n
      )
    );
  }, []);

  const handleSaveToolLocally = useCallback(
    (nodeId: string) => {
      const target = nodes.find((n) => n.id === nodeId);
      if (!target) return;
      const tierKind = target.kind === 'sandboxed-tool' ? 'sandboxed' : 'parametric';
      const nextStore = upsertSavedTool(savedToolsRef.current, {
        tierKind,
        parametricSpec: target.payload?.parametricSpec,
        sandboxSpec: target.payload?.sandboxSpec,
        interactionCount: target.ephemeralInteractions ?? 1,
      });
      savedToolsRef.current = nextStore;
      setSavedTools(nextStore);
      const canonicalId =
        (tierKind === 'sandboxed'
          ? target.payload?.sandboxSpec?.id
          : target.payload?.parametricSpec?.id) || target.subAppId;
      setNodes((prev) =>
        prev.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                branchKey: `saved-${canonicalId}`,
                subAppId: canonicalId,
                origin: 'saved_generated',
                eyebrow:
                  tierKind === 'sandboxed'
                    ? 'Saved Micro-App · Tier B Sandbox'
                    : 'Saved Micro-App · Tier A Parametric',
                graduationDismissed: true,
              }
            : n
        )
      );
      showToast(`Saved "${target.title}" to local Sub-Apps`);
    },
    [nodes, showToast]
  );

  const handleKeepEphemeral = useCallback((nodeId: string) => {
    setNodes((prev) =>
      prev.map((n) => (n.id === nodeId ? { ...n, graduationDismissed: true } : n))
    );
  }, []);

  const handleOpenBranch = useCallback(
    (parent: CanvasNode, branch: EdgeBranch) => {
      const existing = nodes.find((n) => n.branchKey === branch.branchKey && n.id !== parent.id);
      if (existing) {
        focusAndDeduplicate(existing, 'Already open — jumped to card');
        return;
      }
      // If branch is sitting in dissolved, notify or spawn fresh cleanly
      const estH = 480;
      const slot = findOpenSlot(
        nodes,
        DEFAULT_CARD_WIDTH,
        estH,
        measuredHeightsRef.current,
        parent
      );
      const newNode = createBranchNode({
        parent,
        label: branch.label,
        branchKey: branch.branchKey,
        kind: branch.kind,
        x: slot.x,
        y: slot.y,
      });
      commitNewNode(newNode, true);
    },
    [commitNewNode, focusAndDeduplicate, nodes]
  );

  const handleSteer = useCallback(
    (kind: 'go-deeper' | 'counterpoints' | 'steps', label: string) => {
      const parent = nodes.find((n) => n.id === activeNodeId) || nodes[nodes.length - 1];
      if (!parent) {
        // Zero-friction: steering from empty welcome launches GPU starter first or creates brief
        handleLaunchStarter('gpu-compare');
        return;
      }
      // Scope deduplication strictly to (sourceNodeId, branchType) so long branchKeys never truncate & collide
      const key = buildScopedBranchKey(parent.id, kind);
      const existing = nodes.find((n) => n.branchKey === key && n.id !== parent.id);
      if (existing) {
        focusAndDeduplicate(existing, `Already open — jumped to ${label}`);
        return;
      }
      handleOpenBranch(parent, {
        branchKey: key,
        label: `${label}: ${parent.eyebrow.split('·')[0].trim()}`,
        kind,
      });
    },
    [activeNodeId, focusAndDeduplicate, handleLaunchStarter, handleOpenBranch, nodes]
  );

  const handleManualTextSynthesis = useCallback(
    async (nodeId: string, text: string, sourceLabel = 'Pasted text') => {
      const target = nodes.find((n) => n.id === nodeId);
      if (!target) return;

      if (!apiKey) {
        const words = text.trim().split(/\s+/).length;
        const snippet = text.trim().slice(0, 240);
        const citId = `manual-${Date.now()}`;
        setNodes((prev) =>
          prev.map((n) =>
            n.id === nodeId
              ? {
                  ...n,
                  eyebrow: `Local Excerpt · ${sourceLabel}`,
                  citations: [
                    {
                      id: citId,
                      label: sourceLabel,
                      sourceTitle: sourceLabel,
                      url: 'local://pasted-input',
                      quote: snippet + (text.length > 240 ? '…' : ''),
                      isLocalReference: true,
                    },
                  ],
                  payload: {
                    subtitle: `Grounded ${words} words locally with zero external calls. Add a DeepSeek API key anytime for structured extraction.`,
                    originNote: 'Local fallback synthesis — 100% private.',
                    summaryBullets: [
                      { text: snippet + (text.length > 240 ? '…' : ''), citationId: citId },
                      { text: 'Use Go Deeper, Counterpoints, or Just the Steps below to explore angles around this text.' },
                    ],
                    needsManualInput: false,
                  },
                }
              : n
          )
        );
        showToast(`Loaded ${words} words locally`);
        return;
      }

      try {
        setFetchStage('extracting');
        const result = await synthesizeWithDeepSeek({
          apiKey,
          query: target.title,
          sourceUrl: target.payload?.blockedUrl,
          sourceText: text,
          onStage: setFetchStage,
        });
        setNodes((prev) =>
          prev.map((n) =>
            n.id === nodeId
              ? {
                  ...n,
                  title: result.title,
                  eyebrow: result.eyebrow,
                  citations: result.citations,
                  contradiction: result.payload.contradiction,
                  branches: result.branches,
                  payload: result.payload,
                }
              : n
          )
        );
        if (result.usedRepairRetry) {
          showToast('Recovered cleanly via silent JSON repair');
        }
        window.setTimeout(() => setFetchStage('idle'), 900);
      } catch (err) {
        setFetchStage('error');
        const message = err instanceof Error ? err.message : 'Synthesis failed';
        setNodes((prev) =>
          prev.map((n) =>
            n.id === nodeId && n.payload
              ? { ...n, payload: { ...n.payload, errorMessage: message, needsManualInput: true } }
              : n
          )
        );
      }
    },
    [apiKey, nodes, showToast]
  );

  const handleSubmitPrompt = useCallback(
    async (raw: string) => {
      const trimmed = raw.trim();
      if (!trimmed) return;

      // URL workflow with staged progress & resilient fallback
      if (isLikelyUrl(trimmed)) {
        const key = slugifyBranchKey(`url-${trimmed}`);
        const existing = nodes.find((n) => n.branchKey === key);
        if (existing) {
          focusAndDeduplicate(existing, 'URL card already open');
          return;
        }
        const slot = findOpenSlot(nodes, DEFAULT_CARD_WIDTH, 480, measuredHeightsRef.current);

        if (!apiKey) {
          const fallbackNode: CanvasNode = {
            id: nextNodeId('url'),
            branchKey: key,
            kind: 'url-synthesis',
            subAppId: 'url-synthesis',
            title: `Source queued: ${trimmed.replace(/^https?:\/\//i, '').slice(0, 48)}`,
            eyebrow: 'URL Fallback · No API Key',
            x: slot.x,
            y: slot.y,
            width: DEFAULT_CARD_WIDTH,
            pinned: false,
            createdAt: Date.now(),
            citations: [],
            branches: [
              { branchKey: slugifyBranchKey(`${key}-steps`), label: 'Just the Steps', kind: 'steps' },
            ],
            payload: {
              subtitle: 'Paste the article text or drop a local .csv / .md / .txt file below—or add a DeepSeek key to extract automatically.',
              summaryBullets: [],
              blockedUrl: trimmed,
              needsManualInput: true,
            },
          };
          commitNewNode(fallbackNode, true);
          return;
        }

        // Key is set — run staged URL fetch + DeepSeek synthesis
        setFetchStage('reading');
        let readableText: string | null = null;
        try {
          readableText = await tryFetchReadableUrl(trimmed);
        } catch {
          readableText = null;
        }

        if (!readableText) {
          setFetchStage('error');
          const fallbackNode: CanvasNode = {
            id: nextNodeId('url'),
            branchKey: key,
            kind: 'url-synthesis',
            subAppId: 'url-synthesis',
            title: `Blocked or paywalled: ${trimmed.replace(/^https?:\/\//i, '').slice(0, 44)}`,
            eyebrow: 'URL Fallback · Paste or Drop',
            x: slot.x,
            y: slot.y,
            width: DEFAULT_CARD_WIDTH,
            pinned: false,
            createdAt: Date.now(),
            citations: [],
            branches: [],
            payload: {
              subtitle: 'The browser could not fetch that origin directly (CORS / paywall). Paste its text or drop a file right here to continue.',
              summaryBullets: [],
              blockedUrl: trimmed,
              needsManualInput: true,
            },
          };
          commitNewNode(fallbackNode, true);
          window.setTimeout(() => setFetchStage('idle'), 1200);
          return;
        }

        try {
          const result = await synthesizeWithDeepSeek({
            apiKey,
            query: trimmed,
            sourceUrl: trimmed,
            sourceText: readableText,
            onStage: setFetchStage,
          });
          const synthNode: CanvasNode = {
            id: nextNodeId('url'),
            branchKey: key,
            kind: 'url-synthesis',
            subAppId: 'url-synthesis',
            title: result.title,
            eyebrow: result.eyebrow,
            x: slot.x,
            y: slot.y,
            width: DEFAULT_CARD_WIDTH,
            pinned: false,
            createdAt: Date.now(),
            citations: result.citations,
            contradiction: result.payload.contradiction,
            branches: result.branches,
            payload: result.payload,
          };
          commitNewNode(synthNode, true);
          window.setTimeout(() => setFetchStage('idle'), 900);
        } catch (err) {
          setFetchStage('error');
          showToast(err instanceof Error ? err.message : 'DeepSeek synthesis failed');
          window.setTimeout(() => setFetchStage('idle'), 1600);
        }
        return;
      }

      // Run deterministic 2-stage local Sub-App Ranker (<15ms, zero LLM calls) over native + graduated tools
      const allManifests = [
        ...SUB_APP_REGISTRY,
        ...savedToolsRef.current.tools.map((t) => t.manifest),
      ];
      const rankResult = rankSubApps(trimmed, {
        manifests: allManifests,
        telemetry: telemetryRef.current,
      });
      telemetryRef.current = recordRankEvent(telemetryRef.current, {
        subAppId: rankResult.top?.manifest.id ?? null,
        score: rankResult.top?.score ?? 0,
        route: rankResult.route,
        durationMs: rankResult.durationMs,
        noMatch: rankResult.noMatch,
      });
      saveTelemetry(telemetryRef.current);

      // Build Glass-Box ranking breakdown citation (with origin) for inline Why? popover
      const rankCitations: RankScoreCitation[] = rankResult.ranked.map((r) => ({
        subAppId: r.manifest.id,
        subAppName: r.manifest.name,
        origin: r.manifest.origin,
        score: r.score,
        route: r.route,
        semanticIntent: r.breakdown.semanticIntent,
        inputDataFit: r.breakdown.inputDataFit,
        personalUsage: r.breakdown.personalUsage,
        localSpeedBonus: r.breakdown.localSpeedBonus,
        trustProvenance: r.breakdown.trustProvenance,
        matchedTriggers: r.breakdown.matchedTriggers,
        disqualified: rankResult.disqualified.map((d) => ({
          id: d.manifest.id,
          reason: d.disqualifiedReason || 'Disqualified',
        })),
      }));

      const rankCitation: Citation = {
        id: `rank-${Date.now()}`,
        label: 'Local Ranker',
        sourceTitle: `Deterministic 2-Stage Ranker (${rankResult.durationMs.toFixed(2)}ms)`,
        url: 'local://core/ranker',
        quote: rankResult.noMatch
          ? `Top score ${rankResult.top?.score.toFixed(1) ?? '0'} fell below threshold 50 → Auto-Tool Synthesizer.`
          : `Top match "${rankResult.top?.manifest.name}" (${rankResult.top?.manifest.origin}) scored ${rankResult.top?.score.toFixed(1)}/100 → ${rankResult.route}.`,
        isLocalReference: true,
        rankBreakdown: rankCitations,
      };

      // Stage C Direct Launch for high-confidence native or saved_generated tools
      if (rankResult.route === 'direct_launch' && rankResult.top) {
        const topId = rankResult.top.manifest.id;
        showToast(
          `Launched ${rankResult.top.manifest.name} (${rankResult.top.manifest.origin} · score ${rankResult.top.score.toFixed(0)} · ${rankResult.durationMs.toFixed(2)}ms)`
        );
        handleLaunchSubAppById(
          topId,
          { initialTier: rankResult.top.manifest.defaultTier },
          rankCitation
        );
        return;
      }

      // Phase 3: Auto-Tool Synthesizer (2-Tier Safety Ladder) when score < 50
      if (rankResult.noMatch) {
        const controller = new AbortController();
        synthAbortRef.current?.abort();
        synthAbortRef.current = controller;

        const waitStep = (ms: number) =>
          new Promise<void>((resolve, reject) => {
            const t = window.setTimeout(resolve, ms);
            controller.signal.addEventListener(
              'abort',
              () => {
                window.clearTimeout(t);
                reject(new DOMException('Canceled', 'AbortError'));
              },
              { once: true }
            );
          });

        try {
          setFetchStage('synth_nomatch');
          await waitStep(180);
          setFetchStage('synth_composing');

          const useTierB = isVisualWidgetIntent(trimmed);
          const parent = nodes.find((n) => n.id === activeNodeId);
          const now = Date.now();

          if (useTierB) {
            const sandboxSpec = composeLocalSandboxedSpec(trimmed);
            await waitStep(200);
            setFetchStage('synth_verifying');
            await waitStep(160);
            if (controller.signal.aborted) return;

            const manifest = buildSavedToolManifest({
              tierKind: 'sandboxed',
              sandboxSpec,
              origin: 'ephemeral_generated',
            });
            const ephKey = slugifyBranchKey(`eph-${sandboxSpec.id}`);
            const existingSbx = nodes.find(
              (n) => n.subAppId === manifest.id || n.branchKey === ephKey || n.branchKey === `saved-${manifest.id}`
            );
            if (existingSbx) {
              setFetchStage('idle');
              focusAndDeduplicate(existingSbx, `Already open — jumped to ${existingSbx.title}`);
              return;
            }
            const slot = findOpenSlot(nodes, DEFAULT_CARD_WIDTH, 470, measuredHeightsRef.current, parent);
            const sbxNode: CanvasNode = {
              id: nextNodeId('sbx'),
              branchKey: ephKey,
              kind: 'sandboxed-tool',
              subAppId: manifest.id,
              origin: 'ephemeral_generated',
              title: sandboxSpec.name,
              eyebrow: 'Ephemeral Micro-App · Tier B Sandbox',
              x: slot.x,
              y: slot.y,
              width: DEFAULT_CARD_WIDTH,
              pinned: false,
              createdAt: now,
              openedAt: now,
              parentId: parent?.id,
              ephemeralInteractions: 0,
              citations: [...sandboxSpec.fallbackBrief.provenance, rankCitation],
              branches: [],
              payload: {
                subtitle: sandboxSpec.subtitle,
                summaryBullets: [],
                sandboxSpec,
                parametricSpec: sandboxSpec.fallbackBrief,
                rankDurationMs: rankResult.durationMs,
              },
            };
            commitNewNode(sbxNode, true);
            showToast(`Composed "${sandboxSpec.name}" in strict CSP sandbox`);
          } else {
            let parametricSpec;
            let originNote = 'Composed locally (Tier A parametric JSON, zero API calls)';
            if (apiKey) {
              const deepRes = await generateParametricSpecWithDeepSeek({
                query: trimmed,
                apiKey,
                signal: controller.signal,
              });
              parametricSpec = deepRes.spec;
              originNote = deepRes.usedFallback
                ? 'DeepSeek schema fell back cleanly to local Tier A composer'
                : deepRes.usedRepairRetry
                ? 'Composed via DeepSeek (1 silent schema repair retry)'
                : 'Composed via DeepSeek strict JSON schema';
            } else {
              await waitStep(220);
              parametricSpec = composeLocalParametricSpec(trimmed);
            }

            setFetchStage('synth_verifying');
            await waitStep(150);
            if (controller.signal.aborted) return;

            const manifest = buildSavedToolManifest({
              tierKind: 'parametric',
              parametricSpec,
              origin: 'ephemeral_generated',
            });
            const ephKey = slugifyBranchKey(`eph-${parametricSpec.id}`);
            const existingPrm = nodes.find(
              (n) => n.subAppId === manifest.id || n.branchKey === ephKey || n.branchKey === `saved-${manifest.id}`
            );
            if (existingPrm) {
              setFetchStage('idle');
              focusAndDeduplicate(existingPrm, `Already open — jumped to ${existingPrm.title}`);
              return;
            }
            const slot = findOpenSlot(nodes, DEFAULT_CARD_WIDTH, 580, measuredHeightsRef.current, parent);
            const paramNode: CanvasNode = {
              id: nextNodeId('prm'),
              branchKey: ephKey,
              kind: 'parametric-tool',
              subAppId: manifest.id,
              origin: 'ephemeral_generated',
              title: parametricSpec.name,
              eyebrow: 'Ephemeral Micro-App · Tier A Parametric',
              x: slot.x,
              y: slot.y,
              width: DEFAULT_CARD_WIDTH,
              pinned: false,
              createdAt: now,
              openedAt: now,
              parentId: parent?.id,
              ephemeralInteractions: 0,
              citations: [...parametricSpec.provenance, rankCitation],
              contradiction: parametricSpec.tradeOffDiff,
              branches: [],
              payload: {
                subtitle: parametricSpec.subtitle,
                originNote,
                summaryBullets: [],
                parametricSpec,
                rankDurationMs: rankResult.durationMs,
              },
            };
            commitNewNode(paramNode, true);
            showToast(`Composed "${parametricSpec.name}" · pin to save locally`);
          }
          setFetchStage('idle');
        } catch (err) {
          if ((err as Error)?.name === 'AbortError') return;
          setFetchStage('error');
          showToast('Synthesis interrupted — try again');
          window.setTimeout(() => setFetchStage('idle'), 900);
        } finally {
          if (synthAbortRef.current === controller) {
            synthAbortRef.current = null;
          }
        }
        return;
      }

      // Open-ended query with matched native/secondary tool
      const key = slugifyBranchKey(trimmed);
      const existing = nodes.find((n) => n.branchKey === key);
      if (existing) {
        focusAndDeduplicate(existing, 'Already open — focused card');
        return;
      }

      const parent = nodes.find((n) => n.id === activeNodeId);
      const slot = findOpenSlot(nodes, DEFAULT_CARD_WIDTH, 480, measuredHeightsRef.current, parent);

      const primaryLauncher =
        rankResult.route === 'primary_cta' && rankResult.top
          ? {
              subAppId: rankResult.top.manifest.id,
              label: rankResult.top.manifest.name,
              score: rankResult.top.score,
            }
          : undefined;

      const secondaryLauncher =
        rankResult.route === 'secondary_pill' && rankResult.top
          ? {
              subAppId: rankResult.top.manifest.id,
              label: rankResult.top.manifest.name,
              score: rankResult.top.score,
            }
          : undefined;

      if (apiKey) {
        try {
          setFetchStage('reading');
          const result = await synthesizeWithDeepSeek({
            apiKey,
            query: trimmed,
            onStage: setFetchStage,
          });
          const node: CanvasNode = {
            id: nextNodeId('ds'),
            branchKey: key,
            kind: 'synthesis-branch',
            subAppId: rankResult.top?.manifest.id || 'branch-synthesis',
            title: result.title,
            eyebrow: result.eyebrow,
            x: slot.x,
            y: slot.y,
            width: DEFAULT_CARD_WIDTH,
            pinned: false,
            createdAt: Date.now(),
            openedAt: Date.now(),
            parentId: parent?.id,
            citations: [...result.citations, rankCitation],
            contradiction: result.payload.contradiction,
            branches: result.branches,
            payload: {
              ...result.payload,
              primaryLauncher,
              secondaryLauncher,
              rankDurationMs: rankResult.durationMs,
            },
          };
          commitNewNode(node, true);
          window.setTimeout(() => setFetchStage('idle'), 900);
          return;
        } catch (err) {
          setFetchStage('error');
          showToast(err instanceof Error ? err.message : 'DeepSeek call failed — opened local note');
          window.setTimeout(() => setFetchStage('idle'), 1400);
        }
      }

      const localNode = createBranchNode({
        parent,
        label: trimmed,
        branchKey: key,
        kind: 'go-deeper',
        x: slot.x,
        y: slot.y,
      });
      localNode.openedAt = Date.now();
      localNode.citations = [...localNode.citations, rankCitation];
      localNode.payload = {
        ...(localNode.payload || { subtitle: '', summaryBullets: [] }),
        primaryLauncher,
        secondaryLauncher,
        rankDurationMs: rankResult.durationMs,
      };
      commitNewNode(localNode, true);
    },
    [
      activeNodeId,
      apiKey,
      commitNewNode,
      focusAndDeduplicate,
      handleLaunchSubAppById,
      nodes,
      showToast,
    ]
  );

  const handleAttachFile = useCallback(
    async (file: File) => {
      const ext = file.name.split('.').pop()?.toLowerCase();
      const text = await file.text().catch(() => '');
      if (ext === 'csv') {
        handleLaunchStarter('csv-simulator', {
          csvText: text,
          csvName: file.name,
        });
        showToast(`Parsed "${file.name}" client-side in Local CSV Grid`);
        return;
      }
      if (!text.trim()) {
        showToast('Could not read file text');
        return;
      }
      const slot = findOpenSlot(nodes, DEFAULT_CARD_WIDTH, 480, measuredHeightsRef.current);
      const citId = `file-${Date.now()}`;
      const newNode: CanvasNode = {
        id: nextNodeId('file'),
        branchKey: slugifyBranchKey(`file-${file.name}`),
        kind: 'url-synthesis',
        subAppId: 'url-synthesis',
        title: file.name,
        eyebrow: `Local File · ${ext?.toUpperCase() || 'TEXT'}`,
        x: slot.x,
        y: slot.y,
        width: DEFAULT_CARD_WIDTH,
        pinned: false,
        createdAt: Date.now(),
        openedAt: Date.now(),
        citations: [
          {
            id: citId,
            label: file.name,
            sourceTitle: file.name,
            url: `local://file/${file.name}`,
            quote: text.trim().slice(0, 260) + (text.length > 260 ? '…' : ''),
            isLocalReference: true,
          },
        ],
        branches: [
          { branchKey: slugifyBranchKey(`${file.name}-counterpoints`), label: 'Counterpoints', kind: 'counterpoints' },
          { branchKey: slugifyBranchKey(`${file.name}-steps`), label: 'Just the Steps', kind: 'steps' },
        ],
        payload: {
          subtitle: `Read ${text.trim().split(/\s+/).length} words locally from ${file.name}.`,
          originNote: 'Zero upload — parsed directly in browser.',
          summaryBullets: [
            { text: text.trim().slice(0, 260) + (text.length > 260 ? '…' : ''), citationId: citId },
          ],
          rawSourceText: text,
        },
      };
      commitNewNode(newNode, true);
    },
    [commitNewNode, handleLaunchStarter, nodes, showToast]
  );

  const handleTogglePin = useCallback((nodeId: string) => {
    const target = nodes.find((n) => n.id === nodeId);
    if (target) {
      const nextPinned = !target.pinned;
      telemetryRef.current = recordPin(telemetryRef.current, target.subAppId, nextPinned);
      saveTelemetry(telemetryRef.current);
    }
    setNodes((prev) =>
      prev.map((n) => (n.id === nodeId ? { ...n, pinned: !n.pinned } : n))
    );
  }, [nodes]);

  const handleDissolveNode = useCallback(
    (nodeId: string) => {
      const target = nodes.find((n) => n.id === nodeId);
      if (!target) return;

      const { store: nextTel, wasQuickDissolve } = recordDissolve(
        telemetryRef.current,
        target.subAppId,
        target.openedAt ?? target.createdAt
      );
      telemetryRef.current = nextTel;
      saveTelemetry(nextTel);
      if (wasQuickDissolve) {
        showToast('Noted quick close — rank weight lowered locally');
      }

      const remaining = nodes.filter((n) => n.id !== nodeId);
      setNodes(remaining);
      setDissolvedNodes((d) => [target, ...d.filter((x) => x.id !== nodeId)].slice(0, 12));
      if (activeNodeId === nodeId) {
        setActiveNodeId(remaining[remaining.length - 1]?.id ?? null);
      }
      if (tierRef.current?.nodeId === nodeId) {
        tierRef.current = null;
        setExpanded(null);
      }
    },
    [activeNodeId, nodes, showToast]
  );

  const handleRestoreNode = useCallback(
    (nodeId: string) => {
      const target = dissolvedNodes.find((d) => d.id === nodeId);
      if (!target) return;

      const remainingDissolved = dissolvedNodes.filter((d) => d.id !== nodeId);
      const slot = findOpenSlot(
        nodes,
        target.width || DEFAULT_CARD_WIDTH,
        getNodeHeightEstimate(target, measuredHeightsRef.current),
        measuredHeightsRef.current
      );
      const restored: CanvasNode = { ...target, x: slot.x, y: slot.y, createdAt: Date.now() };
      const { nodes: capped, dissolved: updatedDissolved } = enforceUnpinnedCap(
        [...nodes, restored],
        remainingDissolved
      );
      const resolved = isMobile
        ? capped
        : capped.length >= 5
        ? tidyLayout(capped, measuredHeightsRef.current)
        : resolveOverlaps(capped, measuredHeightsRef.current);

      setNodes(resolved);
      setDissolvedNodes(updatedDissolved);
      setActiveNodeId(restored.id);
      triggerPulse(restored.id);
      if (!isMobile) {
        window.requestAnimationFrame(() => fitNodes(resolved));
      }
      showToast(`Restored "${restored.title.slice(0, 32)}…"`);
    },
    [dissolvedNodes, fitNodes, isMobile, nodes, showToast, triggerPulse]
  );

  const handleSetTier = useCallback((nodeId: string, tier: SurfaceTier, forceSync = false) => {
    const nextExpanded: ExpandedState | null = tier === 'canvas' ? null : { nodeId, tier };
    // Update ref synchronously BEFORE ViewTransition so rapid double-Esc always steps down cleanly
    tierRef.current = nextExpanded;
    activeCitationRef.current = null;

    runWithViewTransition(() => {
      setActiveCitation(null);
      if (!nextExpanded) {
        setExpanded(null);
      } else {
        setActiveNodeId(nodeId);
        setExpanded(nextExpanded);
      }
    }, forceSync);
  }, []);

  const handleOpenWhy = useCallback((nodeId: string, citation: Citation, anchor: HTMLElement) => {
    const r = anchor.getBoundingClientRect();
    setActiveCitation({
      citation,
      nodeId,
      anchorRect: {
        top: r.top,
        left: r.left,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      },
    });
  }, []);

  const handleMeasureHeight = useCallback(
    (nodeId: string, height: number) => {
      const prev = measuredHeightsRef.current[nodeId];
      measuredHeightsRef.current[nodeId] = height;
      if (isMobile) return;
      if (prev === undefined || Math.abs(prev - height) > 16) {
        setNodes((cur) => {
          if (cur.length === 1) {
            window.requestAnimationFrame(() => fitNodes(cur));
            return cur;
          }
          if (cur.length <= 1) return cur;
          const resolved = resolveOverlaps(cur, measuredHeightsRef.current);
          const changed = resolved.some(
            (n, idx) => n.x !== cur[idx].x || n.y !== cur[idx].y
          );
          if (changed || prev === undefined) {
            window.requestAnimationFrame(() => fitNodes(changed ? resolved : cur));
            return changed ? resolved : cur;
          }
          return cur;
        });
      }
    },
    [fitNodes, isMobile]
  );

  const handleTidy = useCallback(() => {
    setNodes((prev) => {
      const arranged = tidyLayout(prev, measuredHeightsRef.current);
      if (!isMobile) {
        window.requestAnimationFrame(() => fitNodes(arranged));
      }
      return arranged;
    });
  }, [fitNodes, isMobile]);

  const handleResetWorkspace = useCallback(() => {
    clearWorkspace();
    stateBus.reset();
    const fresh = createDefaultWorkspace(theme);
    measuredHeightsRef.current = {};
    measuredWidthsRef.current = {};
    tierRef.current = null;
    activeCitationRef.current = null;
    setNodes(fresh.nodes);
    setDissolvedNodes(fresh.dissolvedNodes);
    setActiveNodeId(null);
    setCamera(fresh.camera);
    setExpanded(null);
    setActiveCitation(null);
    showToast('Workspace reset');
  }, [showToast, theme]);

  const handleExportJson = useCallback(() => {
    exportWorkspaceJson({
      schemaVersion: 1,
      updatedAt: Date.now(),
      theme,
      nodes,
      dissolvedNodes,
      activeNodeId,
      camera,
    });
    showToast('Exported intentos-workspace-v1.json');
  }, [activeNodeId, camera, dissolvedNodes, nodes, showToast, theme]);

  const handleExportAlphaSummary = useCallback(() => {
    const summary = buildAlphaSessionSummary({
      store: telemetryRef.current,
      theme,
      viewportBucket: isMobile ? 'mobile' : 'desktop',
      openNodeCount: nodes.length,
      pinnedNodeCount: nodes.filter((n) => n.pinned).length,
      dissolvedNodeCount: dissolvedNodes.length,
    });
    void exportAlphaSessionSummary(summary).then(({ copiedToClipboard }) => {
      showToast(
        copiedToClipboard
          ? 'Alpha summary copied & downloaded (anonymized)'
          : 'Downloaded intentos-alpha-summary-v1.json (anonymized)'
      );
    });
  }, [dissolvedNodes.length, isMobile, nodes, showToast, theme]);

  // Global keyboard navigation: Cmd/Ctrl+K, F, Esc step-down (sync tierRef eliminates rapid double-Esc race)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        commandInputRef.current?.focus();
        commandInputRef.current?.select();
        return;
      }

      if (e.key === 'Escape') {
        if (savedToolsModalOpenRef.current) {
          e.preventDefault();
          savedToolsModalOpenRef.current = false;
          setSavedToolsModalOpen(false);
          return;
        }
        if (apiKeyModalOpenRef.current) {
          e.preventDefault();
          apiKeyModalOpenRef.current = false;
          setApiKeyModalOpen(false);
          return;
        }
        if (activeCitationRef.current) {
          e.preventDefault();
          activeCitationRef.current = null;
          setActiveCitation(null);
          return;
        }
        const currentExpanded = tierRef.current;
        if (currentExpanded) {
          e.preventDefault();
          activeViewTransition?.skipTransition?.();
          if (currentExpanded.tier === 'fullbleed') {
            handleSetTier(currentExpanded.nodeId, 'sheet', true);
          } else {
            handleSetTier(currentExpanded.nodeId, 'canvas', true);
          }
          return;
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'f') {
        if (nodes.length > 0 && !isMobile) {
          e.preventDefault();
          fitNodes(nodes);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fitNodes, handleSetTier, isMobile, nodes]);

  // Window-level file drop resilience
  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        setWindowDragOver(true);
      }
    };
    const onDragLeave = (e: DragEvent) => {
      if (!e.relatedTarget) setWindowDragOver(false);
    };
    const onDrop = (e: DragEvent) => {
      if (e.dataTransfer?.files?.length) {
        e.preventDefault();
        setWindowDragOver(false);
        void handleAttachFile(e.dataTransfer.files[0]);
      }
    };
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleAttachFile]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isMobile || expanded || e.button !== 0) return;
    panDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origPanX: camera.panX,
      origPanY: camera.panY,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = panDragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    setCamera((prev) => ({
      ...prev,
      panX: drag.origPanX + dx,
      panY: drag.origPanY + dy,
    }));
  };

  const handleCanvasPointerUp = () => {
    panDragRef.current = null;
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (isMobile || expanded || nodes.length === 0) return;
    // Zoom smoothly on wheel over empty background OR ctrl/meta+wheel
    const onBackground = (e.target as HTMLElement).dataset?.canvasBg === 'true';
    if (!onBackground && !e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.07 : 0.93;
    setCamera((prev) => {
      const nextZoom = Number(Math.max(0.15, Math.min(1.25, prev.zoom * factor)).toFixed(3));
      const worldX = (e.clientX - prev.panX) / prev.zoom;
      const worldY = (e.clientY - prev.panY) / prev.zoom;
      return {
        zoom: nextZoom,
        panX: Math.round(e.clientX - worldX * nextZoom),
        panY: Math.round(e.clientY - worldY * nextZoom),
      };
    });
  };

  const renderSubApp = (node: CanvasNode, tier: SurfaceTier) => {
    const openWhy = (cit: Citation, el: HTMLElement) => handleOpenWhy(node.id, cit, el);
    switch (node.kind) {
      case 'gpu-compare':
        return <GpuCompareApp node={node} tier={tier} onOpenWhy={openWhy} />;
      case 'battery-compare':
        return <BatteryCompareApp node={node} tier={tier} onOpenWhy={openWhy} />;
      case 'csv-simulator':
        return <CsvSimulatorApp node={node} tier={tier} onOpenWhy={openWhy} />;
      case 'comparator-matrix':
        return (
          <ComparatorMatrixApp
            node={node}
            tier={tier}
            apiKey={apiKey}
            onOpenWhy={openWhy}
          />
        );
      case 'sensitivity-sim':
        return <SensitivitySimulatorApp node={node} tier={tier} onOpenWhy={openWhy} />;
      case 'parametric-tool':
        return node.payload?.parametricSpec ? (
          <ParametricToolApp
            node={node}
            spec={node.payload.parametricSpec}
            tier={tier}
            fallbackReason={node.payload.fallbackReason}
            onOpenWhy={openWhy}
            onInteract={() => handleNodeInteract(node.id)}
          />
        ) : null;
      case 'sandboxed-tool':
        return node.payload?.sandboxSpec ? (
          <SandboxedSubApp
            node={node}
            spec={node.payload.sandboxSpec}
            theme={theme}
            tier={tier}
            onOpenWhy={openWhy}
            onInteract={() => handleNodeInteract(node.id)}
          />
        ) : null;
      case 'fog-clear-demo':
        return <FogClearDemoApp node={node} tier={tier} />;
      default:
        return (
          <SynthesisBranchApp
            node={node}
            onOpenWhy={openWhy}
            onSubmitManualText={(id, text, lbl) => void handleManualTextSynthesis(id, text, lbl)}
            onLaunchSubApp={(subAppId) => handleLaunchSubAppById(subAppId)}
          />
        );
    }
  };

  return (
    <div
      className="relative min-h-full w-full overflow-x-hidden bg-[var(--bg-canvas)] text-[var(--text-ink)]"
      onWheel={handleCanvasWheel}
    >
      {/* Whisper-Quiet Header (hidden when a card is Full-Bleed) */}
      {expanded?.tier !== 'fullbleed' && (
        <Header
          theme={theme}
          hasNodes={nodes.length > 0}
          hasApiKey={Boolean(apiKey)}
          onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
          onTidy={handleTidy}
          onFit={() => fitNodes(nodes)}
          onExportJson={handleExportJson}
          onExportAlphaSummary={handleExportAlphaSummary}
          onOpenSavedTools={() => setSavedToolsModalOpen(true)}
          onResetWorkspace={handleResetWorkspace}
          onOpenApiKeyModal={() => setApiKeyModalOpen(true)}
          onGoHome={() => {
            setExpanded(null);
            setActiveCitation(null);
            if (nodes.length > 0 && !isMobile) fitNodes(nodes);
          }}
        />
      )}

      {/* Empty Welcome State vs. Spatial Canvas / Mobile Stack */}
      {nodes.length === 0 ? (
        <WelcomeState onLaunchStarter={handleLaunchStarter} />
      ) : (
        <>
          {/* Empty-canvas pan surface (desktop only; zero dot grid!) */}
          {!isMobile && (
            <div
              data-canvas-bg="true"
              aria-hidden="true"
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className="fixed inset-0 z-0 cursor-grab active:cursor-grabbing"
            />
          )}

          {/* Tier 2/3 backdrop scrim (sits cleanly beneath elevated Tier 2/3 cards) */}
          {expanded && (
            <div
              aria-hidden="true"
              onClick={() => handleSetTier(expanded.nodeId, 'canvas')}
              className="sheet-backdrop fixed inset-0 z-[40] bg-[var(--bg-scrim)] backdrop-blur-md"
            />
          )}

          {/* Persistent Flat Keyed Node List — zero unmount across tiers or Why? popovers */}
          <main
            aria-label="IntentOS synthesis workspace"
            className={
              isMobile
                ? 'relative flex flex-col gap-5 px-4 pt-20 pb-44'
                : 'contents'
            }
          >
            {nodes.map((node) => {
              const tier: SurfaceTier =
                expanded?.nodeId === node.id ? expanded.tier : 'canvas';
              return (
                <CardShell
                  key={node.id}
                  node={node}
                  tier={tier}
                  isActive={activeNodeId === node.id || tier !== 'canvas'}
                  isPulsing={pulsingNodeId === node.id}
                  isMobile={isMobile}
                  camera={camera}
                  openBranchKeys={openBranchKeys}
                  onFocus={setActiveNodeId}
                  onTogglePin={handleTogglePin}
                  onDissolve={handleDissolveNode}
                  onSetTier={handleSetTier}
                  onOpenBranch={handleOpenBranch}
                  onMeasureHeight={handleMeasureHeight}
                  onSaveToolLocally={handleSaveToolLocally}
                  onKeepEphemeral={handleKeepEphemeral}
                >
                  {renderSubApp(node, tier)}
                </CardShell>
              );
            })}
          </main>
        </>
      )}

      {/* Safe Auto-Pruning Recovery Pill */}
      {expanded?.tier !== 'fullbleed' && (
        <DissolvedPill
          dissolvedNodes={dissolvedNodes}
          onRestoreNode={handleRestoreNode}
        />
      )}

      {/* Floating Bottom Command Pill */}
      {expanded?.tier !== 'fullbleed' && (
        <CommandPill
          inputRef={commandInputRef}
          hasActiveNode={Boolean(activeNodeId)}
          fetchStage={fetchStage}
          onSubmitPrompt={(text) => void handleSubmitPrompt(text)}
          onCancel={handleCancelSynthesis}
          onSteer={handleSteer}
          onAttachFile={(file) => void handleAttachFile(file)}
        />
      )}

      {/* Inline Floating Why? Popover (desktop) / Bottom Sheet (mobile) */}
      <WhyPopover
        active={activeCitation}
        isMobile={isMobile}
        onClose={() => setActiveCitation(null)}
      />

      {/* Minimal Optional DeepSeek API Key Modal */}
      <ApiKeyModal
        open={apiKeyModalOpen}
        currentKey={apiKey}
        onSave={(key) => {
          setApiKey(key);
          saveApiKey(key);
          showToast(key ? 'DeepSeek key saved locally' : 'DeepSeek key removed');
        }}
        onClose={() => setApiKeyModalOpen(false)}
      />

      {/* Graduated Saved Local Sub-Apps Drawer */}
      <SavedToolsModal
        open={savedToolsModalOpen}
        tools={savedTools.tools}
        onClose={() => setSavedToolsModalOpen(false)}
        onLaunch={(entry) => handleLaunchSavedTool(entry)}
        onDelete={(toolId) => {
          const next = deleteSavedTool(savedToolsRef.current, toolId);
          savedToolsRef.current = next;
          setSavedTools(next);
          showToast('Deleted saved tool');
        }}
        onExportAll={() => {
          exportSavedToolsJson(savedToolsRef.current);
          showToast('Exported intentos-saved-tools-v1.json');
        }}
      />

      {/* Subtle transient feedback toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-none fixed left-1/2 z-[65] max-w-[calc(100vw-32px)] -translate-x-1/2 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3.5 py-1.5 text-center text-[12px] font-medium text-[var(--text-ink)] shadow-[var(--shadow-card)] sm:rounded-full ${
            expanded?.tier === 'fullbleed' ? 'top-3' : 'top-16'
          }`}
        >
          {toast}
        </div>
      )}

      {/* Subtle window drop overlay */}
      {windowDragOver && (
        <div className="pointer-events-none fixed inset-0 z-[90] flex items-center justify-center bg-[var(--bg-scrim)] backdrop-blur-sm">
          <div className="rounded-2xl border-2 border-dashed border-[var(--accent-teal)] bg-[var(--bg-card)] px-8 py-6 text-center shadow-[var(--shadow-sheet)]">
            <div className="font-serif-editorial text-[22px] text-[var(--text-ink)]">
              Drop .csv, .md, or .txt
            </div>
            <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
              Parsed 100% locally in your browser
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
