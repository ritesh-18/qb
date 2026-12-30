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

/**
 * A tiny in-memory "database" with two tables, entities and outbox,
 * and all-or-nothing transactions.
 */
export class OutboxStore {
  private entities = new Map<string, unknown>();
  private records: OutboxRecord[] = [];
  private lastSeq = new Map<string, number>();
  private nextId = 1;

  transaction<T>(fn: (tx: Transaction) => T): T {
    const staged = new Map<string, unknown>();
    const events: OutboxRecord[] = [];
    const seqs = new Map(this.lastSeq);
    let nextId = this.nextId;
    const tx: Transaction = {
      save: (id, data) => void staged.set(id, data),
      get: (id) => (staged.has(id) ? staged.get(id) : this.entities.get(id)),
      addEvent: (aggregateId, type, payload) => {
        const seq = (seqs.get(aggregateId) ?? 0) + 1;
        seqs.set(aggregateId, seq);
        const rec: OutboxRecord = { id: `evt-${nextId++}`, aggregateId, type, payload, seq, status: 'pending', attempts: 0 };
        events.push(rec);
        return toEvent(rec);
      },
    };
    const result = fn(tx); // if this throws, nothing below runs: nothing is written
    for (const [id, data] of staged) this.entities.set(id, data);
    this.records.push(...events);
    this.lastSeq = seqs;
    this.nextId = nextId;
    return result;
  }

  getEntity(id: string): unknown {
    return this.entities.get(id);
  }

  outbox(): OutboxRecord[] {
    return this.records.map((r) => ({ ...r }));
  }

  pending(): OutboxRecord[] {
    return this.outbox().filter((r) => r.status === 'pending');
  }

  deadLetters(): OutboxRecord[] {
    return this.outbox().filter((r) => r.status === 'dead');
  }

  markPublished(id: string): void {
    this.find(id).status = 'published';
  }

  markFailed(id: string, error: string, maxAttempts: number): OutboxStatus {
    const r = this.find(id);
    r.attempts++;
    r.lastError = error;
    if (r.attempts >= maxAttempts) r.status = 'dead';
    return r.status;
  }

  private find(id: string): OutboxRecord {
    const r = this.records.find((x) => x.id === id);
    if (!r) throw new Error(`unknown outbox record ${id}`);
    return r;
  }
}

function toEvent(r: OutboxRecord): OutboxEvent {
  return { id: r.id, aggregateId: r.aggregateId, type: r.type, payload: r.payload, seq: r.seq };
}

export interface RelayOptions {
  maxAttempts?: number;
}

export class OutboxRelay {
  private readonly maxAttempts: number;

  constructor(private readonly store: OutboxStore, private readonly publish: Publish, options: RelayOptions = {}) {
    this.maxAttempts = options.maxAttempts ?? 5;
  }

  async relayOnce(): Promise<{ published: number; failed: number }> {
    let published = 0;
    let failed = 0;
    const blocked = new Set<string>(); // aggregates with an earlier event still pending
    for (const rec of this.store.pending()) {
      if (blocked.has(rec.aggregateId)) continue;
      try {
        await this.publish(toEvent(rec));
        this.store.markPublished(rec.id);
        published++;
      } catch (err) {
        failed++;
        const status = this.store.markFailed(rec.id, err instanceof Error ? err.message : String(err), this.maxAttempts);
        // Keep per-aggregate order: later events wait until this one is published.
        // A dead event no longer blocks, or one poison message would stall the aggregate forever.
        if (status === 'pending') blocked.add(rec.aggregateId);
      }
    }
    return { published, failed };
  }
}

export type Handler = (event: OutboxEvent) => void | Promise<void>;

/** Consumer-side dedupe: the "inbox" remembers which event ids it has handled. */
export class InboxConsumer {
  private readonly processed = new Set<string>();
  private readonly inFlight = new Map<string, Promise<void>>();

  constructor(private readonly handler: Handler) {}

  /** Returns true if the handler ran, false if the event was a duplicate. */
  async handle(event: OutboxEvent): Promise<boolean> {
    if (this.processed.has(event.id)) return false;
    const running = this.inFlight.get(event.id);
    if (running) {
      // Same event delivered twice at once: wait for the first attempt, then re-check.
      await running.catch(() => undefined);
      return this.handle(event);
    }
    const p = (async () => {
      await this.handler(event);
      this.processed.add(event.id); // only after success, so a failed event can be retried
    })();
    this.inFlight.set(event.id, p);
    try {
      await p;
      return true;
    } finally {
      this.inFlight.delete(event.id);
    }
  }

  hasProcessed(eventId: string): boolean {
    return this.processed.has(eventId);
  }
}
