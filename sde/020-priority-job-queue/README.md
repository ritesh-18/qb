# 020 · Priority job queue

**Topic:** heaps, schedulers, background jobs · **Asked at:** Amazon, Google, Uber, Flipkart, Freshworks, Zoho

Build a background job queue: a binary heap first, then workers that pull the most urgent job, retry failures, respect dependencies and avoid starving low-priority work. Think of BullMQ, Sidekiq or a CI pipeline runner. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 020                  # your code
npm run test:solution -- 020     # the reference solution
```

**Lower priority number = more urgent** (0 runs before 5), like BullMQ and Unix `nice`.

---

## L1 · A stable binary heap

```ts
const pq = new PriorityQueue<string>();
pq.push('report', 5);
pq.push('payment', 0);
pq.push('email', 2);
pq.pop();   // 'payment'
pq.pop();   // 'email'
```

- `push(item, priority)`, `pop()` and `peek()`. `pop` and `peek` return `undefined` when empty. `size` is the number of items.
- **Stable:** items with the same priority come out in the order they were pushed.
- `push` and `pop` must be **O(log n)**. Don't sort an array on every push.
- A `NaN` priority throws a `RangeError`.

## L2 · Workers, concurrency and retries

```ts
const q = new JobQueue(async (data, { id, attempt }) => sendEmail(data), { concurrency: 2, maxAttempts: 3 });
const id = q.add({ to: 'a@x.com' }, { priority: 1 });
q.start();
await q.onIdle();
q.get(id);   // { id, data, priority, attempts, status: 'completed', result }
```

- `new JobQueue(handler, { concurrency = 1, maxAttempts = 1 })`. `concurrency` must be an integer `>= 1`, or throw a `RangeError`.
- `add(data, { priority = 0, maxAttempts })` returns a job id. Jobs don't run until `start()` is called. After that, new jobs start as soon as there's a free worker.
- At most `concurrency` jobs run at once. A free worker always takes the most urgent waiting job (stable for ties).
- If the handler rejects and the job has been attempted fewer than `maxAttempts` times, put it back in the queue. Otherwise mark it `'failed'` and keep the error.
- `get(id)` returns `{ id, data, priority, attempts, status, result?, error? }`, or `undefined` for an unknown id. Status is one of `'waiting' | 'delayed' | 'blocked' | 'running' | 'completed' | 'failed' | 'cancelled'`.
- `onIdle()` resolves when no job is waiting, delayed, blocked or running.
- `maxAttempts` must be an integer `>= 1`, or throw a `RangeError`.

## L3 · Dependencies, cancellation, delays and aging

- `add(data, { dependsOn: [id, ...] })`: the job is `'blocked'` until every dependency has `'completed'`, then it becomes waiting. If a dependency fails or is cancelled, the job is `'cancelled'`, and so are jobs that depend on it (all the way down). An unknown dependency id throws a `RangeError`.
- `cancel(id)` cancels a waiting, delayed or blocked job and returns `true` (its dependents are cancelled too). Running or finished jobs can't be cancelled: return `false`.
- `add(data, { delayMs })`: the job is `'delayed'` and joins the queue after `delayMs` (use `setTimeout`; the tests use fake timers).
- **Aging:** with `{ agingMs, now }`, a waiting job becomes more urgent the longer it waits: its effective priority is `priority - waitedMs / agingMs`. So a priority-5 job that has waited 1,000 ms with `agingMs: 100` beats a priority-0 job that just arrived.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
