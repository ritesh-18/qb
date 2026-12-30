# 020 · Priority job queue: Solution and analysis

## Why interviewers ask this

- **The binary heap is a must-know data structure**, and many candidates have only used one through a library. Writing `siftUp` and `siftDown` from scratch, and making the heap stable, is a common screening task.
- **Job queues are everywhere in backend systems.** Payments before newsletters, retries for flaky jobs, "deploy only after build and test pass", "send the reminder in 24 hours". BullMQ, Sidekiq, Celery, Temporal and every CI system have these features.
- **Starvation is the classic scheduler problem.** If urgent jobs keep coming, low-priority jobs never run. Interviewers want to hear "aging" and see you implement it without making every operation O(n).

**At SDE-2 level, they expect you to:** write a correct heap with tie-breaking, build a worker loop with a concurrency limit and retries, model dependencies as a graph, and explain aging and the lazy-deletion trick for cancellation.

## The key idea

**The heap.** A complete binary tree stored in an array. The parent of `i` is `(i - 1) >> 1`; its children are `2i + 1` and `2i + 2`. The smallest key is always at index 0.

```
push: add at the end, then swap upward while smaller than the parent   (siftUp)
pop:  take index 0, move the last item to index 0, swap downward       (siftDown)
      with the smaller child while bigger than it
```

A heap isn't stable by itself: two jobs with priority 2 can come out in either order. Fix it by comparing `(priority, seq)`, where `seq` is an insertion counter.

**Aging without re-sorting.** The rule is "effective priority = `priority - waited / agingMs`". Waited time keeps growing, so it looks like you'd have to update every key all the time. But compare two jobs `a` and `b` at time `now`:

```
priority_a - (now - t_a)/A   <   priority_b - (now - t_b)/A
⇔  priority_a + t_a/A        <   priority_b + t_b/A          (now cancels out)
```

Every waiting job ages at the same rate, so the ranking never changes over time. Use the fixed key `priority + enqueuedAt / agingMs` and the ordinary heap does aging for free. Mentioning this in an interview is a strong signal.

**Dependencies** form a graph. Each job keeps `waitingOn` (the dependencies not yet done) and `dependents` (who to tell when it finishes). When a job completes, remove it from each dependent's `waitingOn`, and when that set becomes empty, the dependent joins the heap. This is Kahn's algorithm for topological order, run incrementally.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Stable binary heap | `(key, seq)` comparison. O(log n) push and pop. |
| L2 | Workers, concurrency, retries | The heap holds job ids. `pump()` starts jobs while workers are free. A failed attempt goes back into the heap. |
| L3 | Dependencies, cancel, delays, aging | Graph edges per job. **Lazy deletion** for cancel. `setTimeout` for delays. A time-invariant aging key. |

### Lazy deletion for cancel

Removing an arbitrary item from a binary heap needs its index, which means tracking positions on every swap. Instead, cancel just sets `status = 'cancelled'`, and `pump()` skips any popped job that isn't `'waiting'`. The heap might hold a few dead entries, but each is popped and dropped once. Dijkstra's algorithm implementations use the same trick.

### Cascading cancellation

If `migrate` fails, `deploy` must not run, and neither should `notify`, which depends on `deploy`. `finish()` walks the dependents recursively and cancels every blocked one. Without this, those jobs stay `'blocked'` for ever and `onIdle()` never resolves.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
private less(a: HeapNode<T>, b: HeapNode<T>): boolean {
  return a.key < b.key || (a.key === b.key && a.seq < b.seq);     // stable
}

private siftDown(i: number): void {
  const h = this.heap;
  for (;;) {
    const l = 2 * i + 1, r = l + 1;
    let best = i;
    if (l < h.length && this.less(h[l]!, h[best]!)) best = l;
    if (r < h.length && this.less(h[r]!, h[best]!)) best = r;
    if (best === i) return;
    [h[i], h[best]] = [h[best]!, h[i]!];
    i = best;
  }
}
```

```ts
private makeReady(job: Job<T, R>): void {
  job.status = 'waiting';
  const key = this.agingMs === undefined ? job.priority : job.priority + this.now() / this.agingMs;
  this.ready.push(job.id, key);
  this.pump();
}

private pump(): void {
  if (!this.started) return;
  while (this.running < this.concurrency && this.ready.size > 0) {
    const job = this.jobs.get(this.ready.pop()!)!;
    if (job.status !== 'waiting') continue;          // lazily deleted (cancelled)
    void this.run(job);
  }
  this.notifyIdle();
}

private finish(job: Job<T, R>, status: 'completed' | 'failed' | 'cancelled'): void {
  job.status = status;
  for (const depId of job.dependents) {
    const child = this.jobs.get(depId)!;
    if (child.status !== 'blocked') continue;
    if (status === 'completed') {
      child.waitingOn.delete(job.id);
      if (child.waitingOn.size === 0) this.makeReady(child);
    } else {
      this.finish(child, 'cancelled');               // cascade
    }
  }
  this.notifyIdle();
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `PriorityQueue.push`, `pop` | O(log n) | `peek` is O(1). |
| `JobQueue.add` | O(log n + d) | `d` = number of dependencies. |
| Starting a job | O(log n) amortised | Plus skipped (cancelled) entries, each popped once. |
| `cancel` | O(1) + cascade | The cascade visits each dependent once. |
| Finishing a job | O(dependents × log n) | |
| `onIdle` check | O(n) | Simple scan. Keep counters per status to make it O(1). |
| Space | O(n + edges) | |

## Common mistakes

1. **Sorting an array on every push.** O(n log n) per push, and it fails the 100k performance test.
2. **An unstable heap.** Jobs with the same priority run in a random order, which looks like a bug to users ("I submitted first").
3. **Off-by-one in the child or parent index.** `(i - 1) >> 1` for the parent, `2i + 1` and `2i + 2` for the children.
4. **In `siftDown`, comparing only with the left child**, or swapping with the bigger child instead of the smaller one.
5. **Recomputing aged priorities on every pop** by scanning all jobs. O(n) per pop. Use the time-invariant key.
6. **Forgetting to cancel dependents** of a failed job. They stay blocked for ever and `onIdle` never resolves.
7. **Retrying immediately in a tight loop.** Real queues add a backoff delay between attempts (question 012).

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| lowest number first | Basic heap order. |
| ties in insertion order | Stability (mistake 2). |
| empty heap, size | Edge cases. |
| `NaN` priority | Validation. `NaN` compares false with everything and would corrupt the heap. |
| 100k push/pop, sorted | O(log n) operations (mistake 1) and correct sifting (mistakes 3 and 4). |
| runs by priority once started | Workers use the heap, and nothing runs before `start()`. |
| results and status | Job bookkeeping. |
| concurrency limit | Never more than N jobs at once. |
| retries then fails | `maxAttempts` per queue and per job, and the error is kept. |
| option validation | Errors with specific types. |
| dependencies | A high-priority job still waits for its dependencies. |
| failure cascades | Mistake 6. |
| cancel | Only waiting jobs, lazy deletion, and status. |
| delayed jobs | Fake timers, exact boundary at 999 and 1000 ms. |
| aging | An old low-priority job wins with aging and loses without it. |

## How to test

```bash
cd practice/sde
npm test -- 020
npx vitest 020                  # watch mode
npx vitest run 020 -t "L2"      # one level
npm run test:solution -- 020
```

## Follow-up questions to expect

- **"How do you make the queue survive a restart?"** Store jobs in a database or Redis. BullMQ keeps waiting jobs in a Redis sorted set (score = priority and timestamp), and workers move a job to an "active" list atomically with a Lua script. In Postgres, workers use `SELECT ... ORDER BY priority, id FOR UPDATE SKIP LOCKED LIMIT 1`.
- **"A worker crashes in the middle of a job. Now what?"** Give each running job a lease with a heartbeat. If the heartbeat stops, another worker takes the job (the same idea as the visibility timeout in question 019). This means a job can run twice, so handlers must be idempotent.
- **"How do you detect cycles in dependencies?"** In this API, a job can only depend on jobs that already exist, so cycles are impossible. If dependencies can be added later, run a DFS (or Kahn's algorithm) when adding an edge and reject edges that create a cycle.
- **"Strict priority vs fair sharing?"** Strict priority (this solution, without aging) can starve low-priority work. Alternatives are aging, **weighted fair queuing** (each priority class gets a share of workers, like 70/20/10), or separate worker pools per class. Kubernetes' API Priority and Fairness is a real example of the weighted approach.
- **"What about a million delayed jobs?"** One `setTimeout` per job doesn't scale and is lost on restart. Store delayed jobs in a sorted set or a heap keyed by run time, and have one loop move due jobs into the ready queue. Question 021 covers this.
