# 109 · Request Context Across Async Boundaries

**Topic:** async context propagation, observability, cancellation · **Asked at:** Node.js backend loops (Razorpay, CRED, Zerodha, Atlassian, Netflix), and any team that runs OpenTelemetry tracing or structured logging

Every log line in a request should carry that request's id, without passing a `ctx` argument through every function. Build this on Node's `AsyncLocalStorage`, then use it for correlation-id logging and per-request cancellation. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 109                  # your code
npm run test:solution -- 109     # the reference solution
```

---

## L1 · `run` and `get` across awaits

```ts
import { AsyncLocalStorage } from 'node:async_hooks';

const ctx = new RequestContext<{ requestId: string }>();

app.use((req, res, next) => ctx.run({ requestId: req.headers['x-request-id'] }, next));

async function loadOrders() {
  await db.query('...');
  logger.info('loaded', { requestId: ctx.get()?.requestId });   // no ctx parameter needed
}
```

- `run(ctx, fn)` calls `fn` with `ctx` as the current context and returns whatever `fn` returns (a value or a promise).
- `get()` returns the current context, or `undefined` outside any `run`. Inside `fn`, the context must survive every `await`.
- Concurrent `run` calls must never see each other's context, whatever order they resume in.
- `require()` is `get()` that throws `NoContextError` when there's no context.
- Each `RequestContext` instance is independent of the others.

## L2 · Timers, emitters, nesting

- The context must also be visible inside `setTimeout`, `setImmediate`, `queueMicrotask` and `.then` callbacks created inside `run`. (`AsyncLocalStorage` handles these for you. The point is to know which cases it covers.)
- **Nested runs:** an inner `run` replaces the context for its own callback only. After it returns, or after its promise settles, the outer context is current again.
- `fork(patch, fn)` runs `fn` with a **new object** `{ ...current, ...patch }`. The parent context object is never mutated. Outside any context, `fork` throws `NoContextError`.
- **EventEmitter listeners do not keep their context.** A listener runs in the context of whoever calls `emit`, not whoever called `on`. Add `bind(fn)`, which returns a function that always runs in the context that was current when `bind` was called (and in "no context" if `bind` was called outside any run).

## L3 · Correlation-id logging and per-request cancellation

`new RequestRuntime({ sink, newId? })`, where `sink(entry)` receives log entries and `newId` (default `crypto.randomUUID`) creates request ids.

- `handle(fn, { requestId? })` runs `fn` as a request: it uses the given id or `newId()`, creates an `AbortController` for it, and makes `{ requestId, signal }` the current context. It returns a promise of `fn`'s result. Starting a request whose id is already active rejects with an `Error` containing `already active`.
- `current()` returns the current `{ requestId, signal }` or `undefined`.
- `activeRequests` is the number of requests that have started and not yet finished.
- `log(level, msg, fields?)` calls `sink({ ...fields, level, msg, requestId })`. Outside a request, the entry has **no** `requestId` property at all.
- `cancel(requestId, reason?)` aborts that request's signal with `reason` and returns `true`. It returns `false` for an unknown or finished request. Other requests are not affected.
- `child(fn)` starts a child task inside the current request. It creates a new `AbortController` for the child:
  - when the request's signal aborts, the child's signal aborts with **the same reason**; if it's already aborted, the child starts aborted,
  - `fn(childSignal)` runs in a context with the same `requestId` and `signal: childSignal`, so `current()` inside the child returns the child's signal and children can have children,
  - when the child finishes, remove its listener from the parent signal,
  - outside a request, `child` rejects with `NoContextError`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
