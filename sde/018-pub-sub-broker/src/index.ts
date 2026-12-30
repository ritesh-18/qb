// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** May be sync or async. */
export type Handler<T> = (message: T, topic: string) => unknown;

// L3
export interface SubscribeOptions<T> {
  bufferSize?: number;
  onDrop?: (message: T, topic: string) => void;
}

// L3
export interface SubscriptionStats {
  delivered: number;
  dropped: number;
  failed: number;
  pending: number;
}

export interface Subscription {
  readonly pattern: string;
  unsubscribe(): void;
  stats(): SubscriptionStats; // L3
}

// L2
export function topicMatches(pattern: string, topic: string): boolean {
  throw new Error('TODO');
}

export class Broker<T = unknown> {
  constructor() {
    throw new Error('TODO: implement Broker');
  }

  subscribe(pattern: string, handler: Handler<T>, options: SubscribeOptions<T> = {}): Subscription {
    throw new Error('TODO');
  }

  publish(topic: string, message: T): number {
    throw new Error('TODO');
  }

  subscriberCount(): number {
    throw new Error('TODO');
  }
}
