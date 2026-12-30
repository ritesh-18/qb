# 075 · LLM Metrics Aggregator: Solution and analysis

## Why interviewers ask this

- **LLM latency is unusual.** It depends on the model, the prompt length and the answer length, and the slow tail is long. An average of 2 seconds can hide 10% of users waiting 15 seconds. Percentiles (p50, p95, p99) are the standard way to talk about latency.
- **Streaming changes what "fast" means.** Users feel the time to first token (TTFT) much more than total time. Providers such as OpenAI and Anthropic, and serving stacks such as vLLM, report TTFT and output tokens per second separately for this reason.
- **Alerting is where engineers get burned.** Alert on every error and on-call gets paged all night. Alert on daily averages and you find out about outages from users. The multi-window burn-rate alert from Google's SRE Workbook is a well-known answer.

**What they expect from a 2-year AI engineer:** correct percentile maths (L1), the right streaming metrics and a correct way to aggregate rates (L2), and an SLO alert they can explain in plain words (L3). In production you'd emit these as histograms to Prometheus, Datadog or OpenTelemetry, not keep raw events in memory. Say so.

## The key idea

Three separate questions, three metrics:

```
start ──── TTFT ────▶ first token ──── decode time ────▶ end
           "how long until something shows?"   "how fast does it type?"
└──────────────────────── latency ─────────────────────┘
                     "how long until done?"
```

- **Percentiles** describe the distribution, not just the middle.
- **Rates are ratios of sums.** Tokens per second across calls is `Σ tokens / Σ seconds`. Averaging each call's rate lets one tiny call dominate.
- **Burn rate** turns "error rate" into "how fast are we spending our allowed failures". Requiring both a long and a short window to burn fast filters out short blips and stops the alert quickly after recovery.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Percentiles per model | Nearest-rank (always a real observed value). Exclude failed calls from latency. |
| L2 | TTFT and tokens/sec | TTFT only for streamed calls. Decode speed as a ratio of sums. Validate timestamps. |
| L3 | Error rate, burn rate, alert | Window on `endMs`. Burn = error rate / budget. Fire only if long and short windows both burn. |

### Nearest-rank versus interpolation
There are several percentile definitions. Nearest-rank always returns a value that really happened, which is easy to explain ("p99 = 990 ms means a real call took 990 ms"). Interpolation gives smoother numbers for small samples. Either is fine in an interview if you say which one you use and use it consistently. Prometheus estimates percentiles from histogram buckets, which is a third approach.

### Why exclude errors from latency
A provider timeout at 30 seconds isn't "a slow success". Mixing it in makes p99 jump during outages, and you double-count the same incident in two dashboards. Count errors separately, in the error rate.

### Why ratio of sums for tokens/sec
Consider three calls: 100 tokens in 1 s, 10 tokens in 1 s, and 1 token in 1 ms. The average of rates is (100 + 10 + 1000) / 3 = 370 t/s, which is nonsense. The ratio of sums is 111 / 2.001 ≈ 55 t/s, which is the real throughput.

### The multi-window alert
With a 99% SLO and burn threshold 14.4, the long window (1 hour) says "we've used a meaningful part of the monthly budget", and the short window (5 minutes) says "it's still happening". The test cases show the three situations:

| Situation | Long burn | Short burn | Fires? |
| --- | --- | --- | --- |
| 20% errors for an hour | 20 | 20 | yes |
| 3-minute spike after a healthy hour | ~5 | ~60 | no |
| Outage fixed 10 minutes ago | ~83 | 0 | no |

The numbers 1 hour, 5 minutes and 14.4 come from the Google SRE Workbook's example. Teams tune them.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The key parts:

```ts
export function percentile(values: number[], p: number): number {
  if (!(p >= 0 && p <= 100)) throw new RangeError('p must be between 0 and 100');
  if (values.length === 0) throw new RangeError('no values');
  const sorted = [...values].sort((a, b) => a - b); // copy, and numeric sort
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[rank - 1]!;
}

tokensPerSecond(model: string): number | undefined {
  let tokens = 0, ms = 0;
  for (const e of this.ok(model)) {
    if (e.firstTokenMs === undefined || e.outputTokens === undefined) continue;
    const decode = e.endMs - e.firstTokenMs;
    if (decode <= 0) continue;
    tokens += e.outputTokens;
    ms += decode;
  }
  return ms === 0 ? undefined : tokens / (ms / 1000);
}

checkAlert(model: string, nowMs: number, cfg: AlertConfig): AlertResult {
  const longBurn = this.burnRate(model, cfg.longWindowMs, nowMs, cfg.slo);
  const shortBurn = this.burnRate(model, cfg.shortWindowMs, nowMs, cfg.slo);
  return { firing: longBurn >= cfg.burnThreshold && shortBurn >= cfg.burnThreshold, longBurn, shortBurn };
}
```

## Complexity

With n events for a model:

- `record`: O(1).
- `percentile`, `summary`, `ttftPercentile`: O(n log n) for the sort. Fine for a practice problem. Production systems use histograms (fixed buckets, O(1) per record) or sketches such as t-digest or DDSketch, with bounded memory and mergeable results across servers.
- `tokensPerSecond`, `errorRate`, `checkAlert`: O(n). Production systems keep counters per time bucket, so a window query is O(buckets).
- Memory: O(n). Unbounded here on purpose. See the follow-ups.

## Common mistakes

1. **`values.sort()` with no comparator.** JavaScript sorts numbers as strings, so `[100, 20, 3]` stays `[100, 20, 3]`.
2. **Sorting the caller's array in place.** The caller's data changes under them.
3. **Averaging percentiles across servers or models.** The average of two p99s isn't a p99. Merge the histograms instead.
4. **Averaging per-call rates** for tokens per second.
5. **Measuring TTFT for non-streamed calls**, where the "first token" is really the whole answer.
6. **Alerting on a single short window.** It pages on every blip and keeps paging after recovery if the window is long.
7. **Off-by-one window boundaries.** Decide whether the window is `(now - w, now]` or `[now - w, now)` and test it, or the same event is counted in two windows.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| nearest-rank on 1..100, input not mutated | Exact definition and numeric sorting. |
| bad p, empty array | Validation. |
| per-model summaries | Data is kept separate by model. |
| failed calls excluded from latency | A 30 s timeout doesn't distort p99. |
| TTFT | Only streamed calls count. |
| tokens/sec ratio of sums | The tiny 1-token call would break an average of rates. |
| inconsistent fields rejected | Bad instrumentation is caught at the source. |
| errorRate window boundaries | `(now - w, now]` exactly. |
| burnRate | Error rate divided by budget. |
| fires on a sustained burn | Both windows high. |
| short spike doesn't fire | The long window filters blips. |
| stops after recovery | The short window resets quickly. |

## How to test

```bash
cd practice/ai
npm test -- 075
npx vitest 075                  # watch mode
npx vitest run 075 -t "L2"      # one level
npm run test:solution -- 075
```

## Follow-up questions to expect

- **"Memory grows forever. How do you fix it?"** Don't keep raw events. Use a histogram per model per minute (or a t-digest), and drop buckets older than the longest window. Counters for errors and totals per minute are enough for burn rates.
- **"How do you aggregate across 20 servers?"** Each server exports histograms and counters. The metrics backend sums counters and merges histograms. You can't merge precomputed percentiles.
- **"Which latency should the SLO use for a chat product?"** Usually TTFT for interactive chat, because that's what users feel, plus a separate total-latency SLO for non-streaming APIs. Long answers make total latency depend on output length, so you might normalise by tokens.
- **"What counts as an error for an LLM?"** HTTP failures and timeouts for sure. Also consider rate-limit responses after retries, refusals when they shouldn't happen, and invalid structured output. Decide explicitly, since it changes the SLO.
- **"How do these metrics relate to traces?"** Metrics tell you something is wrong (alert). Traces (question 074) tell you why. Link them with exemplars: a metric data point that carries a trace id.
