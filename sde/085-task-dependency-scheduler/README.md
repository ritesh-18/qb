# 085 · Task scheduler with dependencies

**Topic:** graphs, topological sort, scheduling, async concurrency · **Asked at:** Google, Amazon, Uber, Databricks, Swiggy

Given tasks that depend on other tasks (a CI pipeline, a build, a data job), work out an order to run them, simulate running them on a limited number of workers, and actually run them with failure handling. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 085                # your code
npm run test:solution -- 085   # the reference solution
```

```ts
interface Task { id: string; deps?: string[]; duration?: number }   // duration defaults to 1
```

Every function validates its input the same way:

- A duplicate `id` throws an `Error` whose message contains `duplicate`.
- A dependency on an id that isn't in the list throws an `Error` whose message contains `unknown dependency`.
- A cycle throws `CycleError` (exported). Its `ids` field lists every task that could not be ordered, in input order (the tasks in the cycle and everything that depends on them).

---

## L1 · Topological order

```ts
topoOrder([
  { id: 'c', deps: ['a'] },
  { id: 'b' },
  { id: 'a' },
]);   // ['b', 'a', 'c']
```

- `topoOrder(tasks)` returns every id, each after all of its dependencies.
- When several tasks are ready at the same time, the one that appears **first in the input** goes first. This makes the output deterministic.
- An empty list returns `[]`.

## L2 · Levels and simulated workers

- `levels(tasks)` returns `string[][]`. A task's level is the length of the longest chain of dependencies before it (tasks with no dependencies are level 0). Inside a level, ids are in input order. All tasks in one level could run in parallel.
- `simulate(tasks, { maxWorkers })` simulates running the tasks with `duration`s on `maxWorkers` workers (numbered from 0). It returns `{ makespan, schedule }`, where `schedule` is a list of `{ id, start, end, worker }` and `makespan` is when the last task ends.
  - Time starts at 0. At each moment, first finish every task that ends now, then start ready tasks (input order) on free workers (**lowest worker number first**), then jump to the next end time.
  - `schedule` is in the order tasks were started.
  - `maxWorkers` must be an integer ≥ 1, or it throws `RangeError`.

## L3 · Critical path and failure propagation

- `criticalPath(tasks)` returns `{ length, path }`: the chain of dependent tasks with the largest total duration, from first to last. With unlimited workers, `length` is the best possible makespan. On ties, prefer the task (and the dependency) that comes first. An empty list gives `{ length: 0, path: [] }`.
- `runAll(tasks, run, { concurrency? })` really runs the tasks: `run(id)` returns a promise.
  - At most `concurrency` calls are in flight at once (default: unlimited). Ready tasks start in input order.
  - A task starts only after all its dependencies **succeeded**.
  - If `run` rejects (or throws synchronously), the task is `'failed'` and its error is stored in `errors[id]`. Every task downstream of it is `'skipped'`, and `run` is **never called** for it. Independent tasks keep running.
  - Resolves with `{ status, errors }`, where `status[id]` is `'succeeded' | 'failed' | 'skipped'` for every task.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
