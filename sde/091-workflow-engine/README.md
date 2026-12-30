# 091 · Workflow engine

**Topic:** LLD, state machines, interpreters, durable execution · **Asked at:** Uber (Cadence), Temporal, Razorpay, Freshworks, Atlassian, Amazon (Step Functions)

Build a small workflow engine: workflows are defined as named steps with transitions, and the engine runs them, branches, runs steps in parallel, waits on timers and survives restarts. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 091                # your code
npm run test:solution -- 091   # the reference solution
```

```ts
type Ctx = Record<string, unknown>;                         // workflow data, JSON-serialisable
type Next = string | null | ((ctx: Ctx) => string | null);   // null = finished

type StepDef =
  | { type?: 'task'; run: (ctx: Ctx) => void | Promise<void>; next?: Next }   // next defaults to null
  | { type: 'parallel'; branches: string[]; next?: string | null }            // L2
  | { type: 'wait'; ms: number; next?: string | null };                       // L3

interface WorkflowDef { id: string; version?: number; start: string; steps: Record<string, StepDef> }
```

Every run returns a `RunResult`: `{ instanceId, workflowId, version, status, ctx, path, error?, failedStep?, wakeAt? }`, where `status` is `'completed' | 'failed' | 'waiting'` and `path` lists the steps that ran, in order.

---

## L1 · Define steps and transitions, then run

```ts
const engine = new WorkflowEngine();
engine.define({
  id: 'signup',
  start: 'validate',
  steps: {
    validate: { run: (ctx) => { ctx.email = String(ctx.email).toLowerCase(); }, next: 'create' },
    create:   { run: async (ctx) => { ctx.userId = 'u_1'; } },
  },
});
await engine.start('signup', { email: 'ANA@X.COM' });
// { status: 'completed', path: ['validate', 'create'], ctx: { email: 'ana@x.com', userId: 'u_1' }, version: 1, ... }
```

- `define(def)` validates the definition and throws `WorkflowError` (exported) if:
  - `start`, or any **string** `next`, names a step that doesn't exist (message contains `unknown step`),
  - the same `id` and `version` (default 1) was already defined (message contains `already defined`).
- `start(workflowId, input = {})` creates an instance with a new unique `instanceId` and runs it. Steps receive the **same** `ctx` object and change it in place. The caller's `input` must not be changed (copy it).
- Steps run one at a time. Async steps are awaited before the next one starts.
- If a step throws or rejects, the run stops: `status: 'failed'`, `failedStep` is that step, `error` is the error's message, and later steps don't run.
- Starting an unknown workflow rejects with an error containing `unknown workflow`.

## L2 · Conditional branches and parallel join

- `next` can be a function `(ctx) => stepName | null`, evaluated after the step's `run`. If it returns an unknown step, the run fails with an `error` containing `unknown step`.
- A `parallel` step starts all its `branches` (names of task steps) **at the same time** with the shared `ctx`, and waits for all of them. Then it goes to its own `next`. The branches' own `next` is ignored.
  - `path` records the parallel step, then its branches in the listed order.
  - If any branch fails, the run fails with `failedStep` = that branch (the first failing one in listed order), and `next` doesn't run.
  - `define` rejects unknown branch names (`unknown step`).
- Loops (a step pointing back to an earlier one) are allowed. To stop runaway loops, `new WorkflowEngine({ maxSteps })` (default 1000) fails a run that executes more steps than that, with an `error` containing `step limit`.

## L3 · Timers, persistence and versions

- `new WorkflowEngine({ store, now })`. `now` is an injected clock (default `Date.now`). `store` implements `WorkflowStore` (`save(id, json)`, `load(id)`, `ids()`). Export a `MemoryStore` that keeps the JSON strings in a `Map`. The default store is a new `MemoryStore`.
- **Checkpointing:** after every step, save the instance (ctx, path, status, and where to continue) to the store as JSON.
- A `wait` step pauses the run: it's added to `path`, the result has `status: 'waiting'` and `wakeAt = now() + ms`, and the instance is saved. No real timers.
- `resumeDue()` loads every instance in the store that is waiting with `wakeAt <= now()`, continues it from the step after the wait, and resolves with their results. An instance is never resumed twice.
- `get(instanceId)` returns the stored `RunResult`, or `undefined`.
- **Restarts:** a brand-new engine with the same store (and the same workflows defined again) must be able to resume waiting instances, with their `ctx` intact.
- **Versions:** `define` the same `id` with a higher `version`. `start` always uses the **highest** version. An instance keeps running on the version it started with. If that version isn't defined in the engine, `resumeDue` rejects with an error containing `not defined`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
