import type { Paise } from './money';

export type ChargeStatus = 'succeeded' | 'partially_refunded' | 'refunded';

export interface Charge {
  id: string;
  customerId: string;
  merchantId: string;
  amount: Paise;
  fee: Paise;
  refunded: Paise;
  status: ChargeStatus;
  createdAt: number;
  idempotencyKey?: string;
}

export class ChargeNotFoundError extends Error {
  override name = 'ChargeNotFoundError';
}

/**
 * Stands in for the charges table. Like a real database it hands out copies:
 * changing a returned object does nothing until you call update().
 */
export class ChargeStore {
  private readonly rows = new Map<string, Charge>();

  insert(charge: Charge): void {
    if (this.rows.has(charge.id)) throw new Error(`duplicate charge id ${charge.id}`);
    this.rows.set(charge.id, { ...charge });
  }

  get(id: string): Charge {
    const row = this.rows.get(id);
    if (!row) throw new ChargeNotFoundError(`no charge ${id}`);
    return { ...row };
  }

  update(charge: Charge): void {
    if (!this.rows.has(charge.id)) throw new ChargeNotFoundError(`no charge ${charge.id}`);
    this.rows.set(charge.id, { ...charge });
  }

  listByMerchant(merchantId: string): Charge[] {
    return [...this.rows.values()].filter((c) => c.merchantId === merchantId).map((c) => ({ ...c }));
  }
}
