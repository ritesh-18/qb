import type { Clock } from './clock';

interface Entry<V> {
  value: V;
  expiresAt: number;
}

export interface TtlCacheOptions {
  /** Default time to live, in seconds. */
  ttlSeconds: number;
  clock: Clock;
  maxEntries?: number;
}

/**
 * Small TTL cache. get() returns undefined for a miss. Any other value,
 * including null, is a hit: callers use null to cache "does not exist".
 */
export class TtlCache<V> {
  private readonly entries = new Map<string, Entry<V>>();
  private readonly ttlSeconds: number;
  private readonly clock: Clock;
  private readonly maxEntries: number;

  constructor(options: TtlCacheOptions) {
    this.ttlSeconds = options.ttlSeconds;
    this.clock = options.clock;
    this.maxEntries = options.maxEntries ?? 10_000;
  }

  get(key: string): V | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.clock.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: V, ttlSeconds = this.ttlSeconds): void {
    if (!this.entries.has(key) && this.entries.size >= this.maxEntries) {
      // Map keeps insertion order, so the first key is the oldest write.
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
    this.entries.delete(key);
    this.entries.set(key, { value, expiresAt: this.clock.now() + ttlSeconds * 1000 });
  }

  delete(key: string): void {
    this.entries.delete(key);
  }

  get size(): number {
    return this.entries.size;
  }
}
