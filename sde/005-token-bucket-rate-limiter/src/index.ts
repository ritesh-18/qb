// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface BucketConfig {
  capacity: number; // burst: the most requests allowed at once
  refillPerSec: number; // sustained rate
}

export interface TokenBucketOptions extends BucketConfig {
  now?: () => number;
  tiers?: Record<string, BucketConfig>; // L3
}

export interface CheckResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

export class TokenBucketLimiter {
  constructor(options: TokenBucketOptions) {
    throw new Error('TODO: implement TokenBucketLimiter');
  }

  // L1 (the cost parameter is L2)
  allow(key: string, cost = 1): boolean {
    throw new Error('TODO');
  }

  // L1 (the tier parameter is L3)
  tokens(key: string, tier?: string): number {
    throw new Error('TODO');
  }

  // L2
  get bucketCount(): number {
    throw new Error('TODO');
  }

  cleanup(): number {
    throw new Error('TODO');
  }

  // L3
  check(key: string, opts?: { cost?: number; tier?: string }): CheckResult {
    throw new Error('TODO');
  }
}
