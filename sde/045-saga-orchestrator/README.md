# 045 · Saga orchestrator

**Topic:** distributed transactions, microservices, failure handling · **Asked at:** system design and backend rounds at MakeMyTrip, Swiggy, Flipkart, Uber, Amazon, and travel or payments companies that book across several services

A **saga** replaces one big distributed transaction with a sequence of local steps. Each step has a **compensation** that undoes it. If step 3 fails, the orchestrator runs the compensations for steps 2 and 1. Think of booking a trip: reserve a seat, charge the card, issue the ticket. If ticketing fails, refund the card and release the seat. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 045                # your code
npm run test:solution -- 045   # the reference solution
```

---

## L1 · Run steps in order

```ts
const saga = new Saga<Ctx>([
  { name: 'reserve', action: async (ctx) => { ctx.seat = await inventory.reserve(); } },
  { name: 'charge',  action: async (ctx) => { ctx.paymentId = await payments.charge(); } },
]);
const result = await saga.run({});
// { status: 'completed', completedSteps: ['reserve', 'charge'], compensatedSteps: [], compensationFailures: [] }
```

- `new Saga(steps, options?)`. Step names must be unique, otherwise the constructor throws an `Error` containing `duplicate`.
- `run(ctx)` awaits each step's `action(ctx)` one after another. All steps receive the **same** `ctx` object, so a step can read what an earlier step stored.
- On success it resolves to a `SagaResult` with `status: 'completed'`, `completedSteps` (names, in order), and empty `compensatedSteps` and `compensationFailures` arrays.
- If an action throws, the later steps don't run. `run` still **resolves** (it doesn't reject) with `failedStep` set to the step's name, `error` set to what was thrown, and `completedSteps` listing the steps that finished before it. The status is decided at L2.

## L2 · Compensations

- Steps can have `compensate(ctx)`. When a step fails, call `compensate` for each **completed** step in **reverse** order. The failed step itself isn't compensated (its action didn't finish). Steps without `compensate` are skipped.
- `compensatedSteps` lists the steps whose compensation ran successfully, in the order they ran.
- If every compensation succeeds, `status` is `'compensated'`.
- If a compensation throws, record the step name in `compensationFailures`, **keep going** with the remaining compensations, and finish with `status: 'failed'` (a human needs to look at it).

## L3 · Retries, timeouts, persistence and resume

- **Retries:** `step.retries` (default 0) is the number of extra attempts. Before retry *n* (1-based), wait `backoffMs * 2^(n-1)` using the injected `options.sleep(ms)` (`backoffMs` defaults to 100). With `retries: 3` and two failures, `sleep` is called with 100, then 200. Compensations are attempted once.
- **Timeouts:** if `step.timeoutMs` is set and an attempt hasn't settled in that time, the attempt fails with a `StepTimeoutError` (use `setTimeout`, and clear it afterwards). A timeout counts as a failed attempt, so it can be retried.
- **Persistence:** with `options.store` (a `SagaStore`), `run(ctx, sagaId)` requires a `sagaId` (reject with an `Error` containing `sagaId` if missing) that must not already exist in the store (reject with an `Error` containing `exists`). Save the `SagaState` (`status`, `ctx`, `completed`, `compensated`, `compensationFailures`, `failedStep`) at these points:
  1. once at the start (`status: 'running'`),
  2. after each successful step,
  3. when a step fails (`status: 'compensating'`, `failedStep` set),
  4. after each compensation is attempted (add the name to `compensated`, whether or not it threw),
  5. at the end (`'completed'`, `'compensated'` or `'failed'`).
  If `store.save` throws (the tests use that to simulate a crash), `run` rejects with that error.
- **Resume:** `resume(sagaId)` loads the state and continues. For `'running'`, run the steps after the ones in `completed`. For `'compensating'`, compensate the steps in `completed` that aren't yet in `compensated`, in reverse order. A saga that already finished returns its result without running anything. An unknown id rejects with an `Error` containing `unknown`. `error` is not persisted, so a resumed result doesn't have one.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
