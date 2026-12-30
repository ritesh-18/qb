# 100 · AI Gateway (Capstone): Solution and analysis

## Why interviewers ask this

- **It's a real product category.** LiteLLM, Portkey, Cloudflare AI Gateway, Kong's AI plugins and many in-house platforms do exactly this: one API in front of many model providers, with keys, limits, retries, caching, metering and logs. Companies build them as soon as more than one team ships LLM features.
- **It's a system-design question in code.** Interviewers use it to see whether you can separate concerns cleanly (the middleware chain), choose the order of those concerns, and handle failure correctly (retries, fallback, error mapping).
- **It ties the whole track together.** Rate limiting, retries with backoff, caching, routing, cost tracking and structured logging each appear as separate questions earlier. Here you have to make them work together.

**What's expected from a 2-year AI engineer:** correct auth and routing with clear error codes (L1), a composable middleware design with a token bucket, backoff and a cache (L2), and the operational layer: fallback, per-tenant usage and useful, safe logs (L3). Expect to defend the order of the chain.

## The key idea

**A gateway is a pipeline of small, independent layers.** Each layer does one job and either answers, rejects, or calls `next()`:

```
handle(req)
  │  (start timer)
  ▼
 auth ──────────▶ 401 / 403         sets ctx.key
  ▼
 rate limit ────▶ 429               bucket per key id
  ▼
 custom (redact, block, tag, ...)
  ▼
 cache ─────────▶ hit (cached: true)
  ▼
 router: provider A (retry, backoff) → provider B (retry, backoff) → 502
  │
  ▼  (meter usage per key, write one log line)
```

**Order is the design.**

| Layer | Why it sits there |
| --- | --- |
| auth first | Nothing else should run, or be logged against a tenant, for an unknown caller. |
| rate limit before cache | Cache hits still cost CPU and can be abused; limit everything per key. (Some gateways put the cache first to save quota. It's a policy choice.) |
| custom before cache | A redaction middleware must change the prompt **before** it's used as a cache key and sent anywhere. |
| cache before router | A hit never touches a provider. |
| retry and fallback innermost | Only provider calls are retried; a 403 should never be retried. |

The onion model is what makes this neat: each middleware can act before and after the inner layers. The cache middleware, for example, checks before and stores after.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Auth, allow-list, routing | One error class with HTTP-like status and stable `code`; `Object.hasOwn` for key lookup. |
| L2 | compose, token bucket, retry, cache, custom | Built-ins are just middlewares; per-key buckets; exponential backoff via injected `sleep`; cache scoped per key. |
| L3 | Fallback, usage, logs | Metering and logging wrap the chain in `handle`, so every path, success or failure, is counted once. |

**Why `Object.hasOwn` for keys?** `keys['toString']` is a function inherited from `Object.prototype`. With a plain `keys[apiKey]` lookup, the string `"toString"` would pass authentication. It's a classic bug in JavaScript auth code.

**Why scope the cache per key?** If team A and team B send the same prompt, a shared cache would let B's response time reveal that A asked it, and with per-tenant system prompts or data the responses might differ. A shared cache saves more money, so some gateways offer it as an opt-in for public, non-sensitive prompts.

**Why stable error codes?** Clients branch on them: retry on `rate_limited` after a pause, don't retry on `model_not_allowed`, page someone on `provider_error`. Messages are for humans and can change; codes are an API.

**Why meter in `handle` instead of in a middleware?** Errors thrown by early layers (rate limiting, custom middlewares) would skip a metering middleware placed later. Wrapping the whole chain guarantees one count and one log line per request.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). Composition:

```ts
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
```

Token bucket per key:

```ts
const b = this.buckets.get(id) ?? { tokens: limit.capacity, at: t };
b.tokens = Math.min(limit.capacity, b.tokens + ((t - b.at) / 1000) * limit.refillPerSec);
b.at = t;
if (b.tokens < 1) throw new GatewayError(429, 'rate_limited', `rate limit exceeded for ${id}`);
b.tokens -= 1;
```

Routing with retries and fallback:

```ts
for (const p of candidates) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) await this.sleep(baseDelayMs * 2 ** (attempt - 1));
    ctx.attempts++;
    try {
      const r = await p.complete({ model, prompt, maxTokens: this.maxTokens(ctx) });
      return { text: r.text, provider: p.name, model, cached: false, usage: { ... } };
    } catch (e) { lastMessage = `${p.name}: ${(e as Error).message}`; }
  }
}
throw new GatewayError(502, 'provider_error', `all providers failed (last: ${lastMessage})`);
```

`handle` runs the chain inside `try/catch`, maps unknown errors to a 500, updates usage if `ctx.key` is set, writes one log entry without the raw key or the prompt, and then returns or rethrows.

## Complexity

- **Per request:** O(m) for `m` middlewares plus O(p) to find providers. The provider call dominates everything by orders of magnitude.
- **Rate limiter:** O(1) time, O(keys) memory.
- **Cache:** O(1) average per lookup; memory grows with distinct prompts. This version never evicts expired entries it doesn't look up again. Production needs an LRU bound or a TTL sweep (or Redis with `EXPIRE`).
- **Retries and fallback:** worst case `providers × (retries + 1)` calls and `Σ baseDelay × 2^n` of waiting, so cap both, or set a total deadline.

## Common mistakes

1. **`keys[apiKey]` lookups** that accept `"toString"` or `"__proto__"`.
2. **Logging the API key or full prompts.** Logs get copied into many systems; secrets and user data must not go with them.
3. **Retrying 4xx errors.** A bad key won't become valid on the third try, and retries multiply load during incidents.
4. **Retrying without backoff,** which hammers a provider that's already struggling.
5. **Caching errors** or partial responses, then serving them for the whole TTL.
6. **Redacting after caching,** so the sensitive prompt is still the cache key (and maybe stored).
7. **Counting usage only on success,** which hides abusive or broken clients that mostly fail.
8. **One global rate limit** instead of per key, so one noisy tenant blocks everyone.
9. **Counting tokens for cache hits,** which overcharges internal teams and skews cost dashboards.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| routes to the provider, exact provider request | L1 happy path and the default `maxTokens`. |
| first matching provider, `maxTokens` passed | Routing by model. |
| 401, including `toString` | Auth and the prototype trap. |
| 403 and 404 | Allow-lists and unknown models. |
| 502 wraps provider errors | Error mapping keeps the cause. |
| onion order, double `next()` | `compose` is correct and safe. |
| bucket per key, refill over time | Rate limiting with the injected clock. |
| per-key limit overrides default | Tenant-specific plans. |
| backoff delays 100, 200 | Exponential backoff via injected `sleep`. |
| no retries for 404 | Only provider errors are retried. |
| cache hit, key dimensions, TTL | The cache key and expiry are right. |
| custom middleware order and redaction | Custom code sees `ctx.key` and runs before the provider and cache. |
| fallback after retries | Multi-provider resilience. |
| usage per key | Tokens, cache hits and errors are metered separately. |
| exact log entries | One structured line per request with correct timing and attempts. |
| raw key never logged | Security. |
| unknown error → 500, logged, metered | Nothing escapes the accounting. |
| retry option validation | Config fails fast. |

## How to test

```bash
cd practice/ai
npm test -- 100
npx vitest 100                  # watch mode
npx vitest run 100 -t "L2"      # one level
npm run test:solution -- 100
```

## Follow-up questions to expect

- **"How does this work with several gateway instances?"** Move shared state out of memory: token buckets into Redis (an atomic Lua script per request, or a sliding-window counter), the cache into Redis, usage into a metrics pipeline or a database with periodic aggregation. Each instance stays stateless and can be scaled horizontally.
- **"How do you support streaming responses?"** The provider returns a stream; the gateway forwards chunks as they arrive. Retries and fallback only make sense before the first chunk is sent. Token usage arrives at the end of the stream (most providers send it in the final event), so metering happens when the stream closes, including when the client disconnects.
- **"How would you rate limit by tokens instead of requests?"** Keep a second bucket measured in tokens. Before the call, reserve an estimate (prompt tokens plus `maxTokens`); after the call, refund the difference between the estimate and the real usage. Providers limit both requests and tokens per minute, so gateways usually do too.
- **"How would you do semantic caching?"** Embed the prompt and look up near neighbours above a similarity threshold (question 042). It catches paraphrases but risks wrong answers when two prompts are similar but different, so use it only where that's acceptable, and keep it per tenant.
- **"How do you decide which provider to use, beyond 'first that serves the model'?"** Route by cost, latency, current error rate (circuit breakers), data-residency rules, or a weighted split for A/B tests. Keep the policy in config so it can change without a deploy.
- **"What would you put on a dashboard?"** Requests, error rate by code, p50/p95/p99 latency per provider, cache hit rate, tokens and cost per key, and rate-limit rejections. The structured log entries are the raw material for all of these.
