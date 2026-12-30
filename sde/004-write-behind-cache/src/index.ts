// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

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

export class WriteBehindCache<K, V> {
  constructor(options: WriteBehindOptions<K, V>) {
    throw new Error('TODO: implement WriteBehindCache');
  }

  get(key: K): V | undefined {
    throw new Error('TODO');
  }

  set(key: K, value: V): void {
    throw new Error('TODO');
  }

  isDirty(key: K): boolean {
    throw new Error('TODO');
  }

  get dirtyCount(): number {
    throw new Error('TODO');
  }

  flush(): Promise<void> {
    throw new Error('TODO');
  }

  // L3
  stats(): WriteBehindStats {
    throw new Error('TODO');
  }
}
