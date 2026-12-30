# 017 · Typed event emitter: Solution and analysis

## Why interviewers ask this

- **It's the observer pattern, which sits under most of Node.js.** Streams, HTTP servers, sockets and `process` are all event emitters. Knowing how one works inside helps you debug memory leaks and "why did my listener run twice?" bugs.
- **It tests TypeScript generics at a practical level.** Mapping event names to payload types with `K extends keyof E` and `E[K]` is the kind of typing SDE-2 engineers write in shared libraries.
- **The edge cases are real.** Adding or removing listeners during an `emit`, `once` listeners that re-emit, and one bad listener breaking all the others are bugs teams actually hit.

**At SDE-2 level, they expect you to:** write L1 with correct types in about 15 minutes, handle `once` without double calls, explain the snapshot rule, and discuss error isolation and memory leaks.

## The key idea

Store a `Map<eventName, Entry[]>`, where each entry is `{ fn, once }`. Keeping `once` as a flag (instead of wrapping the function) makes `off(event, originalFn)` work for `once` listeners with no extra bookkeeping.

```
listeners: Map
  'login' → [ {fn: audit, once: false}, {fn: welcome, once: true} ]
  'tick'  → [ {fn: render, once: false} ]
anyListeners → [ {fn: logger} ]

emit('login', p):
  1. snapshot = copy of the list         (listeners added now won't run this time)
  2. drop once-entries from the real list (so a re-entrant emit can't call them again)
  3. call snapshot entries, then wildcard listeners, catching errors
  4. report errors: onError(err, event) each, or throw AggregateError
```

The types:

```ts
class TypedEmitter<E extends Record<keyof E, unknown>> {
  on<K extends keyof E>(event: K, listener: (payload: E[K]) => unknown): () => void;
  emit<K extends keyof E>(event: K, payload: E[K]): boolean;
}
```

`Record<keyof E, unknown>` (instead of `Record<string, unknown>`) lets callers use a plain `interface` for their events. Interfaces don't have an index signature, so they wouldn't satisfy `Record<string, unknown>`.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `on`, `off`, `emit`, `listenerCount` | `Map` of arrays. `on` returns an unsubscribe function. `emit` iterates over a snapshot. |
| L2 | `once`, `prependListener`, `onAny` | `once` is a flag on the entry, removed before the call. Wildcard listeners live in their own list and run last. |
| L3 | `emitAsync`, error isolation, max-listeners warning | Collect errors, then report them all. Serial uses `for … await`, parallel uses `Promise.allSettled`. Warn once per event. |

### Why snapshot the list?

If a listener adds another listener to the same event while `emit` loops over the live array, the loop reaches the new listener and calls it, which surprises everyone (and can loop for ever if each call adds another). If a listener removes itself mid-loop, splicing the live array shifts indexes and the next listener is skipped. Copying the array first avoids both bugs. Node does the same.

### Why remove `once` listeners *before* calling them?

If the `once` listener itself emits the same event (common with "ready" or "connected" events), and you remove it only after it returns, the nested `emit` sees it still registered and calls it again. Test "a once listener that re-emits is not called twice" covers this.

### Why collect errors instead of stopping at the first?

The audit logger throwing shouldn't stop the email sender from running. Node's default actually lets the first throw escape and skips the rest, which is a common source of production bugs. Isolation, with the errors still reported, is the safer choice for application code.

### The max-listeners warning

Adding a listener inside a request handler, without removing it, leaks one closure per request. The process slowly runs out of memory. Node warns with `MaxListenersExceededWarning` at more than 10 listeners for one event. It doesn't prevent anything, it just tells you early.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
private prepare<K extends keyof E>(event: K, payload: E[K]): (() => unknown)[] {
  const list = this.listeners.get(event) ?? [];
  const snapshot = [...list];
  const remaining = list.filter((e) => !e.once);          // drop once-listeners first
  if (remaining.length === 0) this.listeners.delete(event);
  else if (remaining.length !== list.length) this.listeners.set(event, remaining);

  const calls = snapshot.map((e) => () => (e.fn as Listener<E[K]>)(payload));
  for (const e of [...this.anyListeners]) calls.push(() => (e.fn as AnyListener<E>)(event, payload));
  return calls;
}

async emitAsync<K extends keyof E>(event: K, payload: E[K], options: { mode?: 'serial' | 'parallel' } = {}) {
  const calls = this.prepare(event, payload);
  const errors: unknown[] = [];
  if ((options.mode ?? 'serial') === 'serial') {
    for (const call of calls) { try { await call(); } catch (err) { errors.push(err); } }
  } else {
    const settled = await Promise.allSettled(calls.map(async (call) => call()));
    for (const s of settled) if (s.status === 'rejected') errors.push(s.reason);
  }
  this.report(errors, event);
  return calls.length > 0;
}
```

`calls.map(async (call) => call())` matters: wrapping each call in an `async` function turns a synchronous throw into a rejected promise, so `allSettled` captures it instead of the throw escaping from `map`.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `on`, `once`, unsubscribe | O(1) / O(n) | Appending is O(1). Unsubscribing and `off` search the list: O(n) for that event. |
| `prependListener` | O(n) | `unshift`. |
| `emit` | O(n + w) | `n` listeners for the event, `w` wildcard listeners, plus the snapshot copy. |
| Space | O(total listeners) | |

## Common mistakes

1. **Iterating the live array** during `emit`. Listeners get skipped or called unexpectedly.
2. **Removing `once` listeners after calling them.** Re-entrant emits call them twice.
3. **Wrapping `once` listeners and forgetting `off`.** `off(event, fn)` can't find the wrapper, so the listener can't be cancelled.
4. **One throwing listener stops the rest.** Handle errors per listener.
5. **Swallowing errors silently.** Isolation must still report the errors somewhere (`onError` or `AggregateError`).
6. **Typing everything as `any`.** The point of the exercise is that `emit('tick', 'oops')` fails to compile.
7. **Forgetting to unsubscribe** in long-lived objects. That's a memory leak, which is why `on` returns an unsubscribe function and why the max-listeners warning exists.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| listeners called in order with the payload | Core behaviour. |
| `emit` return value | `true` only when someone listened. |
| `off` and unsubscribe | Both removal paths, and `off` returns `false` the second time. |
| events are independent | No cross-talk between event names. |
| listener added during emit | The snapshot rule (mistake 1). |
| `once` fires once | Basic `once`. |
| `off` removes a pending `once` | Mistake 3. |
| `once` that re-emits | Mistake 2. |
| `prependListener` | Order control. |
| `onAny` | Wildcard gets `(event, payload)`, runs last, and can unsubscribe. |
| throwing listener + `onError` | Isolation (mistake 4). |
| `AggregateError` without `onError` | Errors aren't swallowed (mistake 5). |
| serial `emitAsync` | The second listener waits for the first. |
| parallel `emitAsync` | Both start before either finishes, and a failure is isolated. |
| `emitAsync` rejects without `onError` | Async error path. |
| max listeners | Warn once, and `0` means unlimited. |

## How to test

```bash
cd practice/sde
npm test -- 017
npx vitest 017                  # watch mode
npx vitest run 017 -t "L2"      # one level
npm run test:solution -- 017
```

## Follow-up questions to expect

- **"How does Node handle an `'error'` event with no listener?"** It throws the error, which usually crashes the process. That's deliberate: an unhandled error event means nobody is dealing with the failure. Always attach an `'error'` listener to streams and sockets.
- **"Event emitter vs pub/sub broker vs message queue?"** An emitter is in-process and synchronous by default: if the process dies, events are lost. A pub/sub broker (question 018) adds topics and routing, often across processes (Redis Pub/Sub). A message queue (question 019) adds persistence and acknowledgements, so messages survive crashes.
- **"How would you avoid memory leaks with listeners on long-lived objects?"** Return unsubscribe functions and call them in cleanup (React's `useEffect` cleanup, `finally` blocks). Use `AbortSignal` support, as Node's `events.on(emitter, name, { signal })` does. In some cases a `WeakRef` to the listener works, but that's rarely needed.
- **"Should emit be sync or async by default?"** Sync is predictable (listeners run before `emit` returns) and fast, but a slow listener blocks the emitter. Async (`queueMicrotask` or `setImmediate`) decouples them but makes ordering harder to reason about. Node chose sync; the DOM's `dispatchEvent` is sync too.
- **"How do you test code that emits events?"** Inject the emitter, attach `vi.fn()` listeners and assert calls, or use `events.once(emitter, 'name')` to await the next event in a test.
