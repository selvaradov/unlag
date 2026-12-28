import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultInput, planToReplace, rememberPlan, writeInput } from '../src/ui/state.ts';
import { replaceMessage } from '../src/ui/replacePlan.ts';
import { oaxaca, viaHouston } from './journeys.ts';

const current = writeInput(oaxaca);
const other = writeInput(viaHouston);

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => kept.set(k, v),
  });
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 28) });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('opening a link', () => {
  it('asks when it would replace a different plan that is still running', () => {
    rememberPlan(current);
    expect(planToReplace(other)).toBe(current);
  });

  it('does not ask without a plan, for the same plan, or once the old one has ended', () => {
    expect(planToReplace(other)).toBeNull();
    rememberPlan(current);
    // The same plan with its optional values left out.
    expect(planToReplace(current.replace('&twake=', '').replace('&rest=3', ''))).toBeNull();
    vi.setSystemTime(Date.UTC(2027, 1, 1));
    expect(planToReplace(other)).toBeNull();
  });

  it('never lets the example replace a plan', () => {
    const example = writeInput(defaultInput());
    rememberPlan(current);
    rememberPlan(example);
    expect(planToReplace(other)).toBe(current);
    expect(planToReplace(example)).toBeNull();
  });
});

describe('the question', () => {
  it('names both trips, or says that only the details differ', () => {
    expect(replaceMessage(oaxaca, viaHouston)).toMatch(
      /^You have London to .+, 3 January\. This link is .+, 11 January\.$/,
    );
    expect(replaceMessage(oaxaca, { ...oaxaca, melatonin: false })).toContain('same trip');
  });
});
