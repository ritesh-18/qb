import { describe, it, expect } from 'vitest';
import {
  paginateOffset,
  paginateCursor,
  encodeCursor,
  decodeCursor,
  InvalidCursorError,
} from '../src/index';

interface Order {
  id: string;
  createdAt: number;
}

const order = (id: string, createdAt: number): Order => ({ id, createdAt });
const byTime = (o: Order) => o.createdAt;
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

/** 10 orders; several share a timestamp so ties must be broken by id. */
function sampleOrders(): Order[] {
  return [
    order('o05', 300),
    order('o01', 100),
    order('o03', 200),
    order('o02', 200),
    order('o04', 200),
    order('o07', 400),
    order('o06', 300),
    order('o09', 500),
    order('o08', 500),
    order('o10', 600),
  ];
}
const SORTED = ['o01', 'o02', 'o03', 'o04', 'o05', 'o06', 'o07', 'o08', 'o09', 'o10'];

function walkForward(rows: Order[], limit: number): string[] {
  const seen: string[] = [];
  let after: string | undefined;
  for (let guard = 0; guard < 100; guard++) {
    const p = paginateCursor(rows, { sortBy: byTime, limit, after });
    seen.push(...ids(p.items));
    if (!p.hasNext) break;
    after = p.nextCursor!;
  }
  return seen;
}

describe('L1 · offset pagination', () => {
  it('returns the requested page and metadata', () => {
    const items = [1, 2, 3, 4, 5, 6, 7];
    expect(paginateOffset(items, 1, 3)).toEqual({ items: [1, 2, 3], page: 1, pageSize: 3, total: 7, totalPages: 3, hasNext: true });
    expect(paginateOffset(items, 3, 3)).toEqual({ items: [7], page: 3, pageSize: 3, total: 7, totalPages: 3, hasNext: false });
  });

  it('a page past the end is empty, not an error', () => {
    const p = paginateOffset([1, 2], 5, 10);
    expect(p.items).toEqual([]);
    expect(p.hasNext).toBe(false);
    expect(p.totalPages).toBe(1);
  });

  it('handles an empty list', () => {
    expect(paginateOffset([], 1, 10)).toEqual({ items: [], page: 1, pageSize: 10, total: 0, totalPages: 0, hasNext: false });
  });

  it('an exact multiple of pageSize has no next page on the last page', () => {
    expect(paginateOffset([1, 2, 3, 4], 2, 2).hasNext).toBe(false);
  });

  it('rejects invalid page and pageSize', () => {
    expect(() => paginateOffset([1], 0, 10)).toThrow(RangeError);
    expect(() => paginateOffset([1], 1, 0)).toThrow(RangeError);
    expect(() => paginateOffset([1], 1.5, 10)).toThrow(RangeError);
  });
});

describe('L2 · opaque cursor, stable with ties', () => {
  it('cursor round-trips and is URL-safe base64', () => {
    const c = encodeCursor({ v: 200, id: 'o03' });
    expect(c).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeCursor(c)).toEqual({ v: 200, id: 'o03' });
    expect(decodeCursor(encodeCursor({ v: 'b+/?', id: 'x' }))).toEqual({ v: 'b+/?', id: 'x' });
  });

  it('rejects tampered or malformed cursors', () => {
    expect(() => decodeCursor('not a cursor!')).toThrow(InvalidCursorError);
    expect(() => decodeCursor(Buffer.from('{"v":1}').toString('base64url'))).toThrow(InvalidCursorError);
    expect(() => decodeCursor(Buffer.from('hello').toString('base64url'))).toThrow(InvalidCursorError);
    expect(() => paginateCursor(sampleOrders(), { sortBy: byTime, limit: 2, after: '%%%' })).toThrow(InvalidCursorError);
  });

  it('first page is sorted by value then id', () => {
    const p = paginateCursor(sampleOrders(), { sortBy: byTime, limit: 4 });
    expect(ids(p.items)).toEqual(['o01', 'o02', 'o03', 'o04']);
    expect(p.hasNext).toBe(true);
    expect(p.nextCursor).not.toBeNull();
  });

  it('walking every page visits each row exactly once, even when a page ends inside a tie', () => {
    for (const limit of [1, 2, 3, 4, 7, 10, 11]) {
      expect(walkForward(sampleOrders(), limit)).toEqual(SORTED);
    }
  });

  it('the last page has no next cursor', () => {
    const p = paginateCursor(sampleOrders(), { sortBy: byTime, limit: 10 });
    expect(p.hasNext).toBe(false);
    expect(p.nextCursor).toBeNull();
  });

  it('validates limit', () => {
    expect(() => paginateCursor(sampleOrders(), { sortBy: byTime, limit: 0 })).toThrow(RangeError);
    expect(() => paginateCursor(sampleOrders(), { sortBy: byTime, limit: 101 })).toThrow(RangeError);
  });
});

describe('L3 · bidirectional cursors and consistency', () => {
  it('before returns the rows just before the cursor, in ascending order', () => {
    const rows = sampleOrders();
    const p = paginateCursor(rows, { sortBy: byTime, limit: 3, before: encodeCursor({ v: 400, id: 'o07' }) });
    expect(ids(p.items)).toEqual(['o04', 'o05', 'o06']);
    expect(p.hasPrev).toBe(true);
    expect(p.hasNext).toBe(true);
  });

  it('prevCursor from a page leads back to the previous page', () => {
    const rows = sampleOrders();
    const p1 = paginateCursor(rows, { sortBy: byTime, limit: 3 });
    expect(p1.hasPrev).toBe(false);
    expect(p1.prevCursor).toBeNull();
    const p2 = paginateCursor(rows, { sortBy: byTime, limit: 3, after: p1.nextCursor! });
    expect(ids(p2.items)).toEqual(['o04', 'o05', 'o06']);
    const back = paginateCursor(rows, { sortBy: byTime, limit: 3, before: p2.prevCursor! });
    expect(ids(back.items)).toEqual(ids(p1.items));
    expect(back.hasPrev).toBe(false);
  });

  it('the first page reached backwards is short when fewer rows remain', () => {
    const rows = sampleOrders();
    const p = paginateCursor(rows, { sortBy: byTime, limit: 5, before: encodeCursor({ v: 200, id: 'o03' }) });
    expect(ids(p.items)).toEqual(['o01', 'o02']);
    expect(p.hasPrev).toBe(false);
    expect(p.prevCursor).toBeNull();
  });

  it('inserting older rows between requests does not duplicate or skip (unlike offsets)', () => {
    const rows = sampleOrders();
    const p1 = paginateCursor(rows, { sortBy: byTime, limit: 4 });
    const off1 = paginateOffset([...rows].sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1)), 1, 4);

    rows.push(order('o00', 50), order('o02a', 200)); // inserted before the boundary

    const p2 = paginateCursor(rows, { sortBy: byTime, limit: 4, after: p1.nextCursor! });
    expect(ids(p2.items)).toEqual(['o05', 'o06', 'o07', 'o08']);

    const sortedNow = [...rows].sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
    const off2 = paginateOffset(sortedNow, 2, 4);
    // Offsets show o03 and o04 a second time.
    expect(ids(off1.items).filter((id) => ids(off2.items).includes(id))).toEqual(['o03', 'o04']);
  });

  it('the cursor still works after the boundary row is deleted', () => {
    const rows = sampleOrders();
    const p1 = paginateCursor(rows, { sortBy: byTime, limit: 4 }); // ends at o04
    const without = rows.filter((r) => r.id !== 'o04');
    const p2 = paginateCursor(without, { sortBy: byTime, limit: 2, after: p1.nextCursor! });
    expect(ids(p2.items)).toEqual(['o05', 'o06']);
  });

  it('rejects after and before together', () => {
    const c = encodeCursor({ v: 1, id: 'a' });
    expect(() => paginateCursor(sampleOrders(), { sortBy: byTime, limit: 2, after: c, before: c })).toThrow(RangeError);
  });
});
