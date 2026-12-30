export interface LeakyBucketOptions {
  leakPerTick: number;
  maxQueue?: number; // L2
}

export interface SubmitOptions {
  priority?: number; // L3, higher goes first, default 0
  client?: string; // L3, default ''
}

export interface LeakyStats {
  accepted: number;
  rejected: number;
  released: number;
}

/** FIFO queue with O(1) shift. */
class Queue<T> {
  private items: T[] = [];
  private head = 0;

  get size(): number {
    return this.items.length - this.head;
  }

  push(item: T): void {
    this.items.push(item);
  }

  shift(): T {
    const item = this.items[this.head++] as T;
    if (this.head > 64 && this.head * 2 > this.items.length) {
      this.items = this.items.slice(this.head);
      this.head = 0;
    }
    return item;
  }
}

/**
 * Items wait in the bucket and "leak" out at a fixed rate: at most `leakPerTick` per tick().
 * Inside the bucket: one level per priority; inside a level, one queue per client,
 * served round-robin. A Map keeps insertion order, so it doubles as the rotation:
 * serve the first client, then move it to the back if it still has items.
 */
export class LeakyBucket<T> {
  private readonly levels = new Map<number, Map<string, Queue<T>>>();
  private count = 0;
  private accepted = 0;
  private rejected = 0;
  private released = 0;
  private readonly leakPerTick: number;
  private readonly maxQueue: number;

  constructor(options: LeakyBucketOptions) {
    if (!Number.isInteger(options.leakPerTick) || options.leakPerTick < 1) {
      throw new RangeError('leakPerTick must be an integer >= 1');
    }
    if (options.maxQueue !== undefined && (!Number.isInteger(options.maxQueue) || options.maxQueue < 1)) {
      throw new RangeError('maxQueue must be an integer >= 1');
    }
    this.leakPerTick = options.leakPerTick;
    this.maxQueue = options.maxQueue ?? Infinity;
  }

  get size(): number {
    return this.count;
  }

  submit(item: T, opts: SubmitOptions = {}): boolean {
    const priority = opts.priority ?? 0;
    if (!Number.isFinite(priority)) throw new RangeError('priority must be a finite number');
    if (this.count >= this.maxQueue) {
      this.rejected++;
      return false;
    }
    const client = opts.client ?? '';
    let level = this.levels.get(priority);
    if (!level) {
      level = new Map();
      this.levels.set(priority, level);
    }
    let q = level.get(client);
    if (!q) {
      q = new Queue<T>();
      level.set(client, q); // joins the end of the rotation
    }
    q.push(item);
    this.count++;
    this.accepted++;
    return true;
  }

  tick(): T[] {
    const out: T[] = [];
    while (out.length < this.leakPerTick && this.count > 0) out.push(this.takeOne());
    return out;
  }

  stats(): LeakyStats {
    return { accepted: this.accepted, rejected: this.rejected, released: this.released };
  }

  private takeOne(): T {
    const priority = Math.max(...this.levels.keys());
    const level = this.levels.get(priority)!;
    const [client, q] = level.entries().next().value as [string, Queue<T>];
    const item = q.shift();
    level.delete(client);
    if (q.size > 0) level.set(client, q); // back of the rotation
    if (level.size === 0) this.levels.delete(priority);
    this.count--;
    this.released++;
    return item;
  }
}
