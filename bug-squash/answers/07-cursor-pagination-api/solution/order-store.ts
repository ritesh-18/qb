export type OrderStatus = 'pending' | 'paid' | 'refunded';

export interface Order {
  id: string;
  /** Epoch milliseconds. Many orders can share a timestamp (bulk imports, retries). */
  createdAt: number;
  amountCents: number;
  status: OrderStatus;
}

/** In-memory stand-in for the orders table. Rows are kept in insertion order. */
export class OrderStore {
  private readonly rows: Order[] = [];

  insert(order: Order): void {
    if (this.rows.some((o) => o.id === order.id)) {
      throw new Error(`duplicate order id ${order.id}`);
    }
    this.rows.push({ ...order });
  }

  insertMany(orders: Order[]): void {
    for (const order of orders) this.insert(order);
  }

  /** All rows, in insertion order. Callers get their own array. */
  all(): Order[] {
    return [...this.rows];
  }

  /** The most recently inserted order, used by the "latest order" widget. */
  lastInserted(): Order | undefined {
    return this.rows[this.rows.length - 1];
  }

  count(): number {
    return this.rows.length;
  }
}
