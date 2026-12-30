// Reference solution: an async bounded buffer for producers and consumers.

export class BufferClosedError extends Error {
  constructor(message = 'buffer is closed') {
    super(message);
    this.name = 'BufferClosedError';
  }
}

export class AbortedError extends Error {
  constructor(options?: { cause?: unknown }) {
    super('operation aborted', options);
    this.name = 'AbortedError';
  }
}

export interface PutOptions {
  signal?: AbortSignal; // L3
  priority?: number; // L3, default 0, higher is taken first
}

export interface TakeOptions {
  signal?: AbortSignal; // L3
}

export interface BufferStats {
  puts: number; // items accepted
  takes: number; // items handed to consumers
  blockedPuts: number; // puts that had to wait
  blockedTakes: number; // takes that had to wait
  highWaterMark: number; // largest size the buffer reached
  pendingPuts: number; // producers waiting right now
  pendingTakes: number; // consumers waiting right now
}

interface Item<T> {
  value: T;
  priority: number;
  seq: number; // insertion order, for FIFO among equal priorities
}

interface PutWaiter<T> {
  item: Item<T>;
  resolve(): void;
  reject(e: Error): void;
  cleanup(): void;
}

interface TakeWaiter<T> {
  resolve(v: T): void;
  reject(e: Error): void;
  cleanup(): void;
}

/** Binary max-heap by priority, then by lowest seq. */
class Heap<T> {
  private a: Item<T>[] = [];
  get size(): number {
    return this.a.length;
  }
  private before(x: Item<T>, y: Item<T>): boolean {
    return x.priority !== y.priority ? x.priority > y.priority : x.seq < y.seq;
  }
  push(item: Item<T>): void {
    const a = this.a;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.before(a[i]!, a[p]!)) break;
      [a[i], a[p]] = [a[p]!, a[i]!];
      i = p;
    }
  }
  pop(): Item<T> | undefined {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length > 0 && last) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let best = i;
        if (l < a.length && this.before(a[l]!, a[best]!)) best = l;
        if (r < a.length && this.before(a[r]!, a[best]!)) best = r;
        if (best === i) break;
        [a[i], a[best]] = [a[best]!, a[i]!];
        i = best;
      }
    }
    return top;
  }
}

export class BoundedBuffer<T> {
  readonly capacity: number;
  private items = new Heap<T>();
  private putters: PutWaiter<T>[] = [];
  private takers: TakeWaiter<T>[] = [];
  private seq = 0;
  private _closed = false;
  private s = { puts: 0, takes: 0, blockedPuts: 0, blockedTakes: 0, highWaterMark: 0 };

  constructor(capacity: number) {
    if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError('capacity must be an integer >= 1');
    this.capacity = capacity;
  }

  get size(): number {
    return this.items.size;
  }

  get closed(): boolean {
    return this._closed;
  }

  put(value: T, opts: PutOptions = {}): Promise<void> {
    if (this._closed) return Promise.reject(new BufferClosedError());
    if (opts.signal?.aborted) return Promise.reject(new AbortedError({ cause: opts.signal.reason }));
    const item: Item<T> = { value, priority: opts.priority ?? 0, seq: this.seq++ };

    // A consumer is already waiting: hand the item straight over.
    const taker = this.takers.shift();
    if (taker) {
      taker.cleanup();
      this.s.puts++;
      this.s.takes++;
      taker.resolve(value);
      return Promise.resolve();
    }
    if (this.items.size < this.capacity) {
      this.push(item);
      return Promise.resolve();
    }

    this.s.blockedPuts++;
    return new Promise<void>((resolve, reject) => {
      const signal = opts.signal;
      const onAbort = () => {
        // Remove ourselves; the item never entered the buffer, so nothing is lost or duplicated.
        this.putters = this.putters.filter((w) => w !== waiter);
        reject(new AbortedError({ cause: signal?.reason }));
      };
      const waiter: PutWaiter<T> = {
        item,
        resolve,
        reject,
        cleanup: () => signal?.removeEventListener('abort', onAbort),
      };
      this.putters.push(waiter);
      signal?.addEventListener('abort', onAbort, { once: true });
    });
  }

  take(opts: TakeOptions = {}): Promise<T> {
    if (opts.signal?.aborted) return Promise.reject(new AbortedError({ cause: opts.signal.reason }));
    const item = this.items.pop();
    if (item) {
      this.s.takes++;
      this.admitPutter(); // a slot just opened
      return Promise.resolve(item.value);
    }
    if (this._closed) return Promise.reject(new BufferClosedError('buffer is closed and drained'));

    this.s.blockedTakes++;
    return new Promise<T>((resolve, reject) => {
      const signal = opts.signal;
      const onAbort = () => {
        this.takers = this.takers.filter((w) => w !== waiter);
        reject(new AbortedError({ cause: signal?.reason }));
      };
      const waiter: TakeWaiter<T> = {
        resolve,
        reject,
        cleanup: () => signal?.removeEventListener('abort', onAbort),
      };
      this.takers.push(waiter);
      signal?.addEventListener('abort', onAbort, { once: true });
    });
  }

  /**
   * Stops new puts. Items already in the buffer can still be taken.
   * Producers still waiting are rejected (their items were never accepted).
   * Consumers waiting now (buffer is empty) are rejected, since nothing more will come.
   */
  close(): void {
    if (this._closed) return;
    this._closed = true;
    for (const p of this.putters.splice(0)) {
      p.cleanup();
      p.reject(new BufferClosedError());
    }
    for (const t of this.takers.splice(0)) {
      t.cleanup();
      t.reject(new BufferClosedError('buffer is closed and drained'));
    }
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<T, void, undefined> {
    while (true) {
      try {
        yield await this.take();
      } catch (e) {
        if (e instanceof BufferClosedError) return;
        throw e;
      }
    }
  }

  stats(): BufferStats {
    return { ...this.s, pendingPuts: this.putters.length, pendingTakes: this.takers.length };
  }

  private push(item: Item<T>): void {
    this.items.push(item);
    this.s.puts++;
    this.s.highWaterMark = Math.max(this.s.highWaterMark, this.items.size);
  }

  private admitPutter(): void {
    const p = this.putters.shift();
    if (!p) return;
    p.cleanup();
    this.push(p.item);
    p.resolve();
  }
}
