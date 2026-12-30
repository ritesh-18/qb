# 075 · LLM Metrics Aggregator

**Topic:** observability, SLOs · **Why it matters:** LLM latency is spread out and model-specific. Averages hide the slow tail, streaming needs its own metrics, and on-call needs an alert that fires for real outages but not for every blip.

Build an in-memory metrics aggregator for LLM calls. Write your code in `src/index.ts`.

```bash
npm test -- 075
npm run test:solution -- 075
```

Each call is reported as:

```ts
interface CallEvent {
  model: string;
  startMs: number;
  endMs: number;
  firstTokenMs?: number; // L2
  outputTokens?: number; // L2
  error?: boolean;
}
```

---

## L1 · Latency percentiles per model

```ts
const m = new MetricsAggregator();
m.record({ model: 'gpt-small', startMs: 0, endMs: 420 });
m.summary('gpt-small'); // { count: 1, p50: 420, p95: 420, p99: 420 }
```

- `percentile(values, p)` uses the **nearest-rank** method: sort ascending, take the value at rank `max(1, ceil(p/100 × n))` (1-based). It must not change the input array. `p` outside `[0, 100]` or an empty array throws `RangeError`.
- `record(event)` stores a call. `endMs < startMs` throws `RangeError`.
- Latency is `endMs - startMs`. **Failed calls (`error: true`) are excluded** from all latency statistics, because a timeout at 30 s would distort them. (They're counted in L3.)
- `latencyPercentile(model, p)` returns the percentile, or `undefined` if the model has no successful calls.
- `summary(model)` returns `{ count, p50, p95, p99 }` over successful calls, or `undefined`.
- `models()` returns model names, sorted.

## L2 · Time to first token and tokens per second

- `firstTokenMs` must be between `startMs` and `endMs`, and `outputTokens` must be a non-negative integer. Otherwise `record` throws `RangeError`.
- **TTFT** (time to first token) is `firstTokenMs - startMs`. `ttftPercentile(model, p)` works like `latencyPercentile`, over successful calls that have `firstTokenMs`.
- `tokensPerSecond(model)` is the **decode speed**: total `outputTokens` divided by total `(endMs - firstTokenMs)` in seconds, over successful calls that have both fields and a decode time above 0. It's a ratio of sums, **not** an average of each call's rate. Return `undefined` when there's no data.

## L3 · Error rate and SLO burn alerts

- `errorRate(model, windowMs, nowMs)`: among calls whose `endMs` is in `(nowMs - windowMs, nowMs]`, the fraction with `error: true`. No calls in the window gives `0`.
- An **SLO** (service level objective) like `0.99` means "99% of calls succeed". The **error budget** is `1 - slo`. `burnRate(model, windowMs, nowMs, slo)` is `errorRate / (1 - slo)`: `1` means you're spending the budget exactly on schedule, `10` means ten times too fast. `slo` must be strictly between 0 and 1, otherwise `RangeError`.
- `checkAlert(model, nowMs, { slo, longWindowMs, shortWindowMs, burnThreshold })` returns `{ firing, longBurn, shortBurn }`. It fires only when **both** windows have a burn rate ≥ `burnThreshold`. The long window proves the problem is significant. The short window proves it's still happening. `shortWindowMs` must be less than `longWindowMs`, otherwise `RangeError`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
