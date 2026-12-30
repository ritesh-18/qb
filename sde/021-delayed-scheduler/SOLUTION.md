# 021 · Timer wheel / delayed task scheduler: Solution and analysis

## Why interviewers ask this

- **Every runtime and server has one inside.** Node's timers, Netty's `HashedWheelTimer`, Kafka's purgatory for delayed requests, the Linux kernel's timer wheel, connection idle timeouts, retry delays, "send this reminder tomorrow". Knowing how they work explains things like why `setTimeout(fn, 0)` isn't instant and why `setInterval` drifts.
- **It's a data structure choice with clear trade-offs.** Sorted array, binary heap, or timer wheel: each has a different cost for add, cancel and "what's next?". Interviewers want to hear you weigh them.
- **The L3 questions are real production bugs.** Cron-like jobs that slowly drift, or that run 500 times in a row after a laptop wakes from sleep, are common.

**At SDE-2 level, they expect you to:** use a heap with tie-breaking, cancel in O(1) with lazy deletion, explain drift correction and missed-run policies, and describe a hashed timer wheel and when it beats a heap.

## The key idea

Keep tasks in a **min-heap ordered by `(dueTime, seq)`**. `tick()` pops from the top while the top is due:

```
heap top → (100, t2) (200, t3) (200, t4) (300, t1)
now = 250 → run t2, t3, t4; stop at t1 (300 > 250)
```

**Cancellation by version number (lazy deletion).** Finding and removing an entry from the middle of a heap is expensive. Instead, each task has a `version`. Cancelling or rescheduling bumps it. Heap entries remember the version they were pushed with, so an entry whose version no longer matches is stale and is thrown away when it reaches the top:

```
reschedule(t3, +200)  → t3.version 0 → 1, push (450, t3, v1)
heap still has (200, t3, v0) → popped later, version mismatch, dropped
```

**Drift correction.** A naive repeating timer does `next = runAt + interval`. Every late tick adds its delay to all future runs, so a "every 100 ms" job slowly falls behind. Planning from the slot instead (`next = scheduledAt + interval`) keeps runs locked to the grid: 100, 200, 300, however late each run was.

**Missed runs.** If the process was paused (GC, a blocked event loop, a sleeping laptop), several slots may be due at once:

```
interval 100, tick at 450: due slots 100, 200, 300, 400
skip      → run once as slot 400, skipped = 3, next = 500
catch-up  → run 100, 200, 300, 400 in order, next = 500
```

Use **skip** for jobs where only the latest result matters (refresh a cache, send a heartbeat, poll for status). Use **catch-up** when each slot matters (hourly billing aggregation, one report per day). Kubernetes CronJobs and Quartz have the same choice under different names (`startingDeadlineSeconds`, misfire instructions).

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `schedule`, `tick`, run context | Min-heap on `(due, seq)`. `tick` runs everything with `due <= now`. Injected clock. |
| L2 | `cancel`, `reschedule`, `nextDueTime`, 100k timers | Version numbers for lazy deletion. `reschedule` pushes a new entry. Clean stale entries off the top before peeking. |
| L3 | Repeating, drift correction, skip and catch-up | A repeating task re-pushes itself before calling `fn`. The next time is computed from the planned slot. |

### Why re-push *before* calling `fn`?

If `fn` cancels its own task, the cancel must see a pending task and bump its version, which invalidates the entry we just pushed. If we pushed after calling `fn`, the cancel would happen first, and then we'd schedule a new run of a cancelled task.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
tick(): number {
  const t = this.now();
  let ran = 0;
  for (;;) {
    this.dropStale();                              // pop cancelled/rescheduled entries
    const top = this.heap.peek();
    if (!top || top.due > t) break;
    this.heap.pop();
    const task = top.task;
    const scheduledAt = top.due;

    if (task.intervalMs === undefined) {           // one-off
      this.tasks.delete(task.id);
      task.active = false;
      task.fn({ scheduledAt, runAt: t, skipped: 0 });
      ran++;
      continue;
    }

    const interval = task.intervalMs;
    if (task.policy === 'skip') {
      const skipped = Math.floor((t - scheduledAt) / interval);
      const latest = scheduledAt + skipped * interval;
      task.due = latest + interval;
      this.pushEntry(task);
      task.fn({ scheduledAt: latest, runAt: t, skipped });
    } else {
      task.due = scheduledAt + interval;           // may already be due: the loop runs it again
      this.pushEntry(task);
      task.fn({ scheduledAt, runAt: t, skipped: 0 });
    }
    ran++;
  }
  return ran;
}

cancel(id: string): boolean {
  const task = this.tasks.get(id);
  if (!task) return false;
  task.active = false;
  task.version++;                                  // its heap entry is now stale
  this.tasks.delete(id);
  return true;
}
```

## Complexity

| Operation | Heap (this solution) | Hashed timer wheel |
| --- | --- | --- |
| `schedule` | O(log n) | O(1) |
| `cancel` | O(1) (lazy) | O(1) |
| `reschedule` | O(log n) | O(1) |
| `tick` running k tasks | O((k + stale) log n) | O(1) per slot + k |
| `nextDueTime` | O(1) amortised | O(slots) to find the next non-empty one |
| Space | O(n + stale entries) | O(n + slots) |

**The timer wheel.** Picture a clock face with, say, 512 slots of 1 ms each. A timer due in 37 ms goes into the list at slot `(current + 37) % 512`. Each tick moves the hand one slot and runs that slot's list. Timers further away than one rotation store a "rounds remaining" counter (hashed wheel), or go into a coarser second wheel (hierarchical wheel, like the Linux kernel and Kafka). Adding and cancelling are O(1), which matters when you have millions of short-lived timers, such as a timeout per network request. The cost: time is rounded to the slot size, and an idle wheel still ticks through empty slots. A heap is exact and simpler, so it's a better default until the timer count is huge.

## Common mistakes

1. **A sorted array with `splice` on insert.** O(n) per insert, and it fails the 100k test.
2. **Searching the heap to cancel.** O(n) per cancel. Use lazy deletion.
3. **Unstable ordering** for equal due times. Callbacks scheduled for the same moment run in a random order.
4. **Drift:** `next = runAt + interval`.
5. **Catch-up storms:** after a long pause, a catch-up job runs hundreds of times in a row. Offer `skip`, or cap the number of catch-up runs.
6. **Re-pushing a repeating task after calling `fn`.** A task that cancels itself runs again.
7. **Using real timers in tests.** An injected clock makes every boundary exact and the tests instant.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| runs once when due, not before | The `<= now` boundary at 99 and 100. |
| due-time order, FIFO ties | Heap order and stability (mistake 3). |
| late run keeps its planned time | `scheduledAt` vs `runAt`. |
| pending, zero delay | Bookkeeping and an edge case. |
| invalid delays | Validation. |
| cancelled task never runs | Lazy deletion. |
| reschedule runs once | The stale entry is ignored. |
| `nextDueTime` skips cancelled | Stale entries are cleaned before peeking. |
| cancel from inside a callback in the same tick | The version check happens at pop time. |
| 100k timers with cancellations | Mistakes 1 and 2. |
| repeats until cancelled | Basic repetition. |
| no drift with late ticks | Mistake 4. A naive version plans 310 and misses the tick at 300. |
| `skip` | One run, the latest slot, the skipped count. |
| `catch-up` | Every slot in order in one tick (mistake 5). |
| `startDelayMs` and self-cancel | Mistake 6, and validation of the interval. |

## How to test

```bash
cd practice/sde
npm test -- 021
npx vitest 021                  # watch mode
npx vitest run 021 -t "L2"      # one level
npm run test:solution -- 021
```

## Follow-up questions to expect

- **"How do you drive `tick()` in a real process?"** After each tick, call `nextDueTime()` and set **one** real `setTimeout` for that moment (clearing the previous one when an earlier task is added). That's how Node's own timers work: one OS-level timer, with lists of JavaScript timers behind it.
- **"How do you make scheduled jobs survive a restart?"** Store them with their due time in a database, indexed by due time, and have a poller pick up due rows with `FOR UPDATE SKIP LOCKED`. Or use Redis: a sorted set with the due time as the score, and `ZRANGEBYSCORE` to fetch due jobs. BullMQ's delayed jobs and Sidekiq's scheduled set work this way.
- **"Several servers run the scheduler. How do you avoid running a job twice?"** Elect one leader to run schedules (with a lease in etcd, ZooKeeper or a database), or let every server try but claim each run with a unique key such as `jobId + scheduledAt` (an insert with a unique constraint). The second approach also gives you idempotency if a run is retried.
- **"Why is `setTimeout(fn, 0)` not immediate?"** The callback waits for the current code and all microtasks to finish, then for the timers phase of the event loop. Browsers also clamp nested timers to at least 4 ms. Timer callbacks can always run late; they never run early.
- **"How would you support cron expressions?"** Replace the fixed interval with a function `next(afterTime) → time` computed from the cron expression (question 022). The scheduler logic stays the same: after each run, push the next time.
