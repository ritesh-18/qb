# 036 · Supervisor multi-agent router: Solution and analysis

## Why interviewers ask this

- **"Multi-agent" is on many job descriptions, and the supervisor pattern is the most common version.** LangGraph ships a supervisor template, the OpenAI Agents SDK has "handoffs" as a core feature, and Anthropic's write-up on its research system describes a lead agent that sends sub-tasks to parallel sub-agents and combines what they find. Customer support bots often work this way too: a triage agent passes the conversation to billing, technical or account agents.
- **It tests whether you can keep a system of LLMs under control.** Each agent is unpredictable. The engineering is in the limits (turns, handoffs), the shared state contract, and what happens when agents disagree.
- **Aggregation is where most real bugs are.** Three agents return three different prices. Which do you show? Silently taking the last one is how wrong answers reach users.

**What they expect from a 2-year AI engineer:** a clean routing loop with limits (L1), handoffs that skip the router but can't loop forever (L2), and parallel fan-out with partial-failure handling and an explicit, logged conflict-resolution rule (L3). They also want to hear when you would **not** use multiple agents: one agent with good tools is often simpler, cheaper and easier to debug.

## The key idea

The supervisor is a loop with one decision per turn: **who goes next?**

```
           ┌──────────── router(state) ◄───────────┐
           │                                        │
  "triage" ▼                                        │ no handoff
       [triage] ── handoff: "billing" ──► [billing] ┘
                     (router skipped)        │
                                             └─ router says FINISH ─► return
```

- The **router** is the supervisor LLM. It reads the shared state and picks a worker or `FINISH`.
- A **handoff** is a worker saying "this isn't mine, give it to X". It saves a router call (and its latency and cost), but two confused workers can bounce a task back and forth forever, so handoffs need their own limit.
- **Fan-out** is the parallel version: ask several workers at once, then combine. Combining is a merge problem: for each key, either everyone agrees, or you need a rule.

```
price:    fast=10 (0.6)   careful=12 (0.9)   cheap=10 (0.3)
highest-confidence → 12        majority → 10
currency: fast=USD  careful=USD          → agree, no conflict
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Router loop over shared state | Workers get copies and return output; the supervisor owns the state. `maxTurns` bounds cost. |
| L2 | Handoffs | Skip the router on a handoff; validate the name at once; a separate `maxHandoffs` limit. |
| L3 | Parallel fan-out and conflict resolution | `Promise.allSettled` for partial failure; equal values are not conflicts; the strategy is pluggable and every conflict is recorded. |

### Why workers get copies
If a worker could push into `state.messages` directly, a bug in one worker could rewrite another's output, and the trace would no longer match what happened. The supervisor appends exactly one message per turn, which makes the history trustworthy.

### Why a separate handoff limit
`maxTurns` alone does stop a ping-pong, but only after using the whole turn budget. A handoff limit catches the specific failure of agents passing a task back and forth (each thinking the other should handle it) much earlier, and the error message says what happened.

### Why `allSettled`, not `all`
`Promise.all` rejects as soon as one worker fails, and you lose the other workers' answers, which you've paid for. `allSettled` waits for all of them and tells you which succeeded. Failing completely only when **every** worker failed is the right default for "ask several and combine".

### Choosing a conflict strategy
- **Highest confidence** works when confidence means something, for example a worker with a better source or a verified tool result. LLM self-reported confidence is often poorly calibrated, so be careful.
- **Majority vote** is the idea behind "self-consistency" (Wang et al., 2022): sample several answers and take the most common. It works well for answers with a single correct value.
- **Custom rule** for domain logic: the lowest price, the most recent date, or "send it to a judge model" (question 050).

Whatever you choose, **record the conflict**. Surfacing "sources disagree" to the user or to a reviewer is often better than hiding it.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The run loop:

```ts
for (;;) {
  const name = next ?? (await this.opts.router(structuredClone(state)));
  next = undefined;
  if (name === FINISH) return { state, trace, handoffs };
  const worker = this.worker(name);                       // unknown → error
  if (trace.length >= this.maxTurns) throw new MaxTurnsError(trace);

  const out = await worker(structuredClone(state));
  trace.push(name);
  state.messages.push({ from: name, content: out.content });
  Object.assign(state.data, out.data ?? {});

  if (out.handoff !== undefined) {
    if (out.handoff !== FINISH) this.worker(out.handoff);  // fail fast
    if (++handoffs > this.maxHandoffs) throw new HandoffLimitError(trace);
    next = out.handoff;
  }
}
```

Fan-out and the merge:

```ts
const settled = await Promise.allSettled(workers.map((w) => w(structuredClone(base))));
// ...split into ok and errors, then group data values by key in worker order...
for (const [key, candidates] of byKey) {
  if (candidates.every((c) => same(c.value, candidates[0]!.value))) { data[key] = candidates[0]!.value; continue; }
  const chosen = resolve(strategy, key, candidates);
  data[key] = chosen;
  conflicts.push({ key, candidates, chosen });
}
```

Use `Object.hasOwn` when looking up workers. With a plain `workers[name]`, a router that returns `"toString"` finds `Object.prototype.toString` and calls it as a worker.

## Complexity

- **run:** O(T) router and worker calls for T turns, each with an O(size of state) copy. The LLM calls dominate.
- **fanOut:** wall-clock time is the slowest worker, not the sum. Merging is O(W × K) for W workers and K keys, plus O(W²) per conflicting key for majority grouping, which is tiny for realistic W.

## Common mistakes

1. No turn limit. A router that never says `FINISH` keeps calling the LLM until someone notices the bill.
2. Handoffs with no limit, so two agents pass the task back and forth forever.
3. Looking up workers with `workers[name]`, which matches inherited properties like `toString` or `constructor`.
4. `Promise.all` in fan-out, so one failing worker throws away every other answer.
5. Treating equal arrays or objects as a conflict because `===` compares references.
6. Picking a winner silently. Without a record of the conflict, nobody knows the answer was disputed.
7. Letting workers mutate the shared state, so the message history doesn't match what actually happened.
8. Using multiple agents where one agent with several tools would do. Each extra agent adds latency, cost and another place to fail.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| runs chosen workers and stops on FINISH | The basic loop, trace and messages. |
| router and workers see shared state | State flows between turns; data is merged. |
| FINISH straight away | The empty run has the exact shape. |
| unknown worker (`toString`) | Name lookup can't hit prototype properties. |
| maxTurns | The loop always ends. |
| configuration checks | Empty workers and the reserved name. |
| handoff skips the router | Router call count is exact; the next worker sees the data. |
| later data wins | The merge rule. |
| handoff to FINISH | A worker can end the run. |
| ping-pong limit | `HandoffLimitError` with the exact trace. |
| handoff to unknown worker | Fails at once. |
| fan-out content, errors, order | Parallel run, partial failure, stable ordering. |
| highest-confidence and the conflict record | The default rule and the full audit of candidates. |
| majority, agreement isn't a conflict | Vote counting; only disputed keys are reported. |
| majority tie and deep equality | Tie-break by confidence; `JSON.stringify` comparison. |
| custom resolver | The strategy is pluggable. |
| all failed, unknown name | Error paths of fan-out. |

## How to test

```bash
cd practice/ai
npm test -- 036
npx vitest 036                  # watch mode
npx vitest run 036 -t "L2"      # one level
npm run test:solution -- 036
```

## Follow-up questions to expect

- **"Supervisor or a single agent with tools?"** Start with one agent. Split into workers when the prompts conflict (very different instructions or tools per domain), when the tool list gets too long for the model to choose well, or when different teams own different parts. Each split adds a routing step that can go wrong.
- **"How does the router decide?"** Usually an LLM call with structured output: a list of worker names and descriptions in the prompt, and a schema that forces one of those names or FINISH. For simple cases, a classifier or rules (question 082) are cheaper and more predictable.
- **"The shared state grows with every turn. What do you send each worker?"** Not everything. Send the task, the relevant data keys and a summary of earlier messages. Give each worker its own scratchpad and share only its final output, as Anthropic describes for its research sub-agents.
- **"How do you debug a bad multi-agent answer?"** Trace every turn: router input and decision, worker input and output, handoffs and conflicts (question 074). Most failures are routing mistakes, so evaluate the router on its own with labelled examples.
- **"How would you make fan-out cheaper?"** Ask fewer workers by default and fan out only when the first answer has low confidence; use smaller models for workers; cancel slow workers once enough agree (for example, 2 of 3 matching), using `AbortSignal`.
