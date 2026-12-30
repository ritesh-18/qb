export type CircuitState = 'closed' | 'open' | 'half-open';

export class CircuitOpenError extends Error {
  constructor(message = 'Circuit is open') {
    super(message);
    this.name = 'CircuitOpenError';
  }
}

export interface CircuitBreakerOptions {
  failureThreshold?: number;
  now?: () => number;
  cooldownMs?: number;
  halfOpenMaxCalls?: number;
  failureRateThreshold?: number;
  windowMs?: number;
  minimumCalls?: number;
  onStateChange?: (from: CircuitState, to: CircuitState) => void;
}

interface Outcome {
  at: number;
  ok: boolean;
}

export class CircuitBreaker {
  private current: CircuitState = 'closed';
  private consecutiveFailures = 0;
  private openedAt = 0;
  private trialsInFlight = 0;
  private trialSuccesses = 0;
  private window: Outcome[] = [];

  private readonly failureThreshold: number;
  private readonly now: () => number;
  private readonly cooldownMs: number;
  private readonly halfOpenMaxCalls: number;
  private readonly failureRateThreshold?: number;
  private readonly windowMs: number;
  private readonly minimumCalls: number;
  private readonly onStateChange?: (from: CircuitState, to: CircuitState) => void;

  constructor(options: CircuitBreakerOptions = {}) {
    this.failureThreshold = options.failureThreshold ?? 5;
    if (!Number.isInteger(this.failureThreshold) || this.failureThreshold < 1) {
      throw new RangeError('failureThreshold must be an integer >= 1');
    }
    this.halfOpenMaxCalls = options.halfOpenMaxCalls ?? 1;
    if (!Number.isInteger(this.halfOpenMaxCalls) || this.halfOpenMaxCalls < 1) {
      throw new RangeError('halfOpenMaxCalls must be an integer >= 1');
    }
    const rate = options.failureRateThreshold;
    if (rate !== undefined && !(rate > 0 && rate <= 1)) {
      throw new RangeError('failureRateThreshold must be in (0, 1]');
    }
    this.failureRateThreshold = rate;
    this.now = options.now ?? Date.now;
    this.cooldownMs = options.cooldownMs ?? Infinity;
    this.windowMs = options.windowMs ?? 60_000;
    this.minimumCalls = options.minimumCalls ?? 10;
    this.onStateChange = options.onStateChange;
  }

  get state(): CircuitState {
    this.refresh();
    return this.current;
  }

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    this.refresh();
    if (this.current === 'open') throw new CircuitOpenError();

    const isTrial = this.current === 'half-open';
    if (isTrial) {
      // Only let a few probe calls through; everyone else still fails fast.
      if (this.trialsInFlight + this.trialSuccesses >= this.halfOpenMaxCalls) {
        throw new CircuitOpenError('Circuit is half-open and trial slots are full');
      }
      this.trialsInFlight++;
    }

    try {
      const result = await fn();
      this.onSuccess(isTrial);
      return result;
    } catch (error) {
      this.onFailure(isTrial);
      throw error;
    }
  }

  private onSuccess(isTrial: boolean): void {
    if (isTrial) {
      this.trialsInFlight--;
      if (this.current !== 'half-open') return; // another trial already reopened it
      this.trialSuccesses++;
      if (this.trialSuccesses >= this.halfOpenMaxCalls) this.transition('closed');
      return;
    }
    if (this.current !== 'closed') return;
    this.consecutiveFailures = 0;
    this.record(true);
  }

  private onFailure(isTrial: boolean): void {
    if (isTrial) {
      this.trialsInFlight--;
      if (this.current === 'half-open') this.transition('open');
      return;
    }
    if (this.current !== 'closed') return;
    this.consecutiveFailures++;
    this.record(false);
    if (this.consecutiveFailures >= this.failureThreshold || this.rateTripped()) {
      this.transition('open');
    }
  }

  private record(ok: boolean): void {
    if (this.failureRateThreshold === undefined) return;
    const t = this.now();
    this.window.push({ at: t, ok });
    this.prune(t);
  }

  private prune(t: number): void {
    // Keep outcomes from the last windowMs only. Array is ordered by time.
    let i = 0;
    while (i < this.window.length && this.window[i]!.at <= t - this.windowMs) i++;
    if (i > 0) this.window.splice(0, i);
  }

  private rateTripped(): boolean {
    if (this.failureRateThreshold === undefined) return false;
    if (this.window.length < this.minimumCalls) return false;
    const failures = this.window.filter((o) => !o.ok).length;
    return failures / this.window.length >= this.failureRateThreshold;
  }

  /** Lazily moves open -> half-open once the cooldown has passed. */
  private refresh(): void {
    if (this.current === 'open' && this.now() - this.openedAt >= this.cooldownMs) {
      this.transition('half-open');
    }
  }

  private transition(to: CircuitState): void {
    const from = this.current;
    if (from === to) return;
    this.current = to;
    this.consecutiveFailures = 0;
    this.trialSuccesses = 0;
    this.window = [];
    if (to === 'open') this.openedAt = this.now();
    this.onStateChange?.(from, to);
  }
}
