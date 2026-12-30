// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface Point {
  x: number; // km
  y: number; // km
}

export type OrderState =
  | 'placed'
  | 'accepted'
  | 'rejected'
  | 'preparing'
  | 'ready'
  | 'picked_up'
  | 'delivered'
  | 'cancelled';

export interface OrderItem {
  name: string;
  price: number; // paise, integer
  qty: number;
}

export interface NewOrder {
  id: string;
  customerId: string;
  restaurantId: string;
  items: OrderItem[];
  deliveryLocation: Point;
}

export interface Order extends NewOrder {
  total: number;
  state: OrderState;
  partnerId: string | null;
}

// L3
export type EventType = 'order_placed' | 'state_changed' | 'partner_assigned' | 'order_cancelled';
export type CancelledBy = 'customer' | 'restaurant';

export interface OrderEvent {
  seq: number;
  orderId: string;
  type: EventType;
  at: number;
  from?: OrderState;
  to?: OrderState;
  partnerId?: string;
  by?: CancelledBy;
  refund?: number;
}

export interface OrderServiceOptions {
  now?: () => number; // L2
  speedKmPerMin?: number; // L2
}

export class InvalidTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidTransitionError';
  }
}

export class OrderService {
  constructor(options: OrderServiceOptions = {}) {
    throw new Error('TODO: implement OrderService');
  }

  addRestaurant(id: string, location: Point, prepMinutes = 15): void {
    throw new Error('TODO');
  }

  placeOrder(input: NewOrder): Order {
    throw new Error('TODO');
  }

  getOrder(id: string): Order {
    throw new Error('TODO');
  }

  advance(orderId: string, to: OrderState): Order {
    throw new Error('TODO');
  }

  // L2
  addPartner(id: string, location: Point): void {
    throw new Error('TODO');
  }

  updatePartnerLocation(id: string, location: Point): void {
    throw new Error('TODO');
  }

  assignPartner(orderId: string): string | null {
    throw new Error('TODO');
  }

  eta(orderId: string): number {
    throw new Error('TODO');
  }

  // L3
  cancel(orderId: string, by: CancelledBy): { refund: number } {
    throw new Error('TODO');
  }

  events(orderId?: string): OrderEvent[] {
    throw new Error('TODO');
  }

  static replay(events: OrderEvent[]): Map<string, OrderState> {
    throw new Error('TODO');
  }
}
