export interface Decision {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** How long until one more request would be allowed. 0 when allowed. */
  retryAfterMs: number;
  /** Epoch ms when the oldest request in the window drops out. */
  resetAt: number;
}

/**
 * Sliding-window-log limiter: keeps the timestamp of every accepted request
 * per key, and allows a request if fewer than `limit` were accepted in the
 * last `windowMs` milliseconds. A request exactly `windowMs` old no longer counts.
 */
export class SlidingWindowLimiter {
  private readonly logs = new Map<string, number[]>();

  constructor(
    readonly limit: number,
    readonly windowMs: number,
  ) {
    if (!Number.isInteger(limit) || limit < 1) throw new RangeError('limit must be a positive integer');
    if (windowMs <= 0) throw new RangeError('windowMs must be positive');
  }

  hit(key: string, now: number): Decision {
    const log = this.prune(key, now);
    if (log.length >= this.limit) {
      const first = log[0]!;
      return {
        allowed: false,
        limit: this.limit,
        remaining: 0,
        retryAfterMs: first + this.windowMs - now,
        resetAt: first + this.windowMs,
      };
    }
    log.push(now);
    return {
      allowed: true,
      limit: this.limit,
      remaining: this.limit - log.length,
      retryAfterMs: 0,
      resetAt: log[0]! + this.windowMs,
    };
  }

  /** How many requests `key` has left right now, without using one. */
  remaining(key: string, now: number): number {
    return Math.max(0, this.limit - this.prune(key, now).length);
  }

  /** Forgets keys with no requests inside the window. Returns how many were removed. */
  cleanup(now: number): number {
    const cutoff = now - this.windowMs;
    let removed = 0;
    for (const [key, log] of this.logs) {
      if (log.length === 0 || log[log.length - 1]! <= cutoff) {
        this.logs.delete(key);
        removed++;
      }
    }
    return removed;
  }

  get trackedKeys(): number {
    return this.logs.size;
  }

  private prune(key: string, now: number): number[] {
    let log = this.logs.get(key);
    if (!log) {
      log = [];
      this.logs.set(key, log);
    }
    const cutoff = now - this.windowMs;
    let drop = 0;
    while (drop < log.length && log[drop]! <= cutoff) drop++;
    if (drop > 0) log.splice(0, drop);
    return log;
  }
}
