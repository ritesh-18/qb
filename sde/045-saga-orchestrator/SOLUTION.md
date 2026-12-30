# 045 · Saga orchestrator: Solution and analysis

## Why interviewers ask this

- **Microservices can't share a database transaction.** Once orders, payments and inventory live in separate services, "charge the card and reserve the seat atomically" has no `BEGIN ... COMMIT`. Two-phase commit (2PC) exists, but it holds locks across services and blocks when the coordinator dies, so most teams avoid it. The saga is the common answer, and interviewers want to see whether you understand what it gives up: **isolation**. Other requests can see the half-done state.
- **It's a state machine with failure handling**, which is what senior backend work often looks like: what happens if we crash here? What if undo fails? What if this call hangs?
- **It's in real products.** Temporal, AWS Step Functions, Netflix Conductor, Camunda and Uber's Cadence all run sagas. Travel booking (flight plus hotel), food delivery (order, payment, restaurant acceptance) and e-commerce checkout are the classic examples.

**At SDE-2 level, they expect you to:** implement forward and compensating flows correctly, explain why compensations must be idempotent and why state must be persisted, and compare orchestration with choreography.

## The key idea

```
forward:     reserve ──► charge ──► ticket ✗ (fails)
                │           │
compensate:  release ◄── refund      (reverse order, only completed steps)
```

Each step commits locally in its own service. If a later step fails, we can't roll back the earlier commits, so we run a **semantic undo**: a refund, not a deleted payment row.

To survive crashes, the orchestrator persists its position after every transition:

```
save {running, completed: []}
run reserve → save {running, completed: [reserve]}
run charge  → save {running, completed: [reserve, charge]}
run ticket  ✗ save {compensating, failedStep: ticket}
undo charge → save {compensating, compensated: [charge]}       ← crash here?
undo reserve→ save {compensated, compensated: [charge, reserve]}

resume: load state → status is compensating → undo what's left: reserve
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Run steps in order, shared context, stop on failure | `run` resolves with a result rather than rejecting, because a failed saga is a normal business outcome. |
| L2 | Reverse compensations, compensation failures | Compensate only completed steps. Keep going after a failed compensation and report `failed`. |
| L3 | Retries with backoff, timeouts, persisted state, resume | One `drive(state)` function serves both `run` and `resume`, so there's a single state machine to get right. |

### Why does `run` resolve instead of reject?

"Payment declined" isn't a bug. It's one of the expected endings. Returning a result with a status forces the caller to handle each ending explicitly. `run` rejects only for infrastructure failures, like the store crashing, where the saga's real outcome is unknown.

### Why continue after a failed compensation?

If refunding fails, you still want to release the seat. Stopping would leave more things in a half-done state. The saga ends as `failed`, which in production means an alert and a manual fix (or a retry queue for compensations).

### Why save before and after every step?

When the process restarts, you need to know where you were. Notice there's a gap: if the process crashes **after** `charge` succeeds but **before** its save, `resume` will run `charge` again. Saga steps therefore have to be **idempotent**, which in practice means passing an idempotency key (such as `sagaId + stepName`) to the payment API so a repeated call returns the first result instead of charging again.

### Why inject `sleep` and use fake timers for timeouts?

Retries with real backoff would make tests take seconds. Injecting `sleep` lets the test record the delays (100, 200) without waiting. Timeouts use `setTimeout`, which the test controls with `vi.useFakeTimers()`.

## Solution

See [`solution/index.ts`](./solution/index.ts). The heart of it:

```ts
private async drive(state: SagaState<C>, id: string | undefined): Promise<SagaResult> {
  let error: unknown;
  if (state.status === 'running') {
    for (const step of this.steps.slice(state.completed.length)) {
      try {
        await this.runWithRetries(step, state.ctx);
      } catch (err) {
        error = err;
        state.status = 'compensating';
        state.failedStep = step.name;
        await this.persist(id, state);
        break;
      }
      state.completed.push(step.name);
      await this.persist(id, state);
    }
    if (state.status === 'running') { state.status = 'completed'; await this.persist(id, state); }
  }
  if (state.status === 'compensating') {
    const todo = state.completed.filter((n) => !state.compensated.includes(n)).reverse();
    for (const name of todo) {
      const step = this.steps.find((s) => s.name === name)!;
      if (step.compensate) {
        try { await step.compensate(state.ctx); } catch { state.compensationFailures.push(name); }
      }
      state.compensated.push(name);
      await this.persist(id, state);
    }
    state.status = state.compensationFailures.length ? 'failed' : 'compensated';
    await this.persist(id, state);
  }
  return /* result built from state */;
}

private withTimeout(step: SagaStep<C>, ctx: C): Promise<void> {
  const ms = step.timeoutMs;
  if (ms === undefined) return step.action(ctx);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new StepTimeoutError(step.name, ms)), ms);
  });
  return Promise.race([step.action(ctx), timeout]).finally(() => clearTimeout(timer));
}
```

## Complexity

With n steps:

| Operation | Time | Notes |
| --- | --- | --- |
| `run` / `resume` | O(n²) bookkeeping in the worst case, plus the steps themselves | `includes` and `find` on small arrays. With a `Map` this is O(n), but n is usually under 10. |
| Store writes | O(n) per saga | About two per step. |
| Space | O(n) | Plus the size of `ctx`. |

The step calls (network requests) dominate the running time.

## Common mistakes

1. **Compensating the failed step.** Its action didn't finish, so there may be nothing to undo, or worse, undoing it causes a wrong refund. (If a step can fail *after* a partial effect, it needs its own cleanup or idempotent compensation.)
2. **Compensating in forward order.** Release the seat before refunding, and a compensation that depends on the seat record may fail.
3. **Not persisting state**, so a crash between steps leaves a charged card and nothing to undo it.
4. **Non-idempotent steps.** Resume can repeat the last step, and a non-idempotent payment call charges twice.
5. **Letting a timeout leak.** A `setTimeout` that's never cleared keeps the Node process alive and fires later. Also note that the timed-out action may still finish in the background. A timeout means "we stopped waiting", not "it didn't happen".
6. **Stopping at the first failed compensation**, which leaves the other resources locked.
7. **Treating compensation as rollback.** Other users may already have seen the intermediate state (the seat looked sold for a few seconds). Sagas have no isolation.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| runs every step in order | Basic sequencing. |
| shares one context | Later steps read earlier results. |
| empty saga | Edge case. |
| stops at the first failure | Later steps must not run. |
| duplicate step names | Names are used as keys in the persisted state. |
| reverse compensation, not the failed one | Mistakes 1 and 2. |
| returns the original error | Callers need the cause. |
| skips steps without compensation | Some steps (sending an email) can't be undone. |
| failing compensation | `failed` status, and the others still run (mistake 6). |
| retries with backoff | Delays are 100 then 200, and the step succeeds on the third attempt. |
| retries exhausted | Then compensation happens. |
| timeout | `StepTimeoutError` with fake timers. |
| resume forward after a crash | The completed step isn't re-run (mistake 3). |
| resume an interrupted compensation | Only the remaining compensation runs. |
| resume a finished saga | No re-execution, and unknown ids are rejected. |
| unique saga id | Two sagas can't overwrite each other's state. |

## How to test

```bash
cd practice/sde
npm test -- 045
npx vitest 045                  # watch mode
npx vitest run 045 -t "L2"      # one level
npm run test:solution -- 045
```

## Follow-up questions to expect

- **"Orchestration or choreography?"** In orchestration (this question), one coordinator tells each service what to do, so the flow is easy to see and change. In choreography, each service reacts to events from the others (`PaymentCaptured` triggers ticketing). It has no central point of failure, but the flow is spread across services and hard to trace. Many teams use choreography for simple two-step flows and orchestration beyond that.
- **"How do you deal with the lack of isolation?"** Use semantic locks: mark the seat `PENDING` rather than `SOLD` until the saga completes, so others treat it as unavailable without believing it's sold. Order steps so the ones most likely to fail come first, and make irreversible steps (sending the ticket email) last. These steps are often called "pivot" and "retriable" steps.
- **"What if a compensation keeps failing?"** Retry it with backoff from a durable queue, since it has to succeed eventually. After a limit, alert a human with the saga id and state. Compensations should be designed to be retryable and idempotent.
- **"How would you run thousands of sagas across many orchestrator instances?"** Store state in a database, give each saga an owner with a lease, and have a sweeper resume sagas whose owner's lease has expired. Or use Temporal, which does this (plus timers and retries) for you by replaying an event history.
- **"Why not two-phase commit?"** 2PC needs every participant to support prepare and commit, holds locks during the whole protocol, and blocks if the coordinator dies after prepare. Many modern services (Stripe, Kafka, most SaaS APIs) don't offer a prepare phase at all.
- **"How do you test sagas?"** Inject failures at each step and assert the final state of every service. Simulate crashes between every pair of saves (as the tests here do) and check that resume produces the same outcome.
