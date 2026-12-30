# 092 · Hedged Requests

**Topic:** latency and reliability · **Why it matters:** LLM APIs have long, unpredictable tail latency. Sending a backup request when the first one is slow is one of the cheapest ways to cut the p99 that users actually feel.

A **hedged request** starts a primary call. If it hasn't finished after a short delay, it also starts a fallback call (the same model in another region, or another provider) and uses whichever succeeds first. Write your code in `src/index.ts`. Use `setTimeout` for the delay; the tests use fake timers.

```bash
npm test -- 092
npm run test:solution -- 092
```

Every attempt is a function that receives an `AbortSignal` and returns a promise:

```ts
type Attempt<T> = (signal: AbortSignal) => Promise<T>;
```

---

## L1 · Race the primary against a delayed fallback

```ts
const answer = await hedgedRequest(
  (signal) => callModel('us-east', prompt, signal),
  (signal) => callModel('eu-west', prompt, signal),
  300, // start the fallback if the primary hasn't answered in 300 ms
);
```

- `hedgedRequest(primary, fallback, delayMs): Promise<T>`.
- Call `primary` immediately. If it hasn't settled after `delayMs`, call `fallback` too. Resolve with the **first successful** value.
- If the primary **succeeds before the delay**, the fallback is never called.
- If the primary **fails before the delay**, start the fallback straight away. Don't wait for the timer.
- A failure of one attempt is ignored while the other is still running.
- If **both** fail, reject with an `AggregateError` whose message is `'both attempts failed'` and whose `errors` are `[primaryError, fallbackError]`.
- `delayMs` must be a finite number `>= 0`. Otherwise throw a `RangeError` synchronously (before calling anything).
- An attempt that throws synchronously counts as a failure.

## L2 · Cancel the loser and record who won

`new Hedger({ delayMs, now? })`, where `now` defaults to `Date.now`.

- `run(primary, fallback): Promise<HedgeResult<T>>` behaves like L1 and resolves with:
  ```ts
  { value: T; winner: 'primary' | 'fallback'; hedged: boolean; latencyMs: number }
  ```
  `hedged` is `true` if the fallback was started. `latencyMs` is `now()` at the win minus `now()` at the start.
- When one attempt wins, **abort the other attempt's signal**. The winner's signal is never aborted. If the primary wins before the delay, clear the timer so the fallback never starts.
- `stats(): HedgeStats` returns a **copy** of `{ requests, hedged, primaryWins, fallbackWins, failures }`. `hedged` counts every run where the fallback was started, including runs that failed.
- The constructor throws a `RangeError` for a bad `delayMs`, like L1.

## L3 · Adaptive hedge delay from p95

`new Hedger({ delayMs, adaptive: { percentile?, window?, minSamples?, minDelayMs?, maxDelayMs? } })`. Defaults: 95, 100, 20, 0, `Infinity`.

- With `adaptive` set, keep the last `window` latency samples (drop the oldest).
- Every successful `run` records its `latencyMs` as a sample. `recordLatency(ms)` adds a sample by hand.
- `currentDelay(): number`:
  - Without `adaptive`, or with fewer than `minSamples` samples, return the fixed `delayMs`.
  - Otherwise return the `percentile` of the samples using the **nearest-rank** method: sort ascending and take the element at index `ceil(p / 100 × n) − 1`. Clamp the result to `[minDelayMs, maxDelayMs]`.
- Each `run` uses `currentDelay()` as its hedge delay.
- Throw a `RangeError` if `percentile` is not in `(0, 100]`, or `window` or `minSamples` is below 1.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
