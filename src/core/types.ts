export type ThemeMode = 'light' | 'dark';

export type SurfaceTier = 'canvas' | 'sheet' | 'fullbleed';

export type NodeKind =
  | 'gpu-compare'
  | 'battery-compare'
  | 'csv-simulator'
  | 'fog-clear-demo'
  | 'synthesis-branch'
  | 'url-synthesis';

export interface Citation {
  id: string;
  label: string;
  sourceTitle: string;
  url: string;
  quote: string;
  note?: string;
  isLocalReference?: boolean;
}

export interface Contradiction {
  id: string;
  headline: string;
  summary: string;
  leftLabel: string;
  leftDetail: string;
  rightLabel: string;
  rightDetail: string;
  citationId?: string;
}

export interface EdgeBranch {
  branchKey: string;
  label: string;
  kind: 'go-deeper' | 'counterpoints' | 'steps' | 'angle';
  promptHint?: string;
}

export interface MetricBarItem {
  id: string;
  label: string;
  value: number;
  unit: string;
  displayValue?: string;
  note?: string;
  citationId?: string;
}

export interface SynthesisPayload {
  subtitle: string;
  originNote?: string;
  summaryBullets: Array<{ text: string; citationId?: string }>;
  metrics?: {
    title: string;
    direction: 'higher' | 'lower';
    items: MetricBarItem[];
  };
  steps?: string[];
  contradiction?: Contradiction;
  blockedUrl?: string;
  rawSourceText?: string;
  needsManualInput?: boolean;
  errorMessage?: string;
}

export interface CanvasNode {
  id: string;
  branchKey: string;
  kind: NodeKind;
  subAppId: string;
  title: string;
  eyebrow: string;
  x: number;
  y: number;
  width: number;
  height?: number;
  pinned: boolean;
  createdAt: number;
  parentId?: string;
  citations: Citation[];
  contradiction?: Contradiction;
  branches: EdgeBranch[];
  payload?: SynthesisPayload;
}

export interface CameraState {
  panX: number;
  panY: number;
  zoom: number;
}

export interface WorkspaceState {
  schemaVersion: 1;
  updatedAt: number;
  theme: ThemeMode;
  nodes: CanvasNode[];
  dissolvedNodes: CanvasNode[];
  activeNodeId: string | null;
  camera: CameraState;
}

export interface ActiveCitationState {
  citation: Citation;
  anchorRect: {
    top: number;
    left: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  };
  nodeId: string;
}

export type FetchStage =
  | 'idle'
  | 'reading'
  | 'extracting'
  | 'checking'
  | 'repairing'
  | 'done'
  | 'error';
