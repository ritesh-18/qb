# 074 · LLM Tracing Spans

**Topic:** observability, tracing · **Why it matters:** when an agent run takes 9 seconds and costs $0.40, you need to see which step was slow and which model call was expensive. Tools like LangSmith, Langfuse and OpenTelemetry do this with **spans**.

Build a tiny tracer. Time comes from an injected clock, so tests are exact. Write your code in `src/index.ts`.

```bash
npm test -- 074
npm run test:solution -- 074
```

A **span** is one timed unit of work (an LLM call, a retrieval, a tool call). Spans nest: a parent span contains child spans. All spans from one request form a **trace**, which is a tree.

---

## L1 · Nested spans with timing

```ts
let t = 0;
const tracer = new Tracer({ now: () => t });
const root = tracer.startSpan('rag');
const r = root.child('retrieve');
t = 120; r.end();
t = 900; root.end();
root.duration; // 900
```

- `new Tracer({ now })`. All times come from `now()`.
- `tracer.startSpan(name, parent?)` returns a `Span`. Ids are `'span-1'`, `'span-2'`, … in creation order. `parentId` is the parent's id, or `null`.
- `span.child(name)` is the same as `tracer.startSpan(name, span)`.
- `span.startTime`, `span.endTime` (`undefined` while open), `span.duration` (`endTime - startTime`, or `undefined` while open).
- `span.end()` sets `endTime = now()`. Ending twice throws an `Error` whose message contains `"already ended"`.
- `tracer.run(name, fn, parent?)` starts a span, awaits `fn(span)`, ends the span, and returns `fn`'s result. If `fn` ended the span itself, don't end it again.
- `tracer.spans()` returns every span in creation order. `tracer.getSpan(id)` finds one.

## L2 · Attributes: tokens, model, cost, errors

- `new Tracer({ now, pricing })`, where `pricing` maps a model name to `{ inputPer1M, outputPer1M }` in USD per million tokens.
- `span.setAttribute(key, value)` and `span.setAttributes(obj)` (values are string, number or boolean). Both return the span so calls can be chained. Changing a span after it ended throws an `Error` whose message contains `"ended"`. `span.attributes` returns a copy.
- `span.recordLLM({ model, inputTokens, outputTokens })` sets `llm.model`, `llm.input_tokens`, `llm.output_tokens` and `llm.cost_usd` = `(input × inputPer1M + output × outputPer1M) / 1,000,000`.
  - A model with no price throws an `Error` whose message contains `"pricing"`.
  - Token counts must be non-negative integers, otherwise `RangeError`.
- `span.status` is `'unset'` while open, becomes `'ok'` on `end()`, and is `'error'` after `span.recordError(err)`. `end()` never changes `'error'` back to `'ok'`.
- `recordError(err)` sets `error.type` (the error's `name`) and `error.message`. A non-Error value like `'timeout'` becomes `Error('timeout')`.
- `tracer.run` records the error, ends the span, and rethrows when `fn` throws.

## L3 · Export the tree, find the slowest path

- `tracer.exportTree()` returns the root spans as `SpanNode`s: `{ id, name, duration, status, attributes, children }`. Children are in creation order. Open spans have `duration: null`.
- `tracer.slowestPath(rootId)` returns span **names** from the root down to a leaf, choosing at each level the child with the **largest duration** (ties: the earlier child). Open children are ignored. An unknown id throws `"unknown span"`. An open root throws an error containing `"open"`.
- `tracer.selfTime(id)`: the span's duration minus the time covered by its children. Children can run **in parallel**, so use the union of their time ranges, clipped to the parent's range.
- `tracer.totals(rootId)` returns `{ inputTokens, outputTokens, costUsd }` summed over the span and all its descendants.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
