import type { SurfaceTier } from './types';

export type SubAppOrigin = 'native' | 'generated' | 'user-file';

export type SubAppCapability =
  | 'local-compute'
  | 'file-csv'
  | 'file-text'
  | 'camera-optional'
  | 'canvas-2d'
  | 'network-optional';

export interface SubAppFieldSpec {
  type: 'number' | 'string' | 'boolean' | 'enum' | 'table';
  label: string;
  defaultValue?: unknown;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
}

export interface SubAppManifest {
  id: string;
  name: string;
  origin: SubAppOrigin;
  defaultTier: SurfaceTier;
  triggers: string[];
  inputSchema: Record<string, SubAppFieldSpec>;
  capabilitiesRequired: SubAppCapability[];
  outputsStateKeys: string[];
  supportsProvenance: boolean;
  description?: string;
}

export const SUB_APP_REGISTRY: SubAppManifest[] = [
  {
    id: 'gpu-compare',
    name: 'Compare Cloud GPUs (H100)',
    origin: 'native',
    defaultTier: 'canvas',
    triggers: ['h100', 'gpu', 'cloud gpu', 'lambda', 'runpod', 'coreweave', 'inference cost', 'vram'],
    inputSchema: {
      utilizationPct: { type: 'number', label: 'Fleet Utilization (%)', defaultValue: 65, min: 20, max: 100, step: 1 },
      monthlyHours: { type: 'number', label: 'Monthly Hours', defaultValue: 500, min: 100, max: 730, step: 10 },
      commitment: {
        type: 'enum',
        label: 'Commitment Tier',
        defaultValue: 'on-demand',
        options: ['on-demand', 'reserved-1yr', 'spot'],
      },
    },
    capabilitiesRequired: ['local-compute'],
    outputsStateKeys: ['effectiveCostPerMillionTokens', 'bestProviderId', 'monthlyTcoUsd'],
    supportsProvenance: true,
    description: 'Realized H100 TCO, utilization break-even curve, and token egress flow.',
  },
  {
    id: 'battery-compare',
    name: 'LFP vs. Solid-State Batteries',
    origin: 'native',
    defaultTier: 'canvas',
    triggers: ['battery', 'lfp', 'solid-state', 'solid state', 'energy density', 'wh/kg', 'cycle life', 'ev cell'],
    inputSchema: {
      ambientTempC: { type: 'number', label: 'Ambient Temperature (°C)', defaultValue: 20, min: -20, max: 45, step: 1 },
      chargeRateC: { type: 'number', label: 'Fast-Charge Rate (C)', defaultValue: 1.5, min: 0.5, max: 4.0, step: 0.1 },
      horizonCycles: { type: 'number', label: 'Target Horizon (cycles)', defaultValue: 2000, min: 500, max: 4000, step: 100 },
    },
    capabilitiesRequired: ['local-compute'],
    outputsStateKeys: ['retainedCapacityPct', 'effectiveEnergyDensityWhKg', 'packCostPerKwh'],
    supportsProvenance: true,
    description: 'Energy density vs. cycle retention with temperature and C-rate dynamics.',
  },
  {
    id: 'csv-simulator',
    name: 'Local CSV Grid / Sensitivity Simulator',
    origin: 'user-file',
    defaultTier: 'canvas',
    triggers: ['csv', 'grid', 'spreadsheet', 'sensitivity', 'margin', 'cohort', 'unit economics', 'table'],
    inputSchema: {
      datasetName: { type: 'string', label: 'Dataset Label', defaultValue: 'SaaS & Hardware Tier Mix.csv' },
      rows: { type: 'table', label: 'Editable Rows' },
      growthPct: { type: 'number', label: 'Quarterly Growth (%)', defaultValue: 12, min: 0, max: 30, step: 1 },
      churnPct: { type: 'number', label: 'Churn / Attrition (%)', defaultValue: 4, min: 1, max: 15, step: 0.5 },
      marginShiftBps: { type: 'number', label: 'Margin Shift (bps)', defaultValue: 0, min: -600, max: 600, step: 50 },
    },
    capabilitiesRequired: ['local-compute', 'file-csv'],
    outputsStateKeys: ['blendedMarginPct', 'projectedNetCash12m', 'breakEvenMonth'],
    supportsProvenance: true,
    description: 'In-browser editable CSV table with live sensitivity bars and cash-flow curve.',
  },
  {
    id: 'fog-clear-demo',
    name: 'Fog Clear Camera Demo',
    origin: 'native',
    defaultTier: 'canvas',
    triggers: ['fog', 'camera', 'wipe', 'optical', 'condensation', 'demo'],
    inputSchema: {
      brushRadius: { type: 'number', label: 'Wipe Brush Radius (px)', defaultValue: 46, min: 18, max: 96, step: 2 },
      fogOpacity: { type: 'number', label: 'Fog Density (%)', defaultValue: 82, min: 35, max: 98, step: 1 },
      useLiveCamera: { type: 'boolean', label: 'Enable Live Camera', defaultValue: false },
    },
    capabilitiesRequired: ['canvas-2d', 'camera-optional'],
    outputsStateKeys: ['revealedPct', 'cameraActive'],
    supportsProvenance: false,
    description: 'Code-first 2D canvas optical reveal simulator with optional live webcam input.',
  },
  {
    id: 'branch-synthesis',
    name: 'Editorial Branch Synthesis',
    origin: 'generated',
    defaultTier: 'canvas',
    triggers: ['go deeper', 'counterpoints', 'just the steps', 'angle'],
    inputSchema: {
      topic: { type: 'string', label: 'Topic' },
      mode: { type: 'enum', label: 'Steering Mode', options: ['go-deeper', 'counterpoints', 'steps', 'angle'] },
    },
    capabilitiesRequired: ['local-compute', 'file-text'],
    outputsStateKeys: ['summaryBullets', 'contradiction', 'metrics'],
    supportsProvenance: true,
    description: 'Source-grounded editorial card for anticipated branches and steering chips.',
  },
  {
    id: 'url-synthesis',
    name: 'URL & Document Synthesis',
    origin: 'generated',
    defaultTier: 'canvas',
    triggers: ['http://', 'https://', 'paste', 'article', 'url', 'link'],
    inputSchema: {
      url: { type: 'string', label: 'Source URL' },
      rawText: { type: 'string', label: 'Pasted Text Fallback' },
    },
    capabilitiesRequired: ['network-optional', 'file-text', 'file-csv'],
    outputsStateKeys: ['summaryBullets', 'metrics', 'contradiction', 'citations'],
    supportsProvenance: true,
    description: 'Opt-in DeepSeek extraction with silent JSON repair and inline paste/file fallback.',
  },
];

export function getSubAppManifest(id: string): SubAppManifest | undefined {
  return SUB_APP_REGISTRY.find((m) => m.id === id);
}

export function matchSubAppByPrompt(input: string): SubAppManifest | undefined {
  const normalized = input.trim().toLowerCase();
  if (!normalized) return undefined;
  return SUB_APP_REGISTRY.find((manifest) =>
    manifest.triggers.some((trigger) => normalized.includes(trigger))
  );
}
