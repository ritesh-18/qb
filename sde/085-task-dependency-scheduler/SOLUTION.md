# 085 · Task scheduler with dependencies: Solution and analysis

## Why interviewers ask this

- **Topological sort is the most common graph question in backend interviews**, because real systems are full of dependency graphs: CI pipelines (GitHub Actions `needs:`), build tools (Bazel, Nx, Turborepo), Airflow DAGs, database migrations, package installs (`npm`, `apt`), Kubernetes init ordering.
- **L2 and L3 separate "knows the algorithm" from "has built a scheduler".** Simulating limited workers, finding the critical path, and deciding what happens when a task fails are the questions you face when you build or debug a real pipeline.
- **It tests async discipline.** `runAll` needs a concurrency limit, correct bookkeeping when promises settle in any order, and no "run the dependents of a failed task" bugs.

**At SDE-2 level, they expect you to:** write Kahn's algorithm from memory with cycle detection, explain levels and the critical path, and write a correct promise-based runner with a concurrency limit, explaining how failures propagate.

## The key idea

**Kahn's algorithm**: count each task's unfinished dependencies (its *in-degree*). Tasks at zero are ready. Take one, and decrement every task that depends on it. Anything that reaches zero becomes ready.

```
 install(2) ──► lint(1) ─────────────┐
     │                               ▼
     └────────► build(3) ──► test(2) ──► deploy(1)

 in-degree: install 0, lint 1, build 1, test 1, deploy 2
 ready: [install] → [lint, build] → [build] → [test] → [deploy]
```

If tasks remain with in-degree > 0 when the ready set is empty, they're stuck in (or behind) a cycle.

The **same loop** powers everything else:

- **L2 simulate:** the loop, but "take a ready task" only happens when a worker is free, and "finish" happens at the task's end time.
- **L3 critical path:** walk tasks in topological order, and compute `finish(t) = duration(t) + max(finish(dep))`. The largest finish is the critical path length.
- **L3 runAll:** the loop driven by promise callbacks instead of a `for` loop.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | topological order, validation | Kahn's algorithm with a ready queue ordered by input position, for deterministic output. Cycles are reported with the stuck ids. |
| L2 | levels, `maxWorkers` simulation | Levels = longest path in edges. Simulation is a discrete-event loop: finish, then start, then jump to the next end time. |
| L3 | critical path, real async runner | Dynamic programming over the topological order. The runner "pumps" ready tasks into free slots whenever something settles, and marks downstream tasks `skipped` on failure. |

### Why order the ready set?

Plain Kahn's algorithm with a queue gives *a* valid order, but which one depends on how the edges were built. Tests, logs and CI output are easier to reason about when the order is deterministic. A min-heap keyed by input position does it in O(log n). This solution uses a sorted array with binary search, which is simpler and fine for interview sizes.

### Levels vs simulation

`levels` assumes infinite workers and unit time, which is how GitHub Actions draws a pipeline. `simulate` is closer to reality: with 2 runners, `build` and `lint` overlap, but `test` must wait for `build`. Greedy "start whatever is ready" isn't always optimal (optimal scheduling with limited workers is NP-hard in general), but it's what real schedulers do. A common improvement is to prefer tasks on the critical path.

### Failure policy

When `build` fails, `test` and `deploy` can never run, but `docs` (which only needs `install`) can. Marking all transitive dependents `skipped` up front means:

- they're never started, even if another of their dependencies finishes later, and
- the final count reaches `n`, so `runAll` resolves.

Real systems offer options here: fail-fast (cancel everything), continue (this solution), or retry the failed task first.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function topoOrder(tasks: Task[]): string[] {
  const g = buildGraph(tasks);                       // validates ids and deps
  const indegree = new Map(g.ids.map((id) => [id, g.deps.get(id)!.length]));
  const ready = new ReadyQueue(g);                    // ordered by input index
  for (const id of g.ids) if (indegree.get(id) === 0) ready.push(id);
  const order: string[] = [];
  for (let id = ready.shift(); id !== undefined; id = ready.shift()) {
    order.push(id);
    for (const next of g.dependents.get(id)!) {
      indegree.set(next, indegree.get(next)! - 1);
      if (indegree.get(next) === 0) ready.push(next);
    }
  }
  if (order.length !== g.ids.length) throw new CycleError(g.ids.filter((id) => indegree.get(id)! > 0));
  return order;
}

// runAll: start ready work whenever a slot frees up
const pump = () => {
  while (active < concurrency && ready.size > 0) {
    const id = ready.shift()!;
    if (status[id]) continue;                          // skipped while waiting
    active++;
    Promise.resolve().then(() => run(id)).then(
      () => { status[id] = 'succeeded'; /* decrement dependents, push newly ready */ },
      (err) => { status[id] = 'failed'; errors[id] = err; skipDownstream(id); },
    ).finally(() => { active--; settled++; pump(); });
  }
  if (settled === g.ids.length) resolve({ status, errors });
};
```

`Promise.resolve().then(() => run(id))` turns a synchronous throw inside `run` into a rejection, so it's handled like any other failure.

## Complexity

Let `V` be the number of tasks and `E` the number of dependency edges.

| Operation | Time | Notes |
| --- | --- | --- |
| `topoOrder`, `levels`, `criticalPath` | O((V + E) + V log V) | The log factor is the ordered ready set (a heap). This solution's sorted array is O(V) per insert in the worst case. |
| `simulate` | O((V + E) · log V + V · W) | Each event scans the `W` running tasks. A min-heap of end times makes it O(log W). |
| `runAll` | O(V + E) bookkeeping | Plus the time the tasks take. |
| Space | O(V + E) | |

## Common mistakes

1. **DFS-based topo sort without three colours.** Using one `visited` set can't tell "finished" from "on the current path", so cycles go undetected or valid graphs are reported as cycles.
2. **Ignoring unknown dependencies.** A typo in `deps` makes a task silently never run (its in-degree never reaches 0).
3. **Starting dependents of a failed task** because the failure path still decrements in-degrees.
4. **`runAll` never resolving** when tasks are skipped, because "done" only counts tasks that actually ran.
5. **Breaking the concurrency limit** by starting the next task before decrementing `active`, or by not calling `pump` after a failure.
6. **Simulation that starts new tasks before finishing those ending at the same moment.** Then a task that could start at time 5 starts later, or runs on a worker that's still "busy".
7. **Treating levels as the real schedule.** Levels ignore durations and worker limits. The critical path and simulation don't.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| orders a pipeline | The basic contract. |
| ties by input order, empty list | Deterministic output when dependencies come later in the list. |
| CycleError with stuck ids | Cycle detection, including tasks blocked behind the cycle and self-loops. |
| unknown dependency, duplicate id | Mistake 2 and input validation. |
| levels | Longest chain, not shortest. `deploy` is level 3 even though `lint` is level 1. |
| one worker | Sequential schedule and exact start/end times. |
| two workers | Overlap, lowest free worker, waiting for dependencies. |
| maxWorkers cap | The limit holds at every moment, and invalid input is rejected. |
| simulate reports cycles | Validation is shared. |
| criticalPath | Path and length, empty and single-task cases. |
| critical path = makespan with unlimited workers | Ties the two L3/L2 ideas together. |
| runAll order | Dependencies respected when run for real. |
| failure skips downstream | Mistakes 3 and 4, and independent tasks continue. |
| concurrency limit | Mistake 5, with real (1 ms) async work. |
| synchronous throw | `run` that throws instead of rejecting. |

## How to test

```bash
cd practice/sde
npm test -- 085
npx vitest 085                  # watch mode
npx vitest run 085 -t "L2"      # one level
npm run test:solution -- 085
```

## Follow-up questions to expect

- **"Workers are on different machines."** Put ready tasks on a queue (SQS, Redis, Kafka). A coordinator owns the in-degree counts and the graph state in a database. Workers pull tasks and report results. Airflow, Temporal and Argo Workflows all follow this shape.
- **"A worker dies mid-task."** Give each running task a lease (heartbeat with a timeout). If the lease expires, put the task back on the queue. This means tasks may run twice, so they must be idempotent (safe to repeat).
- **"Only rebuild what changed."** Hash each task's inputs (source files plus dependency outputs). If the hash matches a cached result, skip it and reuse the output. This is how Bazel, Nx and Turborepo get fast incremental builds.
- **"Retries?"** Retry the failed task with exponential backoff before declaring it failed, and only then skip dependents. Make the retry count per task configurable.
- **"Which tasks should go first when workers are limited?"** Prioritise tasks with the longest remaining path to the end (critical-path-first, also called HLFET). It's a simple heuristic that usually beats input order.
- **"The graph has 10 million tasks."** Stream it: keep in-degree counts in a compact array indexed by integer id, store edges in a CSR (compressed) layout, and don't materialise per-task objects. Detect cycles with the same Kahn count check.
