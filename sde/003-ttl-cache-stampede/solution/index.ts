export interface LoadingCacheOptions {
  ttlMs: number;
  now?: () => number;
  staleWhileRevalidateMs?: number; // L3
  jitter?: number; // L3, fraction in [0, 1)
  random?: () => number; // L3
  onRefreshError?: (key: string, error: unknown) => void; // L3
}

export interface LoadingCacheStats {
  hits: number;
  misses: number;
  loads: number;
  staleHits: number;
}

interface Entry<V> {
  value: V;
  expiresAt: number;
}

interface InFlight<V> {
  promise: Promise<V>;
}

export class LoadingCache<V> {
  private readonly entries = new Map<string, Entry<V>>();
  private readonly inFlight = new Map<string, InFlight<V>>();
  private readonly ttlMs: number;
  private readonly now: () => number;
  private readonly swrMs: number;
  private readonly jitter: number;
  private readonly random: () => number;
  private readonly onRefreshError?: (key: string, error: unknown) => void;
  private hits = 0;
  private misses = 0;
  private loads = 0;
  private staleHits = 0;

  constructor(options: LoadingCacheOptions) {
    if (!(options.ttlMs > 0)) throw new RangeError('ttlMs must be > 0');
    const jitter = options.jitter ?? 0;
    if (jitter < 0 || jitter >= 1) throw new RangeError('jitter must be in [0, 1)');
    this.ttlMs = options.ttlMs;
    this.now = options.now ?? Date.now;
    this.swrMs = options.staleWhileRevalidateMs ?? 0;
    this.jitter = jitter;
    this.random = options.random ?? Math.random;
    this.onRefreshError = options.onRefreshError;
  }

  async getOrLoad(key: string, loader: () => Promise<V>): Promise<V> {
    const t = this.now();
    const entry = this.entries.get(key);
    if (entry && t < entry.expiresAt) {
      this.hits++;
      return entry.value;
    }
    if (entry && t < entry.expiresAt + this.swrMs) {
      // Stale but inside the grace window: answer now, refresh in the background.
      this.staleHits++;
      if (!this.inFlight.has(key)) {
        this.load(key, loader).catch((err) => this.onRefreshError?.(key, err));
      }
      return entry.value;
    }
    this.misses++;
    return this.load(key, loader);
  }

  /** The fresh cached value, or undefined. Never loads. */
  get(key: string): V | undefined {
    const entry = this.entries.get(key);
    return entry && this.now() < entry.expiresAt ? entry.value : undefined;
  }

  invalidate(key: string): boolean {
    // Forget the in-flight load too, so its result is not written back.
    const hadLoad = this.inFlight.delete(key);
    return this.entries.delete(key) || hadLoad;
  }

  get inFlightCount(): number {
    return this.inFlight.size;
  }

  stats(): LoadingCacheStats {
    return { hits: this.hits, misses: this.misses, loads: this.loads, staleHits: this.staleHits };
  }

  /** Starts a load, or joins the one already running for this key. */
  private load(key: string, loader: () => Promise<V>): Promise<V> {
    const existing = this.inFlight.get(key);
    if (existing) return existing.promise;

    this.loads++;
    const flight = {} as InFlight<V>;
    this.inFlight.set(key, flight); // register first, so even a loader that throws synchronously is cleaned up
    flight.promise = (async () => {
      try {
        const value = await loader();
        // Only write back if nobody invalidated (or replaced) this load meanwhile.
        if (this.inFlight.get(key) === flight) {
          this.entries.set(key, { value, expiresAt: this.now() + this.effectiveTtl() });
        }
        return value;
      } finally {
        if (this.inFlight.get(key) === flight) this.inFlight.delete(key);
      }
    })();
    return flight.promise;
  }

  /** Shortens the TTL by up to `jitter` so keys loaded together don't all expire together. */
  private effectiveTtl(): number {
    if (this.jitter === 0) return this.ttlMs;
    return Math.floor(this.ttlMs * (1 - this.jitter * this.random()));
  }
}
