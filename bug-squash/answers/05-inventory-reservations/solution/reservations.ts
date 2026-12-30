import { OutOfStockError, QuantityError, ReservationError, ReservationExpiredError } from './errors';
import { KeyedMutex } from './lock';
import type { InventoryStore } from './store';

export type ReservationStatus = 'active' | 'confirmed' | 'released' | 'expired';

export interface Reservation {
  id: string;
  sku: string;
  qty: number;
  status: ReservationStatus;
  createdAt: number;
  expiresAt: number;
  orderId?: string;
}

export interface CartItem {
  sku: string;
  qty: number;
}

export interface ReservationOptions {
  now: () => number;
  /** How long a hold lasts if the customer doesn't pay. Default 10 minutes. */
  holdMs?: number;
}

/**
 * Holds stock while a customer checks out. reserve() takes units out of
 * "available", confirm() turns the hold into a sale, and release() or expiry
 * puts the units back. Every change to a SKU's row runs under that SKU's lock.
 */
export class ReservationService {
  private readonly reservations = new Map<string, Reservation>();
  /** Reservations the sweeper still has to look at. */
  private readonly pending: Reservation[] = [];
  private readonly locks = new KeyedMutex();
  private readonly holdMs: number;
  private seq = 0;

  constructor(
    private readonly store: InventoryStore,
    private readonly opts: ReservationOptions,
  ) {
    this.holdMs = opts.holdMs ?? 10 * 60_000;
  }

  async available(sku: string): Promise<number> {
    const row = await this.store.get(sku);
    return row.onHand - row.reserved;
  }

  async stock(sku: string): Promise<{ onHand: number; reserved: number; available: number; lowStock: boolean }> {
    const row = await this.store.get(sku);
    const available = row.onHand - row.reserved;
    return { onHand: row.onHand, reserved: row.reserved, available, lowStock: available < row.lowStockThreshold };
  }

  get(id: string): Reservation {
    const r = this.reservations.get(id);
    if (!r) throw new ReservationError(`unknown reservation ${id}`);
    return { ...r };
  }

  reserve(sku: string, qty: number): Promise<Reservation> {
    return this.locks.run(sku, () => this.reserveLocked(sku, qty));
  }

  /** All-or-nothing: if any item can't be reserved, the ones already reserved are released. */
  async reserveCart(items: CartItem[]): Promise<Reservation[]> {
    const done: Reservation[] = [];
    for (const item of items) {
      try {
        done.push(await this.reserve(item.sku, item.qty));
      } catch (err) {
        for (const r of done) await this.release(r.id);
        throw err;
      }
    }
    return done;
  }

  /** Turns a hold into a sale. Fails if the hold has run out, even if the sweeper hasn't got to it yet. */
  confirm(id: string, orderId: string): Promise<Reservation> {
    const r = this.mustGet(id);
    return this.locks.run(r.sku, async () => {
      if (r.status !== 'active') throw new ReservationError(`reservation ${id} is ${r.status}`);
      if (this.opts.now() >= r.expiresAt) {
        await this.returnStock(r, 'expired');
        throw new ReservationExpiredError(`reservation ${id} expired`);
      }
      const row = await this.store.get(r.sku);
      row.onHand -= r.qty;
      row.reserved -= r.qty;
      await this.store.save(row);
      r.status = 'confirmed';
      r.orderId = orderId;
      return { ...r };
    });
  }

  /** Gives the units back. Safe to call more than once, and does nothing after confirm or expiry. */
  release(id: string): Promise<void> {
    const r = this.mustGet(id);
    return this.locks.run(r.sku, async () => {
      if (r.status !== 'active') return;
      await this.returnStock(r, 'released');
    });
  }

  /** Called every minute by a scheduler. Returns how many holds it expired. */
  async sweepExpired(): Promise<number> {
    const now = this.opts.now();
    let expired = 0;
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const r = this.pending[i]!;
      if (r.status === 'active' && r.expiresAt > now) continue;
      this.pending.splice(i, 1);
      if (r.status !== 'active') continue;
      await this.locks.run(r.sku, async () => {
        if (r.status === 'active') await this.returnStock(r, 'expired');
      });
      expired++;
    }
    return expired;
  }

  private async reserveLocked(sku: string, qty: number): Promise<Reservation> {
    if (!Number.isInteger(qty) || qty <= 0) throw new QuantityError(`quantity must be a positive integer, got ${qty}`);
    const row = await this.store.get(sku);
    if (qty > row.maxPerOrder) throw new QuantityError(`${sku}: at most ${row.maxPerOrder} per order`);
    const available = row.onHand - row.reserved;
    if (available < qty) throw new OutOfStockError(sku, qty, available);
    row.reserved += qty;
    await this.store.save(row);

    const now = this.opts.now();
    const r: Reservation = { id: `res_${++this.seq}`, sku, qty, status: 'active', createdAt: now, expiresAt: now + this.holdMs };
    this.reservations.set(r.id, r);
    this.pending.push(r);
    return { ...r };
  }

  private async returnStock(r: Reservation, status: 'released' | 'expired'): Promise<void> {
    const row = await this.store.get(r.sku);
    row.reserved -= r.qty;
    await this.store.save(row);
    r.status = status;
  }

  private mustGet(id: string): Reservation {
    const r = this.reservations.get(id);
    if (!r) throw new ReservationError(`unknown reservation ${id}`);
    return r;
  }
}
