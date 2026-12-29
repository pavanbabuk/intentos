import type {
  MetricBarItem,
  ParametricFormulaKind,
  ParametricToolSpec,
} from '../types';
import { slugifyBranchKey } from '../layout';

const VALID_FORMULAS = new Set<ParametricFormulaKind>([
  'amortization',
  'runway',
  'decision_weights',
  'hydration',
  'compound_growth',
]);

export interface ValidationResult {
  ok: boolean;
  spec?: ParametricToolSpec;
  errors: string[];
}

function isSafeUrl(url: string): boolean {
  return /^(https?:\/\/|local:\/\/)/i.test(url.trim());
}

/**
 * Strict runtime validator for Tier A ParametricToolSpec JSON.
 * Rejects invalid primitive types, non-finite numbers, min >= max,
 * duplicate slider IDs, oversized arrays, and unsafe URLs.
 */
export function validateParametricToolSpec(raw: unknown): ValidationResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { ok: false, errors: ['Spec must be a non-null JSON object'] };
  }
  const obj = raw as Record<string, unknown>;

  if (obj.schemaVersion !== 1) errors.push('schemaVersion must equal 1');
  if (typeof obj.id !== 'string' || !obj.id.trim()) errors.push('id must be a non-empty string');
  if (typeof obj.name !== 'string' || !obj.name.trim()) errors.push('name must be a non-empty string');
  if (typeof obj.subtitle !== 'string' || !obj.subtitle.trim()) errors.push('subtitle must be a non-empty string');
  if (typeof obj.formulaKind !== 'string' || !VALID_FORMULAS.has(obj.formulaKind as ParametricFormulaKind)) {
    errors.push(`formulaKind must be one of: ${Array.from(VALID_FORMULAS).join(', ')}`);
  }

  if (!Array.isArray(obj.sliders) || obj.sliders.length < 1 || obj.sliders.length > 6) {
    errors.push('sliders must be an array of 1 to 6 slider specs');
  } else {
    const seen = new Set<string>();
    obj.sliders.forEach((s, i) => {
      if (!s || typeof s !== 'object') {
        errors.push(`sliders[${i}] must be an object`);
        return;
      }
      const sl = s as Record<string, unknown>;
      if (typeof sl.id !== 'string' || !sl.id.trim()) errors.push(`sliders[${i}].id invalid`);
      else if (seen.has(sl.id)) errors.push(`duplicate slider id "${sl.id}"`);
      else seen.add(sl.id);
      if (typeof sl.label !== 'string' || !sl.label.trim()) errors.push(`sliders[${i}].label invalid`);
      if (typeof sl.min !== 'number' || !Number.isFinite(sl.min)) errors.push(`sliders[${i}].min must be finite number`);
      if (typeof sl.max !== 'number' || !Number.isFinite(sl.max)) errors.push(`sliders[${i}].max must be finite number`);
      if (typeof sl.min === 'number' && typeof sl.max === 'number' && sl.min >= sl.max) {
        errors.push(`sliders[${i}] min must be strictly less than max`);
      }
      if (typeof sl.step !== 'number' || !Number.isFinite(sl.step) || sl.step <= 0) {
        errors.push(`sliders[${i}].step must be positive finite number`);
      }
      if (
        typeof sl.defaultValue !== 'number' ||
        !Number.isFinite(sl.defaultValue) ||
        (typeof sl.min === 'number' && sl.defaultValue < sl.min) ||
        (typeof sl.max === 'number' && sl.defaultValue > sl.max)
      ) {
        errors.push(`sliders[${i}].defaultValue must fall within [min, max]`);
      }
    });
  }

  if (!obj.curve || typeof obj.curve !== 'object') {
    errors.push('curve spec is required');
  } else {
    const c = obj.curve as Record<string, unknown>;
    if (typeof c.title !== 'string' || !c.title.trim()) errors.push('curve.title required');
    if (typeof c.primaryLabel !== 'string' || !c.primaryLabel.trim()) errors.push('curve.primaryLabel required');
  }

  if (!obj.comparator || typeof obj.comparator !== 'object') {
    errors.push('comparator spec is required');
  } else {
    const cmp = obj.comparator as Record<string, unknown>;
    if (typeof cmp.title !== 'string' || !cmp.title.trim()) errors.push('comparator.title required');
    if (cmp.direction !== 'higher' && cmp.direction !== 'lower') {
      errors.push('comparator.direction must be "higher" or "lower"');
    }
    if (!Array.isArray(cmp.labels) || cmp.labels.length < 2 || cmp.labels.length > 5) {
      errors.push('comparator.labels must have 2 to 5 labels');
    }
  }

  if (!Array.isArray(obj.checklist) || obj.checklist.length < 1 || obj.checklist.length > 8) {
    errors.push('checklist must have 1 to 8 items');
  }

  if (!obj.tradeOffDiff || typeof obj.tradeOffDiff !== 'object') {
    errors.push('tradeOffDiff is required');
  } else {
    const td = obj.tradeOffDiff as Record<string, unknown>;
    if (typeof td.headline !== 'string' || !td.headline.trim()) errors.push('tradeOffDiff.headline required');
    if (typeof td.leftLabel !== 'string' || typeof td.rightLabel !== 'string') {
      errors.push('tradeOffDiff leftLabel/rightLabel required');
    }
  }

  if (!Array.isArray(obj.provenance)) {
    errors.push('provenance must be an array');
  } else {
    obj.provenance.forEach((cit, i) => {
      if (!cit || typeof cit !== 'object') {
        errors.push(`provenance[${i}] invalid`);
        return;
      }
      const c = cit as Record<string, unknown>;
      if (typeof c.url === 'string' && !isSafeUrl(c.url)) {
        errors.push(`provenance[${i}].url uses unsupported protocol`);
      }
    });
  }

  if (!Array.isArray(obj.triggers) || obj.triggers.length < 1) {
    errors.push('triggers must be a non-empty array of strings');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, spec: obj as unknown as ParametricToolSpec, errors: [] };
}

function extractTriggersFromQuery(query: string): string[] {
  const stop = new Set([
    'a', 'an', 'the', 'to', 'of', 'for', 'and', 'or', 'in', 'on', 'at', 'with', 'my', 'me', 'is', 'are', 'how', 'what', 'best', 'build', 'make', 'create', 'tool', 'calculator', 'app',
  ]);
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stop.has(t));
  const fullPhrase = query.trim().toLowerCase().slice(0, 48);
  return Array.from(new Set([fullPhrase, ...tokens.slice(0, 6)]));
}

/**
 * Deterministic offline Tier A ParametricToolSpec generator (zero API key required).
 * Handles mortgage/loan break-even, runway/burn, weighted decision checklist,
 * sourdough hydration, and general parametric trade-off models.
 */
export function composeLocalParametricSpec(query: string): ParametricToolSpec {
  const q = query.trim().toLowerCase();
  const slug = slugifyBranchKey(query) || 'custom-tool';
  const triggers = extractTriggersFromQuery(query);

  if (/\b(mortgage|loan|refinance|interest|apr|amortiz|house|home)\b/.test(q)) {
    const rateMatch = q.match(/(\d+(?:\.\d+)?)\s*%/);
    const defaultRate = rateMatch ? Math.min(12, Math.max(2, Number(rateMatch[1]))) : 6.5;
    const mortgageTitle = /\bamortiz/.test(q)
      ? 'Mortgage Amortization & Payoff'
      : /\brefinanc/.test(q)
      ? 'Mortgage Refinance Break-Even'
      : /\b(loan|apr)\b/.test(q) && !/\bmortgage\b/.test(q)
      ? 'Loan Amortization & Break-Even'
      : 'Mortgage & Loan Break-Even';
    return {
      schemaVersion: 1,
      id: `gen.mortgage-${slug.slice(0, 24)}`,
      name: mortgageTitle,
      subtitle: 'Example numbers — drag the sliders to match your loan. Compare monthly payment, extra-principal payoff, and lifetime interest.',
      formulaKind: 'amortization',
      triggers: Array.from(new Set([...triggers, 'mortgage', 'loan', 'break-even', 'interest'])),
      sliders: [
        { id: 'principal', label: 'Loan Principal', min: 100, max: 1200, step: 25, defaultValue: 450, prefix: '$', unit: 'k' },
        { id: 'rate', label: 'Interest Rate', min: 2, max: 12, step: 0.1, defaultValue: defaultRate, unit: '%' },
        { id: 'termYears', label: 'Term Length', min: 10, max: 30, step: 5, defaultValue: 30, unit: ' yrs' },
        { id: 'extraMonthly', label: 'Extra / Month', min: 0, max: 2000, step: 100, defaultValue: 300, prefix: '$' },
      ],
      curve: {
        title: 'Remaining Balance Trajectory',
        primaryLabel: 'With Extra Payment',
        secondaryLabel: 'Baseline Schedule',
        unitPrefix: '$',
        unitSuffix: 'k',
      },
      comparator: {
        title: 'Total Interest Paid by Strategy',
        direction: 'lower',
        labels: ['With Extra Principal', 'Baseline Term', '15-Yr Refi Est.'],
        unit: 'k',
      },
      checklist: [
        'Confirm lender allows penalty-free principal curtailment.',
        'Compare after-tax mortgage yield against liquid T-bill return.',
        'Include escrow insurance & property tax before locking budget.',
        'Verify refinance closing costs pay back inside expected hold period.',
      ],
      tradeOffDiff: {
        id: `td-${slug}`,
        headline: 'Extra principal lowers lifetime interest but reduces liquidity',
        summary: 'Prepaying a fixed mortgage locks equity in the house, while keeping cash liquid offers flexibility during rate shifts.',
        leftLabel: 'Pay Down Early',
        leftDetail: 'Guaranteed risk-free return equal to the loan APR.',
        rightLabel: 'Keep Liquid',
        rightDetail: 'Preserves emergency buffer and optionality to invest or refinance.',
        citationId: `prov-${slug}`,
      },
      provenance: [
        {
          id: `prov-${slug}`,
          label: 'Amortization Math',
          sourceTitle: 'Local Fixed-Rate Amortization Formula',
          url: 'local://synthesizer/amortization',
          quote: 'Calculated deterministically on-device using standard monthly compounding: M = P[r(1+r)^n]/[(1+r)^n−1].',
          isLocalReference: true,
        },
      ],
    };
  }

  if (/\b(runway|burn|startup|cash|treasury|headcount|saas burn)\b/.test(q)) {
    return {
      schemaVersion: 1,
      id: `gen.runway-${slug.slice(0, 24)}`,
      name: 'Startup Runway & Burn Calculator',
      subtitle: 'Model cash balance exhaustion across monthly burn, revenue offset, and growth rate.',
      formulaKind: 'runway',
      triggers: Array.from(new Set([...triggers, 'runway', 'burn', 'startup', 'cash'])),
      sliders: [
        { id: 'cash', label: 'Cash on Hand', min: 100, max: 5000, step: 50, defaultValue: 1200, prefix: '$', unit: 'k' },
        { id: 'burn', label: 'Gross Monthly Burn', min: 20, max: 400, step: 5, defaultValue: 95, prefix: '$', unit: 'k' },
        { id: 'rev', label: 'Monthly Revenue', min: 0, max: 300, step: 5, defaultValue: 32, prefix: '$', unit: 'k' },
        { id: 'growth', label: 'MoM Rev Growth', min: 0, max: 25, step: 1, defaultValue: 8, unit: '%' },
      ],
      curve: {
        title: '18-Month Cash Balance Runway',
        primaryLabel: 'With Revenue Growth',
        secondaryLabel: 'Flat Revenue',
        unitPrefix: '$',
        unitSuffix: 'k',
      },
      comparator: {
        title: 'Months of Runway by Case',
        direction: 'higher',
        labels: ['Base Growth Case', 'Flat Revenue', 'Conservative (-20% Rev)'],
        unit: 'mo',
      },
      checklist: [
        'Start fundraising outreach 6 months before cash dips below threshold.',
        'Separate fixed payroll commitments from pauseable experiment spend.',
        'Stress-test 0% revenue growth alongside delayed enterprise receivables.',
      ],
      tradeOffDiff: {
        id: `td-${slug}`,
        headline: 'Faster hiring burns runway faster than early revenue compounds',
        summary: 'Adding fixed burn shifts default-alive date nonlinearly if sales cycles slip by even 60 days.',
        leftLabel: 'Growth Investment',
        leftDetail: 'Accelerates roadmap & GTM bets while shortening cash buffer.',
        rightLabel: 'Default-Alive Buffer',
        rightDetail: 'Buys iteration cycles at the cost of slower feature velocity.',
        citationId: `prov-${slug}`,
      },
      provenance: [
        {
          id: `prov-${slug}`,
          label: 'Runway Model',
          sourceTitle: 'Local Cash-Burn Projection',
          url: 'local://synthesizer/runway',
          quote: 'Deterministic monthly balance stepping: cash[t+1] = max(0, cash[t] - burn + rev * (1 + g)^t).',
          isLocalReference: true,
        },
      ],
    };
  }

  if (/\b(sourdough|bread|hydration|flour|baking|dough|recipe)\b/.test(q)) {
    return {
      schemaVersion: 1,
      id: `gen.hydration-${slug.slice(0, 24)}`,
      name: 'Sourdough Hydration & Baker’s % Tool',
      subtitle: 'Dial flour blend, water hydration, starter inoculation, and bulk fermentation balance.',
      formulaKind: 'hydration',
      triggers: Array.from(new Set([...triggers, 'sourdough', 'hydration', 'bread', 'recipe'])),
      sliders: [
        { id: 'flourG', label: 'Total Flour', min: 300, max: 1500, step: 50, defaultValue: 500, unit: 'g' },
        { id: 'hydration', label: 'Water Hydration', min: 58, max: 88, step: 1, defaultValue: 74, unit: '%' },
        { id: 'starter', label: 'Levain %', min: 10, max: 30, step: 1, defaultValue: 20, unit: '%' },
        { id: 'tempF', label: 'Room Temp', min: 65, max: 84, step: 1, defaultValue: 74, unit: '°F' },
      ],
      curve: {
        title: 'Estimated Bulk Fermentation Rise',
        primaryLabel: 'Selected Temp',
        secondaryLabel: 'Cooler Control (68°F)',
        unitSuffix: '%',
      },
      comparator: {
        title: 'Formula Breakdown (Baker’s Weight)',
        direction: 'higher',
        labels: ['Flour Weight', 'Water Weight', 'Starter Weight'],
        unit: 'g',
      },
      checklist: [
        'Autolyse flour + water 45 min before folding in salt and levain.',
        'Target 40–60% aliquot rise before cold retard at 38°F.',
        'Adjust water down 3–5% when using lower-protein all-purpose flour.',
        'Preheat Dutch oven thoroughly to 475°F for strong oven spring.',
      ],
      tradeOffDiff: {
        id: `td-${slug}`,
        headline: 'Higher hydration opens crumb but demands stronger gluten handling',
        summary: 'Past 78% hydration, extensible dough spreads flat unless flour protein exceeds ~12.5% and coil folds stay crisp.',
        leftLabel: 'High Hydration (78–85%)',
        leftDetail: 'Custardy, lacy open crumb with trickier shaping.',
        rightLabel: 'Balanced (68–74%)',
        rightDetail: 'Reliable ear, tall loaf height, and forgiving handling.',
        citationId: `prov-${slug}`,
      },
      provenance: [
        {
          id: `prov-${slug}`,
          label: 'Baker’s Math',
          sourceTitle: 'Local Baker’s Percentage Calculator',
          url: 'local://synthesizer/bakers-math',
          quote: 'All ingredient weights are computed as exact percentages of total flour mass (100% basis) locally.',
          isLocalReference: true,
        },
      ],
    };
  }

  // General Weighted Decision Checklist (covers hiring, strategy, travel, and unmapped intents)
  const cleanLabel = query.trim().length > 42 ? `${query.trim().slice(0, 42)}…` : query.trim();
  const isDecision = /\b(decision|checklist|hiring|hire|choose|weighted|plan|roadmap|priority)\b/.test(q);
  return {
    schemaVersion: 1,
    id: `gen.decision-${slug.slice(0, 24)}`,
    name: isDecision ? `Decision Matrix: ${cleanLabel}` : `Custom Brief: ${cleanLabel}`,
    subtitle: 'Made on this device — adjust the weights, score your options, and pin it to keep it.',
    formulaKind: isDecision ? 'decision_weights' : 'compound_growth',
    triggers,
    sliders: [
      { id: 'impact', label: 'Impact Weight', min: 10, max: 100, step: 5, defaultValue: 75, unit: '%' },
      { id: 'effort', label: 'Effort Sensitivity', min: 10, max: 100, step: 5, defaultValue: 45, unit: '%' },
      { id: 'risk', label: 'Risk Tolerance', min: 10, max: 100, step: 5, defaultValue: 60, unit: '%' },
    ],
    curve: {
      title: 'Confidence Trajectory Across Horizon',
      primaryLabel: 'Weighted Path',
      secondaryLabel: 'Conservative Baseline',
      unitSuffix: ' idx',
    },
    comparator: {
      title: 'Weighted Option Scores',
      direction: 'higher',
      labels: ['Balanced Option', 'High-Impact Bet', 'Low-Risk Default'],
      unit: 'pts',
    },
    checklist: [
      'Define one hard pass/fail constraint before comparing options.',
      'Validate the riskiest assumption with a reversible 1-week trial.',
      'Record dissenting viewpoints inside the trade-off banner below.',
      'Pin or save locally if you plan to reuse this framework.',
    ],
    tradeOffDiff: {
      id: `td-${slug}`,
      headline: 'Speed of decision vs. completeness of evidence',
      summary: 'Weighted scoring removes bias, yet over-weighting unverified estimates can produce false precision.',
      leftLabel: 'Act on Signal',
      leftDetail: 'Captures learning early on reversible two-way doors.',
      rightLabel: 'Wait for Proof',
      rightDetail: 'Protects downside on costly one-way commitments.',
      citationId: `prov-${slug}`,
    },
    provenance: [
      {
        id: `prov-${slug}`,
        label: 'Local Composer',
        sourceTitle: 'IntentOS Tier A Parametric Composer',
        url: 'local://synthesizer/tier-a-composer',
        quote: `Composed locally using validated IntentOS primitives for "${query.trim().slice(0, 80)}" with zero external calls.`,
        isLocalReference: true,
      },
    ],
  };
}

/**
 * Pure deterministic formula evaluator (NO eval / new Function).
 */
export function evaluateParametricSpec(
  spec: ParametricToolSpec,
  values: Record<string, number>
): {
  headlineValue: string;
  headlineLabel: string;
  curvePoints: Array<{ xLabel: string; primary: number; secondary?: number }>;
  barItems: MetricBarItem[];
} {
  const get = (id: string, fallback = 0) => {
    if (typeof values[id] === 'number' && Number.isFinite(values[id])) return values[id];
    const s = spec.sliders.find((sl) => sl.id === id);
    return s ? s.defaultValue : fallback;
  };

  if (spec.formulaKind === 'amortization') {
    const P = get('principal', 450) * 1000;
    const r = get('rate', 6.5) / 100 / 12;
    const n = get('termYears', 30) * 12;
    const extra = get('extraMonthly', 300);

    const payment = r > 0 ? (P * (r * Math.pow(1 + r, n))) / (Math.pow(1 + r, n) - 1) : P / n;
    const totalBaseInterest = Math.max(0, payment * n - P);

    let balExtra = P;
    let totalExtraInterest = 0;
    let balBase = P;
    const pts: Array<{ xLabel: string; primary: number; secondary: number }> = [];
    const totalYears = Math.max(10, Math.round(n / 12));
    const sampleStep = Math.max(1, Math.round(totalYears / 6));

    for (let m = 0; m <= n; m += 1) {
      if (m % (sampleStep * 12) === 0 || m === n) {
        pts.push({
          xLabel: `Y${Math.round(m / 12)}`,
          primary: Number((balExtra / 1000).toFixed(1)),
          secondary: Number((balBase / 1000).toFixed(1)),
        });
      }
      if (balExtra > 0) {
        const interest = balExtra * r;
        totalExtraInterest += interest;
        balExtra = Math.max(0, balExtra - (payment + extra - interest));
      }
      if (balBase > 0) {
        const interestB = balBase * r;
        balBase = Math.max(0, balBase - (payment - interestB));
      }
    }

    const refi15Rate = Math.max(0.01, (get('rate', 6.5) - 0.65) / 100 / 12);
    const pay15 = (P * (refi15Rate * Math.pow(1 + refi15Rate, 180))) / (Math.pow(1 + refi15Rate, 180) - 1);
    const int15 = Math.max(0, pay15 * 180 - P);

    return {
      headlineValue: `$${Math.round(payment + extra).toLocaleString()}/mo`,
      headlineLabel: 'Monthly Outlay (incl. extra)',
      curvePoints: pts,
      barItems: [
        { id: 'bar-extra', label: spec.comparator.labels[0] || 'Extra Principal', value: Number((totalExtraInterest / 1000).toFixed(1)), unit: 'k', displayValue: `$${Math.round(totalExtraInterest / 1000)}k` },
        { id: 'bar-base', label: spec.comparator.labels[1] || 'Baseline Term', value: Number((totalBaseInterest / 1000).toFixed(1)), unit: 'k', displayValue: `$${Math.round(totalBaseInterest / 1000)}k` },
        { id: 'bar-15', label: spec.comparator.labels[2] || '15-Yr Refi Est.', value: Number((int15 / 1000).toFixed(1)), unit: 'k', displayValue: `$${Math.round(int15 / 1000)}k` },
      ],
    };
  }

  if (spec.formulaKind === 'runway') {
    const cash0 = get('cash', 1200);
    const burn = get('burn', 95);
    const rev0 = get('rev', 32);
    const g = get('growth', 8) / 100;

    const simRunway = (growthRate: number, revMult = 1) => {
      let c = cash0;
      let r = rev0 * revMult;
      for (let m = 1; m <= 60; m += 1) {
        c = c - burn + r;
        r *= 1 + growthRate;
        if (c <= 0) return m;
      }
      return 60;
    };

    const pts = [];
    let cG = cash0;
    let cF = cash0;
    let rG = rev0;
    for (let m = 0; m <= 18; m += 3) {
      pts.push({
        xLabel: `M${m}`,
        primary: Number(Math.max(0, cG).toFixed(0)),
        secondary: Number(Math.max(0, cF).toFixed(0)),
      });
      for (let s = 0; s < 3; s += 1) {
        cG = Math.max(0, cG - burn + rG);
        rG *= 1 + g;
        cF = Math.max(0, cF - burn + rev0);
      }
    }

    const baseMonths = simRunway(g, 1);
    const flatMonths = simRunway(0, 1);
    const consMonths = simRunway(g * 0.4, 0.8);
    return {
      headlineValue: baseMonths >= 60 ? '60+ mo' : `${baseMonths} mo`,
      headlineLabel: 'Projected Cash Runway',
      curvePoints: pts,
      barItems: [
        { id: 'rw-g', label: spec.comparator.labels[0] || 'Base Growth', value: baseMonths, unit: 'mo', displayValue: baseMonths >= 60 ? '60+ mo' : `${baseMonths} mo` },
        { id: 'rw-f', label: spec.comparator.labels[1] || 'Flat Revenue', value: flatMonths, unit: 'mo', displayValue: flatMonths >= 60 ? '60+ mo' : `${flatMonths} mo` },
        { id: 'rw-c', label: spec.comparator.labels[2] || 'Conservative', value: consMonths, unit: 'mo', displayValue: consMonths >= 60 ? '60+ mo' : `${consMonths} mo` },
      ],
    };
  }

  if (spec.formulaKind === 'hydration') {
    const flour = get('flourG', 500);
    const hyd = get('hydration', 74) / 100;
    const lev = get('starter', 20) / 100;
    const temp = get('tempF', 74);

    const water = Math.round(flour * hyd);
    const starter = Math.round(flour * lev);
    const speed = Math.max(0.5, (temp - 58) / 16);

    const pts = [0, 1, 2, 3, 4, 5, 6].map((hr) => ({
      xLabel: `${hr}h`,
      primary: Math.round(Math.min(100, hr * 12 * speed * (0.85 + lev))),
      secondary: Math.round(Math.min(100, hr * 8 * (0.85 + lev))),
    }));

    return {
      headlineValue: `${Math.round(hyd * 100)}% hydration`,
      headlineLabel: `${flour + water + starter}g total dough weight`,
      curvePoints: pts,
      barItems: [
        { id: 'hd-f', label: spec.comparator.labels[0] || 'Flour', value: flour, unit: 'g' },
        { id: 'hd-w', label: spec.comparator.labels[1] || 'Water', value: water, unit: 'g' },
        { id: 'hd-s', label: spec.comparator.labels[2] || 'Starter', value: starter, unit: 'g' },
      ],
    };
  }

  // decision_weights & compound_growth
  const vals = spec.sliders.map((s) => get(s.id, s.defaultValue));
  const impact = vals[0] ?? 70;
  const effort = vals[1] ?? 45;
  const risk = vals[2] ?? 60;

  const balanced = Math.round(Math.min(100, impact * 0.55 + (100 - effort) * 0.25 + risk * 0.2));
  const bold = Math.round(Math.min(100, impact * 0.78 + (100 - risk) * 0.12));
  const safe = Math.round(Math.min(100, (100 - effort) * 0.45 + risk * 0.35 + 22));

  const pts = ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6'].map((lbl, i) => ({
    xLabel: lbl,
    primary: Math.round(balanced * (0.72 + i * 0.095)),
    secondary: Math.round(safe * (0.78 + i * 0.055)),
  }));

  return {
    headlineValue: `${Math.max(balanced, bold, safe)} / 100`,
    headlineLabel: 'Top Weighted Score',
    curvePoints: pts,
    barItems: [
      { id: 'dc-bal', label: spec.comparator.labels[0] || 'Balanced Option', value: balanced, unit: 'pts' },
      { id: 'dc-bold', label: spec.comparator.labels[1] || 'High-Impact Bet', value: bold, unit: 'pts' },
      { id: 'dc-safe', label: spec.comparator.labels[2] || 'Low-Risk Default', value: safe, unit: 'pts' },
    ],
  };
}

/**
 * Opt-in DeepSeek generator producing a schema-validated ParametricToolSpec
 * with 1 silent repair retry and deterministic local fallback.
 */
export async function generateParametricSpecWithDeepSeek(params: {
  query: string;
  apiKey: string;
  signal?: AbortSignal;
}): Promise<{ spec: ParametricToolSpec; usedRepairRetry: boolean; usedFallback: boolean }> {
  const { query, apiKey, signal } = params;
  const endpoint = 'https://api.deepseek.com/chat/completions';

  const systemPrompt = `You compose strict JSON specs for IntentOS Tier A interactive micro-apps.
Return ONLY valid JSON matching:
{
  "schemaVersion": 1,
  "id": "gen.<slug>",
  "name": string,
  "subtitle": string,
  "formulaKind": "amortization"|"runway"|"decision_weights"|"hydration"|"compound_growth",
  "sliders": [{"id": string, "label": string, "min": number, "max": number, "step": number, "defaultValue": number, "unit"?: string, "prefix"?: string}] (1-4 sliders),
  "curve": {"title": string, "primaryLabel": string, "secondaryLabel"?: string, "unitPrefix"?: string, "unitSuffix"?: string},
  "comparator": {"title": string, "direction": "higher"|"lower", "labels": [string, string, string], "unit": string},
  "checklist": [string, string, string],
  "tradeOffDiff": {"id": string, "headline": string, "summary": string, "leftLabel": string, "leftDetail": string, "rightLabel": string, "rightDetail": string},
  "provenance": [{"id": "prov-1", "label": string, "sourceTitle": string, "url": "local://deepseek-tier-a", "quote": string}],
  "triggers": [string, string, string]
}`;

  const invoke = async (userContent: string) => {
    const res = await fetch(endpoint, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        temperature: 0.25,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
      }),
    });
    if (!res.ok) throw new Error(`DeepSeek HTTP ${res.status}`);
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    return json.choices?.[0]?.message?.content || '';
  };

  try {
    const first = await invoke(`Compose a parametric tool for: "${query}"`);
    let parsed: unknown;
    try {
      parsed = JSON.parse(first);
    } catch {
      parsed = null;
    }
    const v1 = validateParametricToolSpec(parsed);
    if (v1.ok && v1.spec) {
      return { spec: v1.spec, usedRepairRetry: false, usedFallback: false };
    }

    // 1 silent repair retry passing schema errors
    const repairedRaw = await invoke(
      `Repair this JSON so it passes validation.\nErrors: ${v1.errors.join('; ')}\nRaw:\n${first.slice(0, 6000)}`
    );
    const v2 = validateParametricToolSpec(JSON.parse(repairedRaw));
    if (v2.ok && v2.spec) {
      return { spec: v2.spec, usedRepairRetry: true, usedFallback: false };
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
  }

  return {
    spec: composeLocalParametricSpec(query),
    usedRepairRetry: false,
    usedFallback: true,
  };
}
