export type CouponErrorCode =
  | 'NOT_FOUND'
  | 'NOT_STARTED' // L2
  | 'EXPIRED' // L2
  | 'MIN_ORDER' // L2
  | 'USER_LIMIT' // L2
  | 'EXHAUSTED' // L3
  | 'NO_RESERVATION'; // L3

export class CouponError extends Error {
  constructor(
    readonly code: CouponErrorCode,
    message: string,
  ) {
    super(`${code}: ${message}`);
    this.name = 'CouponError';
  }
}

export interface CouponDef {
  code: string;
  type: 'percent' | 'flat';
  value: number;
  maxDiscount?: number;
  minOrder?: number; // L2
  startsAt?: number; // L2
  expiresAt?: number; // L2
  perUserLimit?: number; // L2
  maxRedemptions?: number; // L3
}

export interface Order {
  userId: string;
  amount: number;
}

export type ValidationResult =
  | { valid: true; discount: number; finalAmount: number }
  | { valid: false; reason: CouponErrorCode };

export interface Redemption {
  id: string;
  code: string;
  userId: string;
  discount: number;
}

export interface Reservation {
  reservationId: string;
  code: string;
  userId: string;
  discount: number;
  expiresAt: number;
}

/** No 0/O or 1/I, so codes survive being read aloud or typed from a poster. */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const roundMoney = (x: number) => Math.round(x * 100) / 100;

interface CouponState {
  def: CouponDef;
  used: number; // confirmed redemptions
  usedBy: Map<string, number>;
}

export class CouponService {
  private readonly coupons = new Map<string, CouponState>();
  private readonly reservations = new Map<string, Reservation>();
  private readonly now: () => number;
  private readonly reservationTtlMs: number;
  private nextId = 1;

  constructor(opts: { now?: () => number; reservationTtlMs?: number } = {}) {
    this.now = opts.now ?? Date.now;
    this.reservationTtlMs = opts.reservationTtlMs ?? 10 * 60_000;
  }

  // ---------- L1 ----------

  addCoupon(def: CouponDef): void {
    const code = def.code?.toUpperCase();
    if (!/^[A-Z0-9-]{3,20}$/.test(code ?? '')) throw new RangeError(`invalid code: ${def.code}`);
    if (def.type === 'percent' && !(def.value > 0 && def.value <= 100)) throw new RangeError('percent must be in (0, 100]');
    if (def.type === 'flat' && !(def.value > 0)) throw new RangeError('flat value must be > 0');
    if (def.maxDiscount !== undefined && !(def.maxDiscount > 0)) throw new RangeError('maxDiscount must be > 0');
    if (this.coupons.has(code)) throw new Error(`coupon ${code} already exists`);
    this.coupons.set(code, { def: { ...def, code }, used: 0, usedBy: new Map() });
  }

  validate(code: string, order: Order): ValidationResult {
    try {
      const discount = this.check(code, order);
      return { valid: true, discount, finalAmount: roundMoney(order.amount - discount) };
    } catch (e) {
      if (e instanceof CouponError) return { valid: false, reason: e.code };
      throw e;
    }
  }

  // ---------- L2 ----------

  redeem(code: string, order: Order): Redemption {
    const r = this.reserve(code, order);
    return this.confirm(r.reservationId);
  }

  usage(code: string): { total: number; byUser: Record<string, number> } {
    const c = this.get(code);
    return { total: c.used, byUser: Object.fromEntries(c.usedBy) };
  }

  // ---------- L3 ----------

  /**
   * Check and claim a slot in one synchronous step. Nothing can run between the check and
   * the claim, so two checkouts can never both take the last slot.
   */
  reserve(code: string, order: Order): Reservation {
    const discount = this.check(code, order);
    const c = this.get(code);
    const r: Reservation = {
      reservationId: `res_${this.nextId++}`,
      code: c.def.code,
      userId: order.userId,
      discount,
      expiresAt: this.now() + this.reservationTtlMs,
    };
    this.reservations.set(r.reservationId, r);
    return { ...r };
  }

  confirm(reservationId: string): Redemption {
    this.purgeExpired();
    const r = this.reservations.get(reservationId);
    if (!r) throw new CouponError('NO_RESERVATION', `no active reservation ${reservationId}`);
    this.reservations.delete(reservationId);
    const c = this.get(r.code);
    c.used++;
    c.usedBy.set(r.userId, (c.usedBy.get(r.userId) ?? 0) + 1);
    return { id: `red_${this.nextId++}`, code: r.code, userId: r.userId, discount: r.discount };
  }

  release(reservationId: string): boolean {
    this.purgeExpired();
    return this.reservations.delete(reservationId);
  }

  /** Random, unique codes that don't clash with each other or with existing coupons. */
  generateCodes(count: number, opts: { length?: number; prefix?: string; rng?: () => number } = {}): string[] {
    const length = opts.length ?? 8;
    const prefix = (opts.prefix ?? '').toUpperCase();
    const rng = opts.rng ?? Math.random;
    if (!Number.isInteger(count) || count < 0) throw new RangeError('count must be a non-negative integer');
    if (!Number.isInteger(length) || length < 1) throw new RangeError('length must be >= 1');
    let taken = 0;
    for (const code of this.coupons.keys()) if (code.length === prefix.length + length && code.startsWith(prefix)) taken++;
    const space = CODE_ALPHABET.length ** length;
    if (count > space - taken) throw new RangeError(`only ${space - taken} codes left with length ${length}`);

    const out = new Set<string>();
    while (out.size < count) {
      let body = '';
      for (let i = 0; i < length; i++) body += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)];
      const code = prefix + body;
      if (!this.coupons.has(code)) out.add(code); // a Set ignores repeats, so we just try again
    }
    return [...out];
  }

  // ---------- internals ----------

  private get(code: string): CouponState {
    const c = this.coupons.get(String(code).toUpperCase());
    if (!c) throw new CouponError('NOT_FOUND', `unknown coupon ${code}`);
    return c;
  }

  private purgeExpired(): void {
    const t = this.now();
    for (const [id, r] of this.reservations) if (r.expiresAt <= t) this.reservations.delete(id);
  }

  /** Every rule, in a fixed order. Returns the discount or throws CouponError. */
  private check(code: string, order: Order): number {
    if (!Number.isFinite(order.amount) || order.amount < 0) throw new RangeError('amount must be >= 0');
    const c = this.get(code);
    const d = c.def;
    const t = this.now();
    if (d.startsAt !== undefined && t < d.startsAt) throw new CouponError('NOT_STARTED', 'coupon not active yet');
    if (d.expiresAt !== undefined && t >= d.expiresAt) throw new CouponError('EXPIRED', 'coupon has expired');
    if (d.minOrder !== undefined && order.amount < d.minOrder) throw new CouponError('MIN_ORDER', `minimum order is ${d.minOrder}`);

    this.purgeExpired();
    let heldTotal = 0;
    let heldByUser = 0;
    for (const r of this.reservations.values()) {
      if (r.code !== d.code) continue;
      heldTotal++;
      if (r.userId === order.userId) heldByUser++;
    }
    if (d.perUserLimit !== undefined && (c.usedBy.get(order.userId) ?? 0) + heldByUser >= d.perUserLimit) {
      throw new CouponError('USER_LIMIT', 'you have used this coupon already');
    }
    if (d.maxRedemptions !== undefined && c.used + heldTotal >= d.maxRedemptions) {
      throw new CouponError('EXHAUSTED', 'coupon fully used');
    }

    let discount = d.type === 'percent' ? roundMoney((order.amount * d.value) / 100) : d.value;
    if (d.maxDiscount !== undefined) discount = Math.min(discount, d.maxDiscount);
    return Math.min(discount, order.amount);
  }
}
