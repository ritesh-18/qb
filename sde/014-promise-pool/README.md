# 014 · Concurrency-limited promise pool

**Topic:** async concurrency, backpressure · **Asked at:** Atlassian, Uber, Meesho, Zomato, CRED, most Node.js backend loops

Run many async tasks, but never more than N at a time. This is what you need when you have 10,000 S3 files to download or 5,000 rows to push to an API with a rate limit. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 014                  # your code
npm run test:solution -- 014     # the reference solution
```

A **task** is a function that returns a promise: `type Task<T> = () => Promise<T>`. A task doesn't start until you call it.

---

## L1 · Run with a concurrency limit

```ts
const urls = ['a', 'b', 'c', 'd', 'e'];
const pages = await runPool(urls.map((u) => () => fetchPage(u)), 2);
// At most 2 fetches at a time. pages[i] belongs to urls[i].
```

- `runPool(tasks, concurrency)` returns `Promise<T[]>`.
- At most `concurrency` tasks are running at any moment. When one finishes, the next one starts **straight away** (don't wait for a whole batch).
- Tasks start in input order. Results are in **input order**, not finish order.
- An empty list resolves to `[]`.
- `concurrency` must be an integer `>= 1`, or the returned promise rejects with a `RangeError`.

## L2 · Fail fast, or collect every error

- **Default (`stopOnError: true`):** when a task fails, reject with that error, and **start no new tasks**. Tasks already running may finish, but their results are ignored.
- A task that throws synchronously (instead of returning a rejected promise) counts as a failure in the same way.
- **`runPool(tasks, n, { stopOnError: false })`:** run every task. If any failed, reject with an `AggregateError` whose `errors` are the failures **in input order**. If none failed, resolve with the results.
- **`runPoolSettled(tasks, n)`:** like `Promise.allSettled`, with a limit. Resolve with one `{ status: 'fulfilled', value }` or `{ status: 'rejected', reason }` per task, in input order. It never rejects.

## L3 · A long-lived pool: `PromisePool`

```ts
const pool = new PromisePool<number>({ concurrency: 4, signal, onProgress });
const result = await pool.add(() => work());
```

- `add(task)` queues the task and returns a promise for **that task's** result. Tasks can be added at any time.
- `running` and `pending` (queued, not started) are read-only counts.
- `pause()` stops new tasks from starting. Running tasks continue. `resume()` starts queued tasks again.
- `onProgress({ completed, failed, running, pending })` is called once after each task settles, before its promise settles. `completed` counts successes and failures together.
- `onIdle()` resolves when nothing is running and nothing is queued (straight away if that's already true).
- `signal`: when it aborts, every **queued** task's promise rejects with `AbortError` and those tasks never start. Running tasks finish normally. `add` after the abort rejects with `AbortError`.
- `concurrency` must be an integer `>= 1`, or the constructor throws a `RangeError`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
