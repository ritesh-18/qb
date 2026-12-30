import { describe, it, expect, beforeEach } from 'vitest';
import { OrderService, InvalidTransitionError, type NewOrder } from '../src/index';

const MIN = 60_000;

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

function newOrder(id = 'o1', extra: Partial<NewOrder> = {}): NewOrder {
  return {
    id,
    customerId: 'c1',
    restaurantId: 'rest',
    items: [
      { name: 'Dosa', price: 12_000, qty: 2 },
      { name: 'Filter coffee', price: 4_550, qty: 1 },
    ],
    deliveryLocation: { x: 3, y: 4 }, // 5 km from the restaurant
    ...extra,
  };
}

/** Restaurant at (0,0), 15 min prep, speed 0.5 km/min → the last leg takes 10 min. */
function setup() {
  const clock = fakeClock();
  const s = new OrderService({ now: clock.now });
  s.addRestaurant('rest', { x: 0, y: 0 }, 15);
  return { s, clock };
}

describe('L1 · order state machine', () => {
  it('places an order with the right total, in paise', () => {
    const { s } = setup();
    const o = s.placeOrder(newOrder());
    expect(o).toMatchObject({ id: 'o1', state: 'placed', total: 28_550, partnerId: null });
    expect(s.getOrder('o1').total).toBe(28_550);
  });

  it('allows the valid path and the restaurant rejecting a new order', () => {
    const { s } = setup();
    s.addPartner('p1', { x: 0, y: 0 });
    s.placeOrder(newOrder());
    expect(s.advance('o1', 'accepted').state).toBe('accepted');
    s.advance('o1', 'preparing');
    s.advance('o1', 'ready');
    s.assignPartner('o1');
    s.advance('o1', 'picked_up');
    expect(s.advance('o1', 'delivered').state).toBe('delivered');

    s.placeOrder(newOrder('o2'));
    expect(s.advance('o2', 'rejected').state).toBe('rejected');
  });

  it('rejects skipped, backwards and terminal transitions', () => {
    const { s } = setup();
    s.placeOrder(newOrder());
    expect(() => s.advance('o1', 'ready')).toThrow(InvalidTransitionError); // skips steps
    s.advance('o1', 'accepted');
    expect(() => s.advance('o1', 'placed')).toThrow(InvalidTransitionError); // backwards
    expect(() => s.advance('o1', 'rejected')).toThrow(InvalidTransitionError); // only from placed
    expect(() => s.advance('o1', 'cancelled')).toThrow(InvalidTransitionError); // use cancel()
    expect(s.getOrder('o1').state).toBe('accepted');
  });

  it('validates new orders', () => {
    const { s } = setup();
    s.placeOrder(newOrder());
    expect(() => s.placeOrder(newOrder())).toThrow(/exists/);
    expect(() => s.placeOrder(newOrder('o2', { restaurantId: 'nope' }))).toThrow(/restaurant/);
    expect(() => s.placeOrder(newOrder('o3', { items: [] }))).toThrow(RangeError);
    expect(() => s.placeOrder(newOrder('o4', { items: [{ name: 'x', price: 99.5, qty: 1 }] }))).toThrow(RangeError);
    expect(() => s.placeOrder(newOrder('o5', { items: [{ name: 'x', price: 100, qty: 0 }] }))).toThrow(RangeError);
  });

  it('returns copies, not internal state', () => {
    const { s } = setup();
    const o = s.placeOrder(newOrder());
    o.state = 'delivered';
    o.items[0]!.qty = 99;
    expect(s.getOrder('o1').state).toBe('placed');
    expect(s.getOrder('o1').items[0]!.qty).toBe(2);
  });
});

describe('L2 · delivery partner and ETA', () => {
  it('assigns the nearest free partner to the restaurant, once', () => {
    const { s } = setup();
    s.addPartner('far', { x: 10, y: 0 });
    s.addPartner('near', { x: 1, y: 0 });
    s.placeOrder(newOrder());
    s.placeOrder(newOrder('o2'));
    expect(() => s.assignPartner('o1')).toThrow(InvalidTransitionError); // still 'placed'
    s.advance('o1', 'accepted');
    s.advance('o2', 'accepted');
    expect(s.assignPartner('o1')).toBe('near');
    expect(s.assignPartner('o1')).toBe('near'); // idempotent
    expect(s.assignPartner('o2')).toBe('far');
    s.placeOrder(newOrder('o3'));
    s.advance('o3', 'accepted');
    expect(s.assignPartner('o3')).toBeNull(); // everyone is busy
  });

  it('cannot be picked up without a partner, and the partner is freed at the customer', () => {
    const { s } = setup();
    s.placeOrder(newOrder());
    s.advance('o1', 'accepted');
    s.advance('o1', 'preparing');
    s.advance('o1', 'ready');
    expect(() => s.advance('o1', 'picked_up')).toThrow(/partner/);
    s.addPartner('p1', { x: 0, y: 0 });
    s.assignPartner('o1');
    s.advance('o1', 'picked_up');
    s.advance('o1', 'delivered');
    s.placeOrder(newOrder('o2', { deliveryLocation: { x: 0, y: 0 } }));
    s.advance('o2', 'accepted');
    expect(s.assignPartner('o2')).toBe('p1'); // free again
  });

  it('ETA before pickup is max(prep left, partner to restaurant) + restaurant to customer', () => {
    const { s, clock } = setup();
    s.placeOrder(newOrder());
    expect(s.eta('o1')).toBe(25); // 15 prep + 10 travel, no partner yet
    s.advance('o1', 'accepted');
    s.addPartner('p1', { x: 0, y: 10 }); // 20 min away
    s.assignPartner('o1');
    expect(s.eta('o1')).toBe(30); // max(15, 20) + 10
    s.advance('o1', 'preparing');
    clock.advance(6 * MIN);
    s.updatePartnerLocation('p1', { x: 0, y: 1 }); // 2 min away
    expect(s.eta('o1')).toBe(19); // max(9, 2) + 10
    s.advance('o1', 'ready');
    expect(s.eta('o1')).toBe(12); // max(0, 2) + 10
  });

  it('ETA after pickup counts down, rounds up, and is 0 when delivered', () => {
    const { s, clock } = setup();
    s.addPartner('p1', { x: 0, y: 0 });
    s.placeOrder(newOrder());
    for (const st of ['accepted', 'preparing', 'ready'] as const) s.advance('o1', st);
    s.assignPartner('o1');
    s.advance('o1', 'picked_up');
    clock.advance(2.5 * MIN);
    expect(s.eta('o1')).toBe(8); // 7.5 → 8
    clock.advance(20 * MIN);
    expect(s.eta('o1')).toBe(0); // late, but never negative
    s.advance('o1', 'delivered');
    expect(s.eta('o1')).toBe(0);
  });
});

describe('L3 · cancellations, refunds and the event log', () => {
  let s: OrderService;
  let clock: ReturnType<typeof fakeClock>;
  beforeEach(() => {
    ({ s, clock } = setup());
    s.addPartner('p1', { x: 0, y: 0 });
  });

  it('refunds by state and by who cancels', () => {
    s.placeOrder(newOrder('a'));
    expect(s.cancel('a', 'customer')).toEqual({ refund: 28_550 });

    s.placeOrder(newOrder('b'));
    s.advance('b', 'accepted');
    s.advance('b', 'preparing');
    expect(s.cancel('b', 'customer')).toEqual({ refund: 14_275 }); // 50%

    s.placeOrder(newOrder('c', { items: [{ name: 'Idli', price: 333, qty: 1 }] }));
    s.advance('c', 'accepted');
    s.advance('c', 'preparing');
    expect(s.cancel('c', 'customer')).toEqual({ refund: 166 }); // 166.5 rounds down

    s.placeOrder(newOrder('d'));
    s.advance('d', 'accepted');
    s.advance('d', 'preparing');
    s.advance('d', 'ready');
    expect(s.cancel('d', 'restaurant')).toEqual({ refund: 28_550 }); // restaurant's fault: full refund
    expect(s.getOrder('d').state).toBe('cancelled');
  });

  it('a customer gets nothing once the food is ready, and nobody can cancel after pickup', () => {
    s.placeOrder(newOrder('a'));
    for (const st of ['accepted', 'preparing', 'ready'] as const) s.advance('a', st);
    s.placeOrder(newOrder('b'));
    for (const st of ['accepted', 'preparing', 'ready'] as const) s.advance('b', st);
    s.assignPartner('b');
    s.advance('b', 'picked_up');
    expect(s.cancel('a', 'customer')).toEqual({ refund: 0 });
    expect(() => s.cancel('b', 'customer')).toThrow(InvalidTransitionError);
    expect(() => s.cancel('b', 'restaurant')).toThrow(InvalidTransitionError);
    expect(() => s.cancel('a', 'customer')).toThrow(InvalidTransitionError); // already cancelled
  });

  it('cancelling frees the partner', () => {
    s.placeOrder(newOrder('a'));
    s.advance('a', 'accepted');
    expect(s.assignPartner('a')).toBe('p1');
    s.cancel('a', 'restaurant');
    s.placeOrder(newOrder('b'));
    s.advance('b', 'accepted');
    expect(s.assignPartner('b')).toBe('p1');
  });

  it('records every change in order, with timestamps', () => {
    s.placeOrder(newOrder('a'));
    clock.advance(1000);
    s.advance('a', 'accepted');
    s.assignPartner('a');
    s.placeOrder(newOrder('b'));
    s.cancel('a', 'customer');
    const log = s.events('a');
    expect(log.map((e) => e.type)).toEqual(['order_placed', 'state_changed', 'partner_assigned', 'order_cancelled']);
    expect(log[1]).toMatchObject({ seq: 2, from: 'placed', to: 'accepted', at: 1000 });
    expect(log[2]).toMatchObject({ partnerId: 'p1' });
    expect(log[3]).toMatchObject({ seq: 5, by: 'customer', refund: 28_550, to: 'cancelled' });
    expect(s.events().map((e) => e.seq)).toEqual([1, 2, 3, 4, 5]);
  });

  it('replays the log, in seq order, to rebuild every order state', () => {
    s.placeOrder(newOrder('a'));
    s.placeOrder(newOrder('b'));
    s.advance('a', 'accepted');
    s.advance('b', 'rejected');
    s.advance('a', 'preparing');
    const shuffled = s.events().reverse();
    const states = OrderService.replay(shuffled);
    expect(states.get('a')).toBe('preparing');
    expect(states.get('b')).toBe('rejected');
    expect(() => OrderService.replay([{ seq: 1, orderId: 'x', type: 'state_changed', at: 0, to: 'ready' }])).toThrow(/unknown order/);
  });
});
