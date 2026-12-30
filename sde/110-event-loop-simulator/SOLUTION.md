# 110 · Event Loop Simulator: Solution and analysis

## Why interviewers ask this

- **"What does this print?" is the most common JavaScript interview question.** Most candidates memorise "microtasks before macrotasks". Building the loop shows you know *why*, and lets you answer variations you haven't seen: microtasks queued by microtasks, `nextTick` inside a promise, `setImmediate` versus `setTimeout(0)`.
- **It explains real production problems.** A tight loop of `await`s on already-resolved promises, or a recursive `process.nextTick`, can block I/O completely: health checks time out and the pod gets killed, even though CPU use looks "normal". A synchronous JSON parse of a large payload freezes every other request. Knowing the loop is how you diagnose these.
- **It's a design exercise in its own right.** Queues with priorities, virtual time, stable ordering by (time, sequence), and a guard against infinite loops are all useful elsewhere: job schedulers, game loops, discrete-event simulators.

**At SDE-2 level, they expect you to:** explain the task/microtask rule and Node's phases without notes, predict the output of tricky snippets, and know the practical consequences: starvation, why `setImmediate` is used to yield, and what blocks the event loop.

## The key idea

```
              ┌───────────── one macrotask ─────────────┐
 task queue ──►  run callback  ──► drain nextTicks ──► drain microtasks ─┐
              └─────────────────────────────────────────┘ (repeat while   │
                       ▲                                    ticks were    │
                       └──────── next macrotask ◄───────────queued) ◄─────┘
```

**After every macrotask, drain the microtask queue to empty.** Everything else follows from that rule plus a decision about which macrotask comes next.

In Node, "which macrotask next" is decided by **phases** (simplified from libuv):

```
   ┌──► timers  (setTimeout / setInterval that are due)
   │      │
   │    poll    (completed I/O callbacks; waits here if nothing else to do)
   │      │
   │    check   (setImmediate)
   │      │
   └──────┘     ...and ticks + microtasks are drained after every single callback
```

This is why, inside an I/O callback, `setImmediate` always runs before `setTimeout(0)`: after poll comes check, and the timer can't run until the next timers phase.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | task queue, microtask queue | Two FIFO arrays. `runCallback` = run, then drain. The drain loop re-checks the queue so nested microtasks run in the same checkpoint. |
| L2 | timers, virtual time | Timers sorted by `(due, seq)`. `seq` is a global counter, which makes ordering stable and deterministic. Time only moves when the loop would otherwise wait, so tests never sleep. One timer per step keeps the rule simple: tasks first. |
| L3 | `nextTick`, phases, starvation | A separate tick queue drained before microtasks. Each phase takes a **snapshot** of what's runnable, so callbacks added during a phase wait their turn. A counter in the drain loop turns an infinite microtask loop into an error. |

### Why snapshots per phase?

If the check phase looped until the immediate queue was empty, a callback that keeps calling `setImmediate` would never let the loop reach the timers or poll phases. Node avoids this by only running the immediates that were queued when the phase began. That's exactly why `setImmediate` is the recommended way to break up long work: it yields to I/O. `nextTick` and microtasks have no such protection, which is why they can starve the loop.

### Why `seq` and not just time?

Two timers with the same due time must run in the order they were created. JavaScript's `sort` is stable, but sorting by due time alone isn't enough once timers come from different moments (a timer created at t=0 with delay 5 and one created at t=3 with delay 2 are both due at 5). A global sequence number makes the order explicit.

### What the L2 model simplifies

Real browsers have several task sources (timers, user input, network, `postMessage`) and may prioritise between them; the HTML standard lets the browser pick. They also render between tasks, and clamp nested timers to 4 ms after five levels of nesting. The model here uses one rule ("tasks before timers") so the output is predictable. Say this in the interview if asked about `setTimeout(0)` versus `postMessage` ordering in browsers.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// shared: one macrotask = run, then drain ticks and microtasks
protected runCallback(cb: Callback): void {
  cb();
  this.checkpoint();
}

private checkpoint(): void {
  let count = 0;
  const step = (cb: Callback) => {
    if (++count > this.limit) throw new StarvationError(this.limit);
    cb();
  };
  do {
    while (this.ticks.length > 0) step(this.ticks.shift()!);
    while (this.microtasks.length > 0) step(this.microtasks.shift()!);
  } while (this.ticks.length > 0);
}
```

```ts
// EventLoop (L1/L2)
protected loop(): void {
  for (;;) {
    const task = this.tasks.shift();
    if (task) { this.runCallback(task); continue; }
    if (this.timers.size === 0) return;
    const next = [...this.timers.values()].sort(byDueThenSeq)[0]!;
    this.time = Math.max(this.time, next.due);
    this.timers.delete(next.id);
    this.runCallback(next.cb);
  }
}
```

```ts
// NodeEventLoop (L3)
protected loop(): void {
  while (this.timers.size > 0 || this.io.length > 0 || this.immediates.length > 0) {
    const runnable = this.immediates.length > 0 || this.dueTimers().length > 0
      || this.io.some((e) => e.due <= this.time);
    if (!runnable) this.time = Math.min(...timerDues, ...ioDues);   // "block" in poll

    for (const t of this.dueTimers()) {                              // timers
      if (!this.timers.delete(t.id)) continue;
      this.runCallback(t.cb);
    }
    const ready = this.io.filter((e) => e.due <= this.time).sort(byDueThenSeq);  // poll
    for (const e of ready) this.io.splice(this.io.indexOf(e), 1);
    for (const e of ready) this.runCallback(e.cb);
    for (const cb of this.immediates.splice(0)) this.runCallback(cb);            // check
  }
}
```

## JavaScript vs real threads (Java and Go)

The event loop is JavaScript's answer to concurrency, so this comparison is the heart of the question.

| | Node.js event loop | Java | Go |
| --- | --- | --- | --- |
| Model | One thread runs all JavaScript. Concurrency comes from interleaving callbacks; I/O runs in the OS or libuv's thread pool | Many OS threads (or virtual threads since Java 21), each with its own call stack, scheduled by the OS or the JVM | Goroutines multiplexed onto OS threads by Go's runtime scheduler (the "GMP" model: goroutines, machine threads, processors) |
| Preemption | **None.** A callback runs to completion. A long loop blocks everything | OS threads are preempted. Virtual threads yield when they block | The runtime can preempt goroutines (asynchronously since Go 1.14), so one hot loop can't freeze the others |
| Where interleaving can happen | Only between callbacks (at `await` and callback boundaries) | Anywhere | Anywhere |
| Blocking I/O | Must be avoided on the main thread; use async APIs | Fine on a thread; with virtual threads it's cheap | Fine; the runtime parks the goroutine and runs others |
| Same idea in that world | n/a | Netty and Vert.x run Node-style event loops on a few threads, with the same rule: never block the loop thread | A `select` loop over channels in one goroutine is a small event loop |
| Using many cores | Worker threads, or several processes (cluster, PM2, Kubernetes replicas) | Built in | Built in (`GOMAXPROCS`) |

Points to make:

1. **Run-to-completion is a feature.** Inside one callback, no other JavaScript can run, so you never need a lock for code that doesn't `await`. That's why question 108's naive transfer only breaks because of its `await`s. In Java or Go, it would break anyway.
2. **The cost is that one slow callback stalls everyone.** In Go, a goroutine computing a hash for 2 seconds slows only itself. In Node, it delays every other request by 2 seconds. Move CPU-heavy work to worker threads, or split it into chunks with `setImmediate`.
3. **Microtask starvation has a thread equivalent.** In Java it looks like a thread spinning on a lock, or a thread pool where every thread is busy with tasks that queue more tasks. The fix there is also limits and fairness.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `queueTask`, `queueMicrotask`, `nextTick`, `setImmediate`, `addIO` | O(1) | |
| `setTimeout`, `clearTimeout` | O(1) | Map insert or delete. |
| choosing the next timer | O(t log t) here | Sorting is fine for a simulator. A real loop uses a min-heap (O(log t)); libuv uses a heap for timers, and Node groups timers with the same duration into lists. |
| each drain | O(callbacks run) | Bounded by `microtaskLimit`. |
| Space | O(queued callbacks + timers) | |

## Common mistakes

1. **Draining microtasks once per loop instead of after every task.** Then `t1, t2, m1` comes out instead of `t1, m1, t2`.
2. **Not draining nested microtasks in the same checkpoint.** A microtask queued by a microtask runs before the next task, not after.
3. **Putting `nextTick` in the microtask queue.** It has its own queue that runs first. A tick queued *from a microtask* waits until the current microtask queue is empty.
4. **Ordering timers by due time only.** Equal due times must keep creation order.
5. **Looping a phase until its queue is empty.** Recursive `setImmediate` then never yields. Take a snapshot.
6. **Saying "`setTimeout(0)` runs before `setImmediate`" as a rule.** In a Node main module the order is not guaranteed in practice (it depends on whether 1 ms has passed when the loop starts). Inside an I/O callback, `setImmediate` always wins. The simulator picks one deterministic answer and says so.
7. **Treating `await` as "runs later, like a timer".** `await` on a resolved promise is a microtask. It runs before any timer, which is why an async loop over cached data can still block I/O.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| main runs synchronously | The script is the first task. |
| microtask before task | The basic rule. |
| drain after every task | Catches mistake 1. |
| task queued from a microtask | Goes to the back of the task queue. |
| empty program, `run` once | Edge cases. |
| timers by time then insertion | Virtual time moves to 0, 5, 10. Catches mistake 4. |
| tasks before due timers | The L2 model's rule. |
| nested microtasks before the timer | Catches mistake 2. |
| `clearTimeout` | Including a timer cancelled by another timer due at the same moment. |
| `setTimeout(0)` inside a timer | Runs after timers already due, before later ones. |
| classic puzzle | Mixes everything: `1 7 5 6 2 3 4`. |
| negative and `NaN` delays | Input cleaning. |
| `nextTick` ordering | Ticks before microtasks; a tick queued by a microtask waits (mistake 3). |
| immediate vs timeout inside I/O | The famous Node guarantee. |
| full phase order with times | timers → poll → check, and the clock moves to 6 for the 1 ms timer. |
| `setTimeout(0)` is 1 ms | Node's clamping, and the model's answer for the main-module case (mistake 6). |
| drain between callbacks in one phase | Node 11+ behaviour: `T1, tick, micro, T2`. |
| I/O by completion time | Poll-phase ordering. |
| microtask flood | `StarvationError` instead of a hang, and the timer never ran. |
| recursive `nextTick` | Exactly `limit` callbacks run, then it throws. |

## How to test

```bash
cd practice/sde
npm test -- 110
npx vitest 110                  # watch mode
npx vitest run 110 -t "L2"      # one level
npm run test:solution -- 110
```

## Follow-up questions to expect

- **"How do you detect a blocked event loop in production?"** Measure event-loop lag: schedule a timer for 0 ms and see how late it fires, or use `perf_hooks.monitorEventLoopDelay()`. Alert on the p99. Most APM tools report it.
- **"A request handler does CPU-heavy work for 500 ms. What do you do?"** Move it to a worker thread (`worker_threads`, or a pool like Piscina), or to a separate service. If you must keep it on the main thread, split it into chunks and yield with `setImmediate` between them so I/O can run.
- **"What runs on libuv's thread pool?"** File system operations, DNS lookups via `getaddrinfo`, some crypto (`pbkdf2`, `scrypt`) and zlib. The pool has 4 threads by default (`UV_THREADPOOL_SIZE`). Network sockets don't use it; they use the OS's async APIs (epoll, kqueue, IOCP). Four slow `fs` calls can therefore delay a fifth.
- **"Where do `await` and async functions fit?"** An `async` function runs synchronously until its first `await`. Each `await` schedules the rest of the function as a microtask when the awaited promise settles. So `await` never lets a timer or I/O callback run unless the awaited promise is itself waiting on one.
- **"What about the browser?"** Same task/microtask rule, plus a rendering step (style, layout, paint, with `requestAnimationFrame` callbacks just before it) that normally runs about once per display frame, between tasks. A long task blocks rendering too, which users see as jank.
- **"What's the 'close callbacks' phase?"** Node has more phases than shown here: pending callbacks (some deferred system errors), idle/prepare (internal), and close callbacks (`socket.on('close')`). They don't change the orderings tested here, so the simulator leaves them out.
