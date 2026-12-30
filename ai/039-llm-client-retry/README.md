# 039 · Resilient LLM client

**Topic:** reliability, retries, fallbacks · **Why it matters:** LLM APIs return 429 (rate limited) and 529/503 (overloaded) far more often than typical APIs. A production app needs retries, timeouts and a second provider, or it goes down every time its provider does.

Wrap one or more LLM providers in a client that retries, times out and falls back. Providers, `sleep`, `random` and `now` are all **injected**, so the tests never wait. Write your code in `src/index.ts`.

```bash
npm test -- 039
npm run test:solution -- 039
```

`HttpError(status, message?, retryAfterMs?)`, `TimeoutError` and `LlmUnavailableError(errors)` are given in the starter.

---

## L1 · Retry with exponential backoff

```ts
const client = new ResilientLlmClient({
  providers: [{ name: 'claude', call: (prompt, signal) => callApi(prompt, signal) }],
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
});
await client.complete('Summarise this'); // { text: '...', provider: 'claude', attempts: 1 }
```

- `isRetryable(err)`: `true` for an `HttpError` with status 408, 429 or ≥ 500, and for a `TimeoutError`. `false` for everything else, including other 4xx statuses and plain errors.
- `new ResilientLlmClient(opts)`. Options: `providers` (at least one, else `RangeError`), `sleep`, `random` (default `Math.random`), `maxRetries` (default 3, so up to 4 attempts), `baseDelayMs` (default 100), `maxDelayMs` (default 10 000).
- `backoffDelay(attempt)`, where `attempt` starts at 0 for the first retry: `cap = min(maxDelayMs, baseDelayMs × 2^attempt)`, and the delay is `Math.floor(cap / 2 + random() × cap / 2)` ("equal jitter").
- `complete(prompt)` calls the provider. On a retryable error it calls `sleep(backoffDelay(attempt))` and tries again. There is no sleep after the last attempt. It returns `{ text, provider, attempts }`, where `attempts` counts every call made.
- A non-retryable error is thrown **unchanged**, straight away.
- When all attempts fail, throw `LlmUnavailableError` whose `errors` holds every error, in order.

## L2 · Retry-after and timeouts

- If the error is an `HttpError` with `retryAfterMs`, sleep **exactly** `retryAfterMs` instead of the backoff delay.
- Option `maxRetryAfterMs` (default 60 000). If `retryAfterMs` is larger, don't wait and don't retry this provider any more.
- Option `timeoutMs`. Each attempt gets a fresh `AbortController`, and its signal is passed to `provider.call`. If the attempt hasn't settled after `timeoutMs` (use `setTimeout`), abort the signal and fail the attempt with a `TimeoutError`, which is retryable. Clear the timer when the call settles first.

## L3 · Fallback chain and circuit breaker

- `providers` is a fallback chain. When one provider has used all its attempts (or hit a too-long retry-after), move to the next, with its own fresh attempts. A non-retryable error still throws at once, with **no fallback**. Throw `LlmUnavailableError` with all errors from all providers if every provider fails.
- Options `now` (default `Date.now`) and `breaker: { failureThreshold, cooldownMs }`. If `breaker` is set, each provider has a circuit breaker:
  - Each retryable failure adds 1 to the provider's consecutive failure count. A success resets it to 0 and closes the breaker.
  - When the count reaches `failureThreshold`, the breaker **opens** at `now()`. Stop retrying that provider and move to the next one.
  - `breakerState(name)` returns `'open'` while `now() − openedAt < cooldownMs`, `'half-open'` after that, and `'closed'` otherwise. Unknown names throw a `RangeError`.
  - An open provider is skipped without being called. Add an `Error` whose message contains `circuit open` to the errors list.
  - A half-open provider gets **exactly one** trial attempt with no retries. Success closes it. Failure opens it again at the current `now()`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
