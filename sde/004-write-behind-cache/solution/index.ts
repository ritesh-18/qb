export interface PersistItem<K, V> {
  key: K;
  value: V;
}

export interface WriteBehindOptions<K, V> {
  persist: (batch: PersistItem<K, V>[]) => Promise<void>;
  batchSize?: number; // L2
  onError?: (error: unknown) => void; // L2: errors from automatic flushes
  maxRetries?: number; // L3
  baseDelayMs?: number; // L3
  sleep?: (ms: number) => Promise<void>; // L3
}

export interface WriteBehindStats {
  pending: number;
  persisted: number;
  failedAttempts: number;
}

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Writes go to memory immediately and are persisted later.
 * dirty: key -> version of the latest write not yet persisted. A Map keeps insertion
 * order, so batches go out in the order keys first became dirty.
 */
export class WriteBehindCache<K, V> {
  private readonly data = new Map<K, V>();
  private readonly dirty = new Map<K, number>();
  private version = 0;
  private running: Promise<void> | null = null;
  private queued: Promise<void> | null = null;
  private persisted = 0;
  private failedAttempts = 0;
  private readonly persist: WriteBehindOptions<K, V>['persist'];
  private readonly batchSize: number;
  private readonly onError?: (error: unknown) => void;
  private readonly maxRetries: number;
  private readonly baseDelayMs: number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(options: WriteBehindOptions<K, V>) {
    const { batchSize, maxRetries = 0 } = options;
    if (batchSize !== undefined && (!Number.isInteger(batchSize) || batchSize < 1)) {
      throw new RangeError('batchSize must be an integer >= 1');
    }
    if (!Number.isInteger(maxRetries) || maxRetries < 0) {
      throw new RangeError('maxRetries must be an integer >= 0');
    }
    this.persist = options.persist;
    this.batchSize = batchSize ?? Infinity;
    this.onError = options.onError;
    this.maxRetries = maxRetries;
    this.baseDelayMs = options.baseDelayMs ?? 100;
    this.sleep = options.sleep ?? realSleep;
  }

  get(key: K): V | undefined {
    return this.data.get(key);
  }

  set(key: K, value: V): void {
    this.data.set(key, value);
    this.dirty.set(key, ++this.version); // an already-dirty key keeps its place: writes coalesce
    if (this.dirty.size >= this.batchSize) {
      this.flush().catch((err) => this.onError?.(err));
    }
  }

  isDirty(key: K): boolean {
    return this.dirty.has(key);
  }

  get dirtyCount(): number {
    return this.dirty.size;
  }

  /**
   * Only one flush runs at a time. A flush requested while one runs is queued, and
   * all requests made meanwhile share that one queued flush.
   */
  flush(): Promise<void> {
    if (!this.running) return this.start();
    if (!this.queued) {
      this.queued = this.running
        .catch(() => {})
        .then(() => {
          this.queued = null;
          return this.start();
        });
    }
    return this.queued;
  }

  stats(): WriteBehindStats {
    return { pending: this.dirty.size, persisted: this.persisted, failedAttempts: this.failedAttempts };
  }

  private start(): Promise<void> {
    const p: Promise<void> = this.flushNow().finally(() => {
      if (this.running === p) this.running = null;
    });
    this.running = p;
    return p;
  }

  private async flushNow(): Promise<void> {
    // Snapshot now. Writes that arrive while we persist bump the version and stay dirty.
    const snapshot = [...this.dirty].map(([key, version]) => ({ key, value: this.data.get(key) as V, version }));
    for (let i = 0; i < snapshot.length; i += this.batchSize) {
      const chunk = snapshot.slice(i, i + this.batchSize);
      await this.persistWithRetry(chunk.map(({ key, value }) => ({ key, value })));
      for (const { key, version } of chunk) {
        if (this.dirty.get(key) === version) this.dirty.delete(key);
      }
      this.persisted += chunk.length;
    }
  }

  private async persistWithRetry(batch: PersistItem<K, V>[]): Promise<void> {
    for (let attempt = 0; ; attempt++) {
      try {
        await this.persist(batch);
        return;
      } catch (err) {
        this.failedAttempts++;
        if (attempt >= this.maxRetries) throw err;
        await this.sleep(this.baseDelayMs * 2 ** attempt);
      }
    }
  }
}
