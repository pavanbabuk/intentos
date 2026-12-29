import type { CameraState, CanvasNode } from './types';

export const DEFAULT_CARD_WIDTH = 960;
export const DEFAULT_CARD_HEIGHT = 610;
export const HORIZONTAL_GAP = 48;
export const VERTICAL_GAP = 44;
export const HEADER_CLEARANCE = 76;
export const PILL_CLEARANCE = 140;
export const MAX_COLUMNS = 3;
export const MAX_UNPINNED_NODES = 4;

export function getNodeHeightEstimate(node: CanvasNode, measured?: Record<string, number>): number {
  if (measured && measured[node.id] && measured[node.id] > 120) {
    return measured[node.id];
  }
  if (node.height && node.height > 120) {
    return node.height;
  }
  if (node.kind === 'synthesis-branch' || node.kind === 'url-synthesis') return 420;
  if (node.kind === 'fog-clear-demo') return 470;
  if (node.kind === 'csv-simulator') return 620;
  return DEFAULT_CARD_HEIGHT;
}

export function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
  pad = 28
): boolean {
  return !(
    a.x + a.w + pad <= b.x ||
    b.x + b.w + pad <= a.x ||
    a.y + a.h + pad <= b.y ||
    b.y + b.h + pad <= a.y
  );
}

/**
 * Finds a deterministic non-overlapping canvas slot for a newly spawned node.
 * Keeps branches near their parent on a clean editorial bento grid.
 */
export function findOpenSlot(
  existingNodes: CanvasNode[],
  newWidth: number,
  newHeight: number,
  measuredHeights: Record<string, number>,
  parentNode?: CanvasNode
): { x: number; y: number } {
  if (existingNodes.length === 0) {
    return { x: 0, y: 0 };
  }

  const colStep = DEFAULT_CARD_WIDTH + HORIZONTAL_GAP;
  const rowStep = DEFAULT_CARD_HEIGHT + VERTICAL_GAP;
  const baseCol = parentNode ? Math.round(parentNode.x / colStep) : 0;
  const baseRow = parentNode ? Math.round(parentNode.y / rowStep) : 0;

  // Prefer expanding gently to the right, then clean 2-column bento rows
  const candidates: Array<{ x: number; y: number }> = [
    { x: (baseCol + 1) * colStep, y: baseRow * rowStep },
    { x: baseCol * colStep, y: (baseRow + 1) * rowStep },
    { x: (baseCol + 1) * colStep, y: (baseRow + 1) * rowStep },
    { x: 0, y: rowStep },
    { x: colStep, y: 0 },
    { x: colStep, y: rowStep },
    { x: 2 * colStep, y: 0 },
    { x: 2 * colStep, y: rowStep },
    { x: 0, y: 2 * rowStep },
    { x: colStep, y: 2 * rowStep },
  ];

  // Expand search ring deterministically
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      candidates.push({ x: col * colStep, y: row * rowStep });
    }
  }

  const occupied = existingNodes.map((n) => ({
    x: n.x,
    y: n.y,
    w: n.width || DEFAULT_CARD_WIDTH,
    h: getNodeHeightEstimate(n, measuredHeights),
  }));

  for (const candidate of candidates) {
    const testRect = { x: candidate.x, y: candidate.y, w: newWidth, h: newHeight };
    const collides = occupied.some((occ) => rectsOverlap(testRect, occ, 32));
    if (!collides) {
      return candidate;
    }
  }

  const maxY = occupied.reduce((acc, r) => Math.max(acc, r.y + r.h), 0);
  return { x: 0, y: maxY + VERTICAL_GAP };
}

/**
 * Resolves any residual overlaps after a card height changes (e.g. expanding content).
 */
export function resolveOverlaps(
  nodes: CanvasNode[],
  measuredHeights: Record<string, number>
): CanvasNode[] {
  if (nodes.length <= 1) return nodes;
  const cloned = nodes.map((n) => ({ ...n }));

  for (let pass = 0; pass < 6; pass += 1) {
    let moved = false;
    for (let i = 0; i < cloned.length; i += 1) {
      for (let j = i + 1; j < cloned.length; j += 1) {
        const a = cloned[i];
        const b = cloned[j];
        const ha = getNodeHeightEstimate(a, measuredHeights);
        const hb = getNodeHeightEstimate(b, measuredHeights);
        const ra = { x: a.x, y: a.y, w: a.width || DEFAULT_CARD_WIDTH, h: ha };
        const rb = { x: b.x, y: b.y, w: b.width || DEFAULT_CARD_WIDTH, h: hb };
        if (rectsOverlap(ra, rb, 32)) {
          // Shift downward when pushing right would exceed MAX_COLUMNS, preventing wide off-screen sprawl
          const pushDown = ra.y + ra.h + VERTICAL_GAP - rb.y;
          const pushRight = ra.x + ra.w + HORIZONTAL_GAP - rb.x;
          const maxAllowedRightX = (MAX_COLUMNS - 1) * (DEFAULT_CARD_WIDTH + HORIZONTAL_GAP);
          const candidateRightX = Math.round(ra.x + ra.w + HORIZONTAL_GAP);
          if (
            pushRight < pushDown &&
            Math.abs(ra.y - rb.y) < 120 &&
            candidateRightX <= maxAllowedRightX
          ) {
            cloned[j].x = candidateRightX;
          } else {
            cloned[j].y = Math.round(ra.y + ra.h + VERTICAL_GAP);
          }
          moved = true;
        }
      }
    }
    if (!moved) break;
  }

  return cloned;
}

/**
 * Arranges open nodes into a tidy editorial bento layout (1, 2, or 3 columns).
 */
export function tidyLayout(
  nodes: CanvasNode[],
  measuredHeights: Record<string, number>
): CanvasNode[] {
  if (nodes.length === 0) return [];
  const cols = nodes.length === 1 ? 1 : nodes.length <= 4 ? 2 : 3;
  const colY = new Array<number>(cols).fill(0);

  return nodes.map((node, index) => {
    const col = index % cols;
    const x = col * (DEFAULT_CARD_WIDTH + HORIZONTAL_GAP);
    const y = colY[col];
    const h = getNodeHeightEstimate(node, measuredHeights);
    colY[col] += h + VERTICAL_GAP;
    return { ...node, x, y };
  });
}

/**
 * Computes camera pan/zoom to fit all open nodes comfortably inside the viewport.
 */
export function computeFitCamera(
  nodes: CanvasNode[],
  viewportW: number,
  viewportH: number,
  measuredHeights: Record<string, number>,
  measuredWidths?: Record<string, number>
): CameraState {
  if (nodes.length === 0 || viewportW === 0 || viewportH === 0) {
    return { panX: 0, panY: 0, zoom: 1 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const n of nodes) {
    const w =
      (measuredWidths && measuredWidths[n.id] && measuredWidths[n.id] > 120
        ? measuredWidths[n.id]
        : n.width) || DEFAULT_CARD_WIDTH;
    const h = getNodeHeightEstimate(n, measuredHeights);
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + w);
    maxY = Math.max(maxY, n.y + h);
  }

  const contentW = Math.max(200, maxX - minX);
  const contentH = Math.max(200, maxY - minY);

  const availW = Math.max(240, viewportW - 64);
  const availH = Math.max(220, viewportH - HEADER_CLEARANCE - PILL_CLEARANCE - 28);

  const rawZoom = Math.min(availW / contentW, availH / contentH);
  const zoom = Number(Math.max(0.15, Math.min(1.0, rawZoom)).toFixed(3));

  const centerWorldX = (minX + maxX) / 2;
  const centerWorldY = (minY + maxY) / 2;
  const centerScreenX = viewportW / 2;
  const centerScreenY = HEADER_CLEARANCE + (viewportH - HEADER_CLEARANCE - PILL_CLEARANCE) / 2;

  return {
    zoom,
    panX: Math.round(centerScreenX - centerWorldX * zoom),
    panY: Math.round(centerScreenY - centerWorldY * zoom),
  };
}

/**
 * Centers camera gently on a single node (e.g., on branch deduplication or focus).
 */
export function computeFocusCamera(
  node: CanvasNode,
  currentCamera: CameraState,
  viewportW: number,
  viewportH: number,
  measuredHeights: Record<string, number>
): CameraState {
  const w = node.width || DEFAULT_CARD_WIDTH;
  const h = getNodeHeightEstimate(node, measuredHeights);
  const zoom = Math.max(0.75, Math.min(1.0, currentCamera.zoom));
  const centerScreenX = viewportW / 2;
  const centerScreenY = HEADER_CLEARANCE + (viewportH - HEADER_CLEARANCE - PILL_CLEARANCE) / 2;
  const cx = node.x + w / 2;
  const cy = node.y + Math.min(h, 620) / 2;
  return {
    zoom,
    panX: Math.round(centerScreenX - cx * zoom),
    panY: Math.round(centerScreenY - cy * zoom),
  };
}

/**
 * Enforces the safe auto-pruning cap: max 4 unpinned nodes remain open.
 * Pinned nodes are always protected.
 */
export function enforceUnpinnedCap(
  nodes: CanvasNode[],
  dissolved: CanvasNode[],
  maxUnpinned = MAX_UNPINNED_NODES
): { nodes: CanvasNode[]; dissolved: CanvasNode[]; pruned: CanvasNode[] } {
  const nextNodes = [...nodes];
  const nextDissolved = [...dissolved];
  const pruned: CanvasNode[] = [];

  while (nextNodes.filter((n) => !n.pinned).length > maxUnpinned) {
    // Oldest unpinned node by createdAt (stable order)
    const oldestIndex = nextNodes.reduce((bestIdx, node, idx) => {
      if (node.pinned) return bestIdx;
      if (bestIdx === -1) return idx;
      return node.createdAt < nextNodes[bestIdx].createdAt ? idx : bestIdx;
    }, -1);

    if (oldestIndex === -1) break;
    const [removed] = nextNodes.splice(oldestIndex, 1);
    pruned.push(removed);
    // Avoid duplicates in dissolved stack
    const filtered = nextDissolved.filter((d) => d.id !== removed.id);
    nextDissolved.length = 0;
    nextDissolved.push(removed, ...filtered);
  }

  return { nodes: nextNodes, dissolved: nextDissolved.slice(0, 12), pruned };
}

export function slugifyBranchKey(label: string, maxLen = 64): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen);
}

/**
 * Builds a collision-free branch key scoped to (sourceNodeId, branchType/label).
 * Keeps the suffix intact even when the source identifier is long.
 */
export function buildScopedBranchKey(sourceNodeId: string, branchKindOrLabel: string): string {
  const safeSource = slugifyBranchKey(sourceNodeId, 48) || 'root';
  const safeSuffix = slugifyBranchKey(branchKindOrLabel, 24) || 'branch';
  return `${safeSource}::${safeSuffix}`;
}
