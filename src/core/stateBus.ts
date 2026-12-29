import { useEffect, useState } from 'react';

export type DehazePreset = 'light' | 'medium' | 'heavy';

export interface IntentStateBusChannels {
  'sensitivity.marginShiftBps': {
    value: number;
    sourceNodeId: string;
    sourceLabel: string;
    updatedAt: number;
  };
  'sensitivity.utilizationPct': {
    value: number;
    sourceNodeId: string;
    sourceLabel: string;
    updatedAt: number;
  };
  'sensitivity.visibilityLevel': {
    value: number; // 0..100 visibility percent
    fogDensityPct: number; // 35..98 mapped preset for Fog Clear
    dehazePreset: DehazePreset;
    sourceNodeId: string;
    sourceLabel: string;
    updatedAt: number;
  };
  'comparator.winner': {
    label: string;
    metricSummary: string;
    sourceNodeId: string;
    updatedAt: number;
  };
  'csv.summary': {
    blendedMarginPct: number;
    rowCount: number;
    datasetName: string;
    sourceNodeId: string;
    updatedAt: number;
  };
}

export type StateBusChannel = keyof IntentStateBusChannels;
type Listener<K extends StateBusChannel> = (payload: IntentStateBusChannels[K]) => void;

class TypedStateBus {
  private listeners = new Map<StateBusChannel, Set<(payload: unknown) => void>>();
  private snapshots = new Map<StateBusChannel, unknown>();

  publish<K extends StateBusChannel>(channel: K, payload: IntentStateBusChannels[K]): void {
    this.snapshots.set(channel, payload);
    const set = this.listeners.get(channel);
    if (!set) return;
    for (const fn of set) {
      fn(payload);
    }
  }

  subscribe<K extends StateBusChannel>(channel: K, listener: Listener<K>): () => void {
    let set = this.listeners.get(channel);
    if (!set) {
      set = new Set();
      this.listeners.set(channel, set);
    }
    const wrapped = listener as (payload: unknown) => void;
    set.add(wrapped);
    return () => {
      set?.delete(wrapped);
    };
  }

  getSnapshot<K extends StateBusChannel>(channel: K): IntentStateBusChannels[K] | undefined {
    return this.snapshots.get(channel) as IntentStateBusChannels[K] | undefined;
  }

  reset(): void {
    this.snapshots.clear();
  }
}

export const stateBus = new TypedStateBus();

export function useStateBusChannel<K extends StateBusChannel>(
  channel: K
): IntentStateBusChannels[K] | undefined {
  const [value, setValue] = useState<IntentStateBusChannels[K] | undefined>(() =>
    stateBus.getSnapshot(channel)
  );

  useEffect(() => {
    setValue(stateBus.getSnapshot(channel));
    return stateBus.subscribe(channel, (payload) => {
      setValue(payload);
    });
  }, [channel]);

  return value;
}

export function mapVisibilityToDehaze(visibilityPct: number): {
  fogDensityPct: number;
  dehazePreset: DehazePreset;
} {
  const clamped = Math.max(0, Math.min(100, visibilityPct));
  if (clamped >= 70) {
    return { fogDensityPct: 52, dehazePreset: 'light' };
  }
  if (clamped >= 40) {
    return { fogDensityPct: 76, dehazePreset: 'medium' };
  }
  return { fogDensityPct: 92, dehazePreset: 'heavy' };
}
