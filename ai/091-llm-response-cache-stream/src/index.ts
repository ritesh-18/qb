// Write your solution here. Keep exported names and signatures.

export type StreamFn = (prompt: string) => AsyncIterable<string>;

export type CacheStats = { hits: number; misses: number; shared: number; failures: number };

export class StreamCache {
  constructor(opts: {
    source: StreamFn;
    key?: (prompt: string) => string;
    now?: () => number; // L3
    ttlMs?: number; // L3, default Infinity
  }) {
    throw new Error('TODO: implement StreamCache');
  }

  // L1 (L2: concurrent callers share one upstream stream; L3: failures and TTL)
  stream(prompt: string): AsyncIterable<string> {
    throw new Error('TODO');
  }

  stats(): CacheStats {
    throw new Error('TODO');
  }

  // L3
  size(): number {
    throw new Error('TODO');
  }

  clear(): void {
    throw new Error('TODO');
  }
}
