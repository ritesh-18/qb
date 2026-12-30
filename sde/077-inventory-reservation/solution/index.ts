export interface Point {
  x: number;
  y: number;
}

export interface Line {
  sku: string;
  qty: number;
}

export interface ReservationLine extends Line {
  warehouseId: string;
}

export type ReservationStatus = 'active' | 'confirmed' | 'released' | 'expired';

export interface Reservation {
  id: string;
  lines: ReservationLine[];
  status: ReservationStatus;
  expiresAt: number;
}

export interface Shipment {
  warehouseId: string;
  lines: Line[];
}

export interface Allocation {
  reservationId: string;
  shipments: Shipment[];
}

export interface InventoryOptions {
  now?: () => number;
  ttlMs?: number;
}

export class InsufficientStockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InsufficientStockError';
  }
}

export class ReservationExpiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReservationExpiredError';
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

interface Warehouse {
  id: string;
  location: Point;
  onHand: Map<string, number>;
  reserved: Map<string, number>;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function checkQty(qty: number): void {
  if (!Number.isInteger(qty) || qty < 1) throw new RangeError('qty must be an integer >= 1');
}

/** Merge duplicate SKUs so [{a,1},{a,2}] is treated as {a,3}. Keeps first-seen order. */
function merge(lines: Line[]): Line[] {
  const m = new Map<string, number>();
  for (const l of lines) {
    checkQty(l.qty);
    m.set(l.sku, (m.get(l.sku) ?? 0) + l.qty);
  }
  return [...m].map(([sku, qty]) => ({ sku, qty }));
}

export class Inventory {
  private readonly warehouses = new Map<string, Warehouse>(); // insertion order matters
  private readonly reservations = new Map<string, Reservation>();
  private readonly now: () => number;
  private readonly ttlMs: number;
  private nextId = 1;

  constructor(options: InventoryOptions = {}) {
    this.now = options.now ?? Date.now;
    this.ttlMs = options.ttlMs ?? 15 * 60_000;
  }

  addStock(sku: string, qty: number, warehouseId = 'main'): void {
    checkQty(qty);
    const w = this.warehouse(warehouseId, true);
    w.onHand.set(sku, (w.onHand.get(sku) ?? 0) + qty);
  }

  available(sku: string, warehouseId?: string): number {
    this.expire();
    const list = warehouseId === undefined ? [...this.warehouses.values()] : [this.warehouse(warehouseId)];
    return list.reduce((s, w) => s + this.free(w, sku), 0);
  }

  reserve(sku: string, qty: number): string {
    return this.reserveMany([{ sku, qty }]);
  }

  release(id: string): boolean {
    this.expire();
    const r = this.get(id);
    if (r.status !== 'active') return false;
    this.unhold(r);
    r.status = 'released';
    return true;
  }

  // ------------------------------------------------------------ L2

  onHand(sku: string, warehouseId?: string): number {
    const list = warehouseId === undefined ? [...this.warehouses.values()] : [this.warehouse(warehouseId)];
    return list.reduce((s, w) => s + (w.onHand.get(sku) ?? 0), 0);
  }

  /** Reserve every line or none of them. Stock is taken from warehouses in the order they were added. */
  reserveMany(lines: Line[]): string {
    this.expire();
    const merged = merge(lines);
    if (merged.length === 0) throw new RangeError('nothing to reserve');
    const order = [...this.warehouses.values()];
    const plan: ReservationLine[] = [];
    for (const { sku, qty } of merged) plan.push(...this.take(order, sku, qty));
    return this.hold(plan);
  }

  confirm(id: string): void {
    this.expire();
    const r = this.get(id);
    if (r.status === 'confirmed') return; // idempotent: a retried confirm is harmless
    if (r.status === 'expired') throw new ReservationExpiredError(`reservation ${id} expired`);
    if (r.status === 'released') throw new Error(`reservation ${id} was released`);
    for (const l of r.lines) {
      const w = this.warehouses.get(l.warehouseId)!;
      w.onHand.set(l.sku, w.onHand.get(l.sku)! - l.qty); // the goods are sold: they leave the shelf
    }
    this.unhold(r);
    r.status = 'confirmed';
  }

  getReservation(id: string): Reservation {
    this.expire();
    const r = this.get(id);
    return { ...r, lines: r.lines.map((l) => ({ ...l })) };
  }

  // ------------------------------------------------------------ L3

  addWarehouse(id: string, location: Point): void {
    const w = this.warehouse(id, true);
    w.location = { ...location };
  }

  allocate(lines: Line[], destination: Point): Allocation {
    this.expire();
    const merged = merge(lines);
    if (merged.length === 0) throw new RangeError('nothing to allocate');
    // Nearest first; ties keep insertion order because sort is stable.
    const byDistance = [...this.warehouses.values()].sort((a, b) => dist(a.location, destination) - dist(b.location, destination));

    // 1) One shipment is cheapest to send: use the nearest warehouse that has everything.
    const single = byDistance.find((w) => merged.every((l) => this.free(w, l.sku) >= l.qty));
    let plan: ReservationLine[];
    if (single) {
      plan = merged.map((l) => ({ ...l, warehouseId: single.id }));
    } else {
      // 2) Otherwise split: each line takes from the nearest warehouses first.
      plan = [];
      for (const { sku, qty } of merged) plan.push(...this.take(byDistance, sku, qty));
    }

    const reservationId = this.hold(plan);
    const shipments: Shipment[] = [];
    for (const w of byDistance) {
      const mine = plan.filter((p) => p.warehouseId === w.id).map(({ sku, qty }) => ({ sku, qty }));
      if (mine.length > 0) shipments.push({ warehouseId: w.id, lines: mine });
    }
    return { reservationId, shipments };
  }

  // ------------------------------------------------------------ internals

  private warehouse(id: string, create = false): Warehouse {
    let w = this.warehouses.get(id);
    if (!w) {
      if (!create) throw new NotFoundError(`unknown warehouse ${id}`);
      w = { id, location: { x: 0, y: 0 }, onHand: new Map(), reserved: new Map() };
      this.warehouses.set(id, w);
    }
    return w;
  }

  private get(id: string): Reservation {
    const r = this.reservations.get(id);
    if (!r) throw new NotFoundError(`unknown reservation ${id}`);
    return r;
  }

  private free(w: Warehouse, sku: string): number {
    return (w.onHand.get(sku) ?? 0) - (w.reserved.get(sku) ?? 0);
  }

  /** Plan where `qty` of `sku` comes from, without changing anything. Throws if there isn't enough. */
  private take(order: Warehouse[], sku: string, qty: number): ReservationLine[] {
    const out: ReservationLine[] = [];
    let need = qty;
    for (const w of order) {
      if (need === 0) break;
      const n = Math.min(need, this.free(w, sku));
      if (n > 0) {
        out.push({ sku, qty: n, warehouseId: w.id });
        need -= n;
      }
    }
    if (need > 0) throw new InsufficientStockError(`only ${qty - need} of ${sku} available, need ${qty}`);
    return out;
  }

  /** Apply a plan. Runs only after every line was planned, which is what makes reserveMany all-or-nothing. */
  private hold(plan: ReservationLine[]): string {
    const id = `RES${this.nextId++}`;
    for (const l of plan) {
      const w = this.warehouses.get(l.warehouseId)!;
      w.reserved.set(l.sku, (w.reserved.get(l.sku) ?? 0) + l.qty);
    }
    this.reservations.set(id, { id, lines: plan, status: 'active', expiresAt: this.now() + this.ttlMs });
    return id;
  }

  private unhold(r: Reservation): void {
    for (const l of r.lines) {
      const w = this.warehouses.get(l.warehouseId)!;
      w.reserved.set(l.sku, w.reserved.get(l.sku)! - l.qty);
    }
  }

  /** Lazy expiry: called at the start of every operation, so an expired hold never blocks stock. */
  private expire(): void {
    const t = this.now();
    for (const r of this.reservations.values()) {
      if (r.status === 'active' && t >= r.expiresAt) {
        this.unhold(r);
        r.status = 'expired';
      }
    }
  }
}
