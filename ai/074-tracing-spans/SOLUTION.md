# 074 · LLM Tracing Spans: Solution and analysis

## Why interviewers ask this

- **You can't improve an LLM app you can't see.** Agent runs call models, tools and retrievers many times. When a user says "it was slow" or finance says "the bill doubled", traces are how you find out why. LangSmith, Langfuse, Arize Phoenix, Datadog LLM Observability and Honeycomb are all built on spans. OpenTelemetry now has semantic conventions for generative AI attributes (model, token usage and so on).
- **It's a clean LLD problem:** a tree built incrementally, timing through an injected clock, an API that is hard to misuse, and analysis on top (critical path, self time, cost roll-up).
- **It shows production habits:** recording errors on spans, never silently pricing an unknown model at $0, and attributing cost to the step that caused it.

**What they expect from a 2-year AI engineer:** a correct span tree with an injectable clock (L1), useful LLM attributes and error handling (L2), and the ability to answer "where did the time and money go?" from the tree (L3). You should also know that in production you'd use the OpenTelemetry SDK and export to a backend, and that context propagation (L1's explicit `parent`) is usually done with `AsyncLocalStorage`.

## The key idea

A trace is a tree of time intervals. Each span knows its parent. Everything else is analysis over that tree.

```
agent        |==================================================| 1000
  plan       |====|                                               100
  retrieve        |===============|                               300
    embed         |==|                                             50
    search           |============|                               250
  generate                        |==============================| 600  $0.015
    judge                                              |=====|    100  $0.000156
```

- **Slowest path:** at each level, follow the longest child: `agent → generate → judge`. That's where to optimise first.
- **Self time:** time in a span that isn't covered by any child. Here `generate` has 500 ms of self time, which is the model call itself.
- **Cost roll-up:** sum cost attributes over the subtree to get the cost of a request, a tool, or an agent step.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Spans, nesting, timing, `run` | Injected `now()`. Explicit parent. `run` ends the span in `finally`. |
| L2 | Attributes, LLM usage, cost, errors | Flat key/value attributes with namespaced keys (`llm.*`, `error.*`). Unknown pricing throws. Error status is sticky. |
| L3 | Tree export, slowest path, self time, totals | Keep a `childrenOf` index so tree walks are O(subtree). Merge overlapping child intervals for self time. |

### Why an injected clock
`Date.now()` in tests means flaky assertions like "duration is about 400". With `now: () => clock` every number is exact. In production you'd pass `performance.now()` for durations, plus a wall-clock start time for display.

### Why flat attribute keys
Tracing backends index flat key/value pairs. Names like `llm.input_tokens` follow the same style as OpenTelemetry's conventions, so the data stays queryable: "sum `llm.cost_usd` grouped by `llm.model`".

### Why unknown pricing throws
If a new model is added and the price table isn't updated, a silent `$0` makes the cost dashboard look great while the bill grows. Failing loudly (or at least emitting a separate "unpriced" metric) catches it on the first call.

### Slowest path is greedy, and that's a choice
Following the longest child is simple and matches how people read flame graphs. For parallel children it's still meaningful: the longest parallel branch is what the parent waited for. A full critical-path analysis would also consider gaps and dependencies, which is more than most debugging needs.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The key parts:

```ts
async run<T>(name: string, fn: (span: Span) => T | Promise<T>, parent?: Span): Promise<T> {
  const span = this.startSpan(name, parent);
  try {
    return await fn(span);
  } catch (e) {
    span.recordError(e);
    throw e;
  } finally {
    if (span.endTime === undefined) span.end();
  }
}

slowestPath(rootId: string): string[] {
  let cur = this.mustGet(rootId);
  if (cur.duration === undefined) throw new Error(`span ${rootId} is still open`);
  const path = [cur.name];
  while (true) {
    let best: SpanImpl | undefined;
    for (const c of this.childrenOf.get(cur.id) ?? []) {
      if (c.duration !== undefined && (!best || c.duration > best.duration!)) best = c;
    }
    if (!best) return path;
    path.push(best.name);
    cur = best;
  }
}
```

Self time merges intervals, like the classic "merge overlapping intervals" problem:

```ts
// children clipped to [s.start, s.end], sorted by start
for (const [a, b] of intervals) {
  if (a > curEnd) { covered += curEnd - curStart (if positive); curStart = a; curEnd = b; }
  else curEnd = Math.max(curEnd, b);
}
return s.duration - covered;
```

Note `return await fn(span)` inside `try`. Without `await`, a rejected promise would skip the `catch` and the span would never be marked as an error.

## Complexity

- `startSpan`, `end`, `setAttribute`, `recordLLM`: O(1).
- `exportTree`: O(total spans).
- `slowestPath`: O(spans on the path plus their siblings).
- `selfTime`: O(c log c) for c children (sorting).
- `totals`: O(subtree size).
- Memory: O(spans × attributes). Real tracers batch and export spans, then drop them from memory.

## Common mistakes

1. **`return fn(span)` without `await` in `try`.** Async errors skip the `catch`, so the span shows `ok`.
2. **Forgetting to end spans on error paths.** The trace shows a span that never finished, and duration-based alerts break.
3. **Using `Date.now()` directly.** Tests become flaky and you can't simulate slow steps.
4. **Subtracting the sum of child durations for self time.** Parallel children make that negative. Merge intervals instead.
5. **Pricing unknown models at $0** instead of failing or flagging.
6. **Letting `end()` overwrite an `error` status with `ok`.**
7. **Putting raw prompts and outputs on every span without thinking.** It's useful for debugging but can store personal data and blow up storage. Sample it, redact it, or store it behind access control.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| start, end, duration from the clock | Timing is exact and injectable. |
| parent links and sequential ids | Tree structure. |
| end twice throws | Misuse is loud. |
| run returns the value and ends the span | Happy path of the helper. |
| attributes, frozen after end | Attribute API and immutability after export. |
| recordLLM cost | The price formula per million tokens. |
| unknown model, bad tokens | Loud failures. |
| run records an error and rethrows | Error path, including `error.type`. |
| error status is sticky | `end()` doesn't hide failures. |
| exportTree | Nested structure in creation order. |
| slowestPath | Greedy longest-child walk, from the root and from a subtree. |
| selfTime with parallel children | Interval union, not sum. |
| totals | Cost roll-up over a subtree. |
| open spans | `null` duration in export and a clear error in analysis. |

## How to test

```bash
cd practice/ai
npm test -- 074
npx vitest 074                  # watch mode
npx vitest run 074 -t "L2"      # one level
npm run test:solution -- 074
```

## Follow-up questions to expect

- **"How do you avoid passing `parent` everywhere?"** Use `AsyncLocalStorage` in Node. It keeps a "current span" that follows async calls, which is how OpenTelemetry's context API works. `run()` would set the current span for the duration of `fn`.
- **"How do traces cross services?"** Propagate a trace id and parent span id in HTTP headers (the W3C `traceparent` header). The next service creates its spans under that parent.
- **"Traces are expensive to store. What do you keep?"** Sample: keep all error traces and slow traces (tail-based sampling), and a small percentage of the rest. Store prompts and completions separately with a retention policy.
- **"How would you find which prompt version is slowest?"** Put `prompt.version` on the span as an attribute, then group latency and cost by it in the backend. This connects to A/B experiments (question 076).
- **"What's the difference between a trace and a metric?"** A trace explains one request in detail. A metric (question 075) aggregates many requests cheaply, for dashboards and alerts. You alert on metrics and debug with traces.
