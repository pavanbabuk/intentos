# ARCHITECTURE.md — IntentOS v2

## Overview
IntentOS v2 is a standalone, local-first editorial synthesis canvas built with **Vite**, **React 19**, **TypeScript**, and **Tailwind CSS v4**.

```
src/
├── core/
│   ├── types.ts         # Workspace state, nodes, branches, citations, contradictions (schemaVersion: 1)
│   ├── subapp.ts        # SubAppManifest contract, starter manifest registry, prompt matcher
│   ├── layout.ts        # Deterministic non-overlapping placement, Tidy grid, Fit camera math
│   ├── storage.ts       # Versioned localStorage persistence, Export JSON, Reset Workspace
│   ├── csv.ts           # Zero-dependency CSV parser and serializer
│   ├── deepseek.ts      # Opt-in DeepSeek API client, progress stages, 1 silent JSON repair retry
│   └── starterData.ts   # Local starter datasets, metrics, contradictions, and branch synthesis templates
├── components/
│   ├── Header.tsx       # Whisper-quiet top bar (wordmark, privacy pill, theme/tidy/fit/export/api key)
│   ├── WelcomeState.tsx # First-run empty state with 3 instant starters + Fog Clear demo launcher
│   ├── CommandPill.tsx  # Floating Cmd/Ctrl+K Spotlight bar + steering chips + file drop/upload
│   ├── CardShell.tsx    # Persistent 3-tier morphing card shell (Canvas / Focus Sheet / Full-Bleed)
│   ├── WhyPopover.tsx   # Floating inline citation popover (desktop) / bottom sheet (mobile)
│   ├── ContradictionBanner.tsx
│   ├── DissolvedPill.tsx
│   ├── ApiKeyModal.tsx
│   ├── charts/          # Code-first reactive inline SVGs
│   │   ├── RangeComparisonChart.tsx
│   │   ├── AreaCurveChart.tsx
│   │   └── FlowDiagramSvg.tsx
│   └── subapps/         # Mounted interactive workflow views
│       ├── ComparatorMatrixApp.tsx     # core.comparator
│       ├── SensitivitySimulatorApp.tsx # core.sensitivity
│       ├── GpuCompareApp.tsx
│       ├── BatteryCompareApp.tsx
│       ├── CsvSimulatorApp.tsx         # core.csv_grid
│       ├── FogClearDemoApp.tsx         # core.fog_clear
│       └── SynthesisBranchApp.tsx
├── App.tsx              # Orchestration, keyboard navigation, canvas pan/zoom, persistence
└── index.css            # Dual-theme tokens, typography, View Transitions, responsive rules
```

## Key Architectural Decisions

### 1. Persistent 3-Tier Surface Morphing (Zero State Loss)
All open canvas nodes render inside a single flat keyed React list (`nodes.map(node => <CardShell key={node.id} ... />)`). Rather than re-parenting or conditionally remounting components when moving between **Tier 1 (Canvas Node)**, **Tier 2 (Focus Sheet)**, and **Tier 3 (Full-Bleed)**, `CardShell` shifts CSS positioning (`data-tier="canvas" | "sheet" | "fullbleed"`) wrapped in `document.startViewTransition` (with a CSS transition fallback). Because the transformed canvas layer is NOT an ancestor of cards, `position: fixed` works cleanly for Focus Sheet and Full-Bleed tiers while preserving exact slider, table, scroll, and `<canvas>` states.

### 2. Safe Auto-Pruning & Branch Deduplication
- Maximum **4 unpinned** nodes stay on the canvas simultaneously.
- When a 5th unpinned node opens, the oldest unpinned node moves into `dissolvedNodes` and appears in the bottom-right `Recent / Dissolved (N) · Restore` pill for 1-click restoration.
- Pinned nodes (`pinned: true`) are excluded from the unpinned cap and never auto-pruned.
- Every anticipated branch carries a normalized `branchKey`. Clicking an already-open branch pans to, activates, and pulses the existing card rather than duplicating it.

### 3. `SubAppManifest` Foundation
`src/core/subapp.ts` defines the contract for native, generated, and user-file sub-apps (`id`, `name`, `origin`, `defaultTier`, `triggers`, `inputSchema`, `capabilitiesRequired`, `outputsStateKeys`, `supportsProvenance`), enabling Phase 1's local ranking engine and dynamic URL-to-Canvas sub-app generation.

### 4. Versioned Persistence & Resilient Fetch
- Workspace state is stamped with `schemaVersion: 1` under `intentos:workspace:v1`.
- Export JSON omits API keys (`intentos:deepseek_key`).
- Live URL queries report staged progress (`Reading sources → Extracting metrics → Checking contradictions...`), execute **1 silent JSON repair retry** on malformed model output, and fall back inline to paste-text / `.csv`/`.md`/`.txt` drop when blocked or paywalled.
