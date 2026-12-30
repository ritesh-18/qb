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

interface Bucket {
  tokens: number;
  last: number;
  config: BucketConfig;
}

function validate(c: BucketConfig, label: string): void {
  if (!(c.capacity > 0) || !Number.isFinite(c.capacity)) throw new RangeError(`${label}: capacity must be > 0`);
  if (!(c.refillPerSec > 0) || !Number.isFinite(c.refillPerSec)) throw new RangeError(`${label}: refillPerSec must be > 0`);
}

/**
 * Lazy token bucket: we never run a timer. Each bucket stores its token count and the time
 * it was last updated, and tops itself up from the elapsed time whenever it's touched.
 */
export class TokenBucketLimiter {
  private readonly buckets = new Map<string, Bucket>();
  private readonly defaultConfig: BucketConfig;
  private readonly tiers: Record<string, BucketConfig>;
  private readonly now: () => number;

  constructor(options: TokenBucketOptions) {
    this.defaultConfig = { capacity: options.capacity, refillPerSec: options.refillPerSec };
    validate(this.defaultConfig, 'default');
    this.tiers = options.tiers ?? {};
    for (const [name, cfg] of Object.entries(this.tiers)) validate(cfg, `tier ${name}`);
    this.now = options.now ?? Date.now;
  }

  allow(key: string, cost = 1): boolean {
    return this.check(key, { cost }).allowed;
  }

  tokens(key: string, tier?: string): number {
    const config = this.configFor(tier);
    const b = this.buckets.get(this.id(key, tier));
    return b ? this.refill(b) : config.capacity;
  }

  get bucketCount(): number {
    return this.buckets.size;
  }

  /** A full bucket looks exactly like a brand-new one, so it's safe to forget it. */
  cleanup(): number {
    let removed = 0;
    for (const [id, b] of this.buckets) {
      if (this.refill(b) >= b.config.capacity) {
        this.buckets.delete(id);
        removed++;
      }
    }
    return removed;
  }

  check(key: string, opts: { cost?: number; tier?: string } = {}): CheckResult {
    const cost = opts.cost ?? 1;
    if (!(cost > 0) || !Number.isFinite(cost)) throw new RangeError('cost must be a positive number');
    const config = this.configFor(opts.tier);
    const id = this.id(key, opts.tier);
    let b = this.buckets.get(id);
    if (!b) {
      b = { tokens: config.capacity, last: this.now(), config };
      this.buckets.set(id, b);
    }
    const available = this.refill(b);
    if (available >= cost) {
      b.tokens = available - cost;
      return { allowed: true, remaining: Math.floor(b.tokens), retryAfterMs: 0 };
    }
    const retryAfterMs =
      cost > config.capacity ? Infinity : Math.ceil(((cost - available) / config.refillPerSec) * 1000);
    return { allowed: false, remaining: Math.floor(available), retryAfterMs };
  }

  private configFor(tier?: string): BucketConfig {
    if (tier === undefined) return this.defaultConfig;
    const cfg = this.tiers[tier];
    if (!cfg) throw new Error(`unknown tier: ${tier}`);
    return cfg;
  }

  private id(key: string, tier?: string): string {
    return tier === undefined ? `\u0000${key}` : `${tier}\u0000${key}`;
  }

  private refill(b: Bucket): number {
    const t = this.now();
    const elapsed = Math.max(0, t - b.last); // ignore a clock that moved backwards
    b.tokens = Math.min(b.config.capacity, b.tokens + (elapsed * b.config.refillPerSec) / 1000);
    b.last = t;
    return b.tokens;
  }
}
