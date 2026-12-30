// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface OutboxEvent {
  id: string;
  aggregateId: string;
  type: string;
  payload: unknown;
  seq: number; // 1, 2, 3 ... per aggregate
}

export type OutboxStatus = 'pending' | 'published' | 'dead';

export interface OutboxRecord extends OutboxEvent {
  status: OutboxStatus;
  attempts: number;
  lastError?: string;
}

export interface Transaction {
  save(entityId: string, data: unknown): void;
  get(entityId: string): unknown;
  addEvent(aggregateId: string, type: string, payload: unknown): OutboxEvent;
}

export type Publish = (event: OutboxEvent) => Promise<void>;

export class OutboxStore {
  transaction<T>(fn: (tx: Transaction) => T): T {
    throw new Error('TODO');
  }

  getEntity(id: string): unknown {
    throw new Error('TODO');
  }

  /** All outbox records in creation order (copies). */
  outbox(): OutboxRecord[] {
    throw new Error('TODO');
  }

  pending(): OutboxRecord[] {
    throw new Error('TODO');
  }

  markPublished(id: string): void {
    throw new Error('TODO');
  }

  // L2
  /** Records a failed attempt; returns the new status ('dead' once attempts reach maxAttempts). */
  markFailed(id: string, error: string, maxAttempts: number): OutboxStatus {
    throw new Error('TODO');
  }

  deadLetters(): OutboxRecord[] {
    throw new Error('TODO');
  }
}

export interface RelayOptions {
  maxAttempts?: number; // L2, default 5
}

export class OutboxRelay {
  constructor(store: OutboxStore, publish: Publish, options: RelayOptions = {}) {
    throw new Error('TODO');
  }

  relayOnce(): Promise<{ published: number; failed: number }> {
    throw new Error('TODO');
  }
}

// L3
export type Handler = (event: OutboxEvent) => void | Promise<void>;

export class InboxConsumer {
  constructor(handler: Handler) {
    throw new Error('TODO');
  }

  /** Returns true if the handler ran, false if the event was a duplicate. */
  handle(event: OutboxEvent): Promise<boolean> {
    throw new Error('TODO');
  }

  hasProcessed(eventId: string): boolean {
    throw new Error('TODO');
  }
}
