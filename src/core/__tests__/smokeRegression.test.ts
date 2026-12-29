import { describe, expect, it, vi } from 'vitest';
import {
  buildScopedBranchKey,
  computeFitCamera,
  DEFAULT_CARD_WIDTH,
  HEADER_CLEARANCE,
  HORIZONTAL_GAP,
  MAX_COLUMNS,
  PILL_CLEARANCE,
  rectsOverlap,
  resolveOverlaps,
  tidyLayout,
} from '../layout';
import { createStarterNode } from '../starterData';
import { stopMediaStream } from '../../components/subapps/FogClearDemoApp';
import { composeLocalParametricSpec } from '../synthesizer/parametricComposer';
import { createEmptySavedTools, upsertSavedTool } from '../savedTools';
import type { CanvasNode } from '../types';

function projectRect(node: CanvasNode, h: number, cam: { panX: number; panY: number; zoom: number }) {
  const left = cam.panX + node.x * cam.zoom;
  const top = cam.panY + node.y * cam.zoom;
  return {
    left,
    top,
    right: left + (node.width || DEFAULT_CARD_WIDTH) * cam.zoom,
    bottom: top + h * cam.zoom,
  };
}

describe('Smoke-test regression suite', () => {
  it('fits all 5 active nodes completely inside 1440x900 with zero overlap or clipping', () => {
    const nodes: CanvasNode[] = [
      { ...createStarterNode('gpu-compare', 0, 0), id: 'n1', pinned: true },
      { ...createStarterNode('battery-compare', 200, 0), id: 'n2' },
      { ...createStarterNode('csv-simulator', 400, 0), id: 'n3' },
      { ...createStarterNode('comparator-matrix', 600, 0), id: 'n4' },
      { ...createStarterNode('sensitivity-sim', 800, 0), id: 'n5' },
    ];
    const heights: Record<string, number> = {
      n1: 580,
      n2: 600,
      n3: 620,
      n4: 590,
      n5: 560,
    };

    const tidied = tidyLayout(nodes, heights);
    const cam = computeFitCamera(tidied, 1440, 900, heights);

    for (let i = 0; i < tidied.length; i += 1) {
      const proj = projectRect(tidied[i], heights[tidied[i].id], cam);
      expect(proj.left).toBeGreaterThanOrEqual(0);
      expect(proj.right).toBeLessThanOrEqual(1440);
      expect(proj.top).toBeGreaterThanOrEqual(HEADER_CLEARANCE - 2);
      expect(proj.bottom).toBeLessThanOrEqual(900 - PILL_CLEARANCE + 2);

      for (let j = i + 1; j < tidied.length; j += 1) {
        const a = { x: tidied[i].x, y: tidied[i].y, w: tidied[i].width, h: heights[tidied[i].id] };
        const b = { x: tidied[j].x, y: tidied[j].y, w: tidied[j].width, h: heights[tidied[j].id] };
        expect(rectsOverlap(a, b, 16)).toBe(false);
      }
    }

    // Even extreme 5-column sprawl scales below 0.32 cleanly without clipping
    const wideNodes = nodes.map((n, idx) => ({
      ...n,
      x: idx * (DEFAULT_CARD_WIDTH + HORIZONTAL_GAP),
      y: 0,
    }));
    const wideCam = computeFitCamera(wideNodes, 1440, 900, heights);
    expect(wideCam.zoom).toBeLessThan(0.32);
    for (const n of wideNodes) {
      const proj = projectRect(n, heights[n.id], wideCam);
      expect(proj.left).toBeGreaterThanOrEqual(-1);
      expect(proj.right).toBeLessThanOrEqual(1441);
    }
  });

  it('caps resolveOverlaps horizontal growth at MAX_COLUMNS', () => {
    const overlapping = [0, 1, 2, 3, 4].map((idx) => ({
      ...createStarterNode('gpu-compare', idx * 100, 0),
      id: `ov-${idx}`,
    }));
    const resolved = resolveOverlaps(overlapping, {});
    const maxAllowedX = (MAX_COLUMNS - 1) * (DEFAULT_CARD_WIDTH + HORIZONTAL_GAP);
    for (const n of resolved) {
      expect(n.x).toBeLessThanOrEqual(maxAllowedX);
    }
  });

  it('stops all active MediaStream tracks and clears video srcObject on Fog Clear exit', () => {
    const stopA = vi.fn();
    const stopB = vi.fn();
    const mockStream = {
      getTracks: () => [{ stop: stopA }, { stop: stopB }],
    } as unknown as MediaStream;
    const pause = vi.fn();
    const mockVideo = {
      srcObject: mockStream,
      pause,
    } as unknown as HTMLVideoElement;

    stopMediaStream(mockStream, mockVideo);
    expect(stopA).toHaveBeenCalledTimes(1);
    expect(stopB).toHaveBeenCalledTimes(1);
    expect(pause).toHaveBeenCalledTimes(1);
    expect(mockVideo.srcObject).toBeNull();
  });

  it('derives query-aligned mortgage titles and deduplicates graduated tools by canonical id', () => {
    const amortSpec = composeLocalParametricSpec('mortgage amortization payoff schedule');
    expect(amortSpec.name).toBe('Mortgage Amortization & Payoff');
    expect(composeLocalParametricSpec('mortgage refinance rates').name).toBe(
      'Mortgage Refinance Break-Even'
    );
    expect(composeLocalParametricSpec('mortgage payment 6.5%').name).toBe(
      'Mortgage & Loan Break-Even'
    );

    const store = upsertSavedTool(createEmptySavedTools(), {
      tierKind: 'parametric',
      parametricSpec: amortSpec,
      interactionCount: 1,
    });
    const savedEntry = store.tools[0];
    expect(savedEntry.manifest.id).toBe(amortSpec.id);
    expect(savedEntry.manifest.name).toBe('Mortgage Amortization & Payoff');

    // Simulates a pinned ephemeral node graduated in-place matching savedEntry by subAppId
    const openPinnedNode: CanvasNode = {
      ...createStarterNode('gpu-compare', 0, 0),
      id: 'prm-1',
      branchKey: `eph-${amortSpec.id}`,
      subAppId: amortSpec.id,
      pinned: true,
    };
    const branchKey = `saved-${savedEntry.manifest.id}`;
    const matched = [openPinnedNode].find(
      (n) => n.branchKey === branchKey || n.subAppId === savedEntry.manifest.id
    );
    expect(matched?.id).toBe('prm-1');
  });

  it('scopes steering branch keys to (sourceNodeId, branchType) without suffix truncation', () => {
    const longParentId = 'eph-gen-mortgage-mortgage-amortization-payoff-schedule-very-long-id-12345';
    const goDeeperKey = buildScopedBranchKey(longParentId, 'go-deeper');
    const counterKey = buildScopedBranchKey(longParentId, 'counterpoints');
    const stepsKey = buildScopedBranchKey(longParentId, 'steps');

    expect(stepsKey).not.toBe(longParentId);
    expect(new Set([goDeeperKey, counterKey, stepsKey]).size).toBe(3);
    expect(stepsKey.endsWith('::steps')).toBe(true);
    expect(goDeeperKey.endsWith('::go-deeper')).toBe(true);
    expect(counterKey.endsWith('::counterpoints')).toBe(true);
  });
});
