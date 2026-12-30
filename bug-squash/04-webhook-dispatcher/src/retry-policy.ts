export type Outcome = 'delivered' | 'retry' | 'fail';

/** 4xx responses that mean "try again later" rather than "this will never work". */
const RETRYABLE_4XX = new Set([408, 425, 429]);

/**
 * What to do after an attempt. `status` is 0 when there was no response at all
 * (network error or timeout).
 */
export function classify(status: number): Outcome {
  if (status >= 200 && status < 300) return 'delivered';
  if (status >= 400 || status === 0) return 'retry';
  if (RETRYABLE_4XX.has(status)) return 'retry';
  return 'fail';
}

export interface BackoffOptions {
  baseMs: number;
  capMs: number;
}

export const DEFAULT_BACKOFF: BackoffOptions = { baseMs: 30_000, capMs: 3_600_000 };

/**
 * Delay before the next attempt, given how many attempts have been made so far.
 * Exponential with "equal jitter": between half and all of base * 2^(attempts - 1).
 */
export function backoffMs(attempts: number, rng: () => number, opts: BackoffOptions = DEFAULT_BACKOFF): number {
  const exp = Math.min(opts.capMs, opts.baseMs * 2 ** (attempts - 1));
  return Math.round(exp / 2 + (rng() * exp) / 2);
}

/** Small seeded PRNG so retry timing is reproducible in tests. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
