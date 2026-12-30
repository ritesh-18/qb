import { type Ledger } from './ledger';
import { type Charge, type ChargeStore } from './charges';
import { type Paise, assertValidAmount, feeFor } from './money';

export interface PaymentConfig {
  platformAccountId: string;
  /** Where top-ups come from (the bank / card network). */
  externalAccountId: string;
  feeBps: number;
  now: () => number;
}

export interface ChargeRequest {
  customerId: string;
  merchantId: string;
  amount: Paise;
  idempotencyKey?: string;
}

export interface Refund {
  id: string;
  chargeId: string;
  amount: Paise;
  createdAt: number;
}

export class RefundError extends Error {
  override name = 'RefundError';
}

export class IdempotencyError extends Error {
  override name = 'IdempotencyError';
}

export class PaymentService {
  private readonly idempotency = new Map<string, Charge>();
  private chargeSeq = 0;
  private refundSeq = 0;
  private transferSeq = 0;

  constructor(
    private readonly ledger: Ledger,
    private readonly charges: ChargeStore,
    private readonly config: PaymentConfig,
  ) {}

  topUp(customerId: string, amount: Paise): void {
    assertValidAmount(amount, 'top-up amount');
    this.ledger.post(`tu_${customerId}_${this.config.now()}`, 'topup', [
      { accountId: this.config.externalAccountId, amount: -amount },
      { accountId: customerId, amount },
    ]);
  }

  /**
   * Moves money from a customer to a merchant. The platform keeps its fee.
   * Retrying with the same idempotency key returns the original charge.
   */
  charge(req: ChargeRequest): Charge {
    assertValidAmount(req.amount);

    const key = req.idempotencyKey;
    if (key !== undefined) {
      const prior = this.idempotency.get(`${req.merchantId}:${key}`);
      if (prior) {
        if (prior.amount !== req.amount || prior.customerId !== req.customerId) {
          throw new IdempotencyError(`idempotency key ${key} was used for a different request`);
        }
        return this.charges.get(prior.id);
      }
    }

    const id = `ch_${++this.chargeSeq}`;
    const fee = feeFor(req.amount, this.config.feeBps);
    this.ledger.post(id, 'charge', [
      { accountId: req.customerId, amount: -req.amount },
      { accountId: req.merchantId, amount: req.amount - fee },
      { accountId: this.config.platformAccountId, amount: fee },
    ]);

    const charge: Charge = {
      id,
      customerId: req.customerId,
      merchantId: req.merchantId,
      amount: req.amount,
      fee,
      refunded: 0,
      status: 'succeeded',
      createdAt: this.config.now(),
    };
    if (key !== undefined) charge.idempotencyKey = key;
    this.charges.insert(charge);
    if (key !== undefined) this.idempotency.set(`${req.merchantId}:${key}`, charge);
    return charge;
  }

  /**
   * Refunds part or all of a charge. With no amount, refunds whatever is left.
   * The merchant pays for the refund; the platform keeps its fee.
   */
  refund(chargeId: string, amount?: Paise): Refund {
    const charge = this.charges.get(chargeId);
    const remaining = charge.amount - charge.refunded;
    const value = amount ?? remaining;
    assertValidAmount(value, 'refund amount');
    if (value > remaining) {
      throw new RefundError(`cannot refund ${value}: only ${remaining} of ${charge.amount} is left`);
    }

    const id = `re_${++this.refundSeq}`;
    this.ledger.post(id, 'refund', [
      { accountId: charge.merchantId, amount: -value },
      { accountId: charge.customerId, amount: value },
    ]);

    charge.refunded += value;
    charge.status = charge.refunded === charge.amount ? 'refunded' : 'partially_refunded';
    this.charges.update(charge);

    return { id, chargeId, amount: value, createdAt: this.config.now() };
  }

  /** Customer-to-customer transfer (for example, splitting a bill). */
  transfer(fromId: string, toId: string, amount: Paise, memo?: string): string {
    assertValidAmount(amount, 'transfer amount');
    if (fromId === toId) throw new RangeError('cannot transfer to the same account');
    const id = `tr_${++this.transferSeq}`;
    const opts = memo === undefined ? {} : { memo };
    this.ledger.post(
      id,
      'transfer',
      [
        { accountId: fromId, amount: -amount },
        { accountId: toId, amount },
      ],
      opts,
    );
    return id;
  }
}
