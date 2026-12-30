import { describe, it, expect, beforeEach } from 'vitest';
import {
  Ledger,
  ChargeStore,
  PaymentService,
  parseRupees,
  formatPaise,
  MoneyError,
  RefundError,
  InsufficientFundsError,
  LedgerError,
} from '../src/index';

const T0 = Date.UTC(2026, 2, 1, 4, 30); // 1 March 2026, 10:00 IST
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

let clock: number;
let ledger: Ledger;
let svc: PaymentService;

beforeEach(() => {
  clock = T0;
  ledger = new Ledger(() => clock);
  ledger.openAccount('bank', 'Card network', 'external');
  ledger.openAccount('platform', 'Platform fees', 'platform');
  ledger.openAccount('m_chai', 'Sharma Chai Point', 'merchant');
  ledger.openAccount('c_asha', 'Asha', 'customer');
  ledger.openAccount('c_ravi', 'Ravi', 'customer');
  svc = new PaymentService(ledger, new ChargeStore(), {
    platformAccountId: 'platform',
    externalAccountId: 'bank',
    feeBps: 200, // 2%
    now: () => clock,
  });
});

describe('money', () => {
  it('parses whole rupees and rupees with separators', () => {
    expect(parseRupees('40')).toBe(4000);
    expect(parseRupees('₹1,250.50')).toBe(125050);
    expect(parseRupees('7.5')).toBe(750);
  });

  it('parses prices with paise exactly', () => {
    expect(parseRupees('19.99')).toBe(1999);
    expect(parseRupees('0.29')).toBe(29);
  });

  it('rejects malformed amounts', () => {
    expect(() => parseRupees('12.345')).toThrow(MoneyError);
    expect(() => parseRupees('abc')).toThrow(MoneyError);
  });

  it('formats paise for display', () => {
    expect(formatPaise(125050)).toBe('₹1250.50');
    expect(formatPaise(-500)).toBe('-₹5.00');
  });
});

describe('ledger', () => {
  it('rejects unbalanced transactions', () => {
    expect(() =>
      ledger.post('bad', 'adjustment', [
        { accountId: 'bank', amount: -100 },
        { accountId: 'c_asha', amount: 99 },
      ]),
    ).toThrow(LedgerError);
  });

  it('stops a customer going below zero', () => {
    svc.topUp('c_asha', 1000);
    expect(() => svc.transfer('c_asha', 'c_ravi', 1500)).toThrow(InsufficientFundsError);
    expect(ledger.balanceOf('c_asha')).toBe(1000);
  });

  it('balanceAt includes settlements that were recorded late', () => {
    ledger.post('s1', 'adjustment', [{ accountId: 'bank', amount: -10_000 }, { accountId: 'm_chai', amount: 10_000 }], { effectiveAt: T0 });
    ledger.post('s3', 'adjustment', [{ accountId: 'bank', amount: -30_000 }, { accountId: 'm_chai', amount: 30_000 }], { effectiveAt: T0 + 2 * DAY });
    // The bank file for day 2 arrives on day 3, after day 3 was already recorded.
    clock = T0 + 3 * DAY;
    ledger.post('s2', 'adjustment', [{ accountId: 'bank', amount: -20_000 }, { accountId: 'm_chai', amount: 20_000 }], { effectiveAt: T0 + DAY });

    expect(ledger.balanceAt('m_chai', T0 + DAY)).toBe(30_000);
    expect(ledger.balanceAt('m_chai', T0 + 2 * DAY)).toBe(60_000);
  });

  it('statement lines are in time order with a running balance', () => {
    ledger.post('a', 'adjustment', [{ accountId: 'bank', amount: -500 }, { accountId: 'm_chai', amount: 500 }], { effectiveAt: T0 + 2 * HOUR });
    ledger.post('b', 'adjustment', [{ accountId: 'bank', amount: -700 }, { accountId: 'm_chai', amount: 700 }], { effectiveAt: T0 + 1 * HOUR, memo: 'late' });

    const st = ledger.statement('m_chai', T0, T0 + DAY);
    expect(st.lines.map((l) => l.entryId)).toEqual(['b:1', 'a:1']);
    expect(st.lines.map((l) => l.balance)).toEqual([700, 1200]);
    expect(st.closing).toBe(1200);
  });
});

describe('charges', () => {
  it('moves money from customer to merchant and keeps the platform fee', () => {
    svc.topUp('c_asha', 100_000);
    const ch = svc.charge({ customerId: 'c_asha', merchantId: 'm_chai', amount: 50_000 });
    expect(ch.fee).toBe(1000);
    expect(ledger.balanceOf('c_asha')).toBe(50_000);
    expect(ledger.balanceOf('m_chai')).toBe(49_000);
    expect(ledger.balanceOf('platform')).toBe(1000);
  });

  it('charges a price entered in rupees', () => {
    svc.topUp('c_asha', 10_000);
    svc.charge({ customerId: 'c_asha', merchantId: 'm_chai', amount: parseRupees('19.99') });
    expect(ledger.balanceOf('c_asha')).toBe(10_000 - 1999);
  });
});

describe('refunds', () => {
  it('a partial refund returns money to the customer', () => {
    svc.topUp('c_asha', 10_000);
    const ch = svc.charge({ customerId: 'c_asha', merchantId: 'm_chai', amount: 10_000 });
    svc.refund(ch.id, 3000);
    expect(ledger.balanceOf('c_asha')).toBe(3000);
  });

  it('refuses a refund bigger than the charge', () => {
    svc.topUp('c_asha', 10_000);
    const ch = svc.charge({ customerId: 'c_asha', merchantId: 'm_chai', amount: 10_000 });
    expect(() => svc.refund(ch.id, 10_001)).toThrow(RefundError);
  });

  it('refuses refunds that add up to more than the charge', () => {
    svc.topUp('c_asha', 10_000);
    const ch = svc.charge({ customerId: 'c_asha', merchantId: 'm_chai', amount: 10_000 });
    svc.refund(ch.id, 6000);
    expect(() => svc.refund(ch.id, 6000)).toThrow(RefundError);
    expect(ledger.balanceOf('c_asha')).toBe(6000);
  });
});

describe('transfers', () => {
  it('moves money between customers', () => {
    svc.topUp('c_asha', 5000);
    svc.transfer('c_asha', 'c_ravi', 2000, 'dinner split');
    expect(ledger.balanceOf('c_asha')).toBe(3000);
    expect(ledger.balanceOf('c_ravi')).toBe(2000);
  });

  it('rejects amounts that are not positive', () => {
    svc.topUp('c_asha', 5000);
    svc.topUp('c_ravi', 5000);
    expect(() => svc.transfer('c_asha', 'c_ravi', 0)).toThrow(MoneyError);
    expect(() => svc.transfer('c_asha', 'c_ravi', -2500)).toThrow(MoneyError);
    expect(ledger.balanceOf('c_asha')).toBe(5000);
    expect(ledger.balanceOf('c_ravi')).toBe(5000);
  });
});
