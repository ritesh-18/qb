import { beforeEach, describe, expect, it } from 'vitest';
import { exportAllOrders, handleListOrders, listOrders, OrderStore, type Order, type Page } from '../src/index';

const T0 = Date.UTC(2026, 0, 1);

function order(id: string, minute: number, status: Order['status'] = 'paid'): Order {
  return { id, createdAt: T0 + minute * 60_000, amountCents: 1000, status };
}

function ok(res: ReturnType<typeof handleListOrders>): Page<Order> {
  if (res.status !== 200) throw new Error(`expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
  return res.body;
}

/** Follows nextCursor until the end, like an API client. */
function walk(store: OrderStore, limit: number, order: 'asc' | 'desc'): string[] {
  const ids: string[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 50; i++) {
    const page = ok(handleListOrders(store, { limit: String(limit), order, cursor }));
    ids.push(...page.items.map((o) => o.id));
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }
  return ids;
}

describe('listing', () => {
  let store: OrderStore;

  beforeEach(() => {
    store = new OrderStore();
    store.insertMany([order('o1', 1), order('o2', 2, 'refunded'), order('o3', 3), order('o4', 4, 'pending')]);
  });

  it('returns newest first by default', () => {
    const page = ok(handleListOrders(store, {}));
    expect(page.items.map((o) => o.id)).toEqual(['o4', 'o3', 'o2', 'o1']);
    expect(page.hasMore).toBe(false);
    expect(page.nextCursor).toBeNull();
  });

  it('returns oldest first when order=asc', () => {
    const page = ok(handleListOrders(store, { order: 'asc' }));
    expect(page.items.map((o) => o.id)).toEqual(['o1', 'o2', 'o3', 'o4']);
  });

  it('filters by status', () => {
    const page = ok(handleListOrders(store, { status: 'paid' }));
    expect(page.items.map((o) => o.id)).toEqual(['o3', 'o1']);
  });

  it('gives a cursor when there are more results', () => {
    const page = ok(handleListOrders(store, { limit: '3', order: 'asc' }));
    expect(page.items).toHaveLength(3);
    expect(page.hasMore).toBe(true);
    expect(page.nextCursor).toEqual(expect.any(String));
  });

  it('keeps the status filter on the next page', () => {
    const first = ok(handleListOrders(store, { limit: '1', status: 'paid', order: 'asc' }));
    const second = ok(handleListOrders(store, { limit: '1', status: 'paid', order: 'asc', cursor: first.nextCursor ?? '' }));
    expect([...first.items, ...second.items].map((o) => o.id)).toEqual(['o1', 'o3']);
  });
});

describe('paging', () => {
  let store: OrderStore;

  beforeEach(() => {
    store = new OrderStore();
  });

  it('walks every order once, oldest first', () => {
    store.insertMany([order('a', 1), order('b', 2), order('c', 3), order('d', 4), order('e', 5)]);
    expect(walk(store, 2, 'asc')).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('says there is no next page when the last page is exactly full', () => {
    store.insertMany([order('a', 1), order('b', 2), order('c', 3), order('d', 4)]);
    const first = listOrders(store, { limit: 2, order: 'asc' });
    const second = listOrders(store, { limit: 2, order: 'asc', cursor: first.nextCursor ?? undefined });
    expect(second.items.map((o) => o.id)).toEqual(['c', 'd']);
    expect(second.hasMore).toBe(false);
    expect(second.nextCursor).toBeNull();
  });

  it('walks every order once, newest first', () => {
    store.insertMany([order('a', 1), order('b', 2), order('c', 3), order('d', 4), order('e', 5)]);
    expect(walk(store, 2, 'desc')).toEqual(['e', 'd', 'c', 'b', 'a']);
  });

  it('handles orders created in the same millisecond', () => {
    // A bulk import wrote three orders with the same timestamp.
    store.insertMany([order('a', 1), order('m3', 2), order('m1', 2), order('m2', 2), order('z', 3)]);
    expect(walk(store, 2, 'asc')).toEqual(['a', 'm1', 'm2', 'm3', 'z']);
  });
});

describe('limits', () => {
  let store: OrderStore;

  beforeEach(() => {
    store = new OrderStore();
    store.insertMany(Array.from({ length: 130 }, (_, i) => order(`o${String(i).padStart(3, '0')}`, i)));
  });

  it('uses 20 when no limit is given', () => {
    expect(ok(handleListOrders(store, {})).items).toHaveLength(20);
  });

  it('caps the limit at 100', () => {
    expect(ok(handleListOrders(store, { limit: '500' })).items).toHaveLength(100);
  });

  it('treats a limit below 1 as 1', () => {
    expect(ok(handleListOrders(store, { limit: '0' })).items).toHaveLength(1);
  });
});

describe('errors', () => {
  it('rejects a cursor with missing fields', () => {
    const store = new OrderStore();
    const cursor = Buffer.from(JSON.stringify({ t: 'yesterday' })).toString('base64url');
    expect(handleListOrders(store, { cursor }).status).toBe(400);
  });

  it('rejects an unknown sort order', () => {
    const store = new OrderStore();
    expect(handleListOrders(store, { order: 'newest' }).status).toBe(400);
  });
});

describe('store', () => {
  it('still reports the last inserted order after the list is viewed', () => {
    const store = new OrderStore();
    store.insertMany([order('o1', 10), order('o2', 20)]);
    store.insert(order('backfilled', 5)); // old order synced late from the POS system
    handleListOrders(store, { order: 'asc' });
    expect(store.lastInserted()?.id).toBe('backfilled');
  });
});

describe('export', () => {
  it('collects every page', () => {
    const store = new OrderStore();
    store.insertMany([order('a', 1), order('b', 2), order('c', 3), order('d', 4), order('e', 5)]);
    const result = exportAllOrders(store, { pageSize: 2 });
    expect(result.orders.map((o) => o.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(result.pages).toBe(3);
  });
});
