# 054 · Structured logger

**Topic:** observability, async context, batching I/O · **Asked at:** Swiggy, Razorpay, Datadog, Uber, any team that runs services in production

Build a small version of pino or winston: JSON log lines with levels, child loggers with bound context, redaction of sensitive keys, sampling, a batching transport, and correlation ids that follow a request through async code. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 054                # your code
npm run test:solution -- 054   # the reference solution
```

---

## L1 · Levels and JSON output

```ts
const log = createLogger({ sink: (line) => process.stdout.write(line + '\n'), level: 'info' });
log.info('order placed', { orderId: 'o-1', amount: 499 });
// {"level":"info","time":1700000000000,"msg":"order placed","orderId":"o-1","amount":499}
log.debug('cache miss'); // dropped: below 'info'
```

- `createLogger({ sink, level = 'info', now = Date.now })` returns a `Logger` with `debug`, `info`, `warn`, `error`, each taking `(msg: string, fields?: Fields)`.
- Level order is `debug (10) < info (20) < warn (30) < error (40)` (exported as `LEVELS`). A record is written only if its level is at or above the logger's level.
- Each record is passed to `sink` as **one** string: `JSON.stringify` of `{ level, time: now(), msg, ...fields }`.
- `level`, `time` and `msg` can't be overwritten by fields. Fields with those names are ignored.
- A field whose value is an `Error` is written as `{ name, message, stack }`. (`JSON.stringify(new Error())` gives `{}`.)
- `setLevel(level)` and `isLevelEnabled(level)`. An unknown level, in `setLevel` or `createLogger`, throws a `RangeError`.

## L2 · Child loggers and redaction

- `child(bindings)` returns a logger that adds `bindings` to every record. Children of children merge all bindings. Fields passed to the call win over bindings.
- Children share the level with the logger they came from: `setLevel` on any logger in the tree changes it for all of them.
- `redact: string[]` option: any key with one of these names (case-insensitive), **at any depth** in fields or bindings, including inside arrays, has its value replaced with `REDACTED` (`'[REDACTED]'`). Don't mutate the caller's objects.
- Logging must never crash on a circular reference. A value that refers back to one of its own ancestors is written as `'[Circular]'`. The same object appearing twice in different places is **not** circular and is written normally.

## L3 · Sampling, async batching, correlation ids

**Sampling.** Option `sampleRate` (0 to 1, default 1) and `random` (default `Math.random`). For `debug` and `info` records, call `random()` once; drop the record if the result is `>= sampleRate`. `warn` and `error` are never sampled (don't call `random` for them). A `sampleRate` outside `[0, 1]` throws a `RangeError`.

**Batching transport.** `new BatchTransport({ write, maxBatch = 100, flushIntervalMs = 1000, onError? })`, where `write(lines: string[]): Promise<void>` does the real I/O.

- `sink` is a property (an arrow function) you can pass straight to `createLogger({ sink: transport.sink })`.
- Lines are buffered. When the buffer reaches `maxBatch`, call `write` with the batch immediately. Otherwise the first buffered line starts a timer, and when it fires after `flushIntervalMs`, everything buffered is written.
- `flush()` writes whatever is buffered and resolves only when **all** writes in progress (including earlier ones) have finished.
- If `write` rejects, call `onError(err, lines)` and count those lines as failed. Never throw from `sink`.
- `close()` flushes and then stops accepting lines. Lines sent to `sink` after `close` are dropped and counted.
- `stats()` returns `{ written, failed, dropped }` as line counts.

**Correlation ids.** Use `AsyncLocalStorage` from `node:async_hooks`.

- `runWithContext(ctx, fn)` runs `fn` with `ctx` as the current context and returns its result. A nested call sees the outer context merged with its own.
- `getContext()` returns a copy of the current context (`{}` outside any).
- Every record includes the current context. Precedence: `bindings < context < call fields` (core keys still win over all three).

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
