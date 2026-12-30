export type BatchFn<K, V> = (keys: readonly K[]) => Promise<ReadonlyArray<V | Error>>;

export interface DataLoaderOptions<K, C = K> {
  maxBatchSize?: number; // L2
  cache?: boolean; // L2, default true
  cacheKeyFn?: (key: K) => C; // L3
}

interface Pending<K, V> {
  key: K;
  resolve: (v: V) => void;
  reject: (e: Error) => void;
}

/**
 * Collects every load() made in the same tick, then calls batchFn once.
 * The cache stores promises, not values, so a second load() of a key that is
 * still in flight shares the first promise.
 */
export class DataLoader<K, V, C = K> {
  private readonly batchFn: BatchFn<K, V>;
  private readonly maxBatchSize: number;
  private readonly cacheEnabled: boolean;
  private readonly cacheKeyFn: (key: K) => C;
  private readonly cache = new Map<C, Promise<V>>();
  private queue: Pending<K, V>[] = [];
  private scheduled = false;

  constructor(batchFn: BatchFn<K, V>, options: DataLoaderOptions<K, C> = {}) {
    if (typeof batchFn !== 'function') throw new TypeError('batchFn must be a function');
    const max = options.maxBatchSize ?? Infinity;
    if (!(max >= 1)) throw new RangeError('maxBatchSize must be at least 1');
    this.batchFn = batchFn;
    this.maxBatchSize = max;
    this.cacheEnabled = options.cache ?? true;
    this.cacheKeyFn = options.cacheKeyFn ?? ((k: K) => k as unknown as C);
  }

  load(key: K): Promise<V> {
    if (key === null || key === undefined) {
      return Promise.reject(new TypeError('load() needs a key'));
    }
    const ck = this.cacheKeyFn(key);
    if (this.cacheEnabled) {
      const hit = this.cache.get(ck);
      if (hit) return hit;
    }
    const promise = new Promise<V>((resolve, reject) => {
      this.queue.push({ key, resolve, reject });
    });
    if (this.cacheEnabled) {
      this.cache.set(ck, promise);
      // A failed load must not poison the cache: drop it so the next load retries.
      promise.catch(() => {
        if (this.cache.get(ck) === promise) this.cache.delete(ck);
      });
    }
    this.schedule();
    return promise;
  }

  loadMany(keys: readonly K[]): Promise<Array<V | Error>> {
    return Promise.all(keys.map((k) => this.load(k).catch((e: Error) => e)));
  }

  prime(key: K, value: V): this {
    const ck = this.cacheKeyFn(key);
    if (this.cacheEnabled && !this.cache.has(ck)) {
      this.cache.set(ck, value instanceof Error ? Promise.reject(value) : Promise.resolve(value));
      if (value instanceof Error) this.cache.get(ck)!.catch(() => this.cache.delete(ck));
    }
    return this;
  }

  clear(key: K): this {
    this.cache.delete(this.cacheKeyFn(key));
    return this;
  }

  clearAll(): this {
    this.cache.clear();
    return this;
  }

  private schedule(): void {
    if (this.scheduled) return;
    this.scheduled = true;
    // Wait for the current promise jobs to settle, then dispatch on the next tick.
    // This lets code like `await x; load(a); load(b)` still batch a and b together.
    Promise.resolve().then(() => process.nextTick(() => this.dispatch()));
  }

  private dispatch(): void {
    this.scheduled = false;
    const queue = this.queue;
    this.queue = [];
    for (let i = 0; i < queue.length; i += this.maxBatchSize) {
      void this.runBatch(queue.slice(i, i + this.maxBatchSize));
    }
  }

  private async runBatch(batch: Pending<K, V>[]): Promise<void> {
    const keys = batch.map((p) => p.key);
    let results: ReadonlyArray<V | Error>;
    try {
      results = await this.batchFn(keys);
    } catch (err) {
      const e = err instanceof Error ? err : new Error(String(err));
      for (const p of batch) p.reject(e);
      return;
    }
    if (!Array.isArray(results) || results.length !== keys.length) {
      const e = new TypeError(
        `batchFn must return an array with one result per key (got ${keys.length} keys)`,
      );
      for (const p of batch) p.reject(e);
      return;
    }
    batch.forEach((p, i) => {
      const r = results[i] as V | Error;
      if (r instanceof Error) p.reject(r);
      else p.resolve(r);
    });
  }
}
