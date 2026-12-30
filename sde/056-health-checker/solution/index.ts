export type CheckStatus = 'up' | 'down';
export type OverallStatus = 'up' | 'degraded' | 'down';
export type CheckFn = () => unknown | Promise<unknown>;

export interface CheckOptions {
  timeoutMs?: number; // L2
  critical?: boolean; // L2, default true
}

export interface CheckResult {
  status: CheckStatus; // what we report (after hysteresis in L3)
  rawStatus: CheckStatus; // what this run actually saw
  critical: boolean;
  durationMs: number;
  error?: string;
}

export interface HealthReport {
  status: OverallStatus;
  timestamp: number;
  checks: Record<string, CheckResult>;
}

export interface AggregatorOptions {
  now?: () => number; // default Date.now
  defaultTimeoutMs?: number; // L2, default 5000
  cacheTtlMs?: number; // L3, default 0 (no cache)
  failureThreshold?: number; // L3, default 1
  successThreshold?: number; // L3, default 1
}

interface Registered {
  fn: CheckFn;
  timeoutMs: number;
  critical: boolean;
  reported?: CheckStatus;
  failures: number;
  successes: number;
}

class TimeoutError extends Error {}

export class HealthAggregator {
  private readonly checks = new Map<string, Registered>();
  private readonly now: () => number;
  private readonly defaultTimeoutMs: number;
  private readonly cacheTtlMs: number;
  private readonly failureThreshold: number;
  private readonly successThreshold: number;
  private lastReport: HealthReport | null = null;
  private inFlight: Promise<HealthReport> | null = null;

  constructor(opts: AggregatorOptions = {}) {
    this.now = opts.now ?? Date.now;
    this.defaultTimeoutMs = opts.defaultTimeoutMs ?? 5000;
    this.cacheTtlMs = opts.cacheTtlMs ?? 0;
    this.failureThreshold = opts.failureThreshold ?? 1;
    this.successThreshold = opts.successThreshold ?? 1;
    for (const n of [this.failureThreshold, this.successThreshold]) {
      if (!Number.isInteger(n) || n < 1) throw new RangeError('thresholds must be integers >= 1');
    }
  }

  register(name: string, fn: CheckFn, opts: CheckOptions = {}): void {
    if (this.checks.has(name)) throw new Error(`check ${name} already registered`);
    const timeoutMs = opts.timeoutMs ?? this.defaultTimeoutMs;
    if (!(timeoutMs > 0)) throw new RangeError('timeoutMs must be > 0');
    this.checks.set(name, { fn, timeoutMs, critical: opts.critical ?? true, failures: 0, successes: 0 });
    this.lastReport = null; // the set of checks changed, so the cache is stale
  }

  unregister(name: string): boolean {
    this.lastReport = null;
    return this.checks.delete(name);
  }

  run(): Promise<HealthReport> {
    if (this.lastReport && this.now() - this.lastReport.timestamp < this.cacheTtlMs) {
      return Promise.resolve(this.lastReport);
    }
    // Concurrent callers share one run, so a burst of probes doesn't multiply load on dependencies.
    if (!this.inFlight) {
      this.inFlight = this.runAll().finally(() => {
        this.inFlight = null;
      });
    }
    return this.inFlight;
  }

  private async runAll(): Promise<HealthReport> {
    const entries = [...this.checks.entries()];
    const results = await Promise.all(entries.map(([, c]) => this.runOne(c)));
    const checks: Record<string, CheckResult> = {};
    let status: OverallStatus = 'up';
    entries.forEach(([name, c], i) => {
      const r = results[i]!;
      checks[name] = r;
      if (r.status === 'down') {
        if (c.critical) status = 'down';
        else if (status === 'up') status = 'degraded';
      }
    });
    const report: HealthReport = { status, timestamp: this.now(), checks };
    this.lastReport = report;
    return report;
  }

  private async runOne(c: Registered): Promise<CheckResult> {
    const start = this.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let raw: CheckStatus;
    let error: string | undefined;
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new TimeoutError(`timeout after ${c.timeoutMs}ms`)), c.timeoutMs);
      });
      // Promise.resolve().then(...) turns a synchronous throw into a rejection.
      await Promise.race([Promise.resolve().then(c.fn), timeout]);
      raw = 'up';
    } catch (err) {
      raw = 'down';
      error = err instanceof Error ? err.message : String(err);
    } finally {
      clearTimeout(timer);
    }
    const durationMs = this.now() - start;
    const status = this.applyHysteresis(c, raw);
    const result: CheckResult = { status, rawStatus: raw, critical: c.critical, durationMs };
    if (error !== undefined) result.error = error;
    return result;
  }

  private applyHysteresis(c: Registered, raw: CheckStatus): CheckStatus {
    if (c.reported === undefined) {
      c.reported = raw; // first observation is taken as-is
      return raw;
    }
    if (raw === c.reported) {
      c.failures = 0;
      c.successes = 0;
    } else if (raw === 'down') {
      c.failures++;
      if (c.failures >= this.failureThreshold) {
        c.reported = 'down';
        c.failures = 0;
      }
    } else {
      c.successes++;
      if (c.successes >= this.successThreshold) {
        c.reported = 'up';
        c.successes = 0;
      }
    }
    return c.reported;
  }
}
