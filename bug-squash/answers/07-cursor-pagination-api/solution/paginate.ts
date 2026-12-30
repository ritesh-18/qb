import { decodeCursor, encodeCursor } from './cursor';
import type { Order, OrderStatus, OrderStore } from './order-store';
import { compareKeys } from './sort-key';

export type SortOrder = 'asc' | 'desc';

export interface ListQuery {
  limit: number;
  cursor?: string;
  order?: SortOrder;
  status?: OrderStatus;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

export function listOrders(store: OrderStore, query: ListQuery): Page<Order> {
  const direction = query.order === 'desc' ? -1 : 1;

  let rows = store.all();
  if (query.status) rows = rows.filter((o) => o.status === query.status);
  rows.sort((a, b) => direction * compareKeys(a, b));

  if (query.cursor) {
    const after = decodeCursor(query.cursor);
    rows = rows.filter((o) => direction * compareKeys(o, after) > 0);
  }

  // Fetch one extra row to learn whether another page exists.
  const window = rows.slice(0, query.limit + 1);
  const hasMore = window.length > query.limit;
  const items = window.slice(0, query.limit);
  const last = items[items.length - 1];

  return {
    items,
    hasMore,
    nextCursor: hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
  };
}
