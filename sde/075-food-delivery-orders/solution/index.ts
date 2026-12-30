export interface Point {
  x: number; // km
  y: number; // km
}

export type OrderState =
  | 'placed'
  | 'accepted'
  | 'rejected'
  | 'preparing'
  | 'ready'
  | 'picked_up'
  | 'delivered'
  | 'cancelled';

export interface OrderItem {
  name: string;
  price: number; // paise, integer
  qty: number;
}

export interface NewOrder {
  id: string;
  customerId: string;
  restaurantId: string;
  items: OrderItem[];
  deliveryLocation: Point;
}

export interface Order extends NewOrder {
  total: number;
  state: OrderState;
  partnerId: string | null;
}

export type EventType = 'order_placed' | 'state_changed' | 'partner_assigned' | 'order_cancelled';
export type CancelledBy = 'customer' | 'restaurant';

export interface OrderEvent {
  seq: number;
  orderId: string;
  type: EventType;
  at: number;
  from?: OrderState;
  to?: OrderState;
  partnerId?: string;
  by?: CancelledBy;
  refund?: number;
}

export interface OrderServiceOptions {
  now?: () => number;
  speedKmPerMin?: number;
}

export class InvalidTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidTransitionError';
  }
}

/** The only moves `advance` allows. Cancelling has its own method. */
const TRANSITIONS: Record<OrderState, OrderState[]> = {
  placed: ['accepted', 'rejected'],
  accepted: ['preparing'],
  preparing: ['ready'],
  ready: ['picked_up'],
  picked_up: ['delivered'],
  delivered: [],
  rejected: [],
  cancelled: [],
};

/** Refund percentage by who cancels and the state the order is in. Missing = not allowed. */
const REFUND_POLICY: Record<CancelledBy, Partial<Record<OrderState, number>>> = {
  customer: { placed: 100, accepted: 100, preparing: 50, ready: 0 },
  restaurant: { placed: 100, accepted: 100, preparing: 100, ready: 100 },
};

interface Restaurant {
  location: Point;
  prepMinutes: number;
}

interface Partner {
  location: Point;
  orderId: string | null;
}

interface Record_ {
  order: Order;
  enteredAt: Partial<Record<OrderState, number>>;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export class OrderService {
  private readonly restaurants = new Map<string, Restaurant>();
  private readonly partners = new Map<string, Partner>();
  private readonly orders = new Map<string, Record_>();
  private readonly log: OrderEvent[] = [];
  private readonly now: () => number;
  private readonly speed: number;

  constructor(options: OrderServiceOptions = {}) {
    this.now = options.now ?? Date.now;
    this.speed = options.speedKmPerMin ?? 0.5;
  }

  addRestaurant(id: string, location: Point, prepMinutes = 15): void {
    this.restaurants.set(id, { location: { ...location }, prepMinutes });
  }

  placeOrder(input: NewOrder): Order {
    if (this.orders.has(input.id)) throw new Error(`order ${input.id} already exists`);
    if (!this.restaurants.has(input.restaurantId)) throw new Error(`unknown restaurant ${input.restaurantId}`);
    if (input.items.length === 0) throw new RangeError('an order needs at least one item');
    for (const it of input.items) {
      if (!Number.isInteger(it.price) || it.price < 0) throw new RangeError('price must be a non-negative integer (paise)');
      if (!Number.isInteger(it.qty) || it.qty < 1) throw new RangeError('qty must be an integer >= 1');
    }
    const order: Order = {
      ...input,
      items: input.items.map((i) => ({ ...i })),
      deliveryLocation: { ...input.deliveryLocation },
      total: input.items.reduce((s, i) => s + i.price * i.qty, 0),
      state: 'placed',
      partnerId: null,
    };
    this.orders.set(order.id, { order, enteredAt: { placed: this.now() } });
    this.emit({ orderId: order.id, type: 'order_placed' });
    return this.copy(order);
  }

  getOrder(id: string): Order {
    return this.copy(this.rec(id).order);
  }

  advance(orderId: string, to: OrderState): Order {
    const r = this.rec(orderId);
    const from = r.order.state;
    if (!TRANSITIONS[from].includes(to)) throw new InvalidTransitionError(`cannot go from ${from} to ${to}`);
    if (to === 'picked_up' && !r.order.partnerId) throw new InvalidTransitionError('no delivery partner assigned');
    r.order.state = to;
    r.enteredAt[to] = this.now();
    this.emit({ orderId, type: 'state_changed', from, to });
    if (to === 'delivered') {
      const p = this.partners.get(r.order.partnerId!)!;
      p.location = { ...r.order.deliveryLocation };
      p.orderId = null;
    }
    return this.copy(r.order);
  }

  // ------------------------------------------------------------ L2

  addPartner(id: string, location: Point): void {
    this.partners.set(id, { location: { ...location }, orderId: null });
  }

  updatePartnerLocation(id: string, location: Point): void {
    const p = this.partners.get(id);
    if (!p) throw new Error(`unknown partner ${id}`);
    p.location = { ...location };
  }

  assignPartner(orderId: string): string | null {
    const r = this.rec(orderId);
    if (r.order.partnerId) return r.order.partnerId; // idempotent: calling twice doesn't steal a second partner
    if (!['accepted', 'preparing', 'ready'].includes(r.order.state)) {
      throw new InvalidTransitionError(`cannot assign a partner while ${r.order.state}`);
    }
    const restaurant = this.restaurants.get(r.order.restaurantId)!;
    let bestId: string | null = null;
    let bestDist = Infinity;
    for (const [id, p] of this.partners) {
      if (p.orderId) continue;
      const d = dist(p.location, restaurant.location);
      if (d < bestDist || (d === bestDist && bestId !== null && id < bestId)) {
        bestId = id;
        bestDist = d;
      }
    }
    if (!bestId) return null;
    this.partners.get(bestId)!.orderId = orderId;
    r.order.partnerId = bestId;
    this.emit({ orderId, type: 'partner_assigned', partnerId: bestId });
    return bestId;
  }

  /** Minutes until delivery, rounded up. */
  eta(orderId: string): number {
    const { order, enteredAt } = this.rec(orderId);
    const restaurant = this.restaurants.get(order.restaurantId)!;
    const travel = (a: Point, b: Point) => dist(a, b) / this.speed;
    const minutesSince = (t: number) => (this.now() - t) / 60_000;
    const lastLeg = travel(restaurant.location, order.deliveryLocation);

    switch (order.state) {
      case 'delivered':
        return 0;
      case 'rejected':
      case 'cancelled':
        throw new InvalidTransitionError(`no ETA for a ${order.state} order`);
      case 'picked_up':
        return Math.ceil(Math.max(0, lastLeg - minutesSince(enteredAt.picked_up!)));
      default: {
        let prep = restaurant.prepMinutes;
        if (order.state === 'preparing') prep = Math.max(0, prep - minutesSince(enteredAt.preparing!));
        if (order.state === 'ready') prep = 0;
        const partner = order.partnerId ? this.partners.get(order.partnerId)! : null;
        const toRestaurant = partner ? travel(partner.location, restaurant.location) : 0;
        // The food and the rider must both be at the restaurant: whichever takes longer.
        return Math.ceil(Math.max(prep, toRestaurant) + lastLeg);
      }
    }
  }

  // ------------------------------------------------------------ L3

  cancel(orderId: string, by: CancelledBy): { refund: number } {
    const r = this.rec(orderId);
    const pct = REFUND_POLICY[by][r.order.state];
    if (pct === undefined) throw new InvalidTransitionError(`${by} cannot cancel a ${r.order.state} order`);
    // Round down: never refund more than was paid, even by a paisa.
    const refund = Math.floor((r.order.total * pct) / 100);
    const from = r.order.state;
    r.order.state = 'cancelled';
    r.enteredAt.cancelled = this.now();
    if (r.order.partnerId) this.partners.get(r.order.partnerId)!.orderId = null;
    this.emit({ orderId, type: 'order_cancelled', from, to: 'cancelled', by, refund });
    return { refund };
  }

  events(orderId?: string): OrderEvent[] {
    return this.log.filter((e) => orderId === undefined || e.orderId === orderId).map((e) => ({ ...e }));
  }

  /** Rebuild every order's state from the log alone. Events are applied in `seq` order. */
  static replay(events: OrderEvent[]): Map<string, OrderState> {
    const states = new Map<string, OrderState>();
    for (const e of [...events].sort((a, b) => a.seq - b.seq)) {
      if (e.type === 'order_placed') {
        states.set(e.orderId, 'placed');
        continue;
      }
      if (!states.has(e.orderId)) throw new Error(`event ${e.seq} for unknown order ${e.orderId}`);
      if (e.type === 'state_changed' || e.type === 'order_cancelled') states.set(e.orderId, e.to!);
    }
    return states;
  }

  // ------------------------------------------------------------ internals

  private rec(id: string): Record_ {
    const r = this.orders.get(id);
    if (!r) throw new Error(`unknown order ${id}`);
    return r;
  }

  private emit(e: Omit<OrderEvent, 'seq' | 'at'>): void {
    this.log.push({ seq: this.log.length + 1, at: this.now(), ...e });
  }

  private copy(o: Order): Order {
    return { ...o, items: o.items.map((i) => ({ ...i })), deliveryLocation: { ...o.deliveryLocation } };
  }
}
