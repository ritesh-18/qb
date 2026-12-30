import type { Order, OrderStatus, OrderStore } from './order-store';
import { listOrders } from './paginate';

export interface ExportOptions {
  pageSize?: number;
  status?: OrderStatus;
  /** Safety net against a cursor that never advances. */
  maxPages?: number;
}

export interface ExportResult {
  orders: Order[];
  pages: number;
}

/**
 * Nightly CSV export: walks every page of the listing, oldest first,
 * exactly like an API client would.
 */
export function exportAllOrders(store: OrderStore, options: ExportOptions = {}): ExportResult {
  const pageSize = options.pageSize ?? 100;
  const maxPages = options.maxPages ?? 10_000;
  const orders: Order[] = [];
  let cursor: string | undefined;
  let pages = 0;

  do {
    if (pages >= maxPages) throw new Error(`export stopped after ${maxPages} pages`);
    const page = listOrders(store, { limit: pageSize, cursor, order: 'asc', status: options.status });
    pages++;
    orders.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);

  return { orders, pages };
}
