import { describe, it, expect, vi, beforeEach } from 'vitest';
import { computeCost, CostTracker, BudgetExceededError, type PricingTable, type BudgetAlert } from '../src/index';

// Made-up prices, dollars per million tokens.
const PRICING: PricingTable = {
  small: { inputPerMillion: 1, outputPerMillion: 4, cachedInputPerMillion: 0.1 },
  large: { inputPerMillion: 10, outputPerMillion: 40 },
};

describe('L1 · cost from usage and pricing', () => {
  it('charges input and output at their own rates', () => {
    expect(computeCost({ model: 'small', inputTokens: 1_000_000, outputTokens: 0 }, PRICING)).toBeCloseTo(1);
    expect(computeCost({ model: 'small', inputTokens: 2_000, outputTokens: 500 }, PRICING)).toBeCloseTo(0.004);
    expect(computeCost({ model: 'large', inputTokens: 0, outputTokens: 0 }, PRICING)).toBe(0);
  });

  it('charges cached input tokens at the cached rate', () => {
    const c = computeCost({ model: 'small', inputTokens: 1_000_000, cachedInputTokens: 800_000, outputTokens: 0 }, PRICING);
    expect(c).toBeCloseTo(0.2 + 0.08);
  });

  it('cached rate defaults to the input rate', () => {
    const c = computeCost({ model: 'large', inputTokens: 100_000, cachedInputTokens: 50_000, outputTokens: 0 }, PRICING);
    expect(c).toBeCloseTo(1);
  });

  it('rejects unknown models', () => {
    expect(() => computeCost({ model: 'mystery', inputTokens: 1, outputTokens: 1 }, PRICING)).toThrow(/unknown model/);
  });

  it('rejects negative counts and cached > input', () => {
    expect(() => computeCost({ model: 'small', inputTokens: -1, outputTokens: 0 }, PRICING)).toThrow(RangeError);
    expect(() =>
      computeCost({ model: 'small', inputTokens: 10, cachedInputTokens: 11, outputTokens: 0 }, PRICING),
    ).toThrow(RangeError);
  });
});

describe('L2 · aggregation by tenant and feature', () => {
  let t: CostTracker;
  beforeEach(() => {
    t = new CostTracker(PRICING);
    t.record({ tenant: 'acme', feature: 'chat', usage: { model: 'small', inputTokens: 1_000_000, outputTokens: 0 } }); // 1
    t.record({ tenant: 'acme', feature: 'chat', usage: { model: 'small', inputTokens: 0, outputTokens: 1_000_000 } }); // 4
    t.record({ tenant: 'acme', feature: 'search', usage: { model: 'large', inputTokens: 100_000, outputTokens: 0 } }); // 1
    t.record({ tenant: 'globex', feature: 'chat', usage: { model: 'large', inputTokens: 0, outputTokens: 50_000 } }); // 2
  });

  it('record returns the cost of the event', () => {
    expect(t.record({ tenant: 'x', feature: 'f', usage: { model: 'small', inputTokens: 500_000, outputTokens: 0 } })).toBeCloseTo(0.5);
  });

  it('totals overall and by tenant', () => {
    expect(t.total()).toBeCloseTo(8);
    const by = t.byTenant();
    expect(by.acme).toBeCloseTo(6);
    expect(by.globex).toBeCloseTo(2);
  });

  it('totals by feature, overall or for one tenant', () => {
    const all = t.byFeature();
    expect(all.chat).toBeCloseTo(7);
    expect(all.search).toBeCloseTo(1);
    const acme = t.byFeature('acme');
    expect(acme.chat).toBeCloseTo(5);
    expect(t.byFeature('nobody')).toEqual({});
  });

  it('report rows are sorted by cost, highest first, with calls and tokens', () => {
    const rows = t.report();
    expect(rows.map((r) => `${r.tenant}/${r.feature}`)).toEqual(['acme/chat', 'globex/chat', 'acme/search']);
    expect(rows[0]).toMatchObject({ calls: 2, inputTokens: 1_000_000, outputTokens: 1_000_000 });
  });

  it('a bad event is rejected and changes nothing', () => {
    expect(() => t.record({ tenant: 'acme', feature: 'chat', usage: { model: '??', inputTokens: 1, outputTokens: 1 } })).toThrow(/unknown model/);
    expect(t.total()).toBeCloseTo(8);
    expect(t.report()[0]!.calls).toBe(2);
  });
});

describe('L3 · budget alerts and hard stop', () => {
  const spend = (t: CostTracker, tenant: string, dollars: number) =>
    t.record({ tenant, feature: 'chat', usage: { model: 'small', inputTokens: dollars * 1_000_000, outputTokens: 0 } });

  it('fires each threshold once, in order, when crossed', () => {
    const t = new CostTracker(PRICING);
    const alerts: BudgetAlert[] = [];
    t.onAlert((a) => alerts.push(a));
    t.setBudget('acme', 10);
    spend(t, 'acme', 4);
    expect(alerts).toEqual([]);
    spend(t, 'acme', 4.5); // 8.5: crosses 0.5 and 0.8 in one event
    expect(alerts.map((a) => a.threshold)).toEqual([0.5, 0.8]);
    spend(t, 'acme', 0.1);
    expect(alerts).toHaveLength(2);
    spend(t, 'acme', 2);
    expect(alerts.map((a) => a.threshold)).toEqual([0.5, 0.8, 1]);
    expect(alerts[2]).toMatchObject({ tenant: 'acme', limit: 10 });
    expect(alerts[2]!.spent).toBeCloseTo(10.6);
  });

  it('guard throws BudgetExceededError when the estimate would go over', () => {
    const t = new CostTracker(PRICING);
    t.setBudget('acme', 10);
    spend(t, 'acme', 9);
    expect(() => t.guard('acme', 1)).not.toThrow(); // exactly 10 is allowed
    expect(() => t.guard('acme', 1.5)).toThrow(BudgetExceededError);
    expect(t.remaining('acme')).toBeCloseTo(1);
  });

  it('once the limit is reached, guard blocks even a zero estimate', () => {
    const t = new CostTracker(PRICING);
    t.setBudget('acme', 2);
    spend(t, 'acme', 3); // the call already happened, so it is still recorded
    expect(t.byTenant().acme).toBeCloseTo(3);
    expect(t.remaining('acme')).toBe(0);
    expect(() => t.guard('acme')).toThrow(BudgetExceededError);
  });

  it('tenants without a budget are never blocked', () => {
    const t = new CostTracker(PRICING);
    spend(t, 'free', 1000);
    expect(() => t.guard('free', 1e9)).not.toThrow();
    expect(t.remaining('free')).toBe(Infinity);
  });

  it('custom thresholds, and resetPeriod clears spend and re-arms alerts', () => {
    const t = new CostTracker(PRICING);
    const listener = vi.fn();
    t.onAlert(listener);
    t.setBudget('acme', 4, [0.25]);
    spend(t, 'acme', 1);
    expect(listener).toHaveBeenCalledTimes(1);
    t.resetPeriod();
    expect(t.total()).toBe(0);
    spend(t, 'acme', 1);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('rejects a non-positive limit', () => {
    const t = new CostTracker(PRICING);
    expect(() => t.setBudget('acme', 0)).toThrow(RangeError);
  });
});
