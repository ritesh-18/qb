# 012 · Retry with exponential backoff: Solution and analysis

## Why interviewers ask this

- **Every backend calls something that fails sometimes.** Payment gateways time out, databases fail over, rate limiters return 429. A retry helper is one of the first pieces of shared code a team writes, and a bad one causes outages.
- **It tests async control flow.** You need a loop with `await` inside `try/catch`, careful counting (attempts vs retries), and a clean way to stop early.
- **It tests whether you understand the system around the code.** Retrying with a fixed delay makes a struggling service worse: all clients retry at the same moment. Interviewers want to hear the words *exponential backoff* and *jitter*, and why both exist.

**At SDE-2 level, they expect you to:** write L1 and L2 quickly and correctly, explain why jitter matters, know which errors should not be retried (400s, validation errors, non-idempotent writes without an idempotency key), and talk about cancellation and time budgets.

## The key idea

Exponential backoff doubles the wait ceiling after each failure. Full jitter then picks a random wait between zero and that ceiling.

```
retryIndex:      0      1      2      3      4
ceiling (base=100): 100    200    400    800    1600   (capped by maxDelayMs)
actual wait:    rand*100  rand*200  ...
```

Why jitter? Picture 1,000 clients that all failed at the same moment because a database blipped. Without jitter, they all retry at exactly +100 ms, then +200 ms, and so on, hitting the database in synchronised waves. This is called the **thundering herd**. With full jitter, their retries spread across the whole window, so the load is smooth. AWS published the analysis behind this ("Exponential Backoff and Jitter" on the AWS Architecture Blog), and full jitter is what the AWS SDKs use.

The loop is:

```
attempt = 1
loop:
  try: return await fn(attempt)
  catch e:
    if not retryable(e): throw e          (unwrapped)
    record e
    if attempt > retries: throw RetryError('exhausted')
    delay = e.retryAfterMs ?? jitter(attempt - 1)
    if elapsed + delay > budget: throw RetryError('budget')
    await sleep(delay)   (but stop at once if aborted)
    attempt++
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Loop with `try/catch`, collect errors | `retries` counts extra attempts. Fail with one error type that carries every error, so callers can log the whole history. |
| L2 | Backoff, jitter, `shouldRetry` | `sleep` and `random` are injected, so tests run instantly and give the same result every time. Non-retryable errors are rethrown unwrapped, so callers can still `catch (e instanceof NotFound)`. |
| L3 | `AbortSignal`, `retryAfterMs`, total budget | Race the sleep against the abort signal. Check the budget **before** sleeping, so we never wait for nothing. |

### Why inject `sleep` and `random`?

A real `setTimeout` makes tests slow, and `Math.random` makes them unpredictable. With `sleep` and `random` passed in, a test can say "with random = 0.5, the waits are exactly 50, 100, 200". The same idea is used in production code for testing: Polly (.NET) and resilience4j (Java) both allow custom clocks and schedulers.

### Why does `shouldRetry` rethrow the original error?

If a `404 Not Found` comes back wrapped in `RetryError`, every caller has to unwrap it. The non-retryable path means "this isn't a transient problem", so the caller should see the real error. Only "we tried and gave up" deserves the wrapper.

### Why honour `retryAfterMs`?

Servers know better than clients when they will recover. HTTP 429 and 503 responses often carry a `Retry-After` header. Ignoring it means retrying too early, getting another 429, and possibly getting your API key throttled harder. GitHub's and Stripe's APIs both send rate-limit hints like this.

### Why a total time budget?

Retries multiply latency. If a request handler has a 2-second deadline and the retry helper is willing to wait 10 seconds, the user is long gone by the time it succeeds. The budget ties the retry loop to the caller's deadline. Checking it **before** sleeping avoids a wait that is guaranteed to be wasted.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function fullJitterDelay(retryIndex: number, baseDelayMs: number, maxDelayMs: number, random: () => number) {
  const cap = Math.min(maxDelayMs, baseDelayMs * 2 ** retryIndex);
  return Math.floor(random() * cap);
}

for (let attempt = 1; ; attempt++) {
  if (signal?.aborted) throw new AbortError();
  try {
    return await fn(attempt);
  } catch (error) {
    if (signal?.aborted) throw new AbortError();
    if (!shouldRetry(error, attempt)) throw error;          // unwrapped
    errors.push(error);
    if (attempt > retries) throw new RetryError(attempt, errors, 'exhausted');

    const delay = retryAfterOf(error) ?? fullJitterDelay(attempt - 1, baseDelayMs, maxDelayMs, random);
    if (maxTotalTimeMs !== undefined && now() - start + delay > maxTotalTimeMs) {
      throw new RetryError(attempt, errors, 'budget');
    }
    await abortable(sleep(delay), signal);
  }
}
```

`abortable` wraps the sleep in a new promise that rejects with `AbortError` when the signal fires, and removes its listener once the sleep finishes so listeners don't pile up across many retries.

Note `return await fn(attempt)`. Without `await`, a rejected promise would escape the `try` block and the `catch` would never run. This is one of the few places where `return await` matters.

## Complexity

| Part | Cost |
| --- | --- |
| Time | O(retries) calls to `fn` and `sleep`. Wall-clock time is bounded by the sum of the delays, or by `maxTotalTimeMs`. |
| Space | O(retries) to keep the error history. |

## Common mistakes

1. **`return fn()` without `await` inside `try`.** The rejection skips the `catch`, so nothing is retried.
2. **Off-by-one on attempts.** `retries: 3` means 4 calls. Mixing up "attempts" and "retries" is the most common bug.
3. **Sleeping after the final failure.** It adds a pointless delay before the caller hears about the error.
4. **No jitter.** Plain exponential backoff still synchronises clients that failed together.
5. **Retrying everything.** Retrying a validation error or a non-idempotent `POST /charge` can double-charge a customer. Only retry errors that are transient, and only operations that are safe to repeat (or that use an idempotency key).
6. **Ignoring the abort signal during the wait.** The user cancelled, but the helper sleeps another 30 seconds and then calls `fn` again.
7. **Leaking abort listeners.** Adding a listener per retry and never removing it causes a memory leak and Node's `MaxListenersExceededWarning`.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| returns on the first try | Success must not trigger extra calls. |
| retries until success, attempt numbers 1, 2, 3 | Basic loop, and the attempt counter starts at 1. |
| RetryError with every error | The error history and `cause` are kept (mistake 2). |
| `retries: 0` | Boundary: exactly one call. |
| invalid `retries` | Input validation with a specific error type. |
| `fullJitterDelay` values | The formula, including the cap and `random = 0`. |
| growing delays `[50, 100, 200]` | Backoff doubles, and `retryIndex` starts at 0. |
| capped at `maxDelayMs` | The cap applies before jitter. |
| no sleep after the last attempt | Mistake 3. |
| non-retryable error rethrown as-is | Unwrapped error, one call, and `shouldRetry` gets `(error, attempt)`. |
| already-aborted signal | `fn` is never called. |
| abort during a wait | The sleep is raced against the signal (mistake 6). |
| `retryAfterMs` | The server hint wins over jitter, for that wait only. |
| budget stops early | The budget is checked before sleeping, with an injected clock. |
| huge retry-after vs budget | We don't start a wait that can't fit. |

## How to test

```bash
cd practice/sde
npm test -- 012
npx vitest 012                  # watch mode
npx vitest run 012 -t "L2"      # one level
npm run test:solution -- 012
```

## Follow-up questions to expect

- **"Which errors should you retry?"** Network errors, timeouts, 429, 502, 503 and 504. Not 400, 401, 403, 404 or 409, which won't change on retry. For writes, only retry if the operation is idempotent or carries an idempotency key (Stripe's `Idempotency-Key` header is the classic example).
- **"Retries in every layer: what happens?"** If the API gateway retries 3 times, the service retries 3 times and the DB client retries 3 times, one user request can become 27 database calls. This **retry amplification** turns a small outage into a big one. Retry in one layer only, usually the one closest to the caller, and use a **retry budget** (for example, retries may be at most 10% of total requests, as in gRPC and Envoy).
- **"How does this work with a circuit breaker?"** The breaker (question 013) sits outside the retry loop. When the downstream is clearly down, the breaker fails fast and the retry loop stops wasting attempts. Many libraries (resilience4j, Polly) let you combine both.
- **"Full jitter vs equal jitter vs decorrelated jitter?"** Equal jitter waits `ceiling/2 + random(ceiling/2)`, so it never waits near zero. Decorrelated jitter bases each wait on the previous one: `min(cap, random(base, prev * 3))`. AWS's analysis found full and decorrelated jitter both spread load well. Full jitter is the simplest to explain and test.
- **"How would you cancel the in-flight call, not only the wait?"** Pass the `AbortSignal` into `fn` as well, so `fetch(url, { signal })` stops the HTTP request itself. Then also create a per-attempt timeout with `AbortSignal.timeout(ms)` combined with the caller's signal (`AbortSignal.any`).
