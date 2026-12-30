import type { EventBus } from './events';
import { orderTotal, validateItems, type LineItem } from './pricing';
import { assertTransition, canTransition, type OrderStatus } from './states';
import type { Order, OrderStore } from './store';

export class OrderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrderError';
  }
}

export type Webhook =
  | { id: string; type: 'payment.captured'; orderId: string; paymentId: string; amountPaise: number }
  | { id: string; type: 'shipment.delivered'; orderId: string };

export class OrderService {
  private nextId = 1;
  private readonly seenWebhooks = new Set<string>();

  constructor(
    private readonly store: OrderStore,
    private readonly bus: EventBus,
    private readonly now: () => number = Date.now,
  ) {}

  async create(customerId: string, items: LineItem[]): Promise<Order> {
    validateItems(items);
    const order: Order = {
      id: `ORD-${this.nextId++}`,
      customerId,
      items: structuredClone(items),
      totalPaise: orderTotal(items),
      paidPaise: 0,
      refundedPaise: 0,
      status: 'created',
      history: [],
    };
    await this.store.save(order);
    await this.bus.emit({ type: 'order.created', orderId: order.id, status: order.status, at: this.now() });
    return order;
  }

  async get(orderId: string): Promise<Order> {
    const order = await this.store.get(orderId);
    if (!order) throw new OrderError(`order ${orderId} not found`);
    return order;
  }

  async pay(orderId: string, payment: { id: string; amountPaise: number }): Promise<Order> {
    const order = await this.get(orderId);
    if (payment.amountPaise !== order.totalPaise) {
      throw new OrderError(`payment of ${payment.amountPaise} does not match total ${order.totalPaise}`);
    }
    return this.transition(order, 'paid', (o) => {
      o.paidPaise = payment.amountPaise;
      o.paymentId = payment.id;
    });
  }

  async ship(orderId: string): Promise<Order> {
    return this.transition(await this.get(orderId), 'shipped');
  }

  async deliver(orderId: string): Promise<Order> {
    return this.transition(await this.get(orderId), 'delivered');
  }

  async cancel(orderId: string): Promise<Order> {
    return this.transition(await this.get(orderId), 'cancelled');
  }

  /** Partial refunds are allowed. A full refund moves the order to 'refunded' when the lifecycle allows it. */
  async refund(orderId: string, amountPaise: number): Promise<Order> {
    const order = await this.get(orderId);
    if (!Number.isInteger(amountPaise) || amountPaise <= 0) throw new OrderError('refund amount must be a positive integer');
    const refundable = order.totalPaise - order.refundedPaise;
    if (amountPaise > refundable) {
      throw new OrderError(`refund of ${amountPaise} exceeds refundable amount ${refundable}`);
    }
    const refunded = order.refundedPaise + amountPaise;
    if (refunded === order.paidPaise && canTransition(order.status, 'refunded')) {
      return this.transition(order, 'refunded', (o) => {
        o.refundedPaise = refunded;
      });
    }
    const updated = { ...order, refundedPaise: refunded };
    await this.store.save(updated);
    await this.bus.emit({ type: 'order.partially_refunded', orderId, status: updated.status, at: this.now() });
    return updated;
  }

  /** Payment and courier providers retry webhooks, sometimes at the same moment. Each id is applied once. */
  async handleWebhook(webhook: Webhook): Promise<'processed' | 'duplicate'> {
    if (this.seenWebhooks.has(webhook.id)) return 'duplicate';
    try {
      if (webhook.type === 'payment.captured') {
        await this.pay(webhook.orderId, { id: webhook.paymentId, amountPaise: webhook.amountPaise });
      } else {
        await this.deliver(webhook.orderId);
      }
    } catch (err) {
      this.seenWebhooks.delete(webhook.id); // let the provider's retry try again
      throw err;
    }
    this.seenWebhooks.add(webhook.id);
    return 'processed';
  }

  private async transition(order: Order, to: OrderStatus, apply?: (o: Order) => void): Promise<Order> {
    assertTransition(order.status, to);
    const at = this.now();
    const updated: Order = { ...order, status: to, history: [...order.history, { from: order.status, to, at }] };
    apply?.(updated);
    await this.bus.emit({ type: `order.${to}`, orderId: order.id, status: to, at });
    await this.store.save(updated);
    return updated;
  }
}
