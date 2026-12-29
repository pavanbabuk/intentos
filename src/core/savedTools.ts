import type { SubAppManifest } from './subapp';
import type { ParametricToolSpec, SandboxedToolSpec } from './types';

export const SAVED_TOOLS_STORAGE_KEY = 'intentos:saved-tools:v1';

export interface SavedToolEntry {
  manifest: SubAppManifest;
  tierKind: 'parametric' | 'sandboxed';
  parametricSpec?: ParametricToolSpec;
  sandboxSpec?: SandboxedToolSpec;
  savedAt: number;
  interactionCount: number;
}

export interface SavedToolsStore {
  schemaVersion: 1;
  updatedAt: number;
  tools: SavedToolEntry[];
}

export function createEmptySavedTools(): SavedToolsStore {
  return {
    schemaVersion: 1,
    updatedAt: Date.now(),
    tools: [],
  };
}

export function loadSavedTools(): SavedToolsStore {
  if (typeof window === 'undefined') return createEmptySavedTools();
  try {
    const raw = window.localStorage.getItem(SAVED_TOOLS_STORAGE_KEY);
    if (!raw) return createEmptySavedTools();
    const parsed = JSON.parse(raw) as Partial<SavedToolsStore>;
    if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.tools)) {
      return createEmptySavedTools();
    }
    return {
      schemaVersion: 1,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      tools: parsed.tools,
    };
  } catch {
    return createEmptySavedTools();
  }
}

export function saveSavedTools(store: SavedToolsStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      SAVED_TOOLS_STORAGE_KEY,
      JSON.stringify({ ...store, schemaVersion: 1, updatedAt: Date.now() })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function buildSavedToolManifest(params: {
  tierKind: 'parametric' | 'sandboxed';
  parametricSpec?: ParametricToolSpec;
  sandboxSpec?: SandboxedToolSpec;
  origin: 'ephemeral_generated' | 'saved_generated';
}): SubAppManifest {
  const { tierKind, parametricSpec, sandboxSpec, origin } = params;
  if (tierKind === 'sandboxed' && sandboxSpec) {
    return {
      id: sandboxSpec.id,
      name: sandboxSpec.name,
      origin,
      defaultTier: sandboxSpec.defaultTier,
      triggers: sandboxSpec.triggers,
      inputSchema: {
        state: { type: 'string', label: 'Micro-App State', acceptedPayloads: ['text'] },
      },
      acceptedPayloads: ['text', 'numbers'],
      capabilitiesRequired: ['local-compute'],
      outputsStateKeys: [],
      supportsProvenance: true,
      executionSpeed: 'local_fast',
      directLaunchOnHighConfidence: true,
      description: sandboxSpec.subtitle,
    };
  }

  const spec = parametricSpec!;
  const inputSchema: SubAppManifest['inputSchema'] = {};
  for (const s of spec.sliders) {
    inputSchema[s.id] = {
      type: 'number',
      label: s.label,
      defaultValue: s.defaultValue,
      min: s.min,
      max: s.max,
      step: s.step,
      acceptedPayloads: ['numbers', 'text'],
    };
  }

  return {
    id: spec.id,
    name: spec.name,
    origin,
    defaultTier: 'canvas',
    triggers: spec.triggers,
    inputSchema,
    acceptedPayloads: ['numbers', 'text'],
    capabilitiesRequired: ['local-compute'],
    outputsStateKeys: [],
    supportsProvenance: true,
    executionSpeed: 'local_fast',
    directLaunchOnHighConfidence: true,
    description: spec.subtitle,
  };
}

export function upsertSavedTool(
  store: SavedToolsStore,
  entry: Omit<SavedToolEntry, 'manifest' | 'savedAt'> & { manifest?: SubAppManifest }
): SavedToolsStore {
  const manifest = buildSavedToolManifest({
    tierKind: entry.tierKind,
    parametricSpec: entry.parametricSpec,
    sandboxSpec: entry.sandboxSpec,
    origin: 'saved_generated',
  });
  const saved: SavedToolEntry = {
    manifest,
    tierKind: entry.tierKind,
    parametricSpec: entry.parametricSpec,
    sandboxSpec: entry.sandboxSpec,
    savedAt: Date.now(),
    interactionCount: entry.interactionCount,
  };
  const filtered = store.tools.filter((t) => t.manifest.id !== manifest.id);
  return {
    schemaVersion: 1,
    updatedAt: Date.now(),
    tools: [saved, ...filtered],
  };
}

export function deleteSavedTool(store: SavedToolsStore, toolId: string): SavedToolsStore {
  return {
    schemaVersion: 1,
    updatedAt: Date.now(),
    tools: store.tools.filter((t) => t.manifest.id !== toolId),
  };
}

export function exportSavedToolsJson(store: SavedToolsStore): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'intentos-saved-tools-v1.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
