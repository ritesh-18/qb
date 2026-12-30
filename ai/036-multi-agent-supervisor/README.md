# 036 · Supervisor multi-agent router

**Topic:** multi-agent systems · **Why it matters:** "multi-agent" usually means one coordinator sending work to specialised workers. The hard parts are routing, stopping endless handoffs, and combining answers that disagree.

Build a supervisor that routes a task between worker agents (mock async functions) over a shared state, then supports direct handoffs, then runs workers in parallel and resolves conflicts in their results. Write your code in `src/index.ts`.

```bash
npm test -- 036
npm run test:solution -- 036
```

`FINISH`, `MaxTurnsError` and `HandoffLimitError` are given in the starter.

```ts
type SharedState = { task: string; messages: { from: string; content: string }[]; data: Record<string, unknown> };
type WorkerOutput = { content: string; data?: Record<string, unknown>; handoff?: string; confidence?: number };
type Worker = (state: SharedState) => Promise<WorkerOutput>;
type Router = (state: SharedState) => Promise<string>; // a worker name, or FINISH
```

---

## L1 · Route to a worker by the router's decision

```ts
const sup = new Supervisor({ workers: { research, writer }, router });
const { state, trace } = await sup.run('write a post about solar panels');
// trace: ['research', 'writer'], state.messages has one message per worker turn
```

- `new Supervisor({ workers, router, maxTurns? })`. Throw an `Error` containing `at least one worker` if `workers` is empty, and `reserved` if a worker is called `FINISH`.
- `run(task)` starts from `{ task, messages: [], data: {} }` and loops:
  1. Call `router(copy of state)`. If it returns `FINISH`, return `{ state, trace, handoffs }`.
  2. Look up the worker. An unknown name (including names like `toString`) throws an `Error` containing `unknown worker "<name>"`.
  3. If `maxTurns` (default 10) workers have already run, throw `MaxTurnsError`.
  4. Call `worker(copy of state)`. Append `{ from: name, content }` to `messages`, shallow-merge its `data` into `state.data` (later values win), and push the name to `trace`.
- Workers and the router get **copies** (`structuredClone`) so they can't change the shared state directly.

## L2 · Handoffs with shared state and a limit

- A worker can return `handoff: '<worker name>'`. The next turn goes **straight to that worker**, without calling the router. `handoff: FINISH` ends the run.
- A handoff to an unknown worker throws `unknown worker "<name>"` as soon as it's returned.
- Count handoffs (`handoffs` in the result). When the count goes above `maxHandoffs` (default 3), throw `HandoffLimitError`, which carries the `trace` so far. Two workers handing off to each other must not loop forever.
- Handoff turns count toward `maxTurns` too.

## L3 · Run workers in parallel, aggregate and resolve conflicts

`fanOut(task, workerNames, { strategy? })` resolves to `{ content, data, conflicts, errors }`.

- Every listed worker runs **at the same time** on `{ task, messages: [], data: {} }`. An unknown name throws `unknown worker "<name>"`; an empty list throws.
- A worker that throws doesn't stop the others. Record it in `errors` as `{ worker, error: message }`. If every worker fails, throw an `Error` containing `all workers failed`.
- `content`: the successful outputs as `[name] content`, joined with `'\n'`, in the order of `workerNames`.
- `data`: for each key set by any successful worker, collect candidates `{ worker, value, confidence }` (confidence defaults to `0.5`) in `workerNames` order.
  - If all values are equal (compare with `JSON.stringify`, so equal arrays and objects match), use that value. It's **not** a conflict.
  - Otherwise pick a value with the strategy and add `{ key, candidates, chosen }` to `conflicts`:
    - `'highest-confidence'` (default): the candidate with the highest confidence; on a tie, the earliest.
    - `'majority'`: the value most candidates agree on. On a tie in count, the group whose highest confidence is greater wins, then the group that appeared first.
    - a function `(key, candidates) => value`: your own rule.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
