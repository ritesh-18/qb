# 109 · Request Context Across Async Boundaries: Solution and analysis

## Why interviewers ask this

- **It's how every production Node service does logging and tracing.** When 500 requests are in flight in one process, a log line that says "payment failed" is useless without a request id. OpenTelemetry's Node SDK keeps the current trace and span in `AsyncLocalStorage`. Logging libraries such as Pino and Winston are commonly paired with it, and frameworks like NestJS (`nestjs-cls`) and Fastify plugins build on it.
- **It checks whether you understand the event loop.** Why does the context survive `await` but not an `EventEmitter` listener? Because `AsyncLocalStorage` follows *async resources* (promises, timers, I/O callbacks) from where they were created. An emitter calls listeners synchronously inside `emit`, so they run in the caller's context. Candidates who know the difference have debugged this in production.
- **It connects to cancellation.** If a client disconnects, the request's database calls and downstream HTTP calls should stop too. Carrying an `AbortSignal` in the request context is the clean way to make that happen without threading a parameter through 20 functions.

**At SDE-2 level, they expect you to:** use `AsyncLocalStorage` correctly, explain what it propagates and what it doesn't, avoid mutating shared context, and wire up request-scoped logging and cancellation that doesn't leak listeners.

## The key idea

`AsyncLocalStorage` gives every async operation a hidden pointer to the "store" that was active when the operation was **created**:

```
 als.run({ id: 'A' }, handler)
   handler()                         store = A
     await db.query()   ── creates a promise while store = A
                        ... other requests run, store = B, C ...
     (resumes)                       store = A   ← restored from the promise
     setTimeout(cb)     ── timer created while store = A
       cb()                          store = A

 emitter.on('x', listener)   (registered in A, but no async resource is created)
 emitter.emit('x')           (called in B)
   listener()                        store = B   ← runs synchronously inside emit
```

Rule of thumb: **context follows the async resource that schedules the callback, not where the callback was defined.** For emitters, connection pools and hand-rolled callback queues, the callback is scheduled from someone else's context, so you need `bind` (or `AsyncResource`) to capture the right one.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `run`, `get`, `require` | A thin typed wrapper around one `AsyncLocalStorage` per `RequestContext`. Never use a module-level "current request" variable. |
| L2 | `bind`, `fork`, nesting | `AsyncLocalStorage.bind` snapshots the current context for emitter-style callbacks. `fork` creates a new object, never mutates, so concurrent children can't affect each other or the parent. |
| L3 | `RequestRuntime`: ids, logging, cancel, child tasks | The context holds `{ requestId, signal }`. The logger reads it. Each child gets its own `AbortController`, linked to the parent's signal, and the link is removed when the child ends. |

### Why not a global variable?

```ts
let currentRequestId: string;           // ✘
app.use((req, _res, next) => { currentRequestId = req.id; next(); });
```

The first `await` in request A lets request B run and overwrite the global. When A resumes, it logs with B's id. This bug often survives testing because tests send one request at a time. The L1 test "keeps concurrent requests apart" resolves the requests in reverse order to catch it.

### Why `fork` instead of mutating?

If a child does `ctx.get().user = 'ravi'`, every other piece of code sharing that object (the parent and its other children) sees the change. Treat the context as immutable, and create a new object for each change. Go's `context.WithValue` works the same way: it returns a new child context and never mutates the parent.

### Why a child `AbortController` instead of passing the request's signal?

Two reasons. First, a child sometimes needs to be cancelled on its own (a per-call timeout) without cancelling the whole request. Second, the link is explicit, so it can be removed. If 10,000 child calls each add an `abort` listener to a long-lived request signal and never remove it, you get a memory leak and Node's `MaxListenersExceededWarning`. The test "removes its abort listener" checks this with `getEventListeners`.

`AbortSignal.any([parent, own])` (Node 20+) is the built-in way to combine signals. The hand-written version here shows what it does.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export class RequestContext<T extends object> {
  private readonly als = new AsyncLocalStorage<T>();
  run<R>(ctx: T, fn: () => R): R { return this.als.run(ctx, fn); }
  get(): T | undefined { return this.als.getStore(); }
  bind<F extends (...args: any[]) => any>(fn: F): F { return AsyncLocalStorage.bind(fn); }
  fork<R>(patch: Partial<T>, fn: () => R): R { return this.run({ ...this.require(), ...patch }, fn); }
}
```

```ts
async handle<R>(fn: () => Promise<R> | R, options: { requestId?: string } = {}): Promise<R> {
  const requestId = options.requestId ?? this.newId();
  if (this.active.has(requestId)) throw new Error(`request ${requestId} is already active`);
  const controller = new AbortController();
  this.active.set(requestId, controller);
  try {
    return await this.ctx.run({ requestId, signal: controller.signal }, fn);
  } finally {
    this.active.delete(requestId);
  }
}

async child<R>(fn: (signal: AbortSignal) => Promise<R> | R): Promise<R> {
  const parent = this.ctx.get();
  if (!parent) throw new NoContextError();
  const controller = new AbortController();
  const onAbort = () => controller.abort(parent.signal.reason);
  if (parent.signal.aborted) onAbort();
  else parent.signal.addEventListener('abort', onAbort, { once: true });
  try {
    return await this.ctx.run({ ...parent, signal: controller.signal }, () => fn(controller.signal));
  } finally {
    parent.signal.removeEventListener('abort', onAbort);
  }
}
```

## JavaScript vs real threads (Java and Go)

Request context is one place where the three platforms differ a lot, and interviewers like to ask about it.

| | Node (`AsyncLocalStorage`) | Java | Go |
| --- | --- | --- | --- |
| Mechanism | Context attached to async resources, restored when their callbacks run | `ThreadLocal`: one value per thread. Logging frameworks use it as the MDC (Mapped Diagnostic Context) | No implicit storage at all. `context.Context` is passed explicitly as the first argument |
| Survives an async hop? | Yes for promises, timers, I/O. No for emitters and custom queues unless bound | **No.** Submitting work to an `ExecutorService` or a `CompletableFuture` runs it on another thread, which has a different `ThreadLocal`. You copy the MDC by hand or wrap the executor | Always, because you pass it |
| Pitfall | Lost context in emitters and connection pools | Context **leaks** into the next request when a pooled thread is reused and nobody clears the `ThreadLocal` | Forgetting to pass `ctx`, or using `context.Background()` deep in the code |
| Cancellation | `AbortSignal` stored in the context | Thread interruption, or a cancellable future; no standard request-scoped token | Built into `context.Context`: `ctx.Done()`, `context.WithCancel`, `WithTimeout` |
| Newer option | `AsyncContext` is a TC39 proposal to standardise this in JavaScript | `ScopedValue` (preview in Java 21) is an immutable, bounded alternative to `ThreadLocal` that works well with virtual threads and structured concurrency | n/a |

The Go version of L3 is close to what you built:

```go
func handle(w http.ResponseWriter, r *http.Request) {
    ctx := context.WithValue(r.Context(), requestIDKey, newID())   // r.Context() is cancelled when the client disconnects
    childCtx, cancel := context.WithTimeout(ctx, 2*time.Second)     // child: own deadline, still cancelled with the parent
    defer cancel()                                                 // releases resources, like removeEventListener here
    rows, err := db.QueryContext(childCtx, "...")
}
```

Points to make:

1. **Java's `ThreadLocal` works because one request runs on one thread.** As soon as you hand work to a thread pool, or use reactive code, the context is lost and must be copied. Node's design follows the *logical* flow of async work instead of the physical thread, which is why it survives `await`.
2. **Go chose explicit passing on purpose.** It's more typing, but you can always see where a context comes from, and cancellation is part of the same object. Our `RequestRuntime.child` is a JavaScript copy of `context.WithCancel`.
3. **Pooled threads in Java leak context; pooled connections in Node lose it.** In both cases the fix is to capture the context at the point the work is *submitted* and restore it when it *runs*. That's what `bind` does.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `run`, `get`, `bind` | O(1) | `AsyncLocalStorage` adds a small cost per async resource created. Modern Node versions have made it much cheaper. |
| `fork` | O(fields) | Copies the context object. |
| `handle`, `cancel`, `log` | O(1) | Plus the sink's cost. |
| `child` | O(1) | One controller and one listener, removed at the end. |
| Space | O(active requests + running children) | |

## Common mistakes

1. **A module-level "current request" variable.** It's overwritten by the next request at the first `await`.
2. **Expecting emitter listeners to keep context.** They run in the `emit` caller's context. Bind them, or use `EventEmitterAsyncResource`.
3. **Mutating the context object.** Changes leak to the parent and to sibling tasks running at the same time.
4. **Calling `enterWith` instead of `run`.** `als.enterWith(ctx)` sets the context for the rest of the current synchronous execution and everything it schedules, with no clear end. It easily leaks into code that runs later. Prefer `run`, which has a clear scope.
5. **Never removing abort listeners.** Long requests with many child calls leak memory and trigger `MaxListenersExceededWarning`.
6. **Forgetting to delete finished requests from the registry.** `cancel` then works on dead requests, and the map grows forever. Use `finally`.
7. **Putting large objects in the context.** Every async resource created during the request keeps a reference to it. Store ids and small values, not whole request bodies.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| `get` across awaits, `undefined` outside | The core promise of `AsyncLocalStorage`. |
| `run` returns the result | Sync and async functions both work. |
| concurrent requests, reverse resume order | Catches mistake 1. |
| `require` | Fails loudly when code runs outside a request. |
| two instances | Each context is its own storage. |
| timers, immediates, microtasks, `.then` | Shows which async hops propagate context. One real 1 ms timer is used; it is deterministic because only the context is checked, not timing. |
| nested runs | The outer context comes back after the inner run. |
| `fork` | New object, parent unchanged (mistake 3). |
| emitter with and without `bind` | Shows mistake 2 and its fix in one test. |
| `bind` outside a context | Binding captures "no context" too. |
| logging with and without a request | Correlation id is added only inside a request, and fields are kept. |
| ids, active count, duplicates | `newId` is used, the registry is cleaned up (mistake 6), and duplicate ids are refused. |
| `cancel` | Only the target request is aborted, with the given reason. |
| children and grandchildren | Same `requestId`, and cancellation flows down with the same reason. |
| child after cancellation | Starts already aborted. |
| listener removal | 50 children leave zero listeners behind (mistake 5). |
| `child` outside a request | Rejects with `NoContextError`. |

## How to test

```bash
cd practice/sde
npm test -- 109
npx vitest 109                  # watch mode
npx vitest run 109 -t "L2"      # one level
npm run test:solution -- 109
```

## Follow-up questions to expect

- **"How does the request id get to the next service?"** Put it in an outgoing header (`x-request-id`, or the W3C `traceparent` header for tracing), and have the next service read it in its own `handle`. A small wrapper around `fetch` that reads the current context does it for every call.
- **"Context is lost when I use my database library. Why?"** Many pools and older callback libraries queue your callback and call it later from a different context. Wrap the callback with `AsyncLocalStorage.bind` (or `AsyncResource.bind`) at the point you hand it over. Most maintained drivers already do this.
- **"What does `AsyncLocalStorage` cost?"** Some overhead per async operation. It used to be significant, and recent Node versions reimplemented it to be much cheaper. Measure in your own service before worrying; observability is almost always worth it.
- **"How do you cancel the database query when the client disconnects?"** Listen for the request's `close` event, call `cancel(requestId)`, and pass `current().signal` to every call that accepts one (`fetch`, many database drivers). Calls that don't accept a signal keep running, so also set server-side timeouts.
- **"How is this done with worker threads?"** Context doesn't cross a `postMessage`. Send the request id with the message and call `run` again on the worker side.
- **"Can you use this for authorisation (current user)?"** You can, but be careful: a missing context must fail closed (`require()` throws) and never fall back to some default user. Some teams prefer passing the user explicitly for security-sensitive code so it's visible in every signature.
