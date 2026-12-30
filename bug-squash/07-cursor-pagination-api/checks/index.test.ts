import { beforeEach, describe, expect, it } from 'vitest';
import { encodeCursor, exportAllOrders, handleListOrders, listOrders, OrderStore, type Order } from '../src/index';

const T0 = Date.UTC(2026, 0, 1);

function order(id: string, minute: number): Order {
  return { id, createdAt: T0 + minute * 60_000, amountCents: 500, status: 'paid' };
}

describe('checks: cursor pagination', () => {
  let store: OrderStore;

  beforeEach(() => {
    store = new OrderStore();
    store.insertMany(Array.from({ length: 30 }, (_, i) => order(`o${String(i).padStart(2, '0')}`, i)));
  });

  it('uses the default limit when limit is empty', () => {
    const res = handleListOrders(store, { limit: '' });
    expect(res.status).toBe(200);
    if (res.status === 200) {
      expect(res.body.items).toHaveLength(20);
      expect(res.body.hasMore).toBe(true);
    }
  });

  it('uses the default limit when limit is not a number', () => {
    const res = handleListOrders(store, { limit: 'abc' });
    expect(res.status).toBe(200);
    if (res.status === 200) expect(res.body.items).toHaveLength(20);
  });

  it('returns 400, not an exception, for a truncated cursor', () => {
    const good = encodeCursor({ createdAt: T0, id: 'o05' });
    expect(() => handleListOrders(store, { cursor: good.slice(0, -5) })).not.toThrow();
    expect(handleListOrders(store, { cursor: good.slice(0, -5) }).status).toBe(400);
  });

  it('returns 400 for a cursor that is not base64 JSON at all', () => {
    expect(() => handleListOrders(store, { cursor: 'page-2' })).not.toThrow();
    expect(handleListOrders(store, { cursor: 'page-2' }).status).toBe(400);
  });

  it('does not request an empty extra page when the data divides evenly', () => {
    const result = exportAllOrders(store, { pageSize: 10 });
    expect(result.orders).toHaveLength(30);
    expect(result.pages).toBe(3);
  });

  it('pages one at a time through a run of equal timestamps without repeats', () => {
    const s = new OrderStore();
    s.insertMany([order('c', 1), order('a', 1), order('b', 1), order('d', 2)]);
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let i = 0; i < 10; i++) {
      const page = listOrders(s, { limit: 1, order: 'desc', cursor });
      seen.push(...page.items.map((o) => o.id));
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
    expect(seen).toEqual(['d', 'c', 'b', 'a']);
  });
});
