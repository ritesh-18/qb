# 102 · CountDownLatch and CyclicBarrier: Solution and analysis

## Why interviewers ask this

- **These two are the most common synchronisation tools after locks.** A latch answers "start only when all dependencies are ready". A barrier answers "run in phases where nobody starts phase 2 until everyone finishes phase 1". Java interviews ask about them by name, and Node interviews ask you to build them, because Node has no built-in version.
- **They show up in real systems.** Service start-up that waits for the database, cache and message queue connections. Test harnesses that start N clients and release them at the same instant for a load test. Parallel simulations and batch jobs that run step by step (each step needs every worker's results from the step before). Distributed versions exist too: ZooKeeper "barrier" recipes and the synchronisation step between training workers in data-parallel machine learning.
- **The failure path is the real test.** The happy path is short. What happens when one worker crashes or times out while the other nine are waiting? A good answer is "the barrier breaks and everyone is told", which is exactly what Java's `BrokenBarrierException` is for.

**At SDE-2 level, they expect you to:** write the latch in a few minutes, build a reusable barrier with generations, and handle timeouts and broken state without leaking timers or letting an old timer break a new generation.

## The key idea

**Latch:** a counter and a list of waiters. When the counter hits zero, resolve them all. It never resets.

**Barrier:** the same idea, but it resets itself, so you need **generations**:

```
parties = 3

generation 1:  A arrives (waits, index 2)
               B arrives (waits, index 1)
               C arrives (last, index 0) → run action → release A, B → start generation 2

generation 2:  A arrives ...
```

Each generation is its own object holding its waiters and a `broken` flag. Timers and abort listeners capture **their** generation, not "the current one". So a timer from generation 1 that fires late finds a generation that's already finished and does nothing. Without this, a slow timer can break a brand-new generation that never timed out.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Latch | Counter plus waiters. `countDown` at zero is a no-op. |
| L2 | Barrier, action, reuse | A `Generation` object per round. The last arriver runs the action, releases everyone, then swaps in a new generation. |
| L3 | Timeouts, abort, broken state, reset, latch timeout | `breakBarrier(gen, reason)` is the only way to fail. It rejects all waiters in that generation and clears their timers and listeners. |

### Why the action runs before anyone is released

The barrier action is usually "merge the results of this phase" (for example, combine partial sums, or swap the read and write buffers of a simulation). If waiters were released first, they'd start the next phase with stale data. Java guarantees the same order.

### Why break everyone instead of only the one that timed out?

A barrier is a promise that **all** parties meet. If one is gone, the others can never trip the barrier, so they would wait forever. Breaking the barrier converts a silent hang into an error everyone can handle. It's the same "fail fast and fail together" idea as structured concurrency (question 107).

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
arrive(opts: ArriveOptions = {}): Promise<number> {
  const gen = this.gen;
  if (gen.broken) return Promise.reject(new BrokenBarrierError(gen.brokenReason ?? 'reset'));
  if (opts.signal?.aborted) { this.breakBarrier(gen, 'abort'); return Promise.reject(new BrokenBarrierError('abort')); }

  const index = this.parties - 1 - gen.waiters.length;
  if (index === 0) {                                  // last to arrive
    try { this.action?.(); }
    catch (err) {
      this.breakBarrier(gen, 'action', err);
      return Promise.reject(new BrokenBarrierError('action', { cause: err }));
    }
    for (const [i, w] of gen.waiters.entries()) { w.cleanup(); w.resolve(this.parties - 1 - i); }
    this.trips++;
    this.gen = { waiters: [], broken: false };       // next generation
    return Promise.resolve(0);
  }

  return new Promise<number>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onAbort = () => this.breakBarrier(gen, 'abort');
    const cleanup = () => { if (timer !== undefined) clearTimeout(timer); opts.signal?.removeEventListener('abort', onAbort); };
    gen.waiters.push({ resolve, reject, cleanup });
    if (opts.timeoutMs !== undefined) timer = setTimeout(() => this.breakBarrier(gen, 'timeout'), opts.timeoutMs);
    opts.signal?.addEventListener('abort', onAbort, { once: true });
  });
}

private breakBarrier(gen: Generation, reason: BreakReason, cause?: unknown): void {
  if (gen.broken) return;                            // idempotent
  gen.broken = true;
  gen.brokenReason = reason;
  for (const w of gen.waiters.splice(0)) {
    w.cleanup();
    w.reject(new BrokenBarrierError(reason, cause === undefined ? undefined : { cause }));
  }
}
```

Notice that `breakBarrier` takes the generation as an argument. That's what makes stale timers harmless.

## The same problem with real threads (Java and Go)

| Concern | This JavaScript version | Java (`java.util.concurrent`) | Go |
| --- | --- | --- | --- |
| Latch | Counter plus a list of resolvers. | `CountDownLatch`, built on `AbstractQueuedSynchronizer` (AQS): an atomic `state` counter and a queue of parked threads. `countDown` is a CAS loop. | `sync.WaitGroup`: `Add(n)`, `Done()`, `Wait()`. Differences: a WaitGroup can be reused once it reaches zero, and calling `Done` too many times panics. |
| Barrier | Generation object, no locks. | `CyclicBarrier` uses a `ReentrantLock` and one `Condition`. `await()` takes the lock, decrements `count`, and either trips or calls `condition.await()`. It also has a `Generation` object with a `broken` flag, which is where this design comes from. | No built-in barrier. Usually a `WaitGroup` per phase, or a mutex plus `sync.Cond` and a generation counter. |
| Spurious wake-ups | Not possible. A promise resolves exactly once. | `Condition.await()` can wake without a signal, so Java's code loops: `while (gen == current && !tripped) cond.await()`. | `sync.Cond.Wait()` must also be called in a loop for the same reason. |
| Timeout | `setTimeout` per waiter, cleared on trip. | `await(timeout, unit)`: the thread that times out gets `TimeoutException`; the others get `BrokenBarrierException`. | `select` on a done channel and `time.After`. |
| Interruption | `AbortSignal`. | Thread interruption: the interrupted thread gets `InterruptedException`, the others get `BrokenBarrierException`. | `context.Context` cancellation. |

Two things are easier in JavaScript. First, there's no lock: `arrive` runs from start to finish without interruption, so "check the count, then trip" is automatically atomic. In Java, forgetting the lock around that check lets two threads both believe they're the last one. Second, no spurious wake-ups. The thing that stays hard in every language is the generation logic: a waiter must only react to events from **its own** round.

One difference worth saying out loud: in Java, the thread that timed out gets `TimeoutException` and the others get `BrokenBarrierException`. This version gives everyone `BrokenBarrierError` with a `reason`, which is simpler to handle and still says what happened.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `countDown`, `getCount` | O(1), or O(waiters) on the call that opens the latch | |
| `latch.wait` | O(1); a timeout removes the waiter in O(waiters) | |
| `arrive` | O(1) to wait, O(parties) for the last arriver | Releasing everyone is unavoidable. |
| `reset`, breaking | O(waiters) | |
| Space | O(waiters) | Plus one timer per waiter that has a timeout. |

## Common mistakes

1. **No generations.** Reusing one waiter list across rounds works until a timer or abort from an old round fires and breaks the new round. The "timer from a finished generation" test catches it.
2. **Releasing waiters before running the barrier action.** Workers start the next phase before the shared step has happened.
3. **Not clearing timers and abort listeners when the barrier trips.** Timers keep firing later, and listeners pile up on long-lived signals (a memory leak).
4. **Letting the latch count go negative**, or letting a latch reset itself. A latch is one-shot. If you need reuse, you want a barrier or a WaitGroup-style counter.
5. **Breaking only the waiter that timed out.** The rest hang forever, because the barrier can never reach `parties`.
6. **Accepting new arrivals on a broken barrier.** They would wait forever. Reject at once until `reset()`.
7. **Unhandled rejections in tests.** If a barrier breaks before the test attaches `.catch`, Node reports an unhandled rejection. The tests attach `.catch` before advancing time.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| latch resolves only at zero / releases every waiter | Core latch behaviour. |
| latch at zero, never negative, one-shot | Mistake 4. |
| "wait for N workers to start" gate | A realistic use, with an ordering check. |
| barrier releases on the last arrival, with indexes | Java-compatible arrival indexes. |
| action runs once, before release | Mistake 2. |
| reusable across generations / lock-step phases | Generations work, and no phase-2 work starts before phase 1 ends. |
| barrier of 1 party | Edge case: trips on every arrive. |
| timeout breaks everyone | Mistake 5. |
| broken barrier rejects new arrivals until reset | Mistake 6, and reset recovers. |
| timer from a finished generation | Mistakes 1 and 3. |
| abort, and an already-aborted signal | Cancellation from outside, including the fail-fast path. |
| throwing action breaks everyone, with `cause` | Errors in the action are not swallowed. |
| reset rejects current waiters | Reset is a deliberate break. |
| latch wait with timeout returns false | Java's `await(timeout)` semantics. |

## How to test

```bash
cd practice/sde
npm test -- 102
npx vitest 102                  # watch mode
npx vitest run 102 -t "L2"      # one level
npm run test:solution -- 102
```

Timeouts are tested with `vi.useFakeTimers()` and `vi.advanceTimersByTimeAsync`, so no test really waits. Ordering is controlled by when each test calls `arrive` and `countDown`, so results don't depend on luck.

## Follow-up questions to expect

- **"Latch versus barrier versus semaphore?"** A latch waits for N events and opens once. A barrier makes N parties wait for each other, and repeats. A semaphore limits how many tasks can be inside a section at once. Java's `Phaser` combines latch and barrier with a changing number of parties.
- **"How would you do this across machines?"** Use a coordination service. With ZooKeeper, each party creates an ephemeral node under `/barrier/round-7` and watches the children count. With Redis, `INCR` a counter and publish when it reaches N, with an expiry so a crashed party doesn't block forever. In Kubernetes, an init container or readiness gate often does the latch job.
- **"What if a party crashes instead of timing out?"** In-process, a crash usually means the task threw, so wrap the work in `try/finally` and break or reset the barrier. Across machines, rely on leases or ephemeral nodes that disappear when the process dies, and treat that as a break.
- **"Why is `Promise.all` not enough?"** `Promise.all` waits for tasks you already have. A barrier coordinates tasks that are still running and will keep running afterwards, across several rounds, without anyone holding all the promises.
- **"Is this thread-safe for Node worker threads?"** No. These objects live on one thread. Across workers you'd build them on `SharedArrayBuffer` with `Atomics.add` for the counter and `Atomics.wait`/`Atomics.notify` for blocking, which is close to how Java's AQS works.
