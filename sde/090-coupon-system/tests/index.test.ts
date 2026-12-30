import { describe, it, expect, beforeEach } from 'vitest';
import { CouponService, CouponError, CODE_ALPHABET } from '../src/index';

let t = 0;
let svc: CouponService;
beforeEach(() => {
  t = 1_000;
  svc = new CouponService({ now: () => t, reservationTtlMs: 60_000 });
});

function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof CouponError) return e.code;
    throw e;
  }
  return 'no error';
}

function seeded(seed: number) {
  return () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
}

describe('L1 · coupon codes and discounts', () => {
  it('percent coupons, case-insensitive, with a cap', () => {
    svc.addCoupon({ code: 'Diwali20', type: 'percent', value: 20, maxDiscount: 150 });
    expect(svc.validate('DIWALI20', { userId: 'u1', amount: 500 })).toEqual({ valid: true, discount: 100, finalAmount: 400 });
    expect(svc.validate('diwali20', { userId: 'u1', amount: 2000 })).toEqual({ valid: true, discount: 150, finalAmount: 1850 });
  });

  it('flat coupons never discount more than the order', () => {
    svc.addCoupon({ code: 'FLAT100', type: 'flat', value: 100 });
    expect(svc.validate('FLAT100', { userId: 'u1', amount: 499 })).toMatchObject({ discount: 100, finalAmount: 399 });
    expect(svc.validate('FLAT100', { userId: 'u1', amount: 60 })).toMatchObject({ discount: 60, finalAmount: 0 });
  });

  it('rounds percent discounts to 2 decimals', () => {
    svc.addCoupon({ code: 'ODD15', type: 'percent', value: 15 });
    expect(svc.validate('ODD15', { userId: 'u1', amount: 99.99 })).toEqual({ valid: true, discount: 15, finalAmount: 84.99 });
  });

  it('unknown codes are invalid, not exceptions', () => {
    expect(svc.validate('NOPE', { userId: 'u1', amount: 100 })).toEqual({ valid: false, reason: 'NOT_FOUND' });
  });

  it('validates coupon definitions and order amounts', () => {
    expect(() => svc.addCoupon({ code: 'X', type: 'flat', value: 10 })).toThrow(RangeError);
    expect(() => svc.addCoupon({ code: 'BAD%', type: 'flat', value: 10 })).toThrow(RangeError);
    expect(() => svc.addCoupon({ code: 'BIG', type: 'percent', value: 120 })).toThrow(RangeError);
    expect(() => svc.addCoupon({ code: 'ZERO', type: 'flat', value: 0 })).toThrow(RangeError);
    svc.addCoupon({ code: 'SAVE10', type: 'flat', value: 10 });
    expect(() => svc.addCoupon({ code: 'save10', type: 'flat', value: 5 })).toThrow(/already exists/);
    expect(() => svc.validate('SAVE10', { userId: 'u1', amount: -1 })).toThrow(RangeError);
  });
});

describe('L2 · rules, expiry and per-user limits', () => {
  it('enforces the start and expiry window', () => {
    svc.addCoupon({ code: 'SALE', type: 'flat', value: 50, startsAt: 2_000, expiresAt: 5_000 });
    expect(svc.validate('SALE', { userId: 'u1', amount: 100 })).toEqual({ valid: false, reason: 'NOT_STARTED' });
    t = 2_000;
    expect(svc.validate('SALE', { userId: 'u1', amount: 100 }).valid).toBe(true);
    t = 5_000;
    expect(svc.validate('SALE', { userId: 'u1', amount: 100 })).toEqual({ valid: false, reason: 'EXPIRED' });
  });

  it('enforces a minimum order value (inclusive)', () => {
    svc.addCoupon({ code: 'MIN499', type: 'flat', value: 75, minOrder: 499 });
    expect(svc.validate('MIN499', { userId: 'u1', amount: 498 })).toEqual({ valid: false, reason: 'MIN_ORDER' });
    expect(svc.validate('MIN499', { userId: 'u1', amount: 499 }).valid).toBe(true);
  });

  it('redeem records usage and enforces the per-user limit', () => {
    svc.addCoupon({ code: 'FIRST', type: 'percent', value: 50, perUserLimit: 1 });
    const r = svc.redeem('first', { userId: 'ana', amount: 200 });
    expect(r).toMatchObject({ code: 'FIRST', userId: 'ana', discount: 100 });
    expect(typeof r.id).toBe('string');
    expect(codeOf(() => svc.redeem('FIRST', { userId: 'ana', amount: 200 }))).toBe('USER_LIMIT');
    expect(svc.validate('FIRST', { userId: 'ana', amount: 200 })).toEqual({ valid: false, reason: 'USER_LIMIT' });
    svc.redeem('FIRST', { userId: 'ben', amount: 80 });
    expect(svc.usage('FIRST')).toEqual({ total: 2, byUser: { ana: 1, ben: 1 } });
  });

  it('redeem throws CouponError for every invalid reason; validate never redeems', () => {
    svc.addCoupon({ code: 'OLD', type: 'flat', value: 10, expiresAt: 500 });
    svc.addCoupon({ code: 'ONCE', type: 'flat', value: 10, perUserLimit: 1 });
    expect(codeOf(() => svc.redeem('OLD', { userId: 'u', amount: 100 }))).toBe('EXPIRED');
    expect(codeOf(() => svc.redeem('MISSING', { userId: 'u', amount: 100 }))).toBe('NOT_FOUND');
    svc.validate('ONCE', { userId: 'u', amount: 100 });
    svc.validate('ONCE', { userId: 'u', amount: 100 });
    expect(svc.usage('ONCE').total).toBe(0);
    expect(codeOf(() => svc.usage('MISSING'))).toBe('NOT_FOUND');
  });
});

describe('L3 · safe redemption limits and code generation', () => {
  it('a global limit stops redemptions once used up', () => {
    svc.addCoupon({ code: 'FIRST100', type: 'flat', value: 20, maxRedemptions: 2 });
    svc.redeem('FIRST100', { userId: 'a', amount: 100 });
    svc.redeem('FIRST100', { userId: 'b', amount: 100 });
    expect(codeOf(() => svc.redeem('FIRST100', { userId: 'c', amount: 100 }))).toBe('EXHAUSTED');
  });

  it('concurrent checkouts never exceed the limit, even with async payment in between', async () => {
    svc.addCoupon({ code: 'FLASH', type: 'flat', value: 100, maxRedemptions: 3 });
    const pay = () => new Promise<void>((r) => setTimeout(r, 1));
    const checkout = async (userId: string) => {
      const res = svc.reserve('FLASH', { userId, amount: 500 });
      await pay(); // other checkouts run here
      return svc.confirm(res.reservationId);
    };
    const results = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => checkout(`user${i}`)));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
    const reasons = results.flatMap((r) => (r.status === 'rejected' ? [(r.reason as CouponError).code] : []));
    expect(reasons).toEqual(Array(7).fill('EXHAUSTED'));
    expect(svc.usage('FLASH').total).toBe(3);
  });

  it('released and expired reservations give the slot back', () => {
    svc.addCoupon({ code: 'LAST1', type: 'flat', value: 10, maxRedemptions: 1, perUserLimit: 1 });
    const r1 = svc.reserve('LAST1', { userId: 'ana', amount: 50 });
    expect(codeOf(() => svc.reserve('LAST1', { userId: 'ben', amount: 50 }))).toBe('EXHAUSTED');
    expect(codeOf(() => svc.reserve('LAST1', { userId: 'ana', amount: 50 }))).toBe('USER_LIMIT');
    expect(svc.release(r1.reservationId)).toBe(true);
    expect(svc.release(r1.reservationId)).toBe(false);
    const r2 = svc.reserve('LAST1', { userId: 'ben', amount: 50 });
    expect(r2.expiresAt).toBe(61_000);
    t = 61_000; // reservation expires
    expect(codeOf(() => svc.confirm(r2.reservationId))).toBe('NO_RESERVATION');
    expect(svc.redeem('LAST1', { userId: 'cy', amount: 50 })).toMatchObject({ userId: 'cy' });
    expect(svc.usage('LAST1').total).toBe(1);
  });

  it('generateCodes makes unique codes from the safe alphabet', () => {
    const codes = svc.generateCodes(500, { length: 6, prefix: 'diwali-', rng: seeded(42) });
    expect(codes).toHaveLength(500);
    expect(new Set(codes).size).toBe(500);
    for (const c of codes) expect(c).toMatch(/^DIWALI-[A-HJ-NP-Z2-9]{6}$/);
    expect(CODE_ALPHABET).not.toMatch(/[01OI]/);
    expect(svc.generateCodes(0)).toEqual([]);
  });

  it('generateCodes can fill the whole space, skips existing coupons, and refuses impossible counts', () => {
    const all = svc.generateCodes(CODE_ALPHABET.length, { length: 1, prefix: 'X-', rng: seeded(7) });
    expect(new Set(all).size).toBe(32);
    svc.addCoupon({ code: 'X-A', type: 'flat', value: 1 });
    svc.addCoupon({ code: 'X-B', type: 'flat', value: 1 });
    const rest = svc.generateCodes(30, { length: 1, prefix: 'X-', rng: seeded(9) });
    expect(rest).not.toContain('X-A');
    expect(rest).not.toContain('X-B');
    expect(() => svc.generateCodes(31, { length: 1, prefix: 'X-' })).toThrow(RangeError);
  });
});
