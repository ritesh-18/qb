import { describe, it, expect } from 'vitest';
import {
  UsageMeter,
  IdempotencyConflictError,
  priceUsage,
  generateInvoice,
  type PricingPlan,
  type UsageEvent,
} from '../src/index';

const ev = (id: string, customerId: string, quantity: number, timestamp: number, metric = 'api_calls'): UsageEvent => ({
  id,
  customerId,
  metric,
  quantity,
  timestamp,
});

describe('L1 · recording and aggregating usage', () => {
  it('sums usage per customer and metric', () => {
    const m = new UsageMeter();
    m.record(ev('e1', 'acme', 10, 1));
    m.record(ev('e2', 'acme', 5, 2));
    m.record(ev('e3', 'acme', 7, 3, 'storage_gb'));
    m.record(ev('e4', 'globex', 1, 4));
    expect(m.total('acme', 'api_calls')).toBe(15);
    expect(m.total('acme', 'storage_gb')).toBe(7);
    expect(m.total('nobody', 'api_calls')).toBe(0);
  });

  it('ignores a retried event with the same id (idempotent)', () => {
    const m = new UsageMeter();
    expect(m.record(ev('e1', 'acme', 10, 1))).toBe(true);
    expect(m.record(ev('e1', 'acme', 10, 1))).toBe(false);
    expect(m.total('acme', 'api_calls')).toBe(10);
  });

  it('rejects the same id with different data', () => {
    const m = new UsageMeter();
    m.record(ev('e1', 'acme', 10, 1));
    expect(() => m.record(ev('e1', 'acme', 11, 1))).toThrow(IdempotencyConflictError);
    expect(m.total('acme', 'api_calls')).toBe(10);
  });

  it('filters by a half-open time range [from, to)', () => {
    const m = new UsageMeter();
    m.record(ev('a', 'acme', 1, 0));
    m.record(ev('b', 'acme', 2, 10));
    m.record(ev('c', 'acme', 4, 20));
    expect(m.total('acme', 'api_calls', { from: 10, to: 20 })).toBe(2);
    expect(m.total('acme', 'api_calls', { from: 10 })).toBe(6);
    expect(m.total('acme', 'api_calls', { to: 10 })).toBe(1);
  });

  it('groups totals by customer for one metric', () => {
    const m = new UsageMeter();
    m.record(ev('a', 'acme', 3, 0));
    m.record(ev('b', 'globex', 4, 0));
    m.record(ev('c', 'acme', 5, 0));
    m.record(ev('d', 'acme', 100, 0, 'storage_gb'));
    expect(m.totalsByCustomer('api_calls')).toEqual({ acme: 8, globex: 4 });
  });

  it('rejects negative or non-finite quantities and empty ids', () => {
    const m = new UsageMeter();
    expect(() => m.record(ev('x', 'acme', -1, 0))).toThrow(RangeError);
    expect(() => m.record(ev('y', 'acme', Number.NaN, 0))).toThrow(RangeError);
    expect(() => m.record(ev('', 'acme', 1, 0))).toThrow(RangeError);
  });
});

describe('L2 · tiered pricing and free quota', () => {
  const tiers = [
    { upTo: 1000, unitPriceCents: 10 },
    { upTo: 5000, unitPriceCents: 5 },
    { upTo: null, unitPriceCents: 1 },
  ];

  it('charges each unit at the price of its own tier (graduated)', () => {
    expect(priceUsage(500, { freeQuota: 0, tiers })).toBe(5000);
    expect(priceUsage(1000, { freeQuota: 0, tiers })).toBe(10000);
    expect(priceUsage(1001, { freeQuota: 0, tiers })).toBe(10005);
    expect(priceUsage(6000, { freeQuota: 0, tiers })).toBe(10000 + 20000 + 1000);
  });

  it('subtracts the free quota before applying tiers', () => {
    expect(priceUsage(100, { freeQuota: 100, tiers })).toBe(0);
    expect(priceUsage(50, { freeQuota: 100, tiers })).toBe(0);
    expect(priceUsage(1100, { freeQuota: 100, tiers })).toBe(10000);
  });

  it('returns 0 for zero usage', () => {
    expect(priceUsage(0, { freeQuota: 0, tiers })).toBe(0);
  });

  it('rounds the result to whole cents', () => {
    expect(priceUsage(3, { freeQuota: 0, tiers: [{ upTo: null, unitPriceCents: 0.5 }] })).toBe(2);
  });

  it('rejects badly formed tier lists', () => {
    expect(() => priceUsage(1, { freeQuota: 0, tiers: [] })).toThrow(RangeError);
    expect(() => priceUsage(1, { freeQuota: 0, tiers: [{ upTo: 10, unitPriceCents: 1 }] })).toThrow(RangeError);
    expect(() =>
      priceUsage(1, {
        freeQuota: 0,
        tiers: [
          { upTo: 10, unitPriceCents: 1 },
          { upTo: 5, unitPriceCents: 1 },
          { upTo: null, unitPriceCents: 1 },
        ],
      }),
    ).toThrow(RangeError);
    expect(() =>
      priceUsage(1, {
        freeQuota: 0,
        tiers: [
          { upTo: null, unitPriceCents: 1 },
          { upTo: null, unitPriceCents: 1 },
        ],
      }),
    ).toThrow(RangeError);
  });

  it('rejects negative quantity', () => {
    expect(() => priceUsage(-5, { freeQuota: 0, tiers })).toThrow(RangeError);
  });
});

describe('L3 · invoices with proration', () => {
  const basic: PricingPlan = { id: 'basic', baseFeeCents: 1000, freeQuota: 100, tiers: [{ upTo: null, unitPriceCents: 2 }] };
  const pro: PricingPlan = {
    id: 'pro',
    baseFeeCents: 3000,
    freeQuota: 1000,
    tiers: [
      { upTo: 1000, unitPriceCents: 1 },
      { upTo: null, unitPriceCents: 0.5 },
    ],
  };

  it('bills a full period on one plan', () => {
    const m = new UsageMeter();
    m.record(ev('a', 'acme', 150, 10));
    m.record(ev('b', 'acme', 9999, 3000)); // outside the period
    const inv = generateInvoice(m, {
      customerId: 'acme',
      metric: 'api_calls',
      periodStart: 0,
      periodEnd: 3000,
      planChanges: [{ at: -500, plan: basic }],
    });
    expect(inv.lines).toEqual([
      { planId: 'basic', from: 0, to: 3000, baseCents: 1000, usageQuantity: 150, freeQuota: 100, usageCents: 100 },
    ]);
    expect(inv.totalCents).toBe(1100);
  });

  it('splits the period at a plan change and prorates fee and quota', () => {
    const m = new UsageMeter();
    m.record(ev('a', 'acme', 50, 500)); // basic segment
    m.record(ev('b', 'acme', 900, 1000)); // pro segment (change is at 1000, from is inclusive)
    const inv = generateInvoice(m, {
      customerId: 'acme',
      metric: 'api_calls',
      periodStart: 0,
      periodEnd: 3000,
      planChanges: [
        { at: 1000, plan: pro }, // order of input should not matter
        { at: 0, plan: basic },
      ],
    });
    expect(inv.lines).toEqual([
      { planId: 'basic', from: 0, to: 1000, baseCents: 333, usageQuantity: 50, freeQuota: 33, usageCents: 34 },
      { planId: 'pro', from: 1000, to: 3000, baseCents: 2000, usageQuantity: 900, freeQuota: 666, usageCents: 234 },
    ]);
    expect(inv.totalCents).toBe(333 + 34 + 2000 + 234);
  });

  it('ignores changes after the period and uses the latest change at or before the start', () => {
    const m = new UsageMeter();
    const inv = generateInvoice(m, {
      customerId: 'acme',
      metric: 'api_calls',
      periodStart: 100,
      periodEnd: 200,
      planChanges: [
        { at: 0, plan: basic },
        { at: 50, plan: pro },
        { at: 200, plan: basic },
      ],
    });
    expect(inv.lines.map((l) => l.planId)).toEqual(['pro']);
    expect(inv.totalCents).toBe(3000);
  });

  it('a change exactly at the period start creates no empty line', () => {
    const m = new UsageMeter();
    const inv = generateInvoice(m, {
      customerId: 'acme',
      metric: 'api_calls',
      periodStart: 0,
      periodEnd: 100,
      planChanges: [
        { at: -10, plan: basic },
        { at: 0, plan: pro },
      ],
    });
    expect(inv.lines).toHaveLength(1);
    expect(inv.lines[0]!.planId).toBe('pro');
  });

  it('throws when no plan covers the start of the period', () => {
    const m = new UsageMeter();
    expect(() =>
      generateInvoice(m, { customerId: 'acme', metric: 'api_calls', periodStart: 0, periodEnd: 100, planChanges: [{ at: 50, plan: basic }] }),
    ).toThrow(/no plan/);
  });

  it('rejects an empty or reversed period', () => {
    const m = new UsageMeter();
    expect(() =>
      generateInvoice(m, { customerId: 'acme', metric: 'api_calls', periodStart: 100, periodEnd: 100, planChanges: [{ at: 0, plan: basic }] }),
    ).toThrow(RangeError);
  });
});
