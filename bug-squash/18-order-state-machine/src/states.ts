// The order lifecycle. Every status change must go through assertTransition().
//
//   created ──► paid ──► shipped ──► delivered
//      │          │                     │
//      ▼          ▼                     ▼
//   cancelled ◄───┘                  refunded
//      │                                ▲
//      └────────────────────────────────┘   (and paid ──► refunded)

export type OrderStatus = 'created' | 'paid' | 'shipped' | 'delivered' | 'cancelled' | 'refunded';

const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  created: ['paid', 'cancelled'],
  paid: ['shipped', 'cancelled', 'refunded'],
  shipped: ['delivered'],
  delivered: ['refunded', 'cancelled'],
  cancelled: ['refunded'],
  refunded: [],
};

export class InvalidTransitionError extends Error {
  constructor(
    readonly from: OrderStatus,
    readonly to: OrderStatus,
  ) {
    super(`cannot move order from ${from} to ${to}`);
    this.name = 'InvalidTransitionError';
  }
}

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canTransition(from, to)) throw new InvalidTransitionError(from, to);
}
