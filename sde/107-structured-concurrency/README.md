# 107 · Structured Concurrency (Task Groups)

**Topic:** concurrency, cancellation, error handling · **Asked at:** backend loops on reliability (Uber, Stripe, Swiggy, Zomato fan-out APIs), and teams moving to Java 21 virtual threads, Kotlin coroutines or Python `asyncio.TaskGroup`

Build a `TaskGroup`: a scope that starts concurrent tasks and **does not finish until every one of them has finished**. No task can outlive the scope that started it. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 107                  # your code
npm run test:solution -- 107     # the reference solution
```

---

## L1 · Run, spawn, wait for all

```ts
const total = await TaskGroup.run(async (group) => {
  const user = group.spawn((signal) => fetchUser(signal));
  const orders = group.spawn((signal) => fetchOrders(signal));
  return { user: await user, orders: await orders };
});
```

- `TaskGroup.run(body, options?)` creates a group, calls `body(group)`, and returns a promise of the body's return value.
- The promise settles **only after the body and every spawned task have settled**, even tasks the body never awaited, and tasks spawned later by other tasks.
- `group.spawn(task)` calls `task(group.signal)` **immediately** (synchronously, like calling an async function) and returns a promise of its result. A task may return a value or a promise, and may throw.
- `group.signal` is the group's `AbortSignal`. It's passed to every task, and stays un-aborted when everything succeeds.
- Calling `spawn` after `run` has settled throws an `Error` whose message contains `closed`.
- The constructor is private. Groups are only created by `TaskGroup.run` (and `subgroup` in L3).

## L2 · Fail fast, cancel siblings, collect errors

- The body counts as a task. When any task (or the body) throws or rejects **for the first time**:
  - abort `group.signal` with `new CancelledError('task-failed', { cause: error })`,
  - keep waiting until every other task has settled (tasks that ignore the signal are still awaited),
  - then reject `run` with a `TaskGroupError` (a subclass of `AggregateError`) whose `errors` lists the real failures, in the order they happened.
- After the group is cancelled, a rejection that is a `CancelledError`, or any `Error` whose `name` is `'AbortError'`, is a **cancellation**, not a failure, and is left out of `errors`. Any other error thrown during cancellation is still a real failure and is included.
- The promise returned by `spawn` rejects with that task's own error, so the body can `await` it. Not awaiting it must not cause an unhandled rejection.

## L3 · Timeouts, outer signals, nesting, cleanup

- `options.timeoutMs`: when the time runs out, cancel the group with `CancelledError('timeout')`. Clear the timer when the group finishes early.
- `options.signal`: when this outer `AbortSignal` aborts (or is already aborted), cancel the group with `CancelledError('aborted', { cause: outerSignal.reason })`.
- If the group was cancelled and there were **no** real failures, `run` rejects with the `CancelledError` that cancelled it (the value of `group.signal.reason`). A cancelled group never resolves with a value.
- `group.subgroup(body, { timeoutMs? })` runs a nested group as a task of this group:
  - cancelling the parent cancels the child with `CancelledError('parent-cancelled')`,
  - if the child fails (including its own timeout), the parent sees that as a failed task: the child's rejection goes into the parent's `errors`, and the parent's other tasks are cancelled.
- `group.defer(cleanup)` registers a cleanup function (sync or async). Cleanups run **after every task has settled**, last registered first, whether the group succeeded, failed or was cancelled. An error thrown by a cleanup is added to `errors` (so a successful group with a failing cleanup rejects with `TaskGroupError`).

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
