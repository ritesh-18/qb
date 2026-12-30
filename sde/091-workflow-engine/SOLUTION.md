# 091 · Workflow engine: Solution and analysis

## Why interviewers ask this

- **Every backend has long-running processes:** order fulfilment, KYC checks, loan approval, refunds, onboarding emails. Companies either build a workflow engine or adopt one (Temporal, Uber's Cadence, AWS Step Functions, Netflix Conductor, Camunda). Knowing how they work inside is valuable.
- **It tests modelling.** The definition is data (steps and transitions), the instance is state (where am I, what's my data), and the engine is an interpreter that moves one to the next. Keeping those three apart is the whole design.
- **L3 is about durability.** "What happens if the server restarts while the order is waiting for the 1-hour cancellation window?" is a real production question, and the answer (checkpoint state, resume from the store) is how durable execution systems work.

**At SDE-2 level, they expect you to:** separate definition, instance and engine, write the run loop with clear failure handling, add branching and parallel join, and explain checkpointing, timers and versioning even if the code is simplified.

## The key idea

**A workflow instance is just a pointer plus data. The engine is a loop that moves the pointer.**

```
 definition (data):   charge ──► cooloff (wait 1h) ──► ship ──► null
 instance (state):    { current: 'ship', ctx: { charged: true }, path: ['charge','cooloff'],
                        status: 'waiting', wakeAt: 3600000, version: 1 }

 engine loop:
   while current is not null:
     step = def.steps[current]
     wait?      → save { status: waiting, wakeAt, current: step.next }, stop
     parallel?  → await all branches, current = step.next
     task?      → await run(ctx), current = next(ctx)
     save (checkpoint)
   status = completed, save
```

Because the instance is plain JSON, it can be saved after every step. A different process can load it later and keep going from `current`. That's the core of durable execution.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | steps, transitions, run, failure | Definitions validated up front. One interpreter loop. Errors become a `failed` result with the step and message, never an unhandled rejection. |
| L2 | conditional `next`, parallel join, loop guard | `next` may be a function of `ctx`. Parallel uses `Promise.allSettled`, so all branches finish before we decide. A step counter stops infinite loops. |
| L3 | wait, store, resume, versions | Instances are JSON in a pluggable store. A wait step saves `wakeAt` and returns. `resumeDue` scans the store. Definitions are keyed by `(id, version)`, and instances remember their version. |

### Why validate at `define` time?

A typo in a `next` would otherwise only show up when a real order reaches that step, maybe days later. Static checks (start exists, every string `next` exists, branches exist) catch it at deploy time. Function `next`s can only be checked at runtime, so the loop also handles unknown steps.

### Why `allSettled` for parallel?

With `Promise.all`, the first rejection returns immediately while other branches are still running and changing `ctx`. With `allSettled` you wait until everything has stopped, then report the failure. That's easier to reason about. Real engines also support "cancel the other branches on first failure", which needs cancellation tokens.

### Timers without timers

A `setTimeout` for a 1-hour (or 30-day) wait would be lost on restart and keeps a process busy. Instead, store `wakeAt` and let something call `resumeDue()` periodically (a cron job, a scheduler, or a delayed queue). The injected clock makes this testable without waiting.

### Versioning

If you change a workflow while 10,000 orders are halfway through it, those orders could land on a step that no longer exists. So definitions are immutable per version, new runs use the latest version, and old runs finish on their original version. Temporal handles the same problem with explicit versioning markers inside workflow code.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
private async drive(inst: Instance, def: WorkflowDef): Promise<RunResult> {
  let steps = 0;
  while (inst.current !== null) {
    const name = inst.current;
    const step = def.steps[name];
    if (!step) return this.fail(inst, name, `unknown step "${name}"`);
    if (++steps > this.maxSteps) return this.fail(inst, name, `step limit of ${this.maxSteps} exceeded`);
    inst.path.push(name);

    if (step.type === 'wait') {
      inst.current = step.next ?? null;
      inst.status = 'waiting';
      inst.wakeAt = this.now() + step.ms;
      this.persist(inst);
      return publicView(inst);
    }
    try {
      if (step.type === 'parallel') {
        const results = await Promise.allSettled(step.branches.map(async (b) => (def.steps[b] as Task).run(inst.ctx)));
        inst.path.push(...step.branches);
        const i = results.findIndex((r) => r.status === 'rejected');
        if (i !== -1) return this.fail(inst, step.branches[i]!, messageOf((results[i] as PromiseRejectedResult).reason));
        inst.current = step.next ?? null;
      } else {
        await step.run(inst.ctx);
        inst.current = typeof step.next === 'function' ? step.next(inst.ctx) : (step.next ?? null);
      }
    } catch (err) {
      return this.fail(inst, name, messageOf(err));
    }
    this.persist(inst);                          // checkpoint after every step
  }
  inst.status = 'completed';
  this.persist(inst);
  return publicView(inst);
}
```

## Complexity

Let `s` be the number of steps executed in a run, `|ctx|` the size of the context, and `N` the number of stored instances.

| Operation | Time | Notes |
| --- | --- | --- |
| `define` | O(steps + branches) | Static validation. |
| `start` / one run segment | O(s · |ctx|) plus the steps' own work | Each checkpoint serialises `ctx`. |
| `resumeDue` | O(N · |instance|) | Scans every stored instance. A real store indexes waiting instances by `wakeAt`. |
| `get` | O(|instance|) | One parse. |
| Space | O(N · |instance|) | In the store. |

## Common mistakes

1. **Mixing definition and instance state,** for example storing "current step" on the definition. Two concurrent runs then overwrite each other.
2. **Letting a step's exception escape** as an unhandled rejection instead of a `failed` result with the step name.
3. **Running branches one after another** and calling it parallel. The test checks both branches start before either finishes.
4. **Using `Promise.all` and moving on** while other branches are still writing to `ctx`.
5. **Real `setTimeout` for waits.** Lost on restart, impossible to test quickly, and keeps the process alive.
6. **Not checkpointing,** so a crash loses all progress, or checkpointing only at the end.
7. **Resuming with the latest definition** instead of the instance's own version.
8. **No loop guard.** A bad `next` function spins forever and blocks the worker.
9. **Storing non-serialisable data in `ctx`** (functions, class instances, open connections). It can't survive a restart.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| runs steps in order | The basic loop, `ctx` updates, `path`, input not mutated. |
| a throwing step fails the run | Mistake 2, and later steps don't run. |
| awaits async steps | Steps are sequential. |
| define rejects broken definitions | Static validation and duplicate versions. |
| unknown workflow | Error path for `start`. |
| next function chooses the branch | Conditional transitions. |
| next names an unknown step | The runtime check for dynamic transitions. |
| parallel branches run together | Mistakes 3 and 4, using deferred promises. |
| failing branch | `failedStep` is the branch, the join's `next` doesn't run. |
| loops and the step limit | Loops work, mistake 8. |
| wait and resumeDue | Mistake 5: no real timers, resumes at the right time, never twice. |
| restart with the same store | Mistakes 6 and 9: everything needed is in the JSON. |
| versions | Mistake 7. |
| missing version | Clear error instead of running the wrong steps. |
| checkpointed as JSON | A save after each step, and `get` reads the store. |

## How to test

```bash
cd practice/sde
npm test -- 091
npx vitest 091                  # watch mode
npx vitest run 091 -t "L2"      # one level
npm run test:solution -- 091
```

## Follow-up questions to expect

- **"A step ran, but the server crashed before the checkpoint."** On recovery the step runs again. So steps must be **idempotent** (safe to repeat): pass an idempotency key (instance id plus step name) to payment and email APIs. This "at-least-once" behaviour is how Temporal, Step Functions and most queues work.
- **"How does this scale to millions of instances?"** Put the store in a database, index waiting instances by `wakeAt`, and run many workers. Each worker claims an instance with a lease (`UPDATE ... SET owner = me, lease_until = now + 30s WHERE id = ? AND (owner IS NULL OR lease_until < now)`) so two workers never run the same instance at once.
- **"How do you handle retries?"** Add a retry policy per step (max attempts, exponential backoff with jitter, which errors are retryable). A retry is just a wait followed by running the same step again, so it fits the existing loop.
- **"A step needs to undo earlier steps when it fails (refund after a failed shipment)."** Use the **saga** pattern: each step can declare a compensating action, and on failure the engine runs the compensations of completed steps in reverse order.
- **"Waiting for an external event (a human approval, a webhook) instead of a timer?"** Add a `waitForSignal` step that saves `status: 'waiting'` with the signal name. An API call `signal(instanceId, name, payload)` writes the payload into `ctx` and resumes the instance.
- **"Code-first vs definition-first?"** This engine is definition-first (like Step Functions: a JSON state machine). Temporal is code-first: you write normal async code, and the engine records every step's result in an event history and replays it after a crash. Code-first is easier to write. Definition-first is easier to visualise and validate.
