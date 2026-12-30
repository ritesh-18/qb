// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface WindowOptions {
  limit: number;
  windowMs: number;
  now?: () => number;
}

export interface NamedLimit {
  name: string;
  limit: number;
  windowMs: number;
}

export interface MultiCheckResult {
  allowed: boolean;
  failed: string[];
  retryAfterMs: number;
}

// L1: exact sliding log
export class SlidingLogLimiter {
  constructor(options: WindowOptions) {
    throw new Error('TODO: implement SlidingLogLimiter');
  }

  allow(key: string): boolean {
    throw new Error('TODO');
  }

  count(key: string): number {
    throw new Error('TODO');
  }
}

// L2: sliding window counter, O(1) memory per key
export class SlidingWindowCounterLimiter {
  constructor(options: WindowOptions) {
    throw new Error('TODO: implement SlidingWindowCounterLimiter');
  }

  allow(key: string): boolean {
    throw new Error('TODO');
  }

  estimate(key: string): number {
    throw new Error('TODO');
  }
}

// L3: several limits that must all pass
export class MultiLimiter {
  constructor(options: { limits: NamedLimit[]; now?: () => number }) {
    throw new Error('TODO: implement MultiLimiter');
  }

  check(key: string): MultiCheckResult {
    throw new Error('TODO');
  }
}
