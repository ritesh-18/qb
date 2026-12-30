# 035 · Plan-and-execute agent: Solution and analysis

## Why interviewers ask this

- **It's the main alternative to ReAct (question 032).** ReAct decides one step at a time, which means an LLM call (with the whole history) per step. Plan-and-execute asks a strong model for the whole plan once, then runs steps with cheaper models or plain tools. The idea comes from the "Plan-and-Solve" paper (Wang et al., 2023) and BabyAGI-style agents, and LangGraph has a standard plan-and-execute example. Many "deep research" products work this way: plan the searches, run them in parallel, then write.
- **It tests orchestration skills that aren't AI-specific:** validating a DAG (directed acyclic graph), detecting cycles, running work with a concurrency limit, and handling partial failure. Interviewers like it because it mixes agent design with solid backend fundamentals.
- **Replanning shows judgment.** Plans meet reality: a website returns 403, an API is down. Retrying the same step blindly wastes money; giving up wastes the work done. Asking the planner "this failed, here's what you have, what now?" is the middle path.

**What they expect from a 2-year AI engineer:** a clean sequential runner (L1), a replan loop with a hard limit and no repeated work (L2), and a correct parallel scheduler with dependency checks and sensible failure handling (L3). Be ready to talk about when plan-and-execute beats ReAct and when it doesn't.

## The key idea

Treat the plan as a **DAG** and run it like a build system (make, Bazel, CI pipelines):

```
plan:  flights ─┐
                ├─► summary          concurrency = 4
       hotels ──┘

t0: start flights, start hotels      (both ready, summary waits)
t1: hotels done                      (summary still waits for flights)
t2: flights done ─► start summary
t3: summary done ─► finished
```

The scheduler loop is:

```
while work remains:
    if no failure yet: start ready steps (deps done) in plan order, up to the limit
    wait for ANY running step to finish (Promise.race)
    record the result, or remember the first failure
on failure: replan with what's done; skip ids already done
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Plan once, execute in order | Executor gets a copy of earlier results, so steps can build on each other but can't corrupt them. |
| L2 | Replan on failure | Results survive replans; completed ids are skipped; a hard `maxReplans` cap. |
| L3 | DAG and concurrency | Validate (unknown deps, cycles) before running; plan order breaks ties; drain in-flight steps on failure. |

### Why skip completed steps instead of re-running them
Each step can be an LLM call, a paid API call or a slow scrape. The planner often repeats earlier steps in the new plan (models like to give the "full" plan). Skipping by id makes replans cheap and makes the result independent of how chatty the planner is.

### Why let running steps finish after a failure
Cancelling them throws away work that's probably useful to the replan (and you've already paid for it). The alternative, cancelling with an `AbortSignal`, is right when steps are expensive and the failure makes them pointless. Say which you'd choose and why.

### Why plan order breaks ties
Determinism. With the same plan and the same executor timing, the run is the same every time, which makes tests and debugging much easier. The planner also usually lists steps in the order it thinks matters most.

### Cycle detection
Depth-first search with three states: not visited, on the current path, finished. Reaching a node that's "on the current path" means a cycle. Kahn's algorithm (repeatedly remove nodes with no remaining dependencies) also works, and gives you a run order as a by-product. LLM planners do produce cycles now and then, so this isn't a theoretical check.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The outer replan loop:

```ts
let plan = await opts.planner({ goal: opts.goal, completed: {} });
if (plan.length === 0) throw new Error('planner returned an empty plan');
validatePlan(plan);
for (;;) {
  const failure = await runPlan(plan, opts.executor, concurrency, results, order);
  if (!failure) return { results, order, replans };
  if (replans >= maxReplans) throw new PlanFailedError(failure.id, failure.error, { ...results });
  replans++;
  plan = await opts.planner({ goal: opts.goal, completed: { ...results }, failure: { stepId: failure.id, error: failure.error } });
  validatePlan(plan, new Set(Object.keys(results)));
}
```

The scheduler inside `runPlan`:

```ts
while (todo.length > 0 || running.size > 0) {
  if (!failure) {
    for (const step of ready()) {                 // deps done, not running, in plan order
      if (running.size >= concurrency) break;
      order.push(step.id);
      running.set(step.id, executor(step, { ...results }).then(ok(step.id), fail(step.id)));
    }
  }
  if (running.size === 0) break;
  const done = await Promise.race(running.values());
  running.delete(done.id);
  remove(todo, done.id);
  if (done.ok) results[done.id] = done.value; else failure ??= { id: done.id, error: done.error };
}
```

Converting each promise into an `Outcome` with `.then(ok, fail)` means `Promise.race` never rejects, so one failure doesn't leave other promises unhandled.

## Complexity

- **validatePlan:** O(V + E) for V steps and E dependency edges.
- **Scheduling:** each loop iteration scans `todo` to find ready steps, O(V × (V + E)) in total. Fine for plans of tens of steps. For large DAGs, keep a count of unfinished dependencies per step and a ready queue (Kahn's algorithm), which makes it O(V + E).
- **Wall-clock time:** with enough concurrency, roughly the length of the longest dependency chain (the critical path), not the sum of all steps.

## Common mistakes

1. Re-running steps that already succeeded after a replan.
2. No limit on replans, so a step that can never succeed loops forever (and keeps calling the planner).
3. Using `Promise.all` on the whole plan, which ignores dependencies and the concurrency limit, and rejects on the first failure while the rest keep running unobserved.
4. Starting a step when only some of its dependencies are done.
5. Not validating the planner's output. LLMs produce duplicate ids, references to steps that don't exist, and cycles. A cycle without a check means the run hangs with nothing ready.
6. Passing the shared results object to the executor, so one step can change another's output.
7. Losing the results of steps that were running when another failed.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| runs in plan order | The basic contract and the result shape. |
| sees earlier results as a copy | Steps can build on each other; results can't be changed. |
| empty plan, duplicate ids | Planner output is validated. |
| replan with failure and completed | The planner gets exactly the context it needs. |
| no re-run of successful steps | Completed ids are skipped. |
| PlanFailedError after maxReplans | The loop always ends; the planner call count is exact. |
| maxReplans 0, empty replan | Boundaries of the replan rules. |
| unknown deps and cycles | DAG validation, including a self-loop and deps on completed steps. |
| concurrency 1 with deps | Plan order breaks ties among ready steps. |
| concurrency limit | Independent steps really run in parallel, but never more than the limit. |
| dependencies gate the start | Controlled promises prove a step waits for all its deps. |
| drain after failure | Running steps finish and their results reach the replan. |
| cyclic plan in the runner | Validation happens before execution. |

## How to test

```bash
cd practice/ai
npm test -- 035
npx vitest 035                  # watch mode
npx vitest run 035 -t "L2"      # one level
npm run test:solution -- 035
```

## Follow-up questions to expect

- **"When is ReAct better than plan-and-execute?"** When each step depends heavily on what the last one found (debugging, open-ended browsing). Plans go stale quickly there. Plan-and-execute wins when the steps are predictable and many can run in parallel.
- **"How do you make the planner produce valid plans?"** Ask for structured output with a JSON schema (ids, tasks, dependsOn), validate it (question 028), and on a validation error send the error back once for a fix before failing.
- **"How would you stop a step that's no longer needed?"** Pass an `AbortSignal` to the executor and abort running steps on failure or when the overall deadline passes. The executor must forward the signal to `fetch` and to the LLM client.
- **"How do you control cost?"** Use a strong model for planning and a cheaper one for execution, cap the number of steps the planner may create, set a total token or money budget for the run, and cache step results by task text.
- **"How do you resume after the process crashes?"** Persist the plan and each step's result as it completes (see question 033 on checkpoints). On restart, load them and call the same runner: completed ids are skipped automatically.
