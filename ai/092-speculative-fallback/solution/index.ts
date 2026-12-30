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
  now?: () => number;
  adaptive?: AdaptiveOptions;
}

function checkDelay(delayMs: number): void {
  if (!Number.isFinite(delayMs) || delayMs < 0) throw new RangeError('delayMs must be a finite number >= 0');
}

/** Call fn, turning a synchronous throw into a rejection. */
function start<T>(fn: Attempt<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve) => resolve(fn(signal)));
}

function race<T>(primary: Attempt<T>, fallback: Attempt<T>, delayMs: number, now: () => number): Promise<HedgeResult<T>> {
  return new Promise((resolve, reject) => {
    const begin = now();
    const ctrl = { primary: new AbortController(), fallback: new AbortController() };
    const errors: { primary?: unknown; fallback?: unknown } = {};
    let settled = false;
    let fallbackStarted = false;
    let running = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = () => {
      settled = true;
      if (timer !== undefined) clearTimeout(timer);
    };

    const launch = (who: Winner, fn: Attempt<T>) => {
      running++;
      start(fn, ctrl[who].signal).then(
        (value) => {
          running--;
          if (settled) return;
          finish();
          ctrl[who === 'primary' ? 'fallback' : 'primary'].abort(); // cancel the loser
          resolve({ value, winner: who, hedged: fallbackStarted, latencyMs: now() - begin });
        },
        (err) => {
          running--;
          if (settled) return;
          errors[who] = err;
          // Primary failed before the hedge delay: don't wait, start the fallback now.
          if (who === 'primary' && !fallbackStarted) return startFallback();
          if (running === 0) {
            finish();
            reject(new AggregateError([errors.primary, errors.fallback], 'both attempts failed'));
          }
        },
      );
    };

    const startFallback = () => {
      if (settled || fallbackStarted) return;
      fallbackStarted = true;
      if (timer !== undefined) clearTimeout(timer);
      launch('fallback', fallback);
    };

    launch('primary', primary);
    timer = setTimeout(startFallback, delayMs);
  });
}

/** L1: start primary; if it hasn't finished after delayMs, also start fallback. First success wins. */
export function hedgedRequest<T>(primary: Attempt<T>, fallback: Attempt<T>, delayMs: number): Promise<T> {
  checkDelay(delayMs);
  return race(primary, fallback, delayMs, () => Date.now()).then((r) => r.value);
}

export class Hedger {
  private readonly delayMs: number;
  private readonly now: () => number;
  private readonly adaptive?: Required<AdaptiveOptions>;
  private readonly samples: number[] = [];
  private readonly s: HedgeStats = { requests: 0, hedged: 0, primaryWins: 0, fallbackWins: 0, failures: 0 };

  constructor(opts: HedgerOptions) {
    checkDelay(opts.delayMs);
    this.delayMs = opts.delayMs;
    this.now = opts.now ?? (() => Date.now());
    if (opts.adaptive) {
      const a = { percentile: 95, window: 100, minSamples: 20, minDelayMs: 0, maxDelayMs: Infinity, ...opts.adaptive };
      if (!(a.percentile > 0 && a.percentile <= 100)) throw new RangeError('percentile must be in (0, 100]');
      if (!(a.window >= 1) || !(a.minSamples >= 1)) throw new RangeError('window and minSamples must be >= 1');
      this.adaptive = a;
    }
  }

  // L2
  async run<T>(primary: Attempt<T>, fallback: Attempt<T>): Promise<HedgeResult<T>> {
    this.s.requests++;
    const delay = this.currentDelay();
    let fallbackCalled = false;
    const fb: Attempt<T> = (signal) => {
      fallbackCalled = true;
      return fallback(signal);
    };
    try {
      const r = await race(primary, fb, delay, this.now);
      if (r.hedged) this.s.hedged++;
      if (r.winner === 'primary') this.s.primaryWins++;
      else this.s.fallbackWins++;
      // When the fallback wins we never learn the primary's real latency; the time it had been running
      // is a lower bound, and recording it keeps slow periods visible to the estimator.
      this.record(r.latencyMs);
      return r;
    } catch (err) {
      if (fallbackCalled) this.s.hedged++;
      this.s.failures++;
      throw err;
    }
  }

  stats(): HedgeStats {
    return { ...this.s };
  }

  // L3
  currentDelay(): number {
    const a = this.adaptive;
    if (!a || this.samples.length < a.minSamples) return this.delayMs;
    const sorted = [...this.samples].sort((x, y) => x - y);
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((a.percentile / 100) * sorted.length) - 1));
    return Math.min(a.maxDelayMs, Math.max(a.minDelayMs, sorted[idx]!));
  }

  recordLatency(ms: number): void {
    this.record(ms);
  }

  private record(ms: number): void {
    if (!this.adaptive) return;
    this.samples.push(ms);
    if (this.samples.length > this.adaptive.window) this.samples.shift();
  }
}
