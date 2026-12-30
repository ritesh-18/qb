# 012 · Retry with exponential backoff

**Topic:** resilience, async control flow · **Asked at:** Stripe, Razorpay, Amazon, Uber, any team that calls flaky downstream APIs

Write a `retry` helper that calls an async function again when it fails, waiting longer between each attempt. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 012                  # your code
npm run test:solution -- 012     # the reference solution
```

`RetryError` and `AbortError` are already written for you in `src/index.ts`. Use them as they are.

---

## L1 · Retry a fixed number of times

```ts
const user = await retry((attempt) => fetchUser(42), { retries: 3 });
// Calls fetchUser up to 4 times (1 attempt + 3 retries).
```

- `retry(fn, { retries })` returns a `Promise<T>`. `fn` receives the attempt number, starting at **1**.
- If `fn` resolves, return its value straight away. Don't call `fn` again.
- `retries` is the number of **extra** attempts. `retries: 0` means one attempt only.
- If every attempt fails, reject with `new RetryError(attempts, errors, 'exhausted')`, where `attempts` is the number of calls made and `errors` is every error in order. (The class sets `cause` to the last error for you.)
- If `retries` is not an integer `>= 0`, the returned promise rejects with a `RangeError`.
- With no `baseDelayMs` (L2), the delay is 0, so L1 never really waits.

## L2 · Exponential backoff with full jitter

- `fullJitterDelay(retryIndex, baseDelayMs, maxDelayMs, random)` returns `Math.floor(random() * Math.min(maxDelayMs, baseDelayMs * 2 ** retryIndex))`. `retryIndex` is 0 for the wait after the first failure, 1 after the second, and so on.
- New options: `baseDelayMs` (default `0`), `maxDelayMs` (default `Infinity`), `random` (default `Math.random`) and `sleep: (ms) => Promise<void>` (default: a `setTimeout` wait). The tests inject `sleep` and `random`.
- After each failed attempt that will be retried, call `sleep(delay)` once. **Don't sleep after the last attempt.**
- `shouldRetry(error, attempt)` (default: always `true`). If it returns `false`, reject with **that original error**, unwrapped, and make no more attempts.

## L3 · Cancellation, server hints and a time budget

- `signal?: AbortSignal`. If it's already aborted, reject with `AbortError` without calling `fn`. If it fires while you're waiting between attempts, reject with `AbortError` **immediately**, even if `sleep` hasn't resolved. If `fn` fails and the signal is aborted by then, also reject with `AbortError`.
- **Retry-after hint:** if the error is an object with a numeric `retryAfterMs >= 0`, wait exactly that long instead of the jitter delay (it's not capped by `maxDelayMs`).
- `maxTotalTimeMs` with `now: () => number` (default `Date.now`). Before each wait, if `elapsed + delay > maxTotalTimeMs`, reject with `new RetryError(attempts, errors, 'budget')` instead of sleeping. Elapsed time is measured from the start of `retry`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
