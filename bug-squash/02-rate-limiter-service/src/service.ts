import { type KeyDirectory, type Tier, type TierName, UnknownApiKeyError } from './tiers';
import { type Decision, SlidingWindowLimiter } from './sliding-window';
import { rateLimitHeaders } from './headers';

export interface ServiceOptions {
  now?: () => number;
  /** How often the background sweep forgets idle keys. */
  sweepIntervalMs?: number;
}

export interface CheckResult extends Decision {
  tier: TierName;
}

export interface HttpResult {
  status: 200 | 401 | 429;
  headers: Record<string, string>;
  body?: string;
}

/** The rate-limit middleware that sits in front of the public API. */
export class RateLimitService {
  private readonly limiters = new Map<string, SlidingWindowLimiter>();
  private readonly now: () => number;
  private readonly sweepIntervalMs: number;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly directory: KeyDirectory,
    opts: ServiceOptions = {},
  ) {
    this.now = opts.now ?? Date.now;
    this.sweepIntervalMs = opts.sweepIntervalMs ?? 10_000;
  }

  check(apiKey: string): CheckResult {
    const tier = this.directory.tierFor(apiKey);
    const decision = this.limiterFor(tier).hit(apiKey, this.now());
    return { ...decision, tier: tier.name };
  }

  /** Middleware entry point: reads the key from the request headers. */
  handle(req: { headers: Record<string, string | undefined> }): HttpResult {
    const apiKey = req.headers['x-api-key'];
    if (!apiKey) return { status: 401, headers: {}, body: 'missing API key' };
    let result: CheckResult;
    try {
      result = this.check(apiKey);
    } catch (err) {
      if (err instanceof UnknownApiKeyError) return { status: 401, headers: {}, body: 'invalid API key' };
      throw err;
    }
    const headers = rateLimitHeaders(result);
    if (!result.allowed) return { status: 429, headers, body: 'rate limit exceeded' };
    return { status: 200, headers };
  }

  /** Removes idle keys from every limiter. Returns how many were removed. */
  sweep(): number {
    const now = this.now();
    let removed = 0;
    for (const limiter of this.limiters.values()) removed += limiter.cleanup(now);
    return removed;
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.sweep(), this.sweepIntervalMs);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  get trackedKeys(): number {
    let n = 0;
    for (const limiter of this.limiters.values()) n += limiter.trackedKeys;
    return n;
  }

  private limiterFor(tier: Tier): SlidingWindowLimiter {
    const cacheKey = String(tier.windowMs);
    let limiter = this.limiters.get(cacheKey);
    if (!limiter) {
      limiter = new SlidingWindowLimiter(tier.limit, tier.windowMs);
      this.limiters.set(cacheKey, limiter);
    }
    return limiter;
  }
}
