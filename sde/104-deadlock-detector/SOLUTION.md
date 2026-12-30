# 104 · Lock Manager with Deadlock Detection: Solution and analysis

## Why interviewers ask this

- **Deadlock is the classic concurrency failure**, and every backend engineer meets it eventually, usually as `ERROR: deadlock detected` from PostgreSQL or `Deadlock found when trying to get lock; try restarting transaction` from MySQL. This question checks whether you understand what the database is doing when it prints that message.
- **It combines three skills:** async coordination (wait queues), graph algorithms (cycle detection with DFS), and policy decisions (which transaction to sacrifice, how to treat readers and writers fairly).
- **It leads naturally into design discussion:** prevention versus detection, timeouts versus graphs, and what changes in a distributed database.

**At SDE-2 level, they expect you to:** build the exclusive lock queue, maintain or compute the wait-for graph, find a cycle with DFS, pick a sensible victim, and explain shared/exclusive locks and the upgrade deadlock. You should also know the four conditions for deadlock and the usual ways to prevent it in application code (lock ordering).

## The key idea

A **wait-for graph** has one node per transaction and an edge `A → B` when A is waiting for something B holds (or B is ahead of A in the queue for it). A **deadlock is exactly a cycle** in this graph:

```
 T1 holds A, wants B          T1 ──waits for──► T2
 T2 holds B, wants C          ▲                 │
 T3 holds C, wants A          │                 ▼
                              T3 ◄──waits for── (T2 waits for T3)

 cycle: T3 → T1 → T2 → T3
```

Nobody in a cycle can ever proceed on their own. Someone must be aborted.

Two observations make the implementation simple:

1. **Compute edges from the current state** (holders and queues) instead of storing the graph. Then the graph is always correct after grants, releases, timeouts and aborts.
2. **Only check when a request starts waiting.** That's the only moment new edges appear, and they all leave the requester. So any new cycle must pass through the requester, and one DFS starting there is enough.

### Which victim?

The usual choices are the youngest transaction (it has done the least work, so aborting it wastes the least), the one holding the fewest locks, or the one that closed the cycle. This solution uses the **youngest**, measured by when the manager first saw it. Many textbook schemes (wait-die, wound-wait) also use age, because always aborting the youngest means the oldest transaction eventually finishes. That prevents starvation, as long as a restarted transaction keeps its original age.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Exclusive locks, FIFO queue, `releaseAll` | Per resource: a holders map and a queue of pending requests. One pending request per transaction. `pump()` grants from the front. |
| L2 | Wait-for graph, cycle detection, youngest victim | Edges computed on demand from holders and queued requests ahead. DFS from the requester. Abort = cancel the pending request and release all locks. |
| L3 | S/X modes, upgrades, timeouts, cycle path | Compatibility check. No barging past the queue. Upgrades go to the front. Timeouts remove the request and re-run `pump()`. |

### The upgrade deadlock

Two readers both hold `S` on a row, and both want to upgrade to `X` to write it. Each waits for the other to drop its `S`. Neither will. This is one of the most common real deadlocks, typically from code that does `SELECT` and then `UPDATE` on the same row in two concurrent transactions. Databases handle it with detection (as here) or by having you take the stronger lock up front with `SELECT ... FOR UPDATE`.

### Why no barging?

If new `S` requests were granted while an `X` request waited, a steady stream of readers would keep the writer waiting forever (**writer starvation**). Making new requests queue behind any waiter fixes that. The cost: a new reader waits even though it's compatible with the current readers. The edge from that reader to the waiting writer is why the wait-for graph includes "requests ahead in the queue".

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
/** Who `tx` waits for: incompatible holders, plus incompatible requests ahead of it (FIFO). */
private edges(tx: string): string[] {
  const req = this.waiting.get(tx);
  if (!req) return [];
  const st = this.locks.get(req.resource)!;
  const out = new Set<string>();
  for (const [h, m] of st.holders) if (h !== tx && !compatible(m, req.mode)) out.add(h);
  for (const r of st.queue) {
    if (r === req) break;
    if (r.tx !== tx && !compatible(r.mode, req.mode)) out.add(r.tx);
  }
  return [...out].sort();
}

private findCycle(start: string): string[] | null {
  const path: string[] = [];
  const visited = new Set<string>();
  const dfs = (node: string): boolean => {
    path.push(node);
    visited.add(node);
    for (const next of this.edges(node)) {
      if (next === start) return true;               // back to the requester: cycle
      if (!visited.has(next) && dfs(next)) return true;
    }
    path.pop();
    return false;
  };
  return dfs(start) ? path : null;
}

private resolveDeadlocks(tx: string): void {
  while (this.waiting.has(tx)) {
    const cycle = this.findCycle(tx);
    if (!cycle) return;
    const victim = cycle.reduce((a, b) => (this.birth.get(b)! > this.birth.get(a)! ? b : a));
    this.abort(victim, new DeadlockError(victim, cycle));   // cancel its wait, release its locks
  }
}

private pump(resource: string): void {
  const st = this.locks.get(resource);
  if (!st) return;
  while (st.queue.length > 0) {
    const head = st.queue[0]!;
    const ok = head.upgrade
      ? st.holders.size === 1 && st.holders.has(head.tx)
      : this.compatibleWithHolders(st, head.tx, head.mode);
    if (!ok) break;
    st.queue.shift();
    this.waiting.delete(head.tx);
    if (head.timer !== undefined) clearTimeout(head.timer);
    this.grant(st, head.tx, resource, head.mode);
    head.resolve();
  }
}
```

## The same problem with real threads (Java and Go)

| Concern | This JavaScript version | Java | Go |
| --- | --- | --- | --- |
| What "waiting" is | A pending promise. The event loop keeps running other tasks. | A blocked thread in `lock()`. It uses a whole thread (or a parked virtual thread). | A parked goroutine in `Mutex.Lock()`. |
| Protecting the lock table | Nothing needed: each method runs without interruption. | The lock table itself needs a lock (or a `ConcurrentHashMap` and per-resource locks). Database lock managers use latches (short internal locks) per hash bucket. | Same: a `sync.Mutex` around the table, or sharded tables. |
| Built-in detection | None. | None for `ReentrantLock`. But `ThreadMXBean.findDeadlockedThreads()` finds cycles among threads blocked on monitors and ownable synchronizers, and `jstack` prints "Found one Java-level deadlock". | Only the global case: if **every** goroutine is blocked, the runtime crashes with `fatal error: all goroutines are asleep - deadlock!`. A partial deadlock is not detected. |
| Timeouts | `setTimeout`, then remove the request. | `tryLock(timeout, unit)` returns `false`. | No `Lock` with timeout; use `TryLock`, or a channel used as a lock with `select` and a timer, or `context`. |
| Shared/exclusive | Modes in the lock manager. | `ReentrantReadWriteLock` (no upgrade: a thread holding the read lock that asks for the write lock deadlocks itself), `StampedLock` (has `tryConvertToWriteLock`). | `sync.RWMutex` (no upgrade either; a pending writer blocks new readers, which is the same no-barging rule as here). |

The key difference: in Java and Go, a deadlock among application threads usually just hangs, and you find it with a thread dump. Databases are different. They run exactly this kind of lock manager internally and check the wait-for graph, so they can break the deadlock and return an error. PostgreSQL waits `deadlock_timeout` (1 second by default) before running its check, so it doesn't pay for detection on every short wait. InnoDB checks on every wait by default, and you can turn that off on very busy systems and rely on `innodb_lock_wait_timeout` instead.

## Complexity

Let `n` be the number of waiting transactions and `e` the number of wait-for edges.

| Operation | Time | Notes |
| --- | --- | --- |
| `acquire` (granted at once) | O(holders) | Compatibility check. |
| `acquire` (must wait) | O(n + e) | One DFS from the requester, plus queue scans to build edges. |
| `release`, `pump` | O(granted + holders) per resource | |
| `releaseAll` | O(locks held × cost of pump) | |
| `waitForGraph` | O(n + e) | |
| Space | O(locks + waiting requests) | No stored graph. |

## Common mistakes

1. **Storing the graph and forgetting to update it** after grants, timeouts or aborts. Stale edges give false deadlocks; missing edges hide real ones. Computing edges from the current state avoids the whole class of bugs.
2. **Only adding edges to holders.** With FIFO queues, a request also waits for incompatible requests ahead of it. Leaving those out misses deadlocks that involve queued writers.
3. **Aborting the victim without releasing its locks.** The cycle stays, and everyone still waits.
4. **Letting new readers barge past a waiting writer.** Writers starve. The test "a reader does not barge past a waiting writer" catches it.
5. **Putting an upgrade at the back of the queue.** It then waits for requests that are waiting for its own `S` lock, which creates deadlocks out of nothing.
6. **Forgetting to re-run `pump()` when a waiting request leaves** (timeout or abort). Requests behind it that could now be granted stay stuck.
7. **Not clearing the timeout when a lock is granted.** The timer later fires and "times out" a request that already succeeded.
8. **Assuming the victim is always the requester.** The youngest transaction in the cycle may be one that started waiting earlier.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| grant, wait, release hands over | Core queue behaviour. |
| FIFO order | Fairness among waiters. |
| re-entrant acquire, release errors | Edge cases and error types. |
| only one pending request per transaction | Models a blocked thread; keeps the graph well-defined. |
| `releaseAll` cancels and frees | Abort semantics used by the deadlock handler. |
| wait-for graph from holders and the queue | Mistake 2. |
| two-transaction deadlock, requester is the victim | The basic detection path. |
| victim is an older waiter, not the requester | Mistake 8, and mistake 3 (the requester must then be granted). |
| three-way cycle, and the remaining wait chain | Longer cycles; after abort, the leftover chain is not a deadlock. |
| no false positives for a wait chain | Detection must not abort anyone without a cycle. |
| shared versus exclusive | Mode compatibility. |
| no barging | Mistake 4, checked through the graph too. |
| upgrades, immediate and waiting | Upgrade rules (mistake 5). |
| two readers upgrading | The classic upgrade deadlock, and its cycle. |
| cycle path and message | The reporting format: requester first, wait-for order. |
| timeout rejects and unblocks later waiters | Mistake 6. |
| granted lock cancels its timeout | Mistake 7. |

## How to test

```bash
cd practice/sde
npm test -- 104
npx vitest 104                  # watch mode
npx vitest run 104 -t "L2"      # one level
npm run test:solution -- 104
```

Each test builds the exact deadlock it wants by calling `acquire` in a fixed order. Nothing depends on timing, except the timeout tests, which use fake timers.

## Follow-up questions to expect

- **"What are the conditions for a deadlock, and how do you prevent one?"** The four Coffman conditions: mutual exclusion, hold and wait, no preemption, and circular wait. Break any one. In application code, the usual fix is to break circular wait with a **global lock order** (for example, always lock accounts in ascending id order), or to take all locks at once.
- **"Detection or timeouts?"** Timeouts are simple and also catch slow holders, but they can abort transactions that were only waiting a long time, and choosing the value is hard. Detection is precise but costs a graph search. Databases often use both: PostgreSQL checks the graph only after a wait has lasted `deadlock_timeout`.
- **"How does this work in a distributed database?"** The graph is spread across nodes. Options: send local edges to a central detector, use edge-chasing probes that follow wait-for edges across nodes, or avoid detection with wait-die or wound-wait (decide by timestamp at the moment you would wait). CockroachDB, for example, has transactions push each other based on priority, which resolves deadlocks without a global graph.
- **"The client got a deadlock error. What should it do?"** Retry the whole transaction from the start, with a small random backoff. The victim's work was rolled back, so a retry is safe as long as the transaction has no outside side effects. ORMs and frameworks often have a "retry on deadlock" wrapper for this.
- **"How do you find deadlocks in a running Java or Go service?"** Java: take a thread dump (`jstack`, or `findDeadlockedThreads()` from a health check), which reports cycles directly. Go: send `SIGQUIT` or use `pprof`'s goroutine profile and look for goroutines blocked in `sync.Mutex.Lock` for a long time. Then fix the lock order.
