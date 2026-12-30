import { describe, it, expect, beforeEach } from 'vitest';
import {
  SubscriptionService,
  PlanCatalog,
  prorate,
  daysInMonth,
  addMonths,
  daysBetween,
  renderInvoice,
} from '../src/index';

const IST = 330;
/** Wall-clock time in India as epoch ms. Months are 1-based here. */
const ist = (y: number, mo: number, d: number, h = 0, mi = 0) => Date.UTC(y, mo - 1, d, h, mi) - IST * 60_000;
/** Wall-clock time in UTC (a customer in London in winter). */
const utc = (y: number, mo: number, d: number, h = 0, mi = 0) => Date.UTC(y, mo - 1, d, h, mi);

let clock: number;
let svc: SubscriptionService;

beforeEach(() => {
  clock = 0;
  svc = new SubscriptionService(new PlanCatalog(), () => clock);
  svc.addCustomer('c_asha', 'Asha (Bengaluru)', IST);
  svc.addCustomer('c_tom', 'Tom (London)', 0);
});

describe('date helpers', () => {
  it('knows month lengths, including leap years', () => {
    expect(daysInMonth(2026, 1)).toBe(28);
    expect(daysInMonth(2028, 1)).toBe(29);
    expect(daysInMonth(2026, 3)).toBe(30);
  });

  it('adds months on an ordinary day of the month', () => {
    expect(addMonths(utc(2026, 1, 15), 1, 0)).toBe(utc(2026, 2, 15));
    expect(addMonths(ist(2026, 11, 10), 3, IST)).toBe(ist(2027, 2, 10));
  });

  it('counts days between midnights', () => {
    expect(daysBetween(utc(2026, 2, 1), utc(2026, 3, 1))).toBe(28);
  });
});

describe('proration maths', () => {
  it('rounds the way it is asked to', () => {
    expect(prorate(100, 1, 3, 'down')).toBe(33);
    expect(prorate(100, 1, 3, 'up')).toBe(34);
    expect(prorate(29_900, 30, 30, 'down')).toBe(29_900);
  });
});

describe('subscribing', () => {
  it('invoices the first month immediately, in the customer\'s time zone', () => {
    clock = ist(2026, 2, 1, 9, 0);
    const sub = svc.subscribe('c_asha', 'basic');
    expect(sub.periodEnd).toBe(ist(2026, 3, 1));
    expect(svc.invoices).toHaveLength(1);
    expect(svc.invoices[0]!.lines[0]!.description).toBe('Basic, 2026-02-01 to 2026-02-28');
    expect(svc.invoices[0]!.total).toBe(29_900);
  });

  it('a trial issues no invoice, and plan changes during a trial are free', () => {
    clock = ist(2026, 3, 1, 10, 0);
    const sub = svc.subscribe('c_asha', 'basic', { trialDays: 14 });
    expect(sub.status).toBe('trialing');
    expect(svc.changePlan(sub.id, 'pro')).toBeUndefined();
    expect(svc.subscription(sub.id).planId).toBe('pro');
    expect(svc.invoices).toHaveLength(0);
  });
});

describe('renewals', () => {
  it('renews each month, and catches up on missed cycles', () => {
    clock = utc(2026, 1, 10, 8);
    const sub = svc.subscribe('c_tom', 'basic');
    clock = utc(2026, 2, 10, 0, 5);
    expect(svc.renewDue()).toHaveLength(1);
    expect(svc.subscription(sub.id).periodEnd).toBe(utc(2026, 3, 10));
    clock = utc(2026, 4, 10, 1);
    expect(svc.renewDue()).toHaveLength(2);
    expect(svc.invoices).toHaveLength(4);
  });
});

describe('plan changes', () => {
  it('upgrade halfway through April charges half the difference', () => {
    clock = utc(2026, 4, 1, 9);
    const sub = svc.subscribe('c_tom', 'basic');
    clock = utc(2026, 4, 16, 9);
    const inv = svc.changePlan(sub.id, 'pro')!;
    expect(inv.lines.map((l) => l.amount)).toEqual([49_950, -14_950]);
    expect(inv.total).toBe(35_000);
  });

  it('upgrade halfway through February charges half the difference', () => {
    clock = utc(2026, 2, 1, 9);
    const sub = svc.subscribe('c_tom', 'basic');
    clock = utc(2026, 2, 15, 9);
    const inv = svc.changePlan(sub.id, 'pro')!;
    expect(inv.lines[0]!.description).toBe('Pro, 14 of 28 days');
    expect(inv.total).toBe(35_000);
  });

  it('rounding never goes against the customer', () => {
    clock = utc(2026, 3, 1, 9);
    const sub = svc.subscribe('c_tom', 'basic');
    clock = utc(2026, 3, 20, 9); // 12 of 31 days left
    const inv = svc.changePlan(sub.id, 'pro')!;
    expect(inv.lines.map((l) => l.amount)).toEqual([38_670, -11_575]);
    expect(inv.total).toBe(27_095);
  });

  it('an upgrade late at night in India counts the right number of days', () => {
    clock = ist(2026, 2, 1, 9, 0);
    const sub = svc.subscribe('c_asha', 'basic');
    clock = ist(2026, 2, 15, 1, 30); // 1:30 am on 15 Feb in Bengaluru
    const inv = svc.changePlan(sub.id, 'pro')!;
    expect(inv.lines[0]!.description).toBe('Pro, 14 of 28 days');
    expect(inv.total).toBe(35_000);
  });

  it('a downgrade becomes account credit, not an invoice', () => {
    clock = utc(2026, 4, 1, 9);
    const sub = svc.subscribe('c_tom', 'pro');
    clock = utc(2026, 4, 16, 9);
    expect(svc.changePlan(sub.id, 'basic')).toBeUndefined();
    expect(svc.customer('c_tom').creditBalance).toBe(35_000);
  });

  it('downgrade credit is used up across the next renewals', () => {
    clock = utc(2026, 4, 1, 9);
    const sub = svc.subscribe('c_tom', 'pro');
    clock = utc(2026, 4, 16, 9);
    svc.changePlan(sub.id, 'basic');

    clock = utc(2026, 5, 1, 0, 1);
    const [may] = svc.renewDue();
    expect(may!.creditApplied).toBe(29_900);
    expect(may!.total).toBe(0);
    expect(svc.customer('c_tom').creditBalance).toBe(5_100);

    clock = utc(2026, 6, 1, 0, 1);
    const [june] = svc.renewDue();
    expect(june!.creditApplied).toBe(5_100);
    expect(june!.total).toBe(24_800);
    expect(renderInvoice(june!)).toContain('₹248.00');
  });
});
