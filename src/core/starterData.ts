import type { CanvasNode, Citation, Contradiction, EdgeBranch, NodeKind, SynthesisPayload } from './types';
import { DEFAULT_CARD_WIDTH, slugifyBranchKey } from './layout';

let idCounter = 1;
export function nextNodeId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

export const GPU_CITATIONS: Citation[] = [
  {
    id: 'gpu-cit-pricing',
    label: 'List vs. Realized',
    sourceTitle: 'IntentOS Reference Sheet · Cloud H100 Pricing (Q4 Snapshot)',
    url: 'local://reference/h100-pricing-snapshot',
    quote: 'On-demand 8×H100 SXM list rates span $2.49–$4.29/GPU-hr, while managed clusters add 12–28% for InfiniBand storage, NAT gateways, and idle boot padding.',
    note: 'Bundled local reference data — verify against live provider quotes before procurement.',
    isLocalReference: true,
  },
  {
    id: 'gpu-cit-tput',
    label: 'Serving Throughput',
    sourceTitle: 'H100 SXM5 FP8 Continuous Batching Baseline',
    url: 'local://reference/h100-fp8-throughput',
    quote: 'Sustained decode throughput on 70B-class FP8 weights averages 2,400–3,250 tok/s per GPU under realistic KV-cache contention, ~20–30% below peak microbenchmarks.',
    note: 'Illustrative engineering benchmark used for offline modeling.',
    isLocalReference: true,
  },
  {
    id: 'gpu-cit-contra',
    label: 'TCO Variance',
    sourceTitle: 'Dedicated Cluster Utilization Audit',
    url: 'local://reference/cluster-egress-audit',
    quote: 'At 45% utilization, reserved capacity billed 24/7 effectively doubles cost per delivered token versus elastic mid-tier providers despite a 34% lower sticker rate.',
    note: 'Compares committed reservation burn vs. elastic scaling overhead.',
    isLocalReference: true,
  },
  {
    id: 'gpu-cit-kv',
    label: 'Memory Wall',
    sourceTitle: 'HBM3e Bandwidth Envelope Note',
    url: 'local://reference/hbm3e-envelope',
    quote: 'At 3.35 TB/s HBM3e bandwidth, long-context decode quickly becomes memory-bound; tensor parallelism trades NVLink latency for lower time-to-first-token.',
    isLocalReference: true,
  },
];

export const GPU_CONTRADICTION: Contradiction = {
  id: 'gpu-contra-tco',
  headline: 'Headline $/hr contradicts realized TCO by up to 38%',
  summary:
    'Sticker price rankings invert once idle utilization, reserved commitments, and egress/fabric premiums are folded into cost per delivered million tokens.',
  leftLabel: 'Vendor List Sheet',
  leftDetail: 'Highlights 1-year reserved stickers near $1.99–$2.35/GPU-hr assuming near-100% saturation and zero egress.',
  rightLabel: 'Observed Cluster Bill',
  rightDetail: 'At 45–65% real traffic utilization with burst headroom, effective spend climbs 26–38% above headline pricing.',
  citationId: 'gpu-cit-contra',
};

export const BATTERY_CITATIONS: Citation[] = [
  {
    id: 'bat-cit-density',
    label: 'Cell Density',
    sourceTitle: 'EV Chemistry Benchmark Compendium (Local Ref)',
    url: 'local://reference/battery-chemistry-compendium',
    quote: 'Production LFP cells sit around 170–205 Wh/kg at the cell level, while sulfide/oxide solid-state prototypes report 360–460 Wh/kg prior to stack-pressure hardware.',
    isLocalReference: true,
  },
  {
    id: 'bat-cit-cycles',
    label: 'Cycle Retention',
    sourceTitle: 'Calendar & High-C Cycling Summary',
    url: 'local://reference/battery-cycle-aging',
    quote: 'LFP maintains >80% capacity past 3,000 moderate cycles with lower thermal stress; early solid-state cells show tighter sensitivity to high-C dendrite growth and stack pressure drift.',
    isLocalReference: true,
  },
  {
    id: 'bat-cit-cold',
    label: 'Cold Weather',
    sourceTitle: 'Sub-Zero Impedance & Discharge Profile',
    url: 'local://reference/subzero-discharge',
    quote: 'At -15°C, liquid LFP electrolytes lose ~24–32% usable range before preconditioning; solid-state ceramic interfaces require higher internal warmth unless doped with hybrid gels.',
    isLocalReference: true,
  },
  {
    id: 'bat-cit-contra',
    label: 'Pack Penalty',
    sourceTitle: 'Cell-to-Pack Structural Mass Audit',
    url: 'local://reference/cell-to-pack-mass',
    quote: 'Uniaxial compression plates needed by sulfide solid-state stacks trim cell-to-pack mass efficiency by 18–26%, narrowing the pack-level lead over mature CTB LFP architectures.',
    isLocalReference: true,
  },
];

export const BATTERY_CONTRADICTION: Contradiction = {
  id: 'bat-contra-pack',
  headline: 'Lab cell Wh/kg claims diverge sharply from pack-level reality',
  summary:
    'Headline solid-state press releases quote bare cell density, omitting compression frames, thermal buffers, and yield losses required in road-worthy packs.',
  leftLabel: 'Bare Cell Spec',
  leftDetail: 'Reports 420–480 Wh/kg in pouch prototypes under ideal 25°C cycling and lab-bench stack pressure.',
  rightLabel: 'Pack Module Reality',
  rightDetail: 'After housing, compression, and safety margins, commercial pack density settles closer to ~285–335 Wh/kg vs. ~165 Wh/kg LFP.',
  citationId: 'bat-cit-contra',
};

export const CSV_CITATIONS: Citation[] = [
  {
    id: 'csv-cit-sample',
    label: 'Sample Dataset',
    sourceTitle: 'SaaS & Hardware Tier Mix.csv (Built-in)',
    url: 'local://dataset/tier-mix-sample.csv',
    quote: 'Editable local CSV table containing 4 revenue tiers with unit volume, price/unit, direct COGS, and support overhead. Replace anytime by dropping your own .csv file.',
    isLocalReference: true,
  },
  {
    id: 'csv-cit-contra',
    label: 'Hidden Negative Unit',
    sourceTitle: 'Cohort Contribution Variance Check',
    url: 'local://analysis/blended-margin-variance',
    quote: 'Blended gross margin stays healthy (>52%), yet high-touch onboarding on the Starter tier flips negative contribution once attrition crosses 5.5%/qtr.',
    isLocalReference: true,
  },
];

export const CSV_CONTRADICTION: Contradiction = {
  id: 'csv-contra-margin',
  headline: 'Blended contribution hides a negative-margin acquisition tier',
  summary:
    'Enterprise and Pro surpluses mask high support drag in low-ARPU Starter seats—raising churn quickly erodes net cash recovery.',
  leftLabel: 'Blended Rollup',
  leftDetail: 'Topline gross margin looks resilient near 60%+ across the combined unit base.',
  rightLabel: 'Per-Tier Reality',
  rightDetail: 'Direct support + COGS leave Starter units vulnerable to margin inversion when margin shifts turn negative.',
  citationId: 'csv-cit-contra',
};

export function createStarterNode(kind: NodeKind, x = 0, y = 0): CanvasNode {
  const createdAt = Date.now();
  if (kind === 'gpu-compare') {
    return {
      id: nextNodeId('gpu'),
      branchKey: 'starter-gpu-compare',
      kind: 'gpu-compare',
      subAppId: 'core.comparator',
      title: 'H100 cloud pricing diverges once networking & utilization kick in.',
      eyebrow: 'Infrastructure Model · Local Ref',
      x,
      y,
      width: DEFAULT_CARD_WIDTH,
      pinned: false,
      createdAt,
      openedAt: createdAt,
      citations: GPU_CITATIONS,
      contradiction: GPU_CONTRADICTION,
      branches: [
        { branchKey: 'memory-bandwidth-limits', label: 'Memory Bandwidth Limits', kind: 'angle' },
        { branchKey: 'reserved-vs-spot-tco', label: 'Reserved vs. Spot TCO', kind: 'go-deeper' },
        { branchKey: 'fp8-quantization-trade-offs', label: 'FP8 Quantization Trade-offs', kind: 'counterpoints' },
        { branchKey: 'inference-latency-slas', label: 'Inference Latency SLAs', kind: 'angle' },
        { branchKey: 'multi-node-egress-math', label: 'Multi-Node Egress Math', kind: 'steps' },
      ],
    };
  }

  if (kind === 'battery-compare') {
    return {
      id: nextNodeId('bat'),
      branchKey: 'starter-battery-compare',
      kind: 'battery-compare',
      subAppId: 'core.sensitivity',
      title: 'Solid-state leads energy density, while LFP still owns cycle economics.',
      eyebrow: 'Chemistry Comparison · Local Ref',
      x,
      y,
      width: DEFAULT_CARD_WIDTH,
      pinned: false,
      createdAt,
      openedAt: createdAt,
      citations: BATTERY_CITATIONS,
      contradiction: BATTERY_CONTRADICTION,
      branches: [
        { branchKey: 'thermal-runaway-physics', label: 'Thermal Runaway Physics', kind: 'go-deeper' },
        { branchKey: 'stack-pressure-packaging', label: 'Stack Pressure Packaging', kind: 'counterpoints' },
        { branchKey: 'cold-weather-curves', label: 'Cold-Weather Curves', kind: 'angle' },
        { branchKey: 'supply-chain-bottlenecks', label: 'Supply Chain Bottlenecks', kind: 'angle' },
        { branchKey: 'cost-parity-crossover', label: 'Cost Parity Crossover', kind: 'steps' },
      ],
    };
  }

  if (kind === 'csv-simulator') {
    return {
      id: nextNodeId('csv'),
      branchKey: 'starter-csv-simulator',
      kind: 'csv-simulator',
      subAppId: 'core.csv_grid',
      title: 'Interactive unit economics grid — edit rows or drop any local CSV.',
      eyebrow: 'Local CSV / Data Grid',
      x,
      y,
      width: DEFAULT_CARD_WIDTH,
      pinned: false,
      createdAt,
      openedAt: createdAt,
      citations: CSV_CITATIONS,
      contradiction: CSV_CONTRADICTION,
      branches: [
        { branchKey: 'sensitivity-matrix', label: 'Sensitivity Matrix', kind: 'go-deeper' },
        { branchKey: 'churn-cohort-drag', label: 'Churn Cohort Drag', kind: 'counterpoints' },
        { branchKey: 'pricing-tier-stress-test', label: 'Pricing Tier Stress Test', kind: 'angle' },
        { branchKey: 'break-even-scenarios', label: 'Break-even Scenarios', kind: 'steps' },
        { branchKey: 'retention-levers', label: 'Retention Levers', kind: 'angle' },
      ],
    };
  }

  if (kind === 'comparator-matrix') {
    return {
      id: nextNodeId('cmp'),
      branchKey: 'core-comparator-matrix',
      kind: 'comparator-matrix',
      subAppId: 'core.comparator',
      title: 'Comparator Matrix — rank options, URLs, or pasted specs.',
      eyebrow: 'Native Sub-App · core.comparator',
      x,
      y,
      width: DEFAULT_CARD_WIDTH,
      pinned: false,
      createdAt,
      openedAt: createdAt,
      citations: [
        {
          id: 'cmp-cit-local',
          label: 'Matrix Origin',
          sourceTitle: 'Local Comparator Parser & DeepSeek Extractor',
          url: 'local://core/comparator',
          quote: 'Parses markdown tables, bullet metrics, and URL excerpts locally—or via r.jina.ai + DeepSeek strict JSON when an API key is configured.',
          isLocalReference: true,
        },
      ],
      branches: [
        { branchKey: 'matrix-counterpoints', label: 'Hidden Trade-offs', kind: 'counterpoints' },
        { branchKey: 'matrix-steps', label: 'Evaluation Checklist', kind: 'steps' },
      ],
    };
  }

  if (kind === 'sensitivity-sim') {
    return {
      id: nextNodeId('sen'),
      branchKey: 'core-sensitivity-sim',
      kind: 'sensitivity-sim',
      subAppId: 'core.sensitivity',
      title: 'Sensitivity Curve Simulator — live State Bus broadcaster.',
      eyebrow: 'Native Sub-App · core.sensitivity',
      x,
      y,
      width: DEFAULT_CARD_WIDTH,
      pinned: false,
      createdAt,
      openedAt: createdAt,
      citations: [
        {
          id: 'sen-cit-bus',
          label: 'State Bus',
          sourceTitle: 'Typed Pub/Sub State Bus',
          url: 'local://core/state-bus',
          quote: 'Publishes marginShiftBps to Local CSV / Data Grid and visibilityLevel / dehazePreset to Fog Clear in real time.',
          isLocalReference: true,
        },
      ],
      branches: [
        { branchKey: 'sensitivity-stress-notes', label: 'Tail Risk Scenarios', kind: 'counterpoints' },
      ],
    };
  }

  // fog-clear-demo
  return {
    id: nextNodeId('fog'),
    branchKey: 'starter-fog-clear-demo',
    kind: 'fog-clear-demo',
    subAppId: 'core.fog_clear',
    title: 'Optical Fog Clear — code-first canvas reveal simulator.',
    eyebrow: 'Native Sub-App · core.fog_clear',
    x,
    y,
    width: DEFAULT_CARD_WIDTH,
    pinned: false,
    createdAt,
    openedAt: createdAt,
    citations: [],
    branches: [
      { branchKey: 'canvas-compositing-notes', label: 'Compositing Steps', kind: 'steps' },
      { branchKey: 'privacy-camera-boundary', label: 'Local Privacy Boundary', kind: 'go-deeper' },
    ],
  };
}

interface BranchTemplate {
  eyebrow: string;
  title: string;
  payload: SynthesisPayload;
  citations: Citation[];
  nextBranches: EdgeBranch[];
}

const BRANCH_TEMPLATES: Record<string, BranchTemplate> = {
  'memory-bandwidth-limits': {
    eyebrow: 'GPU Branch · Deep Dive',
    title: 'Decode latency hits HBM3e bandwidth long before FLOPs saturate.',
    citations: [
      {
        id: 'mb-1',
        label: 'Roofline Math',
        sourceTitle: 'Transformer Decode Roofline Analysis',
        url: 'local://reference/roofline-decode',
        quote: 'Batch size 1–8 decode reads full model weights from HBM3e per token; arithmetic intensity stays below 40 FLOPs/byte on an H100.',
        isLocalReference: true,
      },
    ],
    payload: {
      subtitle: 'Single-request latency is gated by bytes moved per second, shifting value toward batching and weight quantization.',
      summaryBullets: [
        { text: 'H100 SXM5 delivers 3.35 TB/s HBM3e bandwidth vs. 2.0 TB/s on PCIe variants—a 1.67× headroom gap for large contexts.', citationId: 'mb-1' },
        { text: 'Raising KV-cache reuse (prefix caching) cuts redundant prefill bandwidth by 30–60% for multi-turn workflows.' },
        { text: 'Speculative decoding amortizes weight reads across 2–4 draft tokens per verify step.' },
      ],
      metrics: {
        title: 'Peak Memory Bandwidth',
        direction: 'higher',
        items: [
          { id: 'mb-h100sxm', label: 'H100 SXM5 (80GB)', value: 3.35, unit: 'TB/s', citationId: 'mb-1' },
          { id: 'mb-h100pcie', label: 'H100 PCIe (80GB)', value: 2.0, unit: 'TB/s' },
          { id: 'mb-a100', label: 'A100 SXM (80GB)', value: 2.04, unit: 'TB/s' },
        ],
      },
      contradiction: {
        id: 'mb-contra',
        headline: 'More TFLOPs rarely speed up short-batch decoding',
        summary: 'Upgrading compute without increasing memory bandwidth yields <10% latency gain on interactive chat traffic.',
        leftLabel: 'Peak FP8 FLOPs',
        leftDetail: 'Marketing sheets focus on dense 4 PFLOPs throughput.',
        rightLabel: 'Interactive Latency',
        rightDetail: 'Actual token cadence follows HBM3e GB/s per parameter byte.',
        citationId: 'mb-1',
      },
    },
    nextBranches: [
      { branchKey: 'kv-cache-eviction', label: 'KV-Cache Eviction', kind: 'go-deeper' },
      { branchKey: 'fp8-quantization-trade-offs', label: 'FP8 Quantization Trade-offs', kind: 'counterpoints' },
    ],
  },
  'reserved-vs-spot-tco': {
    eyebrow: 'GPU Branch · Economics',
    title: 'Spot wins below 52% utilization; 1-year reserved wins steady load.',
    citations: [
      {
        id: 'rs-1',
        label: 'Break-even Note',
        sourceTitle: 'Fleet Commitment Sensitivity Model',
        url: 'local://reference/commitment-breakeven',
        quote: 'Checkpoint overhead during preemptions adds 6–11% wasted GPU minutes on spot fleets when interruption rates exceed once per 4 hours.',
        isLocalReference: true,
      },
    ],
    payload: {
      subtitle: 'Preemption retries and checkpoint writes quietly narrow spot savings during peak regional demand.',
      summaryBullets: [
        { text: '1-year reservations drop hourly sticker by ~28–36%, but idle weekends erode effective savings below ~55% average load.', citationId: 'rs-1' },
        { text: 'Hybrid routing—reserved baseline plus spot burst pool—beats pure commitment by 19% across diurnal traffic.' },
      ],
      metrics: {
        title: 'Effective Hourly Rate at 65% Load',
        direction: 'lower',
        items: [
          { id: 'rs-spot', label: 'Spot (w/ 8% retry tax)', value: 2.04, unit: '$/hr', citationId: 'rs-1' },
          { id: 'rs-od', label: 'On-Demand Elastic', value: 2.79, unit: '$/hr' },
          { id: 'rs-res', label: '1-Yr Reserved (amortized)', value: 3.12, unit: '$/hr' },
        ],
      },
    },
    nextBranches: [
      { branchKey: 'multi-node-egress-math', label: 'Multi-Node Egress Math', kind: 'steps' },
      { branchKey: 'inference-latency-slas', label: 'Inference Latency SLAs', kind: 'angle' },
    ],
  },
  'fp8-quantization-trade-offs': {
    eyebrow: 'GPU Branch · Counterpoints',
    title: 'FP8 halves VRAM pressure, but tail accuracy slips on narrow domains.',
    citations: [
      {
        id: 'fp8-1',
        label: 'Accuracy Delta',
        sourceTitle: 'Post-Training Quantization Evaluation',
        url: 'local://reference/fp8-eval-notes',
        quote: 'Average MMLU drift stays under 0.4 points, yet long-context arithmetic and rare-symbol extraction can regress 1.8–3.1 points without calibration data.',
        isLocalReference: true,
      },
    ],
    payload: {
      subtitle: 'Throughput gains look universal until edge-case evals or structured JSON fidelity degrade.',
      summaryBullets: [
        { text: 'Weight + activation FP8 frees ~46% KV-cache headroom, cutting node count in half for 70B models.', citationId: 'fp8-1' },
        { text: 'Always retain BF16 golden evals on citation extraction, math, and strict schema tasks before cutting over.' },
      ],
      contradiction: {
        id: 'fp8-contra',
        headline: 'Aggregate benchmarks mask tail-task regression',
        summary: 'Overall perplexity moves <1%, while structured tool-call failure rates can double without dynamic per-channel scaling.',
        leftLabel: 'General Benchmark',
        leftDetail: 'Reports "lossless FP8" across standard QA suites.',
        rightLabel: 'Production Evals',
        rightDetail: 'Rare-token JSON escaping and long-span numbers degrade first.',
        citationId: 'fp8-1',
      },
    },
    nextBranches: [
      { branchKey: 'memory-bandwidth-limits', label: 'Memory Bandwidth Limits', kind: 'go-deeper' },
      { branchKey: 'eval-checklist', label: 'Quantization Checklist', kind: 'steps' },
    ],
  },
  'inference-latency-slas': {
    eyebrow: 'GPU Branch · Operations',
    title: 'P99 latency breaks first during KV-cache queue spikes.',
    citations: [
      {
        id: 'sla-1',
        label: 'Queueing Curve',
        sourceTitle: 'Tail Latency Under Burst Load',
        url: 'local://reference/p99-queueing',
        quote: 'Moving average utilization from 75% to 90% triples P99 time-to-first-token on mixed short/long prompt pools.',
        isLocalReference: true,
      },
    ],
    payload: {
      subtitle: 'Separate prefill-heavy and decode-heavy workers before attempting aggressive batch packing.',
      summaryBullets: [
        { text: 'P50 stays flat up to ~80% occupancy; P99 climbs steeply past 72% without chunked prefill.', citationId: 'sla-1' },
        { text: 'Cap max prompt tokens per replica or route >16k prompts to a dedicated lane.' },
      ],
      metrics: {
        title: 'Estimated P99 TTFT by Occupancy',
        direction: 'lower',
        items: [
          { id: 'sla-55', label: '55% Occupancy', value: 240, unit: 'ms', citationId: 'sla-1' },
          { id: 'sla-75', label: '75% Occupancy', value: 490, unit: 'ms' },
          { id: 'sla-90', label: '90% Occupancy', value: 1420, unit: 'ms' },
        ],
      },
    },
    nextBranches: [{ branchKey: 'multi-node-egress-math', label: 'Multi-Node Egress Math', kind: 'steps' }],
  },
  'multi-node-egress-math': {
    eyebrow: 'GPU Branch · Just the Steps',
    title: '5-step check to avoid surprise networking and egress charges.',
    citations: [
      {
        id: 'eg-1',
        label: 'Egress Audit',
        sourceTitle: 'Multi-Cloud GPU Bill Breakdown',
        url: 'local://reference/egress-audit',
        quote: 'Cross-AZ KV-cache transfers and checkpoint downloads to object storage frequently exceed 8–14% of monthly GPU spend.',
        isLocalReference: true,
      },
    ],
    payload: {
      subtitle: 'Verify these items before locking in a headline $/GPU-hr rate.',
      summaryBullets: [
        { text: 'Always pin object storage, vector DB, and GPU pool inside the same region and fabric zone.', citationId: 'eg-1' },
      ],
      steps: [
        'Benchmark actual model weights & checkpoint pull size per autoscaling cold start.',
        'Price cross-region egress at $0.05–$0.09/GB for logs, traces, and training shards.',
        'Separate InfiniBand / RoCE surcharge from bare-metal compute rate.',
        'Multiply hourly rate by (1 / expected utilization) instead of assuming 100%.',
        'Include 10% hot standby capacity if SLA targets P99 < 600ms.',
      ],
    },
    nextBranches: [{ branchKey: 'reserved-vs-spot-tco', label: 'Reserved vs. Spot TCO', kind: 'go-deeper' }],
  },
};

export function createBranchNode(params: {
  parent?: CanvasNode;
  label: string;
  branchKey?: string;
  kind?: EdgeBranch['kind'];
  x: number;
  y: number;
}): CanvasNode {
  const { parent, label, kind = 'angle', x, y } = params;
  const branchKey = params.branchKey || slugifyBranchKey(label);
  const template = BRANCH_TEMPLATES[branchKey];

  if (template) {
    return {
      id: nextNodeId('br'),
      branchKey,
      kind: 'synthesis-branch',
      subAppId: 'branch-synthesis',
      title: template.title,
      eyebrow: template.eyebrow,
      x,
      y,
      width: DEFAULT_CARD_WIDTH,
      pinned: false,
      createdAt: Date.now(),
      parentId: parent?.id,
      citations: template.citations,
      contradiction: template.payload.contradiction,
      branches: template.nextBranches,
      payload: template.payload,
    };
  }

  // Dynamic contextual synthesis for any steering chip / branch / local prompt
  const modeLabel =
    kind === 'counterpoints'
      ? 'Counterpoints'
      : kind === 'steps'
      ? 'Just the Steps'
      : kind === 'go-deeper'
      ? 'Deep Dive'
      : 'Related Angle';

  const parentTopic = parent ? parent.title.slice(0, 60) : 'Current workspace';
  const citId = `cit-${branchKey.slice(0, 12)}`;
  const citation: Citation = {
    id: citId,
    label: 'Local Brief',
    sourceTitle: `${modeLabel} · ${parent?.eyebrow || 'Local Analysis'}`,
    url: `local://branch/${branchKey}`,
    quote: `Synthesized locally from active context "${parentTopic}" with zero external network calls.`,
    isLocalReference: true,
  };

  const payload: SynthesisPayload =
    kind === 'steps'
      ? {
          subtitle: `Actionable checklist derived locally for "${label}".`,
          originNote: 'Local mode — add a DeepSeek key to enrich from live sources.',
          summaryBullets: [
            { text: `Focus sequence tailored around ${label} inside ${parentTopic}.`, citationId: citId },
          ],
          steps: [
            `Isolate the single primary variable affecting ${label.toLowerCase()}.`,
            'Baseline current metrics before adjusting commitment or architecture.',
            'Test worst-case sensitivity (±25% assumptions) inside the active simulator.',
            'Log contradicting vendor claims with explicit inline provenance.',
            'Export workspace JSON once decision criteria converge.',
          ],
        }
      : kind === 'counterpoints'
      ? {
          subtitle: `Challenging core assumptions around "${label}" before committing.`,
          originNote: 'Local structured critique — no API key required.',
          summaryBullets: [
            { text: `Primary thesis assumes linear scaling; real bottlenecks around ${label.toLowerCase()} typically compound non-linearly.`, citationId: citId },
            { text: 'Benchmark claims often reflect peak warm-state runs rather than sustained operational variance.' },
            { text: 'Hidden integration costs (switching, egress, maintenance) reverse marginal advantages.' },
          ],
          contradiction: {
            id: `contra-${branchKey}`,
            headline: `Optimistic projection vs. operational drag (${label})`,
            summary: 'Headline numbers frequently exclude edge-case overhead that dominates real-world ownership.',
            leftLabel: 'Nominal Case',
            leftDetail: 'Assumes smooth utilization, minimal friction, and ideal input quality.',
            rightLabel: 'Stress Case',
            rightDetail: 'Accounts for variance, retries, tail events, and real-world constraints.',
            citationId: citId,
          },
        }
      : {
          subtitle: `Focused breakdown exploring "${label}" alongside your active card.`,
          originNote: 'Generated 100% locally — paste text, drop CSV, or connect DeepSeek for live extraction.',
          summaryBullets: [
            { text: `Examines how ${label} shifts rankings, risk profile, and break-even thresholds.`, citationId: citId },
            { text: 'Compare adjacent branches side-by-side or pin this node to protect it from safe auto-pruning.' },
            { text: 'Drop a .csv, .md, or .txt file directly onto the Command Pill to ground this branch with your own data.' },
          ],
          metrics: {
            title: 'Relative Leverage Factors',
            direction: 'higher',
            items: [
              { id: `${branchKey}-1`, label: 'Direct Cost Impact', value: 78, unit: 'idx', citationId: citId },
              { id: `${branchKey}-2`, label: 'Execution Certainty', value: 64, unit: 'idx' },
              { id: `${branchKey}-3`, label: 'Downside Resilience', value: 71, unit: 'idx' },
            ],
          },
        };

  return {
    id: nextNodeId('syn'),
    branchKey,
    kind: 'synthesis-branch',
    subAppId: 'branch-synthesis',
    title: `${label}`,
    eyebrow: `Branch · ${modeLabel}`,
    x,
    y,
    width: DEFAULT_CARD_WIDTH,
    pinned: false,
    createdAt: Date.now(),
    parentId: parent?.id,
    citations: [citation],
    contradiction: payload.contradiction,
    branches: [
      { branchKey: slugifyBranchKey(`${label}-counterpoints`), label: `${label} Risks`, kind: 'counterpoints' },
      { branchKey: slugifyBranchKey(`${label}-steps`), label: `${label} Steps`, kind: 'steps' },
    ],
    payload,
  };
}
