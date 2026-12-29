import type { ThemeMode, WorkspaceState } from './types';

export const WORKSPACE_STORAGE_KEY = 'intentos:workspace:v1';
export const API_KEY_STORAGE_KEY = 'intentos:deepseek_key';
export const SCHEMA_VERSION = 1;

export function createDefaultWorkspace(theme: ThemeMode = 'light'): WorkspaceState {
  return {
    schemaVersion: SCHEMA_VERSION,
    updatedAt: Date.now(),
    theme,
    nodes: [],
    dissolvedNodes: [],
    activeNodeId: null,
    camera: { panX: 0, panY: 0, zoom: 1 },
  };
}

export function loadWorkspace(): WorkspaceState {
  if (typeof window === 'undefined') {
    return createDefaultWorkspace('light');
  }
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) {
      return createDefaultWorkspace('light');
    }
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    if (!parsed || parsed.schemaVersion !== SCHEMA_VERSION || !Array.isArray(parsed.nodes)) {
      return createDefaultWorkspace('light');
    }
    return {
      schemaVersion: SCHEMA_VERSION,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      nodes: parsed.nodes,
      dissolvedNodes: Array.isArray(parsed.dissolvedNodes) ? parsed.dissolvedNodes : [],
      activeNodeId: typeof parsed.activeNodeId === 'string' ? parsed.activeNodeId : null,
      camera:
        parsed.camera &&
        typeof parsed.camera.panX === 'number' &&
        typeof parsed.camera.panY === 'number' &&
        typeof parsed.camera.zoom === 'number'
          ? parsed.camera
          : { panX: 0, panY: 0, zoom: 1 },
    };
  } catch {
    return createDefaultWorkspace('light');
  }
}

export function saveWorkspace(state: WorkspaceState): void {
  if (typeof window === 'undefined') return;
  try {
    const stamped: WorkspaceState = {
      ...state,
      schemaVersion: SCHEMA_VERSION,
      updatedAt: Date.now(),
    };
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(stamped));
  } catch {
    // Ignore quota errors quietly
  }
}

export function clearWorkspace(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(WORKSPACE_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function loadApiKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(API_KEY_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveApiKey(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = key.trim();
    if (trimmed) {
      window.localStorage.setItem(API_KEY_STORAGE_KEY, trimmed);
    } else {
      window.localStorage.removeItem(API_KEY_STORAGE_KEY);
    }
  } catch {
    // Ignore
  }
}

export function exportWorkspaceJson(state: WorkspaceState): void {
  const payload = {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    app: 'IntentOS v2',
    theme: state.theme,
    activeNodeId: state.activeNodeId,
    camera: state.camera,
    nodes: state.nodes,
    dissolvedNodes: state.dissolvedNodes,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `intentos-workspace-v${SCHEMA_VERSION}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
