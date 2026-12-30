// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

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
  staleHits: number; // L3
}

export class LoadingCache<V> {
  constructor(options: LoadingCacheOptions) {
    throw new Error('TODO: implement LoadingCache');
  }

  getOrLoad(key: string, loader: () => Promise<V>): Promise<V> {
    throw new Error('TODO');
  }

  get(key: string): V | undefined {
    throw new Error('TODO');
  }

  invalidate(key: string): boolean {
    throw new Error('TODO');
  }

  // L2
  get inFlightCount(): number {
    throw new Error('TODO');
  }

  stats(): LoadingCacheStats {
    throw new Error('TODO');
  }
}
