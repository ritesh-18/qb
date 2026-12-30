import type { LineItem } from './pricing';
import type { OrderStatus } from './states';

export interface Order {
  id: string;
  customerId: string;
  items: LineItem[];
  totalPaise: number;
  paidPaise: number;
  refundedPaise: number;
  status: OrderStatus;
  paymentId?: string;
  history: Array<{ from: OrderStatus; to: OrderStatus; at: number }>;
}

/** In-memory stand-in for the orders table. Async like a real database, and it copies on read and write. */
export class OrderStore {
  private readonly rows = new Map<string, Order>();

  async get(id: string): Promise<Order | undefined> {
    await Promise.resolve();
    const row = this.rows.get(id);
    return row && structuredClone(row);
  }

  async save(order: Order): Promise<void> {
    await Promise.resolve();
    this.rows.set(order.id, structuredClone(order));
  }
}
