# 055 · Metrics: counter, gauge, histogram: Solution and analysis

## Why interviewers ask this

- **Metrics drive alerts and SLOs.** "p99 latency above 500 ms for 5 minutes" pages someone. If you don't understand how p99 is computed, you can't tell whether an alert is real. Interviewers at companies that run large fleets (Uber, Zomato, Razorpay) care about this.
- **It tests the trade-off between accuracy and cost.** An exact p99 needs every sample. A histogram needs a few counters per bucket, can be summed across servers, but only gives an estimate. Choosing between them is a real design decision.
- **It touches cardinality.** Every unique label combination is a separate time series. A `userId` label on a busy service can create millions of series and take down the monitoring system.

**At SDE-2 level, they expect you to:** build counters and gauges with labels cleanly, explain why histograms use buckets and why averages hide problems, compute an interpolated percentile correctly, and discuss histogram vs summary trade-offs.

## The key idea

**Labels:** one metric name, many series. Normalise labels by sorting them, so `{a, b}` and `{b, a}` are the same series:

```
 http_requests_total
   {code="200",method="GET"}  → 3
   {code="500",method="POST"} → 1
```

**Histograms:** instead of storing every latency, count how many fell into each range:

```
 bounds:      0.1     0.5      1      +Inf
 per bucket:   2       5       2        1
 cumulative:   2       7       9       10      ← what Prometheus exposes

 p50: rank = 0.5 × 10 = 5 → first cumulative ≥ 5 is the 0.5 bucket
      the bucket covers (0.1, 0.5] and holds ranks 3..7
      estimate = 0.1 + (0.5 − 0.1) × (5 − 2) / 5 = 0.34
```

The estimate assumes values are spread evenly inside a bucket. That's why bucket choice matters: put bounds near your SLO threshold so the estimate is accurate where you care.

**Sliding window:** keep `(timestamp, value)` pairs in arrival order, drop from the front when they get too old, and sort on demand for an exact answer.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Counter, gauge, labels, registry | `Map<labelKey, number>` per metric. Label key is sorted entries as JSON. Registry deduplicates by name and checks type. |
| L2 | Histogram, quantile | Store per-bucket counts, compute cumulative on read. Binary search to find a bucket. PromQL-compatible interpolation. |
| L3 | Sliding window summary, text format | Queue with a moving head index (no `shift()`). Text format exactly as Prometheus scrapes it. |

### Why counters can't go down

Prometheus computes rates (`rate(http_requests_total[5m])`) from counters. When it sees a counter drop, it assumes the process restarted and the counter reset to 0. A counter you decrement on purpose would produce nonsense rates. Use a gauge for anything that goes down.

### Why histograms instead of exact percentiles?

You can't average percentiles. If server A has p99 = 100 ms and server B has p99 = 900 ms, the fleet p99 isn't 500 ms. But histogram buckets are plain counters, so you can **add them across servers** and compute a fleet-wide quantile. That's the main reason Prometheus histograms exist. A summary (exact percentiles computed on each server) is more accurate per instance but can't be aggregated.

### Why a head index instead of `Array.shift()`?

`shift()` moves every remaining element, so dropping old samples one by one is O(n) each. Moving a `head` index is O(1). The array is compacted occasionally, when more than half of it is dead.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function labelKey(labels: Labels): string {
  return JSON.stringify(Object.entries(labels).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

observe(value: number, labels: Labels = {}): void {
  const s = this.seriesFor(labels, true)!;
  let lo = 0, hi = this.bounds.length;          // binary search: first bound >= value
  while (lo < hi) { const mid = (lo + hi) >> 1; if (this.bounds[mid]! >= value) hi = mid; else lo = mid + 1; }
  s.counts[lo]!++;                              // lo === bounds.length means +Inf
  s.sum += value; s.count++;
}

quantile(q: number, labels: Labels = {}): number {
  const { buckets, count } = this.get(labels);
  if (count === 0) return NaN;
  const rank = q * count;
  const i = buckets.findIndex((b) => b.count >= rank);
  if (i === buckets.length - 1) return this.bounds[this.bounds.length - 1]!;
  const upper = buckets[i]!.le;
  const lower = i === 0 ? Math.min(0, upper) : buckets[i - 1]!.le;
  const prev = i === 0 ? 0 : buckets[i - 1]!.count;
  return lower + ((upper - lower) * (rank - prev)) / (buckets[i]!.count - prev);
}

// SlidingWindowSummary
private prune(): void {
  const cutoff = this.now() - this.windowMs;
  while (this.head < this.samples.length && this.samples[this.head]!.t <= cutoff) this.head++;
  if (this.head > 1024 && this.head * 2 > this.samples.length) { this.samples = this.samples.slice(this.head); this.head = 0; }
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `Counter.inc`, `Gauge.set` | O(L log L) | L = number of labels, for sorting. Usually tiny. |
| `Histogram.observe` | O(log B + L log L) | B = number of buckets. |
| `Histogram.quantile` | O(B) | |
| `SlidingWindowSummary.observe` | O(1) amortised | Pruning moves the head forward. Each sample is dropped once. |
| `SlidingWindowSummary.quantile` | O(n log n) | n = samples in window. Sort on demand. |
| `expose` | O(total series × B) | |
| Space | O(series × B) for histograms, O(n) for the window | |

## Common mistakes

1. **Using an unsorted label object as the key.** `{method, code}` and `{code, method}` become two series and both are wrong.
2. **Storing cumulative counts and incrementing every bucket on observe.** It works, but it's O(B) per observation. Store per-bucket counts and accumulate on read.
3. **Exclusive bucket bounds.** Prometheus `le` means "less than or equal". A value of exactly 0.5 belongs in the `le="0.5"` bucket.
4. **Reporting averages instead of percentiles.** An average of 50 ms can hide 1% of requests taking 5 seconds. Those are often your biggest customers with the most data.
5. **Unbounded label values.** Putting a user id, order id or full URL in a label explodes the number of series. Use labels for small, fixed sets (method, status code, route template).
6. **Interpolating into the `+Inf` bucket.** There's no upper bound to interpolate to. Return the highest finite bound, as Prometheus does.
7. **Forgetting to drop old samples from the window.** The tracker then leaks memory for the life of the process.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| labels create separate series | Label normalisation (mistake 1). |
| counters reject negative increments | Counters only go up. |
| validates names, same metric on re-register | Registry semantics and the type conflict error. |
| cumulative buckets with inclusive bounds | Mistake 3: 0.1 and 0.5 land in their own buckets. |
| unobserved label set reports zeros | `get` doesn't crash or create series on read. |
| linear interpolation | Exact values for four quantiles, including the `+Inf` case (mistake 6). |
| bad bucket definitions | Empty, duplicate, decreasing and infinite bounds. |
| nearest-rank p50/p95/p99 | Exact window percentiles, independent of insertion order. |
| old samples fall out of the window | The `>` boundary, and that the window really shrinks (mistake 7). |
| 100k observations | Catches `shift()` or re-sorting on every observe. |
| Prometheus text format | Exact output a real scraper would parse, including histogram suffixes. |
| escapes label values, `le` last | Escaping rules and label ordering for histograms. |

## How to test

```bash
cd practice/sde
npm test -- 055
npx vitest 055                  # watch mode
npx vitest run 055 -t "L2"      # one level
npm run test:solution -- 055
```

## Follow-up questions to expect

- **"Exact p99 over a window uses too much memory at 50k requests per second."** Use a sketch: t-digest, HDR Histogram or DDSketch. They give a small, bounded error with fixed memory, and some (DDSketch, HDR) can be merged across servers. Prometheus native histograms use exponential buckets for a similar reason.
- **"How does Prometheus get these numbers?"** It scrapes `GET /metrics` every 15 to 60 seconds and stores the samples. The app only keeps current values. Short-lived jobs that end before a scrape push to a Pushgateway instead.
- **"How do you choose buckets?"** Around your SLO. If the target is 300 ms, have bounds at 250, 300 and 350 ms so the alert is precise. Exponential buckets (`0.005, 0.01, 0.025, 0.05, ...`) cover a wide range cheaply.
- **"What's the cost of a new label?"** Number of series = product of distinct values of each label. Adding a `region` label with 5 values to a metric with 1,000 series makes 5,000. Each series costs memory in Prometheus and money in hosted systems.
- **"How do you compute a rolling p99 across 100 pods?"** Sum the bucket counters across pods first, then compute the quantile: `histogram_quantile(0.99, sum by (le) (rate(latency_seconds_bucket[5m])))`. Never average per-pod p99 values.
