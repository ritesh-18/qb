# 054 · Structured logger: Solution and analysis

## Why interviewers ask this

- **Logs are how you debug production.** When a payment fails at 2 a.m., what you can search for in Kibana, Loki or Datadog depends entirely on how the service logged. Structured (JSON) logs can be filtered by field (`orderId = "o-1"`), which plain text lines can't do reliably.
- **It packs several SDE-2 topics into one problem.** Clean API design (child loggers), recursion with cycle detection (redaction), async I/O with buffering and back-pressure (the transport), and request-scoped context in Node (`AsyncLocalStorage`).
- **It has security and cost angles.** Leaking an `Authorization` header into logs is a common incident. Logging every debug line at high traffic can cost more than the servers. Sampling and redaction address both.

**At SDE-2 level, they expect you to:** write the levelled JSON logger and child loggers quickly, handle redaction and cycles without bugs, and explain how a batching transport behaves on shutdown and on failure. Knowing `AsyncLocalStorage` (or the equivalent in your language, such as MDC in Java) is a strong signal.

## The key idea

A log call goes through a short pipeline:

```
 log.info(msg, fields)
   │ level enabled?         no → return (cheap)
   │ sampled out?           debug/info only
   │ merge: bindings < context (AsyncLocalStorage) < fields
   │ sanitize: Errors → objects, redact keys, cycles → "[Circular]"
   │ core keys: level, time, msg win
   ▼
 sink(JSON line) ──► BatchTransport buffer ──(size or timer)──► write(batch)
```

The level check comes first because most debug calls are disabled in production, and they should cost almost nothing.

Child loggers don't copy state. They share one `Shared` object (sink, level, clock, redaction set) and carry their own `bindings`. That's why `setLevel` on any logger changes the whole tree.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Levels, JSON lines, Errors | Numeric level comparison. Core keys written first and protected. Errors converted explicitly, because `JSON.stringify(new Error('x'))` is `{}`. |
| L2 | Child loggers, redaction, cycles | Shared state object plus per-child bindings. One recursive `sanitize` handles Errors, redaction and cycles together. |
| L3 | Sampling, batching, correlation | Sampling only for low severity. Transport flushes on size or timer and tracks in-flight writes. `AsyncLocalStorage` carries request context across `await`. |

### Cycle detection that doesn't flag shared references

The `seen` set holds the objects on the **current path** from the root. We add an object before visiting its children and remove it after. A real cycle (`a.self = a`) finds `a` still on the path. An object referenced from two sibling fields is visited twice, but each time it's no longer on the path, so it's written in full. Using a set that is never cleaned up would wrongly print `'[Circular]'` for the second sibling.

### Why sample only debug and info?

Errors are rare and each one matters. Debug and info lines are the bulk of the volume. Sampling them at 10% cuts cost while keeping every error. A refinement used in production is to sample **per request** (decide once at the start of a request, using a hash of the trace id) so that you get all logs for a sampled request rather than 10% of the lines of every request.

### Why batch?

Writing one line per syscall or per HTTP request to a log collector is slow. Batching groups lines into fewer, bigger writes. The cost is that a crash loses whatever is in the buffer, which is why `flush()` on shutdown (on `SIGTERM`) matters, and why the timer bounds how long a line can wait.

### How AsyncLocalStorage works, briefly

Node tracks which asynchronous operation created which. `storage.run(ctx, fn)` stores `ctx` for `fn` and everything it starts: promises, timers, callbacks. Later, inside any of those, `storage.getStore()` returns the same `ctx`. So two requests running at the same time each see their own correlation id, without passing a `requestId` parameter through every function. The test runs two handlers whose timers finish in the reverse order of starting, and each log line still has the right id.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
private write(level: Level, msg: string, fields?: Fields): void {
  if (!this.isLevelEnabled(level)) return;
  if (LEVELS[level] < LEVELS.warn && this.shared.sampleRate < 1 && this.shared.random() >= this.shared.sampleRate) return;

  const record: Fields = { level, time: this.shared.now(), msg };
  const merged = { ...this.bindings, ...(storage.getStore() ?? {}), ...(fields ?? {}) };
  const clean = sanitize(merged, this.shared.redact, new WeakSet()) as Fields;
  for (const [k, v] of Object.entries(clean)) if (!(k in record)) record[k] = v;
  this.shared.sink(JSON.stringify(record));
}

function sanitize(value, redact, seen) {
  if (value instanceof Error) return { name: value.name, message: value.message, stack: value.stack };
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return '[Circular]';
  seen.add(value);
  const out = Array.isArray(value)
    ? value.map((v) => sanitize(v, redact, seen))
    : Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redact.has(k.toLowerCase()) ? REDACTED : sanitize(v, redact, seen)]));
  seen.delete(value);              // only ancestors count as cycles
  return out;
}

// BatchTransport
readonly sink = (line: string): void => {
  if (this.closed) { this.dropped++; return; }
  this.buffer.push(line);
  if (this.buffer.length >= this.maxBatch) this.drain();
  else if (!this.timer) this.timer = setTimeout(() => { this.timer = null; this.drain(); }, this.flushIntervalMs);
};

async flush(): Promise<void> {
  this.drain();
  await Promise.all([...this.inFlight]);   // includes writes started earlier
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| Disabled log call | O(1) | One comparison. |
| Enabled log call | O(size of fields + bindings + context) | One sanitising pass and one `JSON.stringify`. |
| `child` | O(size of bindings) | Copies the merged bindings once. |
| `sink` | O(1) amortised | Each line is pushed once and written once. |
| `flush` | O(buffered lines + in-flight writes) | |
| Space | O(maxBatch × number of in-flight writes) | Unbounded if `write` is slower than logging. See the follow-ups. |

## Common mistakes

1. **`JSON.stringify(err)`.** It gives `{}` because `message` and `stack` aren't enumerable. Every log line about a failure then has an empty error.
2. **Building the record before checking the level.** Disabled debug calls then pay for merging and serialising objects.
3. **A cycle detector that never removes objects from `seen`.** Shared references then print as `'[Circular]'`, hiding real data.
4. **Mutating the caller's object to redact it.** The caller's `password` field disappears from their own data after logging.
5. **Letting fields overwrite `level` or `msg`.** A field called `level: 'debug'` then hides an error from alerts that filter on `level = error`.
6. **`flush()` that only writes the buffer and doesn't await earlier in-flight writes.** On shutdown the process exits while a write is still pending, and lines are lost.
7. **Passing a request id through every function by hand,** or storing it in a module-level variable, which gets overwritten by concurrent requests.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| writes one JSON line | Record shape and field merging. |
| drops records below the level | Default level `info` and ordering. |
| fields cannot overwrite core keys | Catches mistake 5. |
| serialises Error fields | Catches mistake 1. |
| child loggers add bound context | Bindings merge across two levels, call fields win, root is unaffected. |
| children share the level | Shared state design. |
| redacts keys at any depth | Nested objects, arrays, case-insensitivity, and no mutation (mistake 4). |
| circular references | Real cycles become `'[Circular]'`, shared references don't (mistake 3). |
| samples debug/info | Exact sampling with an injected `random`, and warn/error untouched. |
| batches on size / on timer | Both flush triggers, with fake timers for the interval. |
| flush waits for in-flight writes | Catches mistake 6, plus failure reporting and `close` dropping late lines. |
| correlation ids through async code | Two concurrent requests finish in reverse order and keep their own ids. |
| nested contexts and precedence | `bindings < context < fields`, and the context ends when `runWithContext` returns. |

## How to test

```bash
cd practice/sde
npm test -- 054
npx vitest 054                  # watch mode
npx vitest run 054 -t "L2"      # one level
npm run test:solution -- 054
```

## Follow-up questions to expect

- **"The log collector is down. What happens to memory?"** With this design the buffer and in-flight writes grow without limit. Add a maximum buffer size and a policy: drop the oldest lines, drop new debug lines first, or block (rarely acceptable for logging). Count what you drop and expose it as a metric so the loss is visible.
- **"Should the app ship logs itself, or write to stdout?"** In containers the usual answer is stdout, with an agent (Fluent Bit, Vector, the Datadog agent) collecting and shipping. The app stays simple and a slow collector can't block it. Shipping from the app makes sense for serverless functions without an agent.
- **"How does the correlation id get from service A to service B?"** Put it in an HTTP header (the W3C `traceparent` header if you use tracing, or `X-Request-Id`). Middleware in service B reads it and calls `runWithContext`. OpenTelemetry does this for you and links logs to traces.
- **"Is AsyncLocalStorage slow?"** It has a small cost per async operation, and it has improved a lot in recent Node versions. Most large Node services accept it because the alternative, threading context through every call, is worse.
- **"How do you stop developers logging secrets?"** Redaction lists in the logger, lint rules for logging whole request objects, typed log helpers that only accept known fields, and scanning stored logs for patterns like API keys.
