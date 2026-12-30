# 13 · In-process event bus: Bugs, fixes and analysis

## What this round tests

- **Debugging method.** Event and async bugs depend on *order*. You need to reason about what runs before the first `await` and what runs after.
- **Reading unfamiliar code fast.** Two classes: the registry stores, the bus runs. Most bugs show in `emit` but are caused by what the registry hands back.
- **Using AI critically.** Assistants are good at "make this test pass" for async code, often by adding a `setTimeout` or by rewriting the loop. Both can hide the real cause.
- **Explaining fixes.** "Why does removing during iteration skip the next element?" is a question you should be able to answer on a whiteboard.

What interviewers score: number of bugs fixed, how small and well-placed the fixes are, whether you wrote tests for the two incidents first, and whether you checked the AI's async reasoning instead of trusting it.

## Suggested approach for the 45 minutes

1. **(3 min)** `npm test -- 13`. Four failures: priority order, self-unsubscribe, `onError`, overlapping `once`.
2. **(5 min)** Read `listeners.ts` (it's short), then `emit` and `subscribe` in `bus.ts`.
3. **(17 min)** Fix the failures. The priority and `onError` ones are quick. For the other two, draw the listener array before and after each step.
4. **(15 min)** The two incidents. Write a test for each from the description, then fix.
5. **(5 min)** `npm run check -- 13`, notes.

## The bugs

| # | Level | File | Short name |
| --- | --- | --- | --- |
| 1 | L1 | `listeners.ts` | Priority sorted lowest first |
| 2 | L1 | `bus.ts` | Handler errors swallowed (`onError` never called) |
| 3 | L2 | `listeners.ts` | `list()` returns the live array, so removing during `emit` skips the next handler |
| 4 | L2 | `bus.ts` | `once` removed after `await`, so overlapping emits fire it twice |
| 5 | L3 | `listeners.ts` | Empty listener arrays never deleted (memory leak) |
| 6 | L3 | `bus.ts` | `waitFor` doesn't unsubscribe on timeout |

### Bug 1 (L1): priority sorted the wrong way

- **Symptom:** priorities 0, 10, 5 run as `analytics, kitchen, fraud-check`. Expected `fraud-check, kitchen, analytics`.
- **Where:** `listeners.ts`, `add`.
- **Root cause:** the new listener should go before the first listener with a **lower** priority. The code looks for a **higher** one, so the list ends up ascending.
- **Fix:**

```diff
-    let index = list.findIndex((l) => l.priority > priority);
+    let index = list.findIndex((l) => l.priority < priority);
```

- **How to find it:** the output is exactly reversed for distinct priorities. That points at one comparison. Read the comment above it.
- **Good prompt for the AI:** "Simulate `add` for priorities 0, 10, 5 in that order. Show the array after each insert."
- **Where AI goes wrong:** it often suggests `list.sort((a, b) => b.priority - a.priority)` after each insert. That works today because `Array.prototype.sort` is stable, but it's O(n log n) per insert and it hides the actual mistake. One character is the fix.

### Bug 2 (L1): errors swallowed

- **Symptom:** a handler throws, `emit` reports `failed: 1`, but `onError` is never called. In production nobody finds out the SMS gateway is down.
- **Where:** `bus.ts`, `emit`, the `catch` block.
- **Root cause:** the `catch` counts the failure and drops the error.
- **Fix:**

```diff
       } catch (error) {
         result.failed++;
+        this.options.onError?.(error, event);
       }
```

- **How to find it:** search for `onError`. It's declared in `BusOptions` and never used. A configured callback that's never called is a strong hint.
- **Good prompt for the AI:** "Where is `options.onError` called? What should happen to an error after the catch block?"
- **Where AI goes wrong:** "Don't swallow errors" often turns into `throw error` in the catch, or removing the try/catch. That breaks the other rule: one failing handler must not stop the others (the "a failing handler does not stop the others" test then fails). Report, don't rethrow.

### Bug 3 (L2): removing during emit skips the next handler

- **Symptom:** a handler that unsubscribes itself causes the *next* handler to be skipped. Log is `first, third`.
- **Where:** the symptom is in `emit` (`bus.ts`). The cause is `ListenerRegistry.list` in `listeners.ts`.
- **Root cause:** `list()` returns the registry's internal array. `emit` iterates it with `for...of`, which walks by index. When `first` (index 0) unsubscribes, `remove` splices the array, `second` moves to index 0, and the iterator moves on to index 1, which is now `third`. The same live array also means a handler *added* during `emit` runs in that same emit.
- **Fix:** return a snapshot.

```diff
   list(event: string): Listener[] {
-    return this.byEvent.get(event) ?? [];
+    return [...(this.byEvent.get(event) ?? [])];
   }
```

- **How to find it:** draw the array: `[first, second, third]`, iterator at 0. `first` runs and removes itself: `[second, third]`. Iterator moves to 1: `third`. Then ask who owns that array.
- **Good prompt for the AI:** "In emit, `for...of` walks an array that `remove` splices in place. Who owns that array, and should `list()` return it or a copy?"
- **Where AI goes wrong (the AI trap):** given just the failing test, an assistant usually rewrites the `emit` loop to iterate **backwards**, or adds `i--` after a removal. Backwards iteration passes this test but runs handlers in reverse priority order, so the priority test fails again (or you get both bugs fighting). `i--` only works if you know which index was removed, which `emit` doesn't. Another common one is wrapping `stop()` in `queueMicrotask` in the test, which edits the test. The fix belongs where the shared array escapes: `list()` should never hand out internal state. (Copying in `emit` also works; copying in `list()` protects every caller.)

### Bug 4 (L2): `once` fires twice

- **Symptom:** two overlapping `emit` calls (both started before the first finishes) both run the `once` handler.
- **Where:** `bus.ts`, `emit`.
- **Root cause:** the `once` listener is removed **after** `await listener.handler(...)`. The first `emit` reaches the `await` and yields. The second `emit` starts, calls `list()`, still sees the listener, and runs it too. It's check-then-act across an `await`. Bonus bug: if a `once` handler throws, it's never removed at all.
- **Fix:** remove it before running it.

```diff
     for (const listener of this.registry.list(event)) {
+      if (listener.once) this.registry.remove(event, listener.id);
       try {
         await listener.handler(payload);
-        if (listener.once) this.registry.remove(event, listener.id);
         result.delivered++;
```

- **How to find it:** add a log at the start of `emit` and before and after each `await`. You'll see `emit#1 start, handler start, emit#2 start, handler start`. Anything that must happen "only once" has to be claimed before the first `await`.
- **Good prompt for the AI:** "Two `emit` calls start without awaiting each other. Show the interleaving step by step, marking each `await`."
- **Where AI goes wrong:** it may suggest making `emit` callers `await` each other, or adding a global lock around `emit`. That serializes the whole bus to fix one line. A `fired` flag inside the `once` closure is a fine alternative fix, but moving the removal is simpler and also fixes the "throwing once handler never removed" case.

### Bug 5 (L3): empty arrays never deleted

- **Symptom:** incident INC-2291. A `Map` with millions of `order:<id>:status` keys, each with an empty array.
- **Where:** `listeners.ts`, `remove`.
- **Root cause:** when the last listener for an event is removed, the event key stays in the map with `[]`. Per-order event names are unique, so the map only ever grows. `eventNames()` also reports events nobody listens to.
- **Fix:**

```diff
     list.splice(index, 1);
+    if (list.length === 0) this.byEvent.delete(event);
     return true;
```

- **How to find it:** reproduce: subscribe and unsubscribe 1000 different events, then check `bus.eventNames()`. It has 1000 entries. In a real incident, a heap snapshot (Chrome DevTools, `node --inspect`) shows what's retaining memory; here the ticket already tells you.
- **Good prompt for the AI:** "After `on(e)` and its unsubscribe run, what is left in `byEvent` for `e`? Should anything be?"
- **Where AI goes wrong:** it may suggest a `WeakMap`. Keys here are strings, and `WeakMap` needs object keys, so that doesn't work. Or a periodic cleanup timer, which adds a moving part for a one-line fix.

### Bug 6 (L3): `waitFor` leaks a listener on timeout

- **Symptom:** ticket #7710. Each timed-out `waitFor` leaves its `once` listener behind. After 11 UPI timeouts, the leak warning fires.
- **Where:** `bus.ts`, `waitFor`.
- **Root cause:** the timeout path rejects the promise but never calls `unsubscribe()`. The listener stays until the event fires (which, for a timed-out payment, may be never). The success path is fine: `once` removes itself and the timer is cleared.
- **Fix:**

```diff
       const timer = setTimeout(() => {
+        unsubscribe();
         reject(new TimeoutError(event, timeoutMs));
       }, timeoutMs);
```

- **How to find it:** check both ways out of the promise. Success: listener removed, timer cleared. Timeout: timer done, listener...? Note the unused `unsubscribe` variable: an unused variable is often a sign someone forgot to call it.
- **Good prompt for the AI:** "List every exit path of `waitFor`. For each one, say what is cleaned up: the timer and the listener."
- **Where AI goes wrong:** the most common suggestion is to raise `maxListeners` or silence the warning for this event. That hides the leak; memory still grows.

## Regression tests to write

```ts
it('unsubscribed per-order events leave nothing behind', () => {
  const bus = new EventBus<Record<string, { orderId: string }>>();
  for (let i = 0; i < 1000; i++) bus.on(`order:${i}:status`, () => {})();
  expect(bus.eventNames()).toEqual([]);
});

it('waitFor removes its listener on timeout', async () => {
  vi.useFakeTimers();
  const bus = new EventBus<Record<string, { orderId: string }>>();
  const p = bus.waitFor('payment:confirmed', 1000).catch((e: unknown) => e);
  await vi.advanceTimersByTimeAsync(1000);
  expect(await p).toBeInstanceOf(TimeoutError);
  expect(bus.listenerCount('payment:confirmed')).toBe(0);
  vi.useRealTimers();
});
```

## Using AI well in this round

1. **Give it the registry and the bus together.** Bugs 3 and 5 can't be understood from `bus.ts` alone.
2. **Ask for an interleaving, not a fix**, for anything async: "show me what runs, in order, marking each `await`".
3. **Ask for the smallest change.** Every fix here is one line or a moved line. Reject loop rewrites and locks.
4. **Re-run everything after each fix.** A backwards loop "fixes" bug 3 and breaks priority order.
5. **Watch for test edits disguised as fixes**: extra `await`s, `queueMicrotask`, or `setTimeout` added to tests.
6. **For leaks, ask "what is left behind after X?"** rather than "why is memory growing?". The second invites generic advice.
7. **Keep a fix log** with one line per bug.

## How to test

```bash
npm test -- 13                 # visible tests against your src/
npx vitest 13                  # watch mode
npm run check -- 13            # visible tests + checks for the incidents
npm run test:solution -- 13    # reference solution
npm run check:solution -- 13   # reference solution with checks
```

## What interviewers ask afterwards

- **"Why does Node's EventEmitter copy the listener array before emitting?"** For exactly bug 3: handlers that add or remove listeners mid-emit must not affect the current emit. Copy-on-emit (or copy-on-write in `on`/`off`) gives each emit a stable snapshot.
- **"Should emit run handlers in parallel?"** It's a trade-off. Sequential gives ordering and back-pressure but one slow handler delays the rest. Parallel (`Promise.allSettled`) is faster but loses ordering. Many buses offer both. Either way, use a per-handler timeout.
- **"How would you catch leaks like this before production?"** Expose `listenerCount`/`eventNames().length` as a metric and alert on growth. Add a soak test that runs the subscribe/unsubscribe cycle 100k times and checks the counts. Keep the `maxListeners` warning on.
- **"When would you use a real queue instead?"** When events must survive a crash, cross process boundaries, or be retried: SQS, Kafka, RabbitMQ, or a transactional outbox table. An in-process bus loses everything on restart.
- **"How do you stop check-then-act bugs across `await`?"** Claim the resource synchronously before the first `await` (remove the listener, set a flag, store the in-flight promise). Review rule: any state checked before an `await` may be stale after it.
