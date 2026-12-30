export interface Lease {
  id: number;
  at: number;
  estimatedTokens: number;
}

export interface LimiterOptions {
  rpm: number;
  tpm?: number;
  now: () => number;
  windowMs?: number;
}

interface Entry {
  id: number;
  at: number;
  tokens: number;
  reconciled: boolean;
}

/** Sliding-window log: remembers every grant from the last `windowMs`. */
export class RpmTpmLimiter {
  private readonly entries: Entry[] = []; // oldest first
  private used = 0; // running token total of `entries`
  private nextId = 1;
  private readonly rpm: number;
  private readonly tpm: number;
  private readonly now: () => number;
  private readonly windowMs: number;

  constructor(opts: LimiterOptions) {
    if (!(opts.rpm > 0)) throw new RangeError('rpm must be positive');
    if (opts.tpm !== undefined && !(opts.tpm > 0)) throw new RangeError('tpm must be positive');
    this.rpm = opts.rpm;
    this.tpm = opts.tpm ?? Infinity;
    this.now = opts.now;
    this.windowMs = opts.windowMs ?? 60_000;
  }

  tryAcquire(estimatedTokens = 0): Lease | null {
    this.check(estimatedTokens);
    const now = this.prune();
    if (this.entries.length >= this.rpm) return null;
    if (this.tokensUsed() + estimatedTokens > this.tpm) return null;
    const lease = { id: this.nextId++, at: now, estimatedTokens };
    this.entries.push({ id: lease.id, at: now, tokens: estimatedTokens, reconciled: false });
    this.used += estimatedTokens;
    return lease;
  }

  usage(): { requests: number; tokens: number } {
    this.prune();
    return { requests: this.entries.length, tokens: this.tokensUsed() };
  }

  /** Replace the estimate with the real token count from the API response. */
  reconcile(lease: Lease, actualTokens: number): void {
    if (actualTokens < 0) throw new RangeError('actualTokens must be >= 0');
    this.prune();
    const e = this.entries.find((x) => x.id === lease.id);
    if (!e) return; // already outside the window: it no longer counts anyway
    if (e.reconciled) throw new Error(`lease ${lease.id} already reconciled`);
    this.used += actualTokens - e.tokens;
    e.tokens = actualTokens;
    e.reconciled = true;
  }

  waitTimeMs(estimatedTokens = 0): number {
    this.check(estimatedTokens);
    const now = this.prune();
    let wait = 0;
    if (this.entries.length >= this.rpm) {
      // The request that frees the slot we need.
      const e = this.entries[this.entries.length - this.rpm]!;
      wait = e.at + this.windowMs - now;
    }
    let excess = this.tokensUsed() + estimatedTokens - this.tpm;
    for (const e of this.entries) {
      if (excess <= 0) break;
      excess -= e.tokens;
      if (excess <= 0) wait = Math.max(wait, e.at + this.windowMs - now);
    }
    return wait;
  }

  private check(tokens: number): void {
    if (tokens < 0) throw new RangeError('estimatedTokens must be >= 0');
    if (tokens > this.tpm) throw new RangeError(`request of ${tokens} tokens can never fit tpm ${this.tpm}`);
  }

  private prune(): number {
    const now = this.now();
    while (this.entries.length && this.entries[0]!.at + this.windowMs <= now) this.used -= this.entries.shift()!.tokens;
    return now;
  }

  private tokensUsed(): number {
    return this.used;
  }
}

export interface ModelLimits {
  rpm: number;
  tpm?: number;
}

export interface Grant {
  tenant: string;
  model: string;
  lease: Lease;
}

interface Waiting {
  model: string;
  tokens: number;
  resolve: (l: Lease) => void;
}

/** Per-model limiters, with round-robin across tenants so one tenant can't starve the rest. */
export class FairScheduler {
  private readonly limiters = new Map<string, RpmTpmLimiter>();
  private readonly limits: Record<string, ModelLimits>;
  private readonly queues = new Map<string, Waiting[]>(); // insertion order = tenant order
  private cursor = 0;

  constructor(opts: { limits: Record<string, ModelLimits>; now: () => number; windowMs?: number }) {
    this.limits = opts.limits;
    for (const [model, l] of Object.entries(opts.limits)) {
      this.limiters.set(model, new RpmTpmLimiter({ ...l, now: opts.now, windowMs: opts.windowMs }));
    }
  }

  submit(tenant: string, model: string, estimatedTokens: number): Promise<Lease> {
    const limits = this.limits[model];
    if (!limits) return Promise.reject(new Error(`unknown model: ${model}`));
    if (limits.tpm !== undefined && estimatedTokens > limits.tpm) {
      return Promise.reject(new RangeError(`request can never fit tpm for ${model}`));
    }
    return new Promise((resolve) => {
      if (!this.queues.has(tenant)) this.queues.set(tenant, []);
      this.queues.get(tenant)!.push({ model, tokens: estimatedTokens, resolve });
    });
  }

  pump(): Grant[] {
    const grants: Grant[] = [];
    const tenants = [...this.queues.keys()];
    const n = tenants.length;
    for (;;) {
      let granted = false;
      for (let step = 0; step < n && !granted; step++) {
        const idx = (this.cursor + step) % n;
        const tenant = tenants[idx]!;
        const head = this.queues.get(tenant)![0];
        if (!head) continue;
        // Each tenant is FIFO: if its oldest request doesn't fit, it waits.
        const lease = this.limiters.get(head.model)!.tryAcquire(head.tokens);
        if (!lease) continue;
        this.queues.get(tenant)!.shift();
        head.resolve(lease);
        grants.push({ tenant, model: head.model, lease });
        this.cursor = (idx + 1) % n;
        granted = true;
      }
      if (!granted) return grants;
    }
  }

  reconcile(model: string, lease: Lease, actualTokens: number): void {
    const l = this.limiters.get(model);
    if (!l) throw new Error(`unknown model: ${model}`);
    l.reconcile(lease, actualTokens);
  }

  queueLength(tenant?: string): number {
    if (tenant !== undefined) return this.queues.get(tenant)?.length ?? 0;
    let total = 0;
    for (const q of this.queues.values()) total += q.length;
    return total;
  }
}
