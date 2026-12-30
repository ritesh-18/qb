export type OverflowPolicy = 'overwrite' | 'reject' | 'throw';

export class BufferFullError extends Error {
  constructor(capacity: number) {
    super(`buffer full (capacity ${capacity})`);
    this.name = 'BufferFullError';
  }
}

/**
 * Fixed-size circular buffer. `head` is the index of the oldest item;
 * the next write goes to (head + size) % capacity.
 */
export class RingBuffer<T> {
  private readonly slots: Array<T | undefined>;
  private head = 0;
  private count = 0;
  private droppedCount = 0;
  private readonly policy: OverflowPolicy;

  constructor(capacity: number, options?: { policy?: OverflowPolicy }) {
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new RangeError('capacity must be an integer >= 1');
    }
    this.slots = new Array<T | undefined>(capacity);
    this.policy = options?.policy ?? 'overwrite';
  }

  get capacity(): number {
    return this.slots.length;
  }

  get size(): number {
    return this.count;
  }

  get isFull(): boolean {
    return this.count === this.slots.length;
  }

  /** Returns true if the item was stored. */
  push(item: T): boolean {
    if (this.isFull) {
      if (this.policy === 'throw') throw new BufferFullError(this.capacity);
      this.droppedCount++;
      if (this.policy === 'reject') return false;
      // overwrite: the oldest slot becomes the newest
      this.slots[this.head] = item;
      this.head = (this.head + 1) % this.capacity;
      return true;
    }
    this.slots[(this.head + this.count) % this.capacity] = item;
    this.count++;
    return true;
  }

  shift(): T | undefined {
    if (this.count === 0) return undefined;
    const item = this.slots[this.head];
    this.slots[this.head] = undefined; // let the GC reclaim it
    this.head = (this.head + 1) % this.capacity;
    this.count--;
    return item;
  }

  toArray(): T[] {
    return [...this];
  }

  // ---- L2 ----

  get dropped(): number {
    return this.droppedCount;
  }

  /** The newest n items, oldest first (like `tail -n`). */
  tail(n: number): T[] {
    if (!Number.isInteger(n) || n < 0) throw new RangeError('n must be an integer >= 0');
    const k = Math.min(n, this.count);
    const out: T[] = [];
    for (let i = this.count - k; i < this.count; i++) {
      out.push(this.slots[(this.head + i) % this.capacity] as T);
    }
    return out;
  }

  *[Symbol.iterator](): Iterator<T> {
    for (let i = 0; i < this.count; i++) {
      yield this.slots[(this.head + i) % this.capacity] as T;
    }
  }
}

// ---- L3 ----

export interface LogEntry {
  seq: number; // global, 1-based, gap-free
  producer: string;
  producerSeq: number;
  message: string;
}

export class SequenceGapError extends Error {
  constructor(
    readonly producer: string,
    readonly expected: number,
    readonly got: number,
  ) {
    super(`sequence gap for ${producer}: expected ${expected}, got ${got}`);
    this.name = 'SequenceGapError';
  }
}

export interface ReadResult {
  entries: LogEntry[];
  missed: number;
}

export interface LogReader {
  poll(max?: number): ReadResult;
  readonly lag: number;
}

/**
 * Global sequence numbers make the slot for any seq computable:
 * seq s lives at index (s - 1) % capacity, and only seqs > lastSeq - capacity survive.
 */
export class LogBuffer {
  private readonly slots: Array<LogEntry | undefined>;
  private last = 0;
  private readonly producerLast = new Map<string, number>();

  constructor(capacity: number) {
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new RangeError('capacity must be an integer >= 1');
    }
    this.slots = new Array<LogEntry | undefined>(capacity);
  }

  get lastSeq(): number {
    return this.last;
  }

  get oldestSeq(): number {
    return Math.max(1, this.last - this.slots.length + 1);
  }

  /** Returns the stored entry, or null for a duplicate (an already-seen producerSeq). */
  append(producer: string, producerSeq: number, message: string): LogEntry | null {
    if (!Number.isInteger(producerSeq) || producerSeq < 1) {
      throw new RangeError('producerSeq must be an integer >= 1');
    }
    const prev = this.producerLast.get(producer) ?? 0;
    if (producerSeq <= prev) return null; // retry of something we already have
    if (producerSeq !== prev + 1) throw new SequenceGapError(producer, prev + 1, producerSeq);
    this.producerLast.set(producer, producerSeq);
    const entry: LogEntry = { seq: ++this.last, producer, producerSeq, message };
    this.slots[(entry.seq - 1) % this.slots.length] = entry;
    return entry;
  }

  reader(start: 'earliest' | 'latest' = 'earliest'): LogReader {
    let next = start === 'earliest' ? this.oldestSeq : this.last + 1;
    const buf = this;
    return {
      poll(max = Infinity): ReadResult {
        if (!(max >= 0)) throw new RangeError('max must be >= 0');
        let missed = 0;
        const oldest = buf.oldestSeq;
        if (next < oldest) {
          // The writer lapped us: those entries were overwritten before we read them.
          missed = oldest - next;
          next = oldest;
        }
        const entries: LogEntry[] = [];
        while (next <= buf.last && entries.length < max) {
          entries.push(buf.slots[(next - 1) % buf.slots.length]!);
          next++;
        }
        return { entries, missed };
      },
      get lag(): number {
        return buf.last - next + 1;
      },
    };
  }
}
