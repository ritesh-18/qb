# 014 · Concurrency-limited promise pool: Solution and analysis

## Why interviewers ask this

- **`Promise.all(items.map(fetch))` is a classic production bug.** With 10,000 items it opens 10,000 sockets at once, hits rate limits, exhausts the database connection pool, or runs out of file descriptors. Every Node.js engineer eventually needs a limit. Libraries like `p-limit`, `p-map` and `p-queue` exist because of this.
- **It tests whether you understand the event loop.** JavaScript is single-threaded, but many promises can be in flight at once. You have to reason about when a slot frees up and who starts next.
- **It's small enough to write in 20 minutes** but has real edge cases: ordering, errors, synchronous throws and cancellation.

**At SDE-2 level, they expect you to:** write L1 without help, explain why results must keep input order, choose sensible error semantics, and discuss how a long-lived pool (L3) differs from a one-shot batch.

## The key idea

Start `concurrency` **workers**. Each worker loops: take the next index from a shared counter, run that task, store the result at that index, repeat.

```
tasks:    0   1   2   3   4   5   6
           \   \
worker A:  [0]----------[2]---[4]------
worker B:  [1]---[3]---------[5]--[6]--
                                    └─ results[i] is written by index, so order is kept
```

Because JavaScript runs one piece of code at a time, `const i = next++` is safe. There's no `await` between reading `next` and incrementing it, so no two workers can take the same index.

The alternative ("chunk into batches of N and `Promise.all` each batch") is slower: one slow task holds up the whole batch while the other slots sit idle. Interviewers often ask you to explain this difference.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | N workers, ordered results | Workers pull from a shared index. Write results by index. |
| L2 | Fail-fast vs collect-all, settled mode | A `stopped` flag stops workers taking new tasks. `AggregateError` for collect-all. `runPoolSettled` reuses `runPool` by wrapping each task so it never throws. |
| L3 | Long-lived `PromisePool` | A queue of jobs, each with its own `resolve` and `reject`. A `pump()` function starts jobs while slots are free and the pool isn't paused. Abort rejects the queued jobs only. |

### Fail fast: what happens to tasks already running?

You can't stop a promise once it has started, unless the task itself accepts an `AbortSignal`. So "fail fast" means: reject the overall promise now, and don't *start* anything else. The running tasks finish in the background and their results are dropped. Say this out loud in the interview: it shows you know promises aren't cancellable.

### Why wrap tasks for `runPoolSettled`?

It reuses the tested `runPool` instead of copying it. Each wrapped task turns its own outcome into `{ status, value | reason }` and never rejects, so the pool always runs to the end.

### Why a queue with `pump()` in L3?

A one-shot batch knows all its tasks up front. A long-lived pool doesn't: tasks arrive at any time (requests, messages from a queue). So the pool needs a queue, and needs to react to two events: "a task was added" and "a task finished". Both call `pump()`, which starts as many queued tasks as there are free slots. `pause()` just makes `pump()` do nothing.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export async function runPool<T>(tasks: Task<T>[], concurrency: number, options: RunPoolOptions = {}) {
  checkConcurrency(concurrency);
  const stopOnError = options.stopOnError ?? true;
  const results = new Array<T>(tasks.length);
  const errors: { index: number; error: unknown }[] = [];
  let next = 0;
  let stopped = false;

  const worker = async () => {
    while (!stopped && next < tasks.length) {
      const index = next++;
      try {
        results[index] = await tasks[index]!();     // a sync throw is caught here too
      } catch (error) {
        if (stopOnError) { stopped = true; throw error; }
        errors.push({ index, error });
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, worker));
  if (errors.length) {
    errors.sort((a, b) => a.index - b.index);
    throw new AggregateError(errors.map((e) => e.error), `${errors.length} of ${tasks.length} tasks failed`);
  }
  return results;
}
```

```ts
// PromisePool (L3)
private pump(): void {
  while (!this.paused && this.runningCount < this.concurrency && this.queue.length > 0) {
    const job = this.queue.shift()!;
    this.runningCount++;
    void this.run(job);   // run() settles the job, then calls pump() again
  }
}
```

`queue.shift()` is O(n) on a JavaScript array. For a pool that might queue 100,000 jobs, use a proper queue (a linked list or a ring buffer) so each dequeue is O(1).

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `runPool` | O(n) bookkeeping | Plus the tasks' own time. Wall-clock time is roughly total work / concurrency. |
| `PromisePool.add` | O(1) | |
| Dequeue | O(n) with `Array.shift`, O(1) with a real queue | See above. |
| Space | O(n) | Results array, or queued jobs. |

## Common mistakes

1. **Batching with `Promise.all` per chunk.** Correct concurrency limit, but slow: a single slow task blocks the next batch.
2. **`results.push(value)`** instead of `results[index] = value`. Results come back in finish order.
3. **Starting the tasks before passing them in.** `runPool(urls.map(fetch), 2)` passes promises, which are already running. That's why the API takes functions.
4. **Not catching a synchronous throw** from a task. It escapes the worker in a way the caller doesn't expect.
5. **Recursion that grows the stack.** A design where each task's `.then` starts the next one is fine. But a design that loops synchronously through tasks that resolve instantly can hit stack limits. The `while` loop with `await` avoids this.
6. **Forgetting that fail-fast can't cancel running tasks.** Then making claims in the interview that it does.
7. **Leaving `onIdle` waiters hanging** when an abort empties the queue. The solution calls `notifyIdle()` after aborting too.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| results in input order | Mistake 2. Task 0 is the slowest but its result is first. |
| never more than `concurrency` | The core guarantee, measured with an `active` counter. |
| new task starts as soon as a slot frees | Catches the batch approach (mistake 1). |
| empty list, invalid concurrency | Edge cases and validation. |
| fail fast starts no new tasks | Tasks 2 and 3 never start after task 0 fails. |
| sync throw | Mistake 4. |
| `stopOnError: false` → `AggregateError` in input order | Collect mode runs everything and orders errors by index, not by time. |
| `runPoolSettled` | One outcome per task, in order. |
| `PromisePool.add` | Per-task promises, `running` and `pending` counts. |
| pause and resume | No new task starts while paused. |
| `onProgress` and `onIdle` | Exact progress snapshots, idle after the last task. |
| abort | Queued tasks reject, running ones finish, later adds reject. |

## How to test

```bash
cd practice/sde
npm test -- 014
npx vitest 014                  # watch mode
npx vitest run 014 -t "L2"      # one level
npm run test:solution -- 014
```

## Follow-up questions to expect

- **"How do you choose the concurrency number?"** From the bottleneck: the downstream rate limit, the database pool size, or open file limits. Then measure. Little's Law helps: concurrency ≈ throughput × latency. If an API allows 50 requests per second and each takes 200 ms, about 10 in flight is enough.
- **"Concurrency limit vs rate limit?"** A concurrency limit caps how many are in flight. A rate limit caps how many start per second. Fast calls under a concurrency limit can still exceed a rate limit. Combine the pool with a token bucket (question 005) when the API has a per-second quota.
- **"Memory: what if there are 10 million tasks?"** Don't build 10 million closures up front. Take an **async iterator** as input and pull the next item only when a worker is free. That keeps memory flat. `p-map` accepts iterables for this reason.
- **"How do you add a timeout per task?"** Race each task against a timer, and pass an `AbortSignal` into the task so the underlying work (the `fetch`) really stops. Otherwise the slot is freed but the work keeps running.
- **"How would you do this across many machines?"** Use a shared queue (SQS, RabbitMQ, Kafka) and give each worker process a local concurrency limit. For a global limit, use a distributed semaphore, for example in Redis with a sorted set of lease IDs and expiry times.
