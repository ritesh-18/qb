export type GatewayRequest = { apiKey: string; model: string; prompt: string; maxTokens?: number };
export type ProviderRequest = { model: string; prompt: string; maxTokens: number };
export type ProviderResponse = { text: string; inputTokens: number; outputTokens: number };

export interface Provider {
  name: string;
  models: string[];
  complete(req: ProviderRequest): Promise<ProviderResponse>;
}

export type GatewayResponse = {
  text: string;
  provider: string;
  model: string;
  cached: boolean;
  usage: { inputTokens: number; outputTokens: number };
};

export class GatewayError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'GatewayError';
  }
}

export interface KeyConfig {
  id: string;
  allowedModels?: string[];
  rateLimit?: { capacity: number; refillPerSec: number };
}

export interface Context {
  req: GatewayRequest;
  key?: KeyConfig; // set by auth
  attempts: number; // provider calls made
}

export type Handler = (ctx: Context) => Promise<GatewayResponse>;
export type Middleware = (ctx: Context, next: () => Promise<GatewayResponse>) => Promise<GatewayResponse>;

export interface LogEntry {
  ts: number;
  keyId: string | null;
  model: string;
  status: number;
  code?: string;
  provider?: string;
  cached: boolean;
  attempts: number;
  latencyMs: number;
}

export interface Usage {
  requests: number;
  cacheHits: number;
  errors: number;
  inputTokens: number;
  outputTokens: number;
}

export interface GatewayOptions {
  keys: Record<string, KeyConfig>; // raw API key → config
  providers: Provider[];
  defaultMaxTokens?: number; // default 256
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  rateLimit?: { capacity: number; refillPerSec: number }; // L2
  retry?: { retries: number; baseDelayMs: number }; // L2
  cacheTtlMs?: number; // L2
  middlewares?: Middleware[]; // L2
  log?: (entry: LogEntry) => void; // L3
}

/** Onion-style composition: each middleware wraps everything after it. */
export function compose(middlewares: Middleware[], final: Handler): Handler {
  return (ctx) => {
    let last = -1;
    const run = (i: number): Promise<GatewayResponse> => {
      if (i <= last) return Promise.reject(new Error('next() called multiple times'));
      last = i;
      const mw = middlewares[i];
      return mw ? mw(ctx, () => run(i + 1)) : final(ctx);
    };
    return run(0);
  };
}

const emptyUsage = (): Usage => ({ requests: 0, cacheHits: 0, errors: 0, inputTokens: 0, outputTokens: 0 });

export class Gateway {
  private readonly opts: GatewayOptions;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly chain: Handler;
  private readonly buckets = new Map<string, { tokens: number; at: number }>();
  private readonly cache = new Map<string, { res: GatewayResponse; expires: number }>();
  private readonly usageByKey = new Map<string, Usage>();

  constructor(opts: GatewayOptions) {
    this.opts = opts;
    this.now = opts.now ?? (() => Date.now());
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    const r = opts.retry;
    if (r && (!Number.isInteger(r.retries) || r.retries < 0 || r.baseDelayMs < 0)) throw new RangeError('invalid retry options');
    this.chain = compose(
      [this.auth, this.rateLimit, ...(opts.middlewares ?? []), this.cacheLayer],
      (ctx) => this.route(ctx),
    );
  }

  async handle(req: GatewayRequest): Promise<GatewayResponse> {
    const start = this.now();
    const ctx: Context = { req, attempts: 0 };
    let res: GatewayResponse | undefined;
    let error: GatewayError | undefined;
    try {
      res = await this.chain(ctx);
    } catch (e) {
      error = e instanceof GatewayError ? e : new GatewayError(500, 'internal_error', e instanceof Error ? e.message : String(e));
    }

    if (ctx.key) {
      const u = this.usageByKey.get(ctx.key.id) ?? emptyUsage();
      this.usageByKey.set(ctx.key.id, u);
      u.requests++;
      if (error) u.errors++;
      else if (res!.cached) u.cacheHits++;
      else {
        u.inputTokens += res!.usage.inputTokens;
        u.outputTokens += res!.usage.outputTokens;
      }
    }

    // One structured line per request. Never log the raw API key or the prompt.
    const entry: LogEntry = {
      ts: start,
      keyId: ctx.key?.id ?? null,
      model: req.model,
      status: error ? error.status : 200,
      cached: res?.cached ?? false,
      attempts: ctx.attempts,
      latencyMs: this.now() - start,
    };
    if (error) entry.code = error.code;
    if (res) entry.provider = res.provider;
    this.opts.log?.(entry);

    if (error) throw error;
    return res!;
  }

  usage(keyId: string): Usage {
    return { ...(this.usageByKey.get(keyId) ?? emptyUsage()) };
  }

  // ---------- built-in middlewares ----------

  private readonly auth: Middleware = (ctx, next) => {
    const key = Object.hasOwn(this.opts.keys, ctx.req.apiKey) ? this.opts.keys[ctx.req.apiKey] : undefined;
    if (!key) throw new GatewayError(401, 'invalid_key', 'invalid API key');
    ctx.key = key;
    if (key.allowedModels && !key.allowedModels.includes(ctx.req.model)) {
      throw new GatewayError(403, 'model_not_allowed', `key ${key.id} may not use ${ctx.req.model}`);
    }
    return next();
  };

  private readonly rateLimit: Middleware = (ctx, next) => {
    const limit = ctx.key!.rateLimit ?? this.opts.rateLimit;
    if (!limit) return next();
    const t = this.now();
    const b = this.buckets.get(ctx.key!.id) ?? { tokens: limit.capacity, at: t };
    b.tokens = Math.min(limit.capacity, b.tokens + ((t - b.at) / 1000) * limit.refillPerSec);
    b.at = t;
    this.buckets.set(ctx.key!.id, b);
    if (b.tokens < 1) throw new GatewayError(429, 'rate_limited', `rate limit exceeded for ${ctx.key!.id}`);
    b.tokens -= 1;
    return next();
  };

  private readonly cacheLayer: Middleware = async (ctx, next) => {
    const ttl = this.opts.cacheTtlMs ?? 0;
    if (ttl <= 0) return next();
    // Scoped per key: tenants never see each other's cached answers.
    const k = JSON.stringify([ctx.key!.id, ctx.req.model, ctx.req.prompt, this.maxTokens(ctx)]);
    const hit = this.cache.get(k);
    if (hit && hit.expires > this.now()) return { ...hit.res, usage: { ...hit.res.usage }, cached: true };
    const res = await next();
    this.cache.set(k, { res, expires: this.now() + ttl });
    return res;
  };

  private maxTokens(ctx: Context): number {
    return ctx.req.maxTokens ?? this.opts.defaultMaxTokens ?? 256;
  }

  /** Try each provider that serves the model, in order, with retries and exponential backoff. */
  private async route(ctx: Context): Promise<GatewayResponse> {
    const { model, prompt } = ctx.req;
    const candidates = this.opts.providers.filter((p) => p.models.includes(model));
    if (candidates.length === 0) throw new GatewayError(404, 'model_not_found', `no provider serves ${model}`);
    const { retries, baseDelayMs } = this.opts.retry ?? { retries: 0, baseDelayMs: 0 };
    let lastMessage = '';
    for (const p of candidates) {
      for (let attempt = 0; attempt <= retries; attempt++) {
        if (attempt > 0) await this.sleep(baseDelayMs * 2 ** (attempt - 1));
        ctx.attempts++;
        try {
          const r = await p.complete({ model, prompt, maxTokens: this.maxTokens(ctx) });
          return {
            text: r.text,
            provider: p.name,
            model,
            cached: false,
            usage: { inputTokens: r.inputTokens, outputTokens: r.outputTokens },
          };
        } catch (e) {
          lastMessage = `${p.name}: ${e instanceof Error ? e.message : String(e)}`;
        }
      }
    }
    throw new GatewayError(502, 'provider_error', `all providers failed (last: ${lastMessage})`);
  }
}
