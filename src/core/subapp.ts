import type { SurfaceTier } from './types';

export type SubAppOrigin = 'native' | 'saved_generated' | 'ephemeral_generated';

export type PayloadKind = 'urls' | 'csv' | 'camera' | 'numbers' | 'text';

export type ExecutionSpeedTier = 'local_fast' | 'hybrid' | 'cloud';

export type SubAppCapability =
  | 'local-compute'
  | 'file-csv'
  | 'file-text'
  | 'canvas-2d'
  | 'camera'
  | 'webgpu'
  | 'network';

export interface SubAppFieldSpec {
  type: 'number' | 'string' | 'boolean' | 'enum' | 'table' | 'urls';
  label: string;
  defaultValue?: unknown;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  acceptedPayloads?: PayloadKind[];
}

export interface SubAppManifest {
  id: string;
  name: string;
  origin: SubAppOrigin;
  defaultTier: SurfaceTier;
  triggers: string[];
  inputSchema: Record<string, SubAppFieldSpec>;
  acceptedPayloads: PayloadKind[];
  capabilitiesRequired: SubAppCapability[];
  outputsStateKeys: string[];
  supportsProvenance: boolean;
  executionSpeed: ExecutionSpeedTier;
  directLaunchOnHighConfidence?: boolean;
  description?: string;
}

export const SUB_APP_REGISTRY: SubAppManifest[] = [
  {
    id: 'core.comparator',
    name: 'Comparator Matrix',
    origin: 'native',
    defaultTier: 'canvas',
    triggers: [
      'compare',
      'comparison',
      'comparator',
      'matrix',
      'versus',
      'vs',
      'benchmark',
      'h100',
      'cloud gpu',
      'gpu',
      'pricing',
      'battery',
      'lfp',
      'solid state',
      'solid-state',
      'vendor',
      'trade-off',
      'tradeoff',
      'evaluate',
      'side by side',
      'urls',
    ],
    inputSchema: {
      urls: { type: 'urls', label: 'Source URLs', acceptedPayloads: ['urls'] },
      rawText: { type: 'string', label: 'Pasted Markdown / Text', acceptedPayloads: ['text'] },
      sortBy: { type: 'enum', label: 'Sort Metric', defaultValue: 'score', options: ['score', 'price', 'name'] },
    },
    acceptedPayloads: ['urls', 'text', 'numbers'],
    capabilitiesRequired: ['local-compute'],
    outputsStateKeys: ['comparator.winner'],
    supportsProvenance: true,
    executionSpeed: 'local_fast',
    directLaunchOnHighConfidence: false,
    description: 'Sortable multi-option comparison matrix with proportional bars, Best badges, and URL/text extraction.',
  },
  {
    id: 'core.sensitivity',
    name: 'Sensitivity Curve Simulator',
    origin: 'native',
    defaultTier: 'canvas',
    triggers: [
      'sensitivity',
      'curve',
      'simulate',
      'simulation',
      'simulator',
      'parametric',
      'slider',
      'forecast',
      'break-even',
      'breakeven',
      'churn',
      'margin shift',
      'utilization',
      'scenario',
      'stress test',
      'what if',
      'what-if',
      'visibility',
      'dehaze',
      'retention',
      'curve model',
    ],
    inputSchema: {
      baseline: { type: 'number', label: 'Baseline Value', defaultValue: 100, min: 10, max: 1000, step: 10 },
      marginShiftBps: { type: 'number', label: 'Margin Shift (bps)', defaultValue: 0, min: -600, max: 600, step: 50 },
      utilizationPct: { type: 'number', label: 'Utilization (%)', defaultValue: 65, min: 20, max: 100, step: 1 },
      visibilityPct: { type: 'number', label: 'Ambient Visibility (%)', defaultValue: 55, min: 10, max: 100, step: 1 },
    },
    acceptedPayloads: ['numbers', 'text'],
    capabilitiesRequired: ['local-compute'],
    outputsStateKeys: [
      'sensitivity.marginShiftBps',
      'sensitivity.utilizationPct',
      'sensitivity.visibilityLevel',
    ],
    supportsProvenance: true,
    executionSpeed: 'local_fast',
    directLaunchOnHighConfidence: false,
    description: 'Parametric sliders with dynamic Y-scale area curve (+12% headroom) publishing live state to connected cards.',
  },
  {
    id: 'core.csv_grid',
    name: 'Local CSV / Data Grid',
    origin: 'native',
    defaultTier: 'canvas',
    triggers: [
      'csv',
      'open csv',
      'data grid',
      'grid',
      'spreadsheet',
      'table',
      'rows',
      'columns',
      'sort',
      'filter',
      'unit economics',
      'cohort',
      'parse csv',
      'dataset',
      'tsv',
    ],
    inputSchema: {
      datasetName: { type: 'string', label: 'Dataset Label', defaultValue: 'SaaS & Hardware Tier Mix.csv' },
      rows: { type: 'table', label: 'CSV Rows', acceptedPayloads: ['csv'] },
      filterQuery: { type: 'string', label: 'Column Filter', defaultValue: '' },
    },
    acceptedPayloads: ['csv', 'numbers', 'text'],
    capabilitiesRequired: ['local-compute', 'file-csv'],
    outputsStateKeys: ['csv.summary'],
    supportsProvenance: true,
    executionSpeed: 'local_fast',
    directLaunchOnHighConfidence: true,
    description: 'Client-side drag-and-drop CSV grid with sortable/filterable columns, summary stats, and live State Bus sync.',
  },
  {
    id: 'core.fog_clear',
    name: 'Fog Clear',
    origin: 'native',
    defaultTier: 'fullbleed',
    triggers: [
      'clear fog',
      'fog clear',
      'fog camera',
      'fog',
      'camera',
      'dehaze',
      'optical',
      'condensation',
      'wipe lens',
      'lens',
      'webcam',
    ],
    inputSchema: {
      brushRadius: { type: 'number', label: 'Wipe Brush Radius (px)', defaultValue: 44, min: 18, max: 96, step: 2 },
      fogOpacity: { type: 'number', label: 'Fog Density (%)', defaultValue: 82, min: 35, max: 98, step: 1 },
      useLiveCamera: { type: 'boolean', label: 'Enable Live Camera', defaultValue: false, acceptedPayloads: ['camera'] },
    },
    acceptedPayloads: ['camera', 'text'],
    capabilitiesRequired: ['canvas-2d'],
    outputsStateKeys: ['fog.dehazePreset'],
    supportsProvenance: false,
    executionSpeed: 'local_fast',
    directLaunchOnHighConfidence: true,
    description: 'Code-first optical reveal canvas that launches Full-Bleed and reacts live to Sensitivity dehaze presets.',
  },
];

export function getSubAppManifest(id: string): SubAppManifest | undefined {
  return SUB_APP_REGISTRY.find((m) => m.id === id);
}

/**
 * Compatibility lookup mapping starter node kinds onto their canonical Phase 1 SubAppManifest ID.
 */
export function resolveCanonicalSubAppId(idOrKind: string): string {
  switch (idOrKind) {
    case 'gpu-compare':
    case 'battery-compare':
      return 'core.comparator';
    case 'csv-simulator':
      return 'core.csv_grid';
    case 'fog-clear-demo':
      return 'core.fog_clear';
    case 'sensitivity-sim':
      return 'core.sensitivity';
    case 'comparator-matrix':
      return 'core.comparator';
    default:
      return idOrKind;
  }
}
