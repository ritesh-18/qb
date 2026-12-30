// Write your solution here. Keep exported names and signatures.

export type Attempt<T> = (signal: AbortSignal) => Promise<T>;
export type Winner = 'primary' | 'fallback';

export interface HedgeResult<T> {
  value: T;
  winner: Winner;
  /** true if the fallback was started at all */
  hedged: boolean;
  latencyMs: number;
}

export interface HedgeStats {
  requests: number;
  hedged: number;
  primaryWins: number;
  fallbackWins: number;
  failures: number;
}

export interface AdaptiveOptions {
  percentile?: number; // default 95
  window?: number; // default 100
  minSamples?: number; // default 20
  minDelayMs?: number; // default 0
  maxDelayMs?: number; // default Infinity
}

export interface HedgerOptions {
  delayMs: number;
  now?: () => number; // default Date.now
  adaptive?: AdaptiveOptions; // L3
}

// L1
export function hedgedRequest<T>(primary: Attempt<T>, fallback: Attempt<T>, delayMs: number): Promise<T> {
  throw new Error('TODO');
}

export class Hedger {
  constructor(opts: HedgerOptions) {
    throw new Error('TODO: implement Hedger');
  }

  // L2
  run<T>(primary: Attempt<T>, fallback: Attempt<T>): Promise<HedgeResult<T>> {
    throw new Error('TODO');
  }

  stats(): HedgeStats {
    throw new Error('TODO');
  }

  // L3
  currentDelay(): number {
    throw new Error('TODO');
  }

  recordLatency(ms: number): void {
    throw new Error('TODO');
  }
}
