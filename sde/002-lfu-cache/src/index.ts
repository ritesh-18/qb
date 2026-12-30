// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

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

export class LFUCache<K, V> {
  constructor(options: LFUCacheOptions) {
    throw new Error('TODO: implement LFUCache');
  }

  get size(): number {
    throw new Error('TODO');
  }

  get(key: K): V | undefined {
    throw new Error('TODO');
  }

  put(key: K, value: V, opts?: { ttlMs?: number }): void {
    throw new Error('TODO');
  }

  // L2
  has(key: K): boolean {
    throw new Error('TODO');
  }

  delete(key: K): boolean {
    throw new Error('TODO');
  }

  // L2 (used by tests from L2 on)
  frequency(key: K): number | undefined {
    throw new Error('TODO');
  }

  // L3
  stats(): LFUStats {
    throw new Error('TODO');
  }
}
