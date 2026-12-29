# AGENTS.md — IntentOS v2

Guidance for coding and QA agents working in this repository.

## Product Posture
- **Standalone Web App:** Vite + React 19 + TypeScript + Tailwind CSS v4. Zero Chrome extension scaffolding (`wxt`, `@types/chrome`, local WASM/model bundles are intentionally absent).
- **Code-First Visuals Only:** Never add image or video generation APIs or external stock imagery. All diagrams, charts, icons, and optical demos are rendered natively via SVG, CSS, DOM, or 2D `<canvas>`.
- **Zero-API-Key First Run:** Every starter workflow and branch interaction must run 100% locally with no API key configured. DeepSeek API calls are strictly opt-in when the user supplies a key via the `[API Key]` pill.
- **Privacy First:** API keys are stored separately in `localStorage` (`intentos:deepseek_key`) and excluded from workspace JSON exports.

## Visual & UX Guardrails
1. **No dot grid or grid-line page background.**
   - Warm Paper Light (default): `#F7F6F2` canvas, `#FFFFFF` cards, `1px solid #E6E4DD`, `#1A1918` ink.
   - Deep Ink Dark: `#0E1116` canvas, `#161B22` cards, `1px solid #262C36`, `#E6EDF3` ink.
2. **Color restraint:**
   - Muted teal exclusively for interactive controls, active focus states, slider accents, and `Best` badges.
   - Warm amber exclusively for Contradiction / Hidden Gotcha banners.
3. **Whisper-quiet header:** Do not add IndexedDB counters, auto-prune counters, or zoom percentage readouts to the header.
4. **Zero state loss:** Keep card sub-apps mounted across inline `Why?` popovers and 3-tier surface morphs (`canvas` → `sheet` → `fullbleed`). Never replace a card's subtree when opening citations or expanding tiers.
5. **Non-overlapping spatial layout:** All cards must have zero bounding-box overlap (`getBoundingClientRect()`) in desktop canvas mode; branch deduplication must pan to and pulse existing cards rather than duplicating them.
6. **Honest charts:** Range comparison bars are always proportional to raw values (never inverted); directionality is labeled `Higher is better ↑` or `Lower is better ↓`.

## Commands
- `npm run dev` — Start Vite dev server on `http://localhost:5173`
- `npm run typecheck` — Run `tsc --noEmit`
- `npm run build` — Type-check and build production bundle to `dist/`
