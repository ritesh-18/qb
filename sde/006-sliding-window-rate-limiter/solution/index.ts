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

function validate(limit: number, windowMs: number): void {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError('limit must be an integer >= 1');
  if (!Number.isInteger(windowMs) || windowMs < 1) throw new RangeError('windowMs must be an integer >= 1');
}

/** A queue of timestamps. `head` avoids O(n) Array.shift(). */
class TimestampLog {
  private items: number[] = [];
  private head = 0;

  get size(): number {
    return this.items.length - this.head;
  }

  oldest(): number | undefined {
    return this.items[this.head];
  }

  push(t: number): void {
    this.items.push(t);
  }

  /** Drop timestamps that are outside the window (t - windowMs, now]. */
  evict(now: number, windowMs: number): void {
    while (this.head < this.items.length && now - this.items[this.head]! >= windowMs) this.head++;
    if (this.head > 1024 && this.head * 2 > this.items.length) {
      this.items = this.items.slice(this.head);
      this.head = 0;
    }
  }
}

// ---------------- L1: sliding log (exact) ----------------

export class SlidingLogLimiter {
  private readonly logs = new Map<string, TimestampLog>();
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly now: () => number;

  constructor(options: WindowOptions) {
    validate(options.limit, options.windowMs);
    this.limit = options.limit;
    this.windowMs = options.windowMs;
    this.now = options.now ?? Date.now;
  }

  allow(key: string): boolean {
    const t = this.now();
    const log = this.log(key, t);
    if (log.size >= this.limit) return false; // rejected requests are not recorded
    log.push(t);
    return true;
  }

  count(key: string): number {
    const log = this.logs.get(key);
    if (!log) return 0;
    log.evict(this.now(), this.windowMs);
    return log.size;
  }

  private log(key: string, t: number): TimestampLog {
    let log = this.logs.get(key);
    if (!log) {
      log = new TimestampLog();
      this.logs.set(key, log);
    }
    log.evict(t, this.windowMs);
    return log;
  }
}

// ---------------- L2: sliding window counter (approximate, O(1) memory) ----------------

interface Counter {
  windowStart: number;
  current: number;
  previous: number;
}

export class SlidingWindowCounterLimiter {
  private readonly counters = new Map<string, Counter>();
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly now: () => number;

  constructor(options: WindowOptions) {
    validate(options.limit, options.windowMs);
    this.limit = options.limit;
    this.windowMs = options.windowMs;
    this.now = options.now ?? Date.now;
  }

  allow(key: string): boolean {
    const t = this.now();
    const c = this.roll(key, t);
    if (this.weighted(c, t) + 1 > this.limit) return false;
    c.current++;
    return true;
  }

  estimate(key: string): number {
    const t = this.now();
    return this.weighted(this.roll(key, t), t);
  }

  /** previous * (share of the previous window still inside the sliding window) + current */
  private weighted(c: Counter, t: number): number {
    const elapsed = t - c.windowStart;
    return (c.previous * (this.windowMs - elapsed)) / this.windowMs + c.current;
  }

  private roll(key: string, t: number): Counter {
    const start = Math.floor(t / this.windowMs) * this.windowMs;
    let c = this.counters.get(key);
    if (!c) {
      c = { windowStart: start, current: 0, previous: 0 };
      this.counters.set(key, c);
    } else if (start !== c.windowStart) {
      // Exactly one window later: current becomes previous. More than one: both are stale.
      c.previous = start - c.windowStart === this.windowMs ? c.current : 0;
      c.current = 0;
      c.windowStart = start;
    }
    return c;
  }
}

// ---------------- L3: several limits at once ----------------

export class MultiLimiter {
  private readonly limits: NamedLimit[];
  private readonly logs = new Map<string, TimestampLog[]>();
  private readonly now: () => number;

  constructor(options: { limits: NamedLimit[]; now?: () => number }) {
    if (options.limits.length === 0) throw new RangeError('at least one limit is required');
    const names = new Set<string>();
    for (const l of options.limits) {
      validate(l.limit, l.windowMs);
      if (names.has(l.name)) throw new RangeError(`duplicate limit name: ${l.name}`);
      names.add(l.name);
    }
    this.limits = options.limits;
    this.now = options.now ?? Date.now;
  }

  check(key: string): MultiCheckResult {
    const t = this.now();
    let logs = this.logs.get(key);
    if (!logs) {
      logs = this.limits.map(() => new TimestampLog());
      this.logs.set(key, logs);
    }
    const failed: string[] = [];
    let retryAfterMs = 0;
    this.limits.forEach((l, i) => {
      const log = logs[i]!;
      log.evict(t, l.windowMs);
      if (log.size >= l.limit) {
        failed.push(l.name);
        // The oldest request leaves the window at oldest + windowMs.
        retryAfterMs = Math.max(retryAfterMs, log.oldest()! + l.windowMs - t);
      }
    });
    if (failed.length > 0) return { allowed: false, failed, retryAfterMs };
    // Record only when every limit passes, so a rejected request uses up nothing.
    for (const log of logs) log.push(t);
    return { allowed: true, failed: [], retryAfterMs: 0 };
  }
}
