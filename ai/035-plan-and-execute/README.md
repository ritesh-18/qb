# 035 · Plan-and-execute agent

**Topic:** agent architectures · **Why it matters:** for multi-step tasks ("research three competitors and write a comparison"), planning once and then executing is cheaper and easier to follow than asking the model what to do after every step.

A **planner** (an LLM in real life, a mock here) turns a goal into a list of steps. An **executor** (another LLM call or a tool) runs each step. Build the runner that connects them, then add replanning and parallel steps. Write your code in `src/index.ts`.

```bash
npm test -- 035
npm run test:solution -- 035
```

`PlanFailedError` is given in the starter.

---

## L1 · The planner produces steps, the executor runs them

```ts
type PlanStep = { id: string; task: string; dependsOn?: string[] };

const res = await planAndExecute({
  goal: 'compare pricing of A and B',
  planner: async ({ goal }) => [{ id: 'a', task: 'price of A' }, { id: 'b', task: 'price of B' }],
  executor: async (step, results) => `result of ${step.id}`,
});
// { results: { a: 'result of a', b: 'result of b' }, order: ['a', 'b'], replans: 0 }
```

- Call `planner({ goal, completed: {} })` once. If it returns `[]`, throw an `Error` containing `empty plan`.
- Validate with `validatePlan(steps)`, which throws an `Error` containing `duplicate` when two steps share an id.
- Run the steps **one at a time, in plan order**. Call `executor(step, results)` where `results` is a **copy** of the results so far (`id → output`). Changing it inside the executor has no effect.
- Return `{ results, order, replans }`. `order` lists step ids in the order they **started**.

## L2 · Replan on failure

- If the executor throws, ask the planner for a new plan: `planner({ goal, completed, failure: { stepId, error } })`, where `completed` is a copy of the results so far and `error` is the error's `message`.
- The new plan **replaces** the remaining steps. Steps in it whose id is already in `results` are **skipped**, not run again.
- An empty new plan means "nothing left to do": return the results.
- `maxReplans` (default 2) limits how many times you replan. On the next failure after that, throw `PlanFailedError(stepId, reason, results)`. Its message contains the step id and the error text.
- `replans` in the result is the number of replans that happened.

## L3 · Parallel independent steps with a dependency graph

- Steps may have `dependsOn: string[]`. A step can start only when every dependency has a result.
- `validatePlan(steps, completed?)` also throws:
  - `unknown dependency` when a dependency is neither in the plan nor in `completed` (a set of ids already done, used when validating a replan);
  - `cycle` when the dependencies form a loop (including a step that depends on itself).
- `concurrency` (default 1) is the most steps running at once. Whenever a slot is free, start the **first ready step in plan order**. With `concurrency: 1` and dependencies, plan `[c (needs a), a, b]` runs `a, c, b`.
- On a failure: start no new steps, **wait for running steps to finish** and keep their successful results, then replan as in L2.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
