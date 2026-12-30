// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type EvictReason = 'capacity' | 'expired' | 'deleted';

export interface LRUCacheOptions<K, V> {
  capacity: number;
  ttlMs?: number; // L2
  now?: () => number; // L2
  onEvict?: (key: K, value: V, reason: EvictReason) => void; // L3
}

export class LRUCache<K, V> {
  constructor(options: LRUCacheOptions<K, V>) {
    throw new Error('TODO: implement LRUCache');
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

  // L3
  peek(key: K): V | undefined {
    throw new Error('TODO');
  }

  keys(): K[] {
    throw new Error('TODO');
  }

  stats(): { hits: number; misses: number; evictions: number } {
    throw new Error('TODO');
  }
}
