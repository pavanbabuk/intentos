import { describe, expect, it } from 'vitest';
import { scopedChipLabel } from '../../components/CommandPill';
import { composeLocalParametricSpec } from '../synthesizer/parametricComposer';

describe('UI trust & focus pass', () => {
  it('scopes steering chips to the active card title', () => {
    expect(scopedChipLabel('Go Deeper', null)).toBe('Go Deeper');
    expect(scopedChipLabel('Go Deeper', 'Mortgage Amortization & Payoff')).toBe(
      'Go Deeper · Mortgage Amortization…'
    );
    expect(scopedChipLabel('Counterpoints', 'Fog Clear')).toBe('Counterpoints · Fog Clear');
  });

  it('labels mortgage numbers as editable examples, not offers', () => {
    const spec = composeLocalParametricSpec('mortgage amortization payoff schedule');
    expect(spec.name).toBe('Mortgage Amortization & Payoff');
    expect(spec.subtitle).toContain('Example numbers');
    expect(spec.subtitle.toLowerCase()).not.toContain('approved');
  });
});
