# 107 · Structured Concurrency (Task Groups): Solution and analysis

## Why interviewers ask this

- **`Promise.all` is the wrong tool for fan-out, and most candidates don't know why.** When one promise in `Promise.all` rejects, `Promise.all` rejects at once, but the other operations keep running. They still hold database connections, still call downstream services, and may still write data after the request has already failed. Structured concurrency fixes that: a scope can't finish while any of its tasks are still running.
- **It's how modern runtimes work.** Python 3.11 added `asyncio.TaskGroup`. Java 21 previewed `StructuredTaskScope` for virtual threads. Kotlin coroutines have had `coroutineScope` from the start, and Go has `errgroup.WithContext`. Swift has `withTaskGroup`. Interviewers ask about it because it's become the standard answer to "how do you cancel a fan-out cleanly?"
- **It tests three hard things at once:** cancellation (cooperative, via `AbortSignal`), error aggregation (more than one thing can fail), and guaranteed cleanup.

**At SDE-2 level, they expect you to:** explain why orphaned work is a bug, implement wait-for-all and fail-fast correctly, know that cancellation in JavaScript is cooperative, and describe how a timeout and a parent cancellation flow down through nested scopes.

## The key idea

A task group is a **tree of lifetimes**. A parent scope can't end before its children end. Errors flow **up**, cancellation flows **down**:

```
 TaskGroup.run ─────────────────────────────────────────────┐
   ├─ task A  (fetch user)         ✔                        │
   ├─ task B  (fetch orders)       ✘ throws ──► group aborts │   errors flow up
   └─ subgroup ──────────────┐         │                    │
        ├─ task C            │ ◄───────┘ parent-cancelled   │   cancellation flows down
        └─ task D            │                              │
      ───────────────────────┘ (child waits for C and D)    │
   cleanups run (LIFO)                                      │
 ───────────────────────────────────────────────────────────┘ run() rejects with TaskGroupError([B's error])
```

Three rules give you all of it:

1. **Track every task in a set, and loop until the set is empty.** A task can spawn more tasks while you're waiting, so a single `Promise.allSettled` snapshot isn't enough.
2. **First real failure aborts the shared `AbortController`.** Every task got its signal, so they all hear it.
3. **Don't settle until the set is empty**, even after a failure. Then run cleanups, then decide the outcome.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `run`, `spawn`, wait for all | A `pending` set plus a loop of `Promise.allSettled`. The body is spawned like any other task. Close the group afterwards so late `spawn`s fail loudly. |
| L2 | fail fast, `TaskGroupError` | One `AbortController` per group. `fail()` records the error and aborts with `CancelledError('task-failed')`. After cancellation, `AbortError`s and `CancelledError`s are noise and are filtered out. |
| L3 | timeout, outer signal, `subgroup`, `defer` | A timeout and an outer signal are just two more ways to call `cancel()`. A subgroup is a task whose body is another group linked to the parent's signal. Cleanups run after all tasks, in reverse order, and their errors count. |

### Why not `Promise.all` or `Promise.allSettled`?

| | `Promise.all` | `Promise.allSettled` | Task group |
| --- | --- | --- | --- |
| Waits for everything | No, rejects on first failure | Yes | Yes |
| Tells the others to stop | No | No | Yes, via the signal |
| Errors | First one only | All, mixed with results | All real ones, cancellation noise removed |
| Tasks added later | No | No | Yes |

### Why filter cancellation errors?

When task B fails and the group aborts, a well-behaved task A rejects with an `AbortError`. If we reported that, every failure would come with N-1 extra "errors" that are only side effects of the first. Python's `TaskGroup` does the same: it collects real exceptions into an `ExceptionGroup` and swallows the `CancelledError`s it caused. A real error that happens *during* cancellation (say, a rollback that throws) is still reported, because someone needs to know.

### Why does a subgroup's timeout count as a failure in the parent?

From the parent's point of view, the child was asked to do a job and didn't finish it. Only cancellations the parent itself caused are noise. The check is "is *this* group already cancelled?", not "is this error a `CancelledError`?". If the parent isn't cancelled yet when the child's `CancelledError('timeout')` arrives, it's a real failure.

### Cleanup and `finally`

The guarantee "cleanup always runs" comes from rule 3: because the group waits for every task, every task's own `finally` block has run before the group's cleanups start. Cleanups run in reverse order, like a stack, because later resources often depend on earlier ones (close the transaction before the connection). Go's `defer`, Java's try-with-resources and Python's `ExitStack` all use the same order.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
spawn<T>(task: Task<T>): Promise<T> {
  if (this.closed) throw new Error('TaskGroup is closed: spawn inside run() only');
  const p = (async () => task(this.signal))();          // sync throw → rejection
  this.pending.add(p);
  p.then(() => this.pending.delete(p),
         (err) => { this.pending.delete(p); this.fail(err); });   // also marks it handled
  return p;
}

private async execute<T>(body, outer, timeoutMs, outerReason): Promise<T> {
  const onOuterAbort = () => this.cancel(new CancelledError(outerReason, { cause: outer?.reason }));
  if (outer?.aborted) onOuterAbort(); else outer?.addEventListener('abort', onOuterAbort, { once: true });
  const timer = timeoutMs === undefined ? undefined
    : setTimeout(() => this.cancel(new CancelledError('timeout')), timeoutMs);

  let result: T | undefined;
  this.spawn(() => body(this)).then((v) => (result = v), () => {});

  while (this.pending.size > 0) await Promise.allSettled([...this.pending]);
  this.closed = true;
  clearTimeout(timer);
  outer?.removeEventListener('abort', onOuterAbort);     // don't leak listeners on a long-lived signal

  for (const cleanup of this.cleanups.reverse()) {
    try { await cleanup(); } catch (err) { this.errors.push(err); }
  }
  if (this.errors.length > 0) throw new TaskGroupError(this.errors);
  if (this.signal.aborted) throw this.signal.reason;
  return result as T;
}

private fail(err: unknown): void {
  if (this.signal.aborted && isCancellation(err)) return;
  this.errors.push(err);
  this.cancel(new CancelledError('task-failed', { cause: err }));
}

subgroup<T>(body, options = {}): Promise<T> {
  return this.spawn(() => new TaskGroup().execute(body, this.signal, options.timeoutMs, 'parent-cancelled'));
}
```

## JavaScript vs real threads (Java and Go)

| | This TypeScript version | Java 21 `StructuredTaskScope` | Go `errgroup` |
| --- | --- | --- | --- |
| Task | A promise on the one JS thread | A virtual thread per subtask (`scope.fork`) | A goroutine per `g.Go(func)` |
| Wait for all | Loop over `Promise.allSettled` | `scope.join()` | `g.Wait()` |
| Cancellation signal | `AbortSignal` | Thread interruption: blocking calls throw `InterruptedException` | `ctx.Done()` channel from `errgroup.WithContext` |
| Is cancellation cooperative? | Yes. A task that never checks the signal keeps running | Mostly. Blocking I/O and `sleep` respond to interrupts; a CPU loop must check `Thread.interrupted()` | Yes. Goroutines can't be killed; they must `select` on `ctx.Done()` |
| Errors | All real errors in `TaskGroupError` | `ShutdownOnFailure` keeps the first exception | `Wait()` returns the **first** error only |
| Shape | Scope can't end before tasks | Same, enforced by try-with-resources | Same if you always call `Wait()`; nothing stops you forgetting |

The Go version of this question's L2:

```go
g, ctx := errgroup.WithContext(parentCtx)
g.Go(func() error { return fetchUser(ctx) })
g.Go(func() error { return fetchOrders(ctx) })
if err := g.Wait(); err != nil { ... }   // first error; ctx was cancelled for the others
```

Points worth making:

1. **No runtime can force-stop a task safely.** Java removed `Thread.stop()` because killing a thread mid-update leaves locks and data broken. Go has no way to kill a goroutine at all. JavaScript has no way to cancel a promise. All three rely on the task noticing the signal. That's why L2 still waits for a task that ignores cancellation.
2. **With real threads, the tasks run in parallel**, so the error list, the "first failure" and the `closed` flag must be protected (Java's scope uses internal locks or atomics; `errgroup` uses `sync.Once` for the first error). In JavaScript, `fail()` can't be interrupted, so plain fields are enough.
3. **Interrupts in Java are a flag, not an exception.** If code catches `InterruptedException` and ignores it, cancellation is lost. That's the same bug as a JS task that swallows `AbortError` and carries on.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `spawn` | O(1) | Set insert plus one `.then`. |
| waiting | O(t) per round of the loop, where t = pending tasks | Each round takes a snapshot. There are only extra rounds if tasks spawn tasks. |
| cancel | O(listeners) | `abort()` calls every listener once. |
| cleanups | O(c) | Run one after another. |
| Space | O(tasks + errors + cleanups) | |

## Common mistakes

1. **Using `Promise.all` and calling it done.** The failed request returns, but the other calls keep running and may write data afterwards.
2. **Waiting on a snapshot once.** `Promise.allSettled([...pending])` taken at one moment misses tasks spawned later. Loop until the set is empty.
3. **Settling as soon as the first task fails.** That's `Promise.all` again. The group must wait for cancelled tasks to actually finish.
4. **Reporting every `AbortError` as a failure.** The error list fills with noise, and the real cause is hard to find.
5. **Unhandled rejections from `spawn`.** If the group returns a promise that rejects and nobody attaches a handler, Node prints a warning or crashes the process (`--unhandled-rejections=throw` is the default since Node 15). Attach a handler inside `spawn`.
6. **Leaking the timer or the outer-signal listener.** A long-lived outer signal (one per server, say) collects a listener per request forever. Clear and remove them when the group ends.
7. **Running cleanups before tasks finish.** Closing a connection while a task still uses it causes confusing secondary errors.
8. **Letting a cleanup error hide the original error.** Collect both.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| settles only after all tasks | Deferred promises released one at a time. Catches mistake 3 in its L1 form. |
| starts tasks at once, `spawn` returns results | Tasks are concurrent and `spawn` gives you the value. |
| waits for tasks spawned by tasks | Catches mistake 2. |
| empty sync body | The simplest case still works. |
| `spawn` after close | Orphan tasks are refused loudly. |
| tasks get the group signal | The signal is the cancellation channel. |
| first failure aborts siblings | The reason is `CancelledError('task-failed')`, with the original error as `cause`. |
| only real errors | `CancelledError` and `AbortError` are filtered after cancellation (mistake 4). |
| errors during cancellation are kept | A `TypeError` thrown after the abort is real. |
| waits for a task that ignores cancellation | Cancellation is cooperative; the scope must still wait. |
| a throwing body | The body is a task like any other. |
| `spawn` promise rejects with its error | Callers can await individual results. |
| timeout with fake timers | Fires at exactly 100 ms, deterministic. |
| clears its timer | Catches mistake 6. |
| outer `AbortSignal` | Reason `aborted`. |
| parent failure cancels the subgroup | Cancellation flows down with reason `parent-cancelled`, and isn't reported as an error. |
| failed subgroup fails the parent | Errors flow up, nested inside `TaskGroupError`. |
| subgroup timeout fails the parent | A child's timeout is a real failure for the parent. |
| cleanups LIFO, after tasks, on failure | Catches mistakes 7 and 8. |
| cleanups on success | `defer` isn't only for errors. |

## How to test

```bash
cd practice/sde
npm test -- 107
npx vitest 107                  # watch mode
npx vitest run 107 -t "L2"      # one level
npm run test:solution -- 107
```

## Follow-up questions to expect

- **"A downstream call doesn't support cancellation. What then?"** You can stop *waiting* for it (race it against the signal), but it keeps running and using resources. The group must still account for it, or you've created an orphan. For HTTP, pass the signal to `fetch`, which closes the socket. For a database query, use the driver's cancel feature (PostgreSQL's `pg_cancel_backend`), or set a statement timeout on the server.
- **"How do you limit concurrency inside a group?"** Put a semaphore in front of `spawn` (see question 015), or spawn N workers that pull from a shared queue. Go's `errgroup` has `SetLimit(n)` for this.
- **"How would you propagate a deadline across services?"** Send the remaining time budget in a header (gRPC does this with `grpc-timeout`). The next service creates its own group with that timeout minus a safety margin. A request that's already past its deadline is rejected at the door.
- **"Should one failure always cancel everything?"** No. For "fetch the page and the recommendations", a failed recommendations call should return a partial page. Make that task catch its own error and return a fallback, or use a second policy (Java has `ShutdownOnSuccess` for "first result wins", useful for hedged requests).
- **"How is this different from a saga?"** A task group lives inside one process for one request and cancels work in flight. A saga (question 045) spans services and time, and undoes work that already *finished* with compensating actions.
- **"What does the caller see in logs?"** Log the `TaskGroupError` with every inner error and its `cause` chain, plus a correlation id (see question 109), so you can tell the root failure from the cancellations it caused.
