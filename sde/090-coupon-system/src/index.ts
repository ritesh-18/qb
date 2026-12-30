// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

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

// L2
export interface Redemption {
  id: string;
  code: string;
  userId: string;
  discount: number;
}

// L3
export interface Reservation {
  reservationId: string;
  code: string;
  userId: string;
  discount: number;
  expiresAt: number;
}

// L3
/** No 0/O or 1/I, so codes survive being read aloud or typed from a poster. */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export class CouponService {
  constructor(opts?: { now?: () => number; reservationTtlMs?: number }) {
    throw new Error('TODO: implement CouponService');
  }

  // L1
  addCoupon(def: CouponDef): void {
    throw new Error('TODO');
  }

  validate(code: string, order: Order): ValidationResult {
    throw new Error('TODO');
  }

  // L2
  redeem(code: string, order: Order): Redemption {
    throw new Error('TODO');
  }

  usage(code: string): { total: number; byUser: Record<string, number> } {
    throw new Error('TODO');
  }

  // L3
  reserve(code: string, order: Order): Reservation {
    throw new Error('TODO');
  }

  confirm(reservationId: string): Redemption {
    throw new Error('TODO');
  }

  release(reservationId: string): boolean {
    throw new Error('TODO');
  }

  generateCodes(count: number, opts?: { length?: number; prefix?: string; rng?: () => number }): string[] {
    throw new Error('TODO');
  }
}
