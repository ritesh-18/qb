import { describe, it, expect, beforeEach } from 'vitest';
import { SubscriptionService, PlanCatalog, addMonths } from '../src/index';

const IST = 330;
const ist = (y: number, mo: number, d: number, h = 0, mi = 0) => Date.UTC(y, mo - 1, d, h, mi) - IST * 60_000;
const utc = (y: number, mo: number, d: number, h = 0, mi = 0) => Date.UTC(y, mo - 1, d, h, mi);

let clock: number;
let svc: SubscriptionService;

beforeEach(() => {
  clock = 0;
  svc = new SubscriptionService(new PlanCatalog(), () => clock);
  svc.addCustomer('c_asha', 'Asha (Bengaluru)', IST);
  svc.addCustomer('c_tom', 'Tom (London)', 0);
});

describe('end-of-month signups', () => {
  it('31 Jan + 1 month is the last day of February', () => {
    expect(addMonths(ist(2026, 1, 31), 1, IST)).toBe(ist(2026, 2, 28));
    expect(addMonths(ist(2028, 1, 31), 1, IST)).toBe(ist(2028, 2, 29));
    expect(addMonths(utc(2026, 3, 31), 1, 0)).toBe(utc(2026, 4, 30));
  });

  it('a customer who signs up on 31 Jan is billed every month, on the last day when needed', () => {
    clock = ist(2026, 1, 31, 11);
    const sub = svc.subscribe('c_asha', 'basic');
    expect(sub.periodEnd).toBe(ist(2026, 2, 28));

    const renewedOn: string[] = [];
    for (const day of [ist(2026, 2, 28, 0, 5), ist(2026, 3, 31, 0, 5), ist(2026, 4, 30, 0, 5)]) {
      clock = day;
      for (const inv of svc.renewDue()) renewedOn.push(inv.lines[0]!.description);
    }
    expect(renewedOn).toEqual([
      'Basic, 2026-02-28 to 2026-03-30',
      'Basic, 2026-03-31 to 2026-04-29',
      'Basic, 2026-04-30 to 2026-05-30',
    ]);
  });
});

describe('trials', () => {
  it('a 14-day trial is 14 full days; the first charge is at midnight after day 14', () => {
    clock = ist(2026, 3, 1, 10);
    const sub = svc.subscribe('c_asha', 'basic', { trialDays: 14 });
    expect(sub.trialEndsAt).toBe(ist(2026, 3, 15));

    clock = ist(2026, 3, 14, 23, 30);
    expect(svc.renewDue()).toHaveLength(0);

    clock = ist(2026, 3, 15, 0, 1);
    const invoices = svc.renewDue();
    expect(invoices).toHaveLength(1);
    expect(invoices[0]!.lines[0]!.description).toBe('Basic, 2026-03-15 to 2026-04-14');
  });

  it('a 1-day trial does not charge on the signup day', () => {
    clock = ist(2026, 3, 1, 10);
    svc.subscribe('c_asha', 'basic', { trialDays: 1 });
    clock = ist(2026, 3, 1, 23, 59);
    expect(svc.renewDue()).toHaveLength(0);
  });
});

describe('extra edge cases for the visible-test fixes', () => {
  it('a cycle from 15 Jan to 15 Feb has 31 days, not the length of February', () => {
    clock = utc(2026, 1, 15, 9);
    const sub = svc.subscribe('c_tom', 'basic');
    clock = utc(2026, 2, 1, 9); // 14 of 31 days left
    const inv = svc.changePlan(sub.id, 'pro')!;
    expect(inv.lines.map((l) => l.amount)).toEqual([45_116, -13_504]);
  });

  it('a large credit carries over across several renewals', () => {
    clock = utc(2026, 4, 1, 9);
    const sub = svc.subscribe('c_tom', 'team');
    clock = utc(2026, 4, 2, 9); // 29 of 30 days left
    svc.changePlan(sub.id, 'basic');
    expect(svc.customer('c_tom').creditBalance).toBe(212_667);
    clock = utc(2026, 7, 1, 1); // May, June, July
    const invs = svc.renewDue();
    expect(invs.map((i) => i.total)).toEqual([0, 0, 0]);
    expect(svc.customer('c_tom').creditBalance).toBe(212_667 - 3 * 29_900);
  });

  it('an upgrade at 11:59 pm India time still counts that day', () => {
    clock = ist(2026, 2, 1, 9);
    const sub = svc.subscribe('c_asha', 'basic');
    clock = ist(2026, 2, 14, 23, 59);
    expect(svc.changePlan(sub.id, 'pro')!.lines[0]!.description).toBe('Pro, 15 of 28 days');
  });
});
