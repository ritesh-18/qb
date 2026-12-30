# 092 · Hedged Requests: Solution and analysis

## Why interviewers ask this

- **Tail latency is the latency users notice.** An LLM call that usually takes 800 ms sometimes takes 8 s: a cold replica, a noisy neighbour, a queue at the provider. Averages hide this. The p99 (the time that 99% of requests beat) is what makes a chat app feel broken.
- **Hedging is the classic fix.** Google's "The Tail at Scale" paper (Dean and Barroso, 2013) describes it: send a second copy of a request after it has been outstanding longer than the 95th-percentile latency, and use whichever answer comes first. Load balancers such as Envoy support hedging, and LLM gateways use the same idea across regions or providers.
- **It tests async control flow.** You need to handle races, timers, cancellation, "ignore a failure while the other attempt is still running" and "both failed", without leaking timers or leaving requests running that nobody will read.

**What's expected from a 2-year AI engineer:** a correct race with all four outcomes (L1), real cancellation with `AbortController` plus simple metrics (L2), and a sensible way to choose the delay from data (L3). You should also be able to say what hedging costs: extra requests, extra tokens, extra money.

## The key idea

A hedged request is a race with a **head start** for the primary.

```
time ──────────────────────────────────────────▶
primary   [=====================================......]   slow, gets aborted
                    ▲ delay (e.g. p95 = 300 ms)
fallback            [==========] ✓ wins at 300 + 200 ms
```

Four cases cover everything:

| Primary | Fallback | Result |
| --- | --- | --- |
| succeeds before the delay | never started | primary, no extra cost |
| slow | started at the delay, finishes first | fallback; abort primary |
| fails early | started immediately | whatever the fallback does |
| fails | fails | `AggregateError` with both errors |

The delay is the cost knob. With the delay at your p95, you only hedge about 5% of requests, so you pay roughly 5% more calls to cut the slowest tail.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Race with a delayed start | One promise, one `settled` flag, a timer that starts the fallback. Early primary failure skips the wait. |
| L2 | Cancel the loser, stats | One `AbortController` per attempt. Abort the loser the moment there's a winner. Count wins and hedges. |
| L3 | Adaptive delay | Sliding window of latencies, nearest-rank percentile, clamped between a floor and a ceiling. |

**Why one `settled` flag?** Both attempts can finish in the same tick. Without a guard you resolve twice (harmless) or, worse, reject after resolving because the loser's abort produces an error. Every callback starts with `if (settled) return`.

**Why abort the loser?** For an LLM, an unfinished request still costs tokens while it generates. Aborting the fetch stops the stream, frees a connection, and for some providers stops billing for output that hasn't been produced yet. Not aborting is the most common way hedging doubles a bill.

**Why the fallback starts early on primary failure:** waiting for the timer after the primary has already failed only adds latency. The fallback is the only chance left, so start it now.

**Which latency to record in L3?** When the fallback wins, the primary is aborted, so you never learn how long it would have taken. The solution records the run's latency (the time until the win). That's a lower bound for the primary in slow periods, and it keeps slow periods visible to the estimator. The honest caveat: once hedging is active, recorded latencies are capped near `delay + fallback time`, which pulls the percentile down. The clamp (`minDelayMs`) stops a feedback loop where the delay shrinks and you hedge everything.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core race:

```ts
const launch = (who: Winner, fn: Attempt<T>) => {
  running++;
  start(fn, ctrl[who].signal).then(
    (value) => {
      running--;
      if (settled) return;
      finish();                                                  // settled = true, clear timer
      ctrl[who === 'primary' ? 'fallback' : 'primary'].abort();  // cancel the loser
      resolve({ value, winner: who, hedged: fallbackStarted, latencyMs: now() - begin });
    },
    (err) => {
      running--;
      if (settled) return;
      errors[who] = err;
      if (who === 'primary' && !fallbackStarted) return startFallback(); // don't wait for the timer
      if (running === 0) {
        finish();
        reject(new AggregateError([errors.primary, errors.fallback], 'both attempts failed'));
      }
    },
  );
};
launch('primary', primary);
timer = setTimeout(startFallback, delayMs);
```

`start` wraps the call in `new Promise((resolve) => resolve(fn(signal)))`, so a function that throws synchronously becomes a rejection instead of escaping the race.

The adaptive delay:

```ts
currentDelay(): number {
  const a = this.adaptive;
  if (!a || this.samples.length < a.minSamples) return this.delayMs;
  const sorted = [...this.samples].sort((x, y) => x - y);
  const idx = Math.ceil((a.percentile / 100) * sorted.length) - 1;
  return Math.min(a.maxDelayMs, Math.max(a.minDelayMs, sorted[idx]!));
}
```

## Complexity

- **run:** O(1) work besides the two calls. One timer, two controllers.
- **currentDelay:** O(w log w) for a window of `w` samples because of the sort. With `w = 100`, that's nothing next to a network call. For large windows, use a streaming quantile sketch (t-digest, HDR histogram) for O(1) updates.
- **Memory:** O(w) for the samples.

## Common mistakes

1. **Not aborting the loser.** Both requests run to completion and you pay for both, every time you hedge.
2. **Rejecting as soon as one attempt fails.** The other one may still succeed. Only reject when both have failed.
3. **Forgetting to clear the timer** when the primary wins early. The fallback then starts anyway, after the caller has its answer.
4. **Waiting for the timer after an early primary failure,** which adds a full delay to every failed request.
5. **Treating the abort error of the loser as a real failure,** for example counting it in `failures` or rejecting with it.
6. **Hedging non-idempotent operations.** A request that sends an email or charges a card must not run twice. Hedge only reads and pure generation.
7. **Using the mean instead of a percentile** for the delay. The mean is dragged up by outliers and doesn't say "most requests are done by now".

## The tests, and what they prove

| Test | Why |
| --- | --- |
| fast primary wins, fallback never called | No wasted request when nothing is slow. |
| slow primary is hedged, fallback wins | The core behaviour, and the fallback doesn't start before the delay. |
| primary still wins after the fallback started | It's a real race, not "switch to fallback". |
| primary fails early → fallback immediately | No pointless waiting. |
| both fail → `AggregateError` in order | The caller sees both causes. |
| bad delay → `RangeError` | Input validation happens before any call. |
| loser is aborted (both directions) | Cancellation works, and the winner is left alone. |
| `hedged: false` and exact `latencyMs` | Result fields are accurate. |
| stats across four runs | Counting is right, including hedged runs that failed. |
| min samples, nearest-rank p95, window, clamp | The estimator follows its spec exactly. |
| learns from runs and hedges sooner | The adaptive delay is actually used by `run`. |

## How to test

```bash
cd practice/ai
npm test -- 092
npx vitest 092                  # watch mode
npx vitest run 092 -t "L2"      # one level
npm run test:solution -- 092
```

## Follow-up questions to expect

- **"Doesn't this double your cost?"** Only for hedged requests. With the delay at p95, about 5% of requests get a second copy. You can also cap it: allow hedging only while hedged requests are under, say, 5% of traffic in the last minute (a hedge budget), so an outage doesn't double load on a struggling backend.
- **"What if the provider is down, not slow?"** Then hedging becomes plain failover. Pair it with a circuit breaker: once the primary is failing, send to the fallback first instead of waiting for the delay every time.
- **"How does this work with streaming?"** Race on the **first token** instead of the full response. Once one stream has produced its first chunk, abort the other. Time to first token is what users feel.
- **"Can both answers differ?"** Yes. LLM outputs aren't deterministic, and two providers are different models. That's fine for chat, but if you cache or log, record which one won (the `winner` field) so you can debug quality differences.
- **"Where should the latency samples come from in a multi-instance service?"** Each instance can keep its own window; that's usually good enough and needs no coordination. For a fleet-wide view, export histograms to your metrics system and push the computed delay back as config.
- **"Why not hedge with more than two attempts?"** You can (`n` attempts with staggered delays), but returns shrink quickly and cost grows linearly. Two is the usual sweet spot.
