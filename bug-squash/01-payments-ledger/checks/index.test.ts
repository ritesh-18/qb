import { describe, it, expect, beforeEach } from 'vitest';
import { Ledger, ChargeStore, PaymentService, parseRupees, MoneyError, IdempotencyError } from '../src/index';

const T0 = Date.UTC(2026, 2, 1, 4, 30);
const DAY = 86_400_000;

let clock: number;
let ledger: Ledger;
let store: ChargeStore;
let svc: PaymentService;

beforeEach(() => {
  clock = T0;
  ledger = new Ledger(() => clock);
  ledger.openAccount('bank', 'Card network', 'external');
  ledger.openAccount('platform', 'Platform fees', 'platform');
  ledger.openAccount('m_chai', 'Sharma Chai Point', 'merchant');
  ledger.openAccount('m_books', 'Kitab Ghar', 'merchant');
  ledger.openAccount('c_asha', 'Asha', 'customer');
  store = new ChargeStore();
  svc = new PaymentService(ledger, store, {
    platformAccountId: 'platform',
    externalAccountId: 'bank',
    feeBps: 200,
    now: () => clock,
  });
  svc.topUp('c_asha', 100_000);
});

describe('idempotent retries', () => {
  it('a retry with the same key returns the first charge and does not charge again', () => {
    const first = svc.charge({ customerId: 'c_asha', merchantId: 'm_chai', amount: 25_000, idempotencyKey: 'order-981' });
    clock += 30_000;
    const retry = svc.charge({ customerId: 'c_asha', merchantId: 'm_chai', amount: 25_000, idempotencyKey: 'order-981' });
    expect(retry.id).toBe(first.id);
    expect(ledger.balanceOf('c_asha')).toBe(75_000);
    expect(store.listByMerchant('m_chai')).toHaveLength(1);
  });

  it('reusing a key for a different amount is an error', () => {
    svc.charge({ customerId: 'c_asha', merchantId: 'm_chai', amount: 25_000, idempotencyKey: 'order-982' });
    expect(() =>
      svc.charge({ customerId: 'c_asha', merchantId: 'm_chai', amount: 30_000, idempotencyKey: 'order-982' }),
    ).toThrow(IdempotencyError);
  });

  it('the same key at two different merchants is two different charges', () => {
    const a = svc.charge({ customerId: 'c_asha', merchantId: 'm_chai', amount: 1000, idempotencyKey: 'k1' });
    const b = svc.charge({ customerId: 'c_asha', merchantId: 'm_books', amount: 2000, idempotencyKey: 'k1' });
    expect(a.id).not.toBe(b.id);
    expect(ledger.balanceOf('c_asha')).toBe(97_000);
  });
});

describe('refund status', () => {
  it('a full refund marks the charge refunded', () => {
    const ch = svc.charge({ customerId: 'c_asha', merchantId: 'm_chai', amount: 50_000 });
    svc.refund(ch.id);
    expect(store.get(ch.id).status).toBe('refunded');
  });

  it('two partial refunds that use up the charge mark it refunded', () => {
    const ch = svc.charge({ customerId: 'c_asha', merchantId: 'm_chai', amount: 50_000 });
    svc.refund(ch.id, 20_000);
    expect(store.get(ch.id).status).toBe('partially_refunded');
    svc.refund(ch.id, 30_000);
    expect(store.get(ch.id).status).toBe('refunded');
    expect(store.get(ch.id).refunded).toBe(50_000);
    expect(() => svc.refund(ch.id)).toThrow(MoneyError);
  });
});

describe('edge cases for the visible-test fixes', () => {
  it('parses many prices exactly', () => {
    for (let paise = 0; paise <= 10_000; paise++) {
      const text = `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, '0')}`;
      expect(parseRupees(text)).toBe(paise);
    }
  });

  it('a negative charge is rejected and moves no money', () => {
    expect(() => svc.charge({ customerId: 'c_asha', merchantId: 'm_chai', amount: -5000 })).toThrow(MoneyError);
    expect(ledger.balanceOf('c_asha')).toBe(100_000);
  });

  it('late entries with the same effective time keep posting order', () => {
    ledger.post('x', 'adjustment', [{ accountId: 'bank', amount: -100 }, { accountId: 'm_chai', amount: 100 }], { effectiveAt: T0 + 2 * DAY });
    ledger.post('y', 'adjustment', [{ accountId: 'bank', amount: -200 }, { accountId: 'm_chai', amount: 200 }], { effectiveAt: T0 + DAY });
    ledger.post('z', 'adjustment', [{ accountId: 'bank', amount: -300 }, { accountId: 'm_chai', amount: 300 }], { effectiveAt: T0 + DAY });
    expect(ledger.entriesFor('m_chai').map((e) => e.txnId)).toEqual(['y', 'z', 'x']);
    expect(ledger.balanceAt('m_chai', T0 + DAY)).toBe(500);
  });
});
