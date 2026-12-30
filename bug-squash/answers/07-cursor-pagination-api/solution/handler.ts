import { InvalidCursorError } from './cursor';
import type { Order, OrderStatus, OrderStore } from './order-store';
import { listOrders, type Page, type SortOrder } from './paginate';

export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

/** Query string values as the HTTP framework hands them over: strings or missing. */
export interface ListOrdersRequest {
  limit?: string;
  cursor?: string;
  order?: string;
  status?: string;
}

export type ListOrdersResponse =
  | { status: 200; body: Page<Order> }
  | { status: 400; body: { error: string } };

const STATUSES: OrderStatus[] = ['pending', 'paid', 'refunded'];

export function parseLimit(raw: string | undefined): number {
  const n = Number.parseInt(raw ?? '', 10);
  if (Number.isNaN(n)) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, n));
}

/** GET /orders?limit=&cursor=&order=asc|desc&status= */
export function handleListOrders(store: OrderStore, req: ListOrdersRequest): ListOrdersResponse {
  const order = req.order ?? 'desc';
  if (order !== 'asc' && order !== 'desc') {
    return { status: 400, body: { error: 'order must be asc or desc' } };
  }
  if (req.status !== undefined && !STATUSES.includes(req.status as OrderStatus)) {
    return { status: 400, body: { error: `unknown status ${req.status}` } };
  }

  try {
    const page = listOrders(store, {
      limit: parseLimit(req.limit),
      cursor: req.cursor || undefined,
      order: order as SortOrder,
      status: req.status as OrderStatus | undefined,
    });
    return { status: 200, body: page };
  } catch (err) {
    if (err instanceof InvalidCursorError) {
      return { status: 400, body: { error: 'invalid cursor' } };
    }
    throw err;
  }
}
