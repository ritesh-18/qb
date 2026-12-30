export interface LFUCacheOptions {
  capacity: number;
  ttlMs?: number; // L2
  now?: () => number; // L2
  decayEvery?: number; // L3
}

export interface LFUStats {
  hits: number;
  misses: number;
  evictions: number;
  decays: number;
}

interface Entry<K, V> {
  key: K;
  value: V;
  freq: number;
  expiresAt: number; // Infinity = never
  lastUsed: number; // logical time of the last access, used to rebuild buckets after decay
}

/**
 * O(1) LFU.
 *   entries: key -> entry
 *   buckets: freq -> Set of keys. A JS Set keeps insertion order, so the first key
 *            in a bucket is the least recently used one at that frequency.
 *   minFreq: the smallest non-empty bucket (may be stale after delete/expiry; fixed lazily).
 */
export class LFUCache<K, V> {
  private readonly entries = new Map<K, Entry<K, V>>();
  private readonly buckets = new Map<number, Set<K>>();
  private minFreq = 0;
  private readonly capacity: number;
  private readonly ttlMs?: number;
  private readonly now: () => number;
  private readonly decayEvery?: number;
  private ops = 0;
  private clock = 0; // logical access counter
  private hits = 0;
  private misses = 0;
  private evictions = 0;
  private decays = 0;

  constructor(options: LFUCacheOptions) {
    if (!Number.isInteger(options.capacity) || options.capacity < 1) {
      throw new RangeError('capacity must be an integer >= 1');
    }
    if (options.decayEvery !== undefined && (!Number.isInteger(options.decayEvery) || options.decayEvery < 1)) {
      throw new RangeError('decayEvery must be an integer >= 1');
    }
    this.capacity = options.capacity;
    this.ttlMs = options.ttlMs;
    this.now = options.now ?? Date.now;
    this.decayEvery = options.decayEvery;
  }

  get size(): number {
    this.purgeExpired();
    return this.entries.size;
  }

  get(key: K): V | undefined {
    const e = this.live(key);
    let result: V | undefined;
    if (e) {
      this.hits++;
      this.touch(e);
      result = e.value;
    } else {
      this.misses++;
    }
    this.countOp();
    return result;
  }

  put(key: K, value: V, opts?: { ttlMs?: number }): void {
    const ttl = opts?.ttlMs ?? this.ttlMs;
    const expiresAt = ttl === undefined ? Infinity : this.now() + ttl;
    const existing = this.live(key);
    if (existing) {
      existing.value = value;
      existing.expiresAt = expiresAt;
      this.touch(existing);
    } else {
      // Evict BEFORE inserting, otherwise the new key (freq 1) would be the victim.
      if (this.entries.size >= this.capacity) this.purgeExpired();
      if (this.entries.size >= this.capacity) this.evictOne();
      const e: Entry<K, V> = { key, value, freq: 1, expiresAt, lastUsed: ++this.clock };
      this.entries.set(key, e);
      this.bucket(1).add(key);
      this.minFreq = 1;
    }
    this.countOp();
  }

  has(key: K): boolean {
    return this.live(key) !== undefined;
  }

  delete(key: K): boolean {
    const e = this.live(key);
    if (!e) return false;
    this.remove(e);
    return true;
  }

  frequency(key: K): number | undefined {
    return this.live(key)?.freq;
  }

  stats(): LFUStats {
    return { hits: this.hits, misses: this.misses, evictions: this.evictions, decays: this.decays };
  }

  // ---- internals ----

  private live(key: K): Entry<K, V> | undefined {
    const e = this.entries.get(key);
    if (!e) return undefined;
    if (e.expiresAt <= this.now()) {
      this.remove(e);
      return undefined;
    }
    return e;
  }

  private bucket(freq: number): Set<K> {
    let b = this.buckets.get(freq);
    if (!b) {
      b = new Set();
      this.buckets.set(freq, b);
    }
    return b;
  }

  private touch(e: Entry<K, V>): void {
    const old = this.buckets.get(e.freq)!;
    old.delete(e.key);
    if (old.size === 0) {
      this.buckets.delete(e.freq);
      if (this.minFreq === e.freq) this.minFreq = e.freq + 1;
    }
    e.freq++;
    e.lastUsed = ++this.clock;
    this.bucket(e.freq).add(e.key);
  }

  private remove(e: Entry<K, V>): void {
    const b = this.buckets.get(e.freq);
    b?.delete(e.key);
    if (b && b.size === 0) this.buckets.delete(e.freq);
    this.entries.delete(e.key);
  }

  private evictOne(): void {
    let b = this.buckets.get(this.minFreq);
    if (!b || b.size === 0) {
      // minFreq went stale after a delete or expiry: recompute (O(distinct frequencies)).
      this.minFreq = Math.min(...this.buckets.keys());
      b = this.buckets.get(this.minFreq);
    }
    const first = b?.values().next();
    if (!first || first.done) return;
    this.remove(this.entries.get(first.value)!);
    this.evictions++;
  }

  private purgeExpired(): void {
    const t = this.now();
    for (const e of [...this.entries.values()]) if (e.expiresAt <= t) this.remove(e);
  }

  private countOp(): void {
    if (this.decayEvery === undefined) return;
    this.ops++;
    if (this.ops % this.decayEvery === 0) this.decay();
  }

  /** Halve every count, then rebuild buckets so each one is ordered by real recency. O(n log n). */
  private decay(): void {
    this.decays++;
    const all = [...this.entries.values()].sort((a, b) => a.lastUsed - b.lastUsed);
    this.buckets.clear();
    this.minFreq = Infinity;
    for (const e of all) {
      e.freq = Math.max(1, Math.floor(e.freq / 2));
      this.bucket(e.freq).add(e.key);
      this.minFreq = Math.min(this.minFreq, e.freq);
    }
    if (all.length === 0) this.minFreq = 0;
  }
}
