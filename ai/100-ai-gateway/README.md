# 100 · AI Gateway (Capstone)

**Topic:** LLM platform engineering · **Why it matters:** once several teams call several model providers, you need one place to handle API keys, limits, retries, caching, cost tracking and logs. That place is an AI gateway, and building one pulls together most of what this track covers.

Build an in-process gateway: requests come in with an API key, pass through a chain of middlewares, and are routed to mock providers. The clock and `sleep` are injected. Write your code in `src/index.ts`.

```bash
npm test -- 100
npm run test:solution -- 100
```

```ts
type GatewayRequest = { apiKey: string; model: string; prompt: string; maxTokens?: number };
interface Provider { name: string; models: string[]; complete(req: { model; prompt; maxTokens }): Promise<{ text; inputTokens; outputTokens }> }
type GatewayResponse = { text; provider; model; cached: boolean; usage: { inputTokens; outputTokens } };
class GatewayError extends Error { status: number; code: string }
```

---

## L1 · Route requests with auth keys to providers

```ts
const gw = new Gateway({
  keys: { 'sk-team-a': { id: 'team-a' }, 'sk-team-b': { id: 'team-b', allowedModels: ['small'] } },
  providers: [openai, anthropic],
});
await gw.handle({ apiKey: 'sk-team-a', model: 'small', prompt: 'hello' });
// { text: '...', provider: 'openai', model: 'small', cached: false, usage: { inputTokens: 5, outputTokens: 5 } }
```

`new Gateway({ keys, providers, defaultMaxTokens = 256, now = Date.now, sleep })`. `keys` maps the **raw API key** to a `KeyConfig` `{ id, allowedModels?, rateLimit? }`.

`handle(req)` either resolves with a `GatewayResponse` or rejects with a `GatewayError`:

| Situation | status | code |
| --- | --- | --- |
| `apiKey` isn't an own key of `keys` (so `'toString'` is invalid too) | 401 | `invalid_key` |
| the key has `allowedModels` and the model isn't in it | 403 | `model_not_allowed` |
| no provider lists the model | 404 | `model_not_found` |
| the provider throws | 502 | `provider_error` (message includes the provider's error message) |

- Route to the **first** provider whose `models` include the model. Call `complete({ model, prompt, maxTokens })`, with `maxTokens` from the request or `defaultMaxTokens`.
- Build the response from the provider's reply: `provider` is the provider's `name`, `cached: false`.

## L2 · Rate limits, retries and caching as a middleware chain

```ts
type Context = { req: GatewayRequest; key?: KeyConfig; attempts: number };
type Middleware = (ctx: Context, next: () => Promise<GatewayResponse>) => Promise<GatewayResponse>;
```

- `compose(middlewares, final)` returns a handler that runs the middlewares as an **onion**: the first one runs first and finishes last. If a middleware calls `next()` twice, the second call rejects with an `Error` whose message contains `multiple times`.
- `handle` runs this chain, in this order: **auth → rate limit → custom `middlewares` → cache → router** (the L1 provider routing, as the final handler). Auth sets `ctx.key`.
- **Rate limit** (option `rateLimit: { capacity, refillPerSec }`, or the key's own `rateLimit`, which wins): one **token bucket per key id**, starting full. Before each request, refill by `elapsedSeconds × refillPerSec` (capped at `capacity`). If fewer than 1 token, reject `429 rate_limited`; otherwise take 1. No limit configured → no limiting.
- **Retry** (option `retry: { retries, baseDelayMs }`, default no retries): if a provider call throws, wait `baseDelayMs × 2^(n−1)` before retry `n` (using the injected `sleep`), up to `retries` extra attempts. Only provider errors are retried. `ctx.attempts` counts every provider call. `retries` must be an integer `>= 0` and `baseDelayMs >= 0`, otherwise the constructor throws a `RangeError`.
- **Cache** (option `cacheTtlMs`, off when missing or 0): cache successful responses keyed by **key id, model, prompt and effective `maxTokens`**. A hit returns the stored response with `cached: true` and makes no provider call. An entry expires once `now() >= storedAt + cacheTtlMs`.
- **Custom middlewares** (option `middlewares`) run after auth and rate limiting, so `ctx.key` is set, and can change `ctx.req` (for example, to redact a prompt) before it reaches the cache and router.

## L3 · Usage metering, fallback and structured logs

- **Fallback:** try **every** provider that lists the model, in order. Each gets its own attempts and retries. If all fail, reject `502 provider_error`.
- **Unexpected errors:** anything thrown that isn't a `GatewayError` (for example, from a custom middleware) becomes `GatewayError(500, 'internal_error', message)`.
- **`usage(keyId): Usage`** returns a copy of `{ requests, cacheHits, errors, inputTokens, outputTokens }` for that key id (all zeros if unknown). Every request that **passed auth** (that is, `ctx.key` is set) counts in `requests`. Failed ones count in `errors`. Cache hits count in `cacheHits` and add **no** tokens. Other successes add the provider's tokens.
- **Logs:** option `log: (entry) => void` is called **exactly once per `handle` call**, after it finishes, with:
  ```ts
  { ts, keyId, model, status, code?, provider?, cached, attempts, latencyMs }
  ```
  `ts` is `now()` at the start; `keyId` is the key's `id` or `null` if auth failed (**never the raw API key**); `status` is 200 or the error's status; `code` only on errors; `provider` only on success; `latencyMs` is `now()` at the end minus `ts`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
