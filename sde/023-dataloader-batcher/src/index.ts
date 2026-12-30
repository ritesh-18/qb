// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** Receives unique keys (when caching is on) and returns one result per key, in the same order. */
export type BatchFn<K, V> = (keys: readonly K[]) => Promise<ReadonlyArray<V | Error>>;

export interface DataLoaderOptions<K, C = K> {
  maxBatchSize?: number; // L2, default Infinity
  cache?: boolean; // L2, default true
  cacheKeyFn?: (key: K) => C; // L3, default: the key itself
}

export class DataLoader<K, V, C = K> {
  constructor(batchFn: BatchFn<K, V>, options?: DataLoaderOptions<K, C>) {
    throw new Error('TODO: implement DataLoader');
  }

  load(key: K): Promise<V> {
    throw new Error('TODO');
  }

  // L3
  loadMany(keys: readonly K[]): Promise<Array<V | Error>> {
    throw new Error('TODO');
  }

  prime(key: K, value: V): this {
    throw new Error('TODO');
  }

  clear(key: K): this {
    throw new Error('TODO');
  }

  clearAll(): this {
    throw new Error('TODO');
  }
}
