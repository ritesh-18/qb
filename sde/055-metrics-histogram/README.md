# 055 · Metrics: counter, gauge, histogram

**Topic:** observability, monitoring, percentiles · **Asked at:** Uber, Zomato, Razorpay, Grafana Labs, Datadog, SRE and platform teams

Build a small Prometheus-style metrics library: counters and gauges with labels, histograms with bucket-based percentile estimates, an exact sliding-window percentile tracker, and the Prometheus text format that a scraper reads. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 055                # your code
npm run test:solution -- 055   # the reference solution
```

---

## L1 · Counters and gauges with labels

```ts
const reg = new Registry();
const requests = reg.counter('http_requests_total', 'Total requests.');
requests.inc();                                   // no labels
requests.inc(2, { method: 'GET', code: '200' });  // one series per label set
requests.get({ code: '200', method: 'GET' });     // 2 (label order doesn't matter)

const depth = reg.gauge('queue_depth', 'Jobs waiting.');
depth.set(10); depth.dec(3); depth.get();         // 7
```

- `Registry` has `counter(name, help)` and `gauge(name, help)`.
  - Metric names must match `/^[a-zA-Z_:][a-zA-Z0-9_:]*$/`, or throw an `Error` whose message contains `name`.
  - Registering the same name and type again returns the **same** object. The same name with a different type throws an `Error` containing `already registered`.
- `Counter`: `inc(value = 1, labels = {})` and `get(labels = {})`. A negative or non-finite increment throws a `RangeError`. Counters only go up.
- `Gauge`: `set(value, labels)`, `inc(value = 1, labels)`, `dec(value = 1, labels)`, `get(labels)`.
- A series that was never touched reads as `0`.
- Label names must match `/^[a-zA-Z_][a-zA-Z0-9_]*$/` and can't be `le` (reserved for histograms). Otherwise throw an `Error` containing `label`.

## L2 · Histogram buckets and percentile estimate

- `registry.histogram(name, help, buckets: number[])`. Buckets are upper bounds, must be non-empty, finite and strictly increasing, or throw a `RangeError`. A `+Inf` bucket is always added at the end automatically.
- `observe(value, labels = {})` counts the value in the first bucket whose bound is `>= value` (bounds are inclusive), and adds it to `sum` and `count`.
- `get(labels = {})` returns `{ buckets: [{ le, count }], sum, count }`. Bucket counts are **cumulative** (each bucket includes all smaller ones), and the last has `le: Infinity`.
- `quantile(q, labels = {})` estimates the q-th quantile like PromQL's `histogram_quantile`:
  1. `rank = q * count`. Find the first bucket whose cumulative count is `>= rank`.
  2. If that's the `+Inf` bucket, return the highest finite bound.
  3. Otherwise interpolate linearly: `lower + (upper - lower) * (rank - countBelow) / countInBucket`, where `lower` is the previous bound (0 for the first bucket).
  - Return `NaN` if there are no observations. Throw a `RangeError` if `q` is outside `[0, 1]`.

## L3 · Sliding window percentiles and Prometheus exposition

**Exact percentiles over a time window.** `new SlidingWindowSummary({ windowMs, now })`:

- `observe(value)` records the value with timestamp `now()`.
- A sample is inside the window if `timestamp > now() - windowMs`. Older samples must be dropped, not just ignored, so memory stays bounded.
- `count()` returns the number of samples in the window.
- `quantile(q)` uses the **nearest-rank** method on the sorted samples: `sorted[max(0, ceil(q * n) - 1)]`. `NaN` if empty. `RangeError` if `q` is outside `[0, 1]`.
- `snapshot()` returns `{ count, p50, p95, p99 }`.
- 100k `observe` calls must finish well under 1.5 seconds.

**Prometheus text format.** `registry.expose(): string`:

```
# HELP http_requests_total Total requests.
# TYPE http_requests_total counter
http_requests_total{code="200",method="GET"} 3
# HELP latency_seconds Request latency.
# TYPE latency_seconds histogram
latency_seconds_bucket{le="0.1"} 0
latency_seconds_bucket{le="0.5"} 2
latency_seconds_bucket{le="+Inf"} 3
latency_seconds_sum 2.75
latency_seconds_count 3
```

- Metrics in registration order. Each starts with `# HELP` and `# TYPE` lines, then one line per series in the order the series were first used. Series that were never touched are not printed.
- Labels are sorted by name. No labels means no braces. For histograms, `le` comes **last**, after the sorted labels. Bounds print with `String(n)`, and `+Inf` for infinity.
- In label values, escape `\` as `\\`, `"` as `\"` and newline as `\n`.
- Every line ends with `\n`. An empty registry returns `''`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
