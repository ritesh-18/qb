# 099 · Agent Budget and Safety Guard: Solution and analysis

## Why interviewers ask this

- **Runaway agents are a real production problem.** A model that keeps calling the same failing tool, or keeps "thinking" without answering, will loop until something stops it. Agent frameworks all ship a version of this guard: LangChain's `AgentExecutor` has `max_iterations` and `max_execution_time`, and the OpenAI Agents SDK has `max_turns`.
- **Money and safety are product requirements.** Each step costs tokens, and many tools cost money (search APIs, code sandboxes). Tools that change things (send email, delete files, make payments) need a human in the loop. Coding agents such as Claude Code ask for permission before running commands for exactly this reason.
- **It tests clean control flow.** Many exit conditions, each checked at the right moment, plus a trace good enough to debug a run after the fact.

**What's expected from a 2-year AI engineer:** a loop with hard limits and graceful tool errors (L1), cost enforcement **before** spending and a confirmation gate (L2), and an operator kill switch with an explainable trace (L3). You should be able to say where each check goes and why its position matters.

## The key idea

Put every check **before the thing it protects**, and make every exit leave a reason behind.

```
┌─▶ killed? ─▶ steps ≥ max? ─▶ call LLM ─▶ killed? ─▶ tokens > max? ─▶ final? ─▶ tool call?
│                                                                       │ done      │ no_action
│        ┌──────────── continue ◀── run tool ◀── confirmed? ◀── dangerous? ◀── cost ok? ◀──┘
└────────┘                           (charge)     │ no: tell the agent       │ no: max_cost
                                                  └─ continue
```

| Check | Placed before | Why there |
| --- | --- | --- |
| kill switch | every model call, after waits | An operator's stop must take effect at the next opportunity. |
| steps | the model call | So the model is never called more than `maxSteps` times. |
| tokens | reading the answer | Tokens are only known after the call; stop as soon as the total is over. |
| cost | running the tool | Checking after spending can't prevent the spend. |
| confirmation | running a dangerous tool | Irreversible actions need a human "yes" first. |

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Steps and tokens | Errors become observations, not crashes. Token check beats the final answer. |
| L2 | Costs and confirmation | Pre-flight cost check; deny by default; a denial is information for the agent, not a stop. |
| L3 | Kill switch and trace | Check the switch after every `await`; one `stop` event with a precise detail string. |

**Why turn tool errors into observations?** The model can often recover: retry with different arguments, use another tool, or tell the user. Throwing would end the whole run over a timeout. Unknown tools are common too (models invent tool names), so they get the same treatment.

**Why does `max_tokens` beat a final answer?** A budget that's sometimes ignored isn't a budget. You could argue the answer is already paid for, so return it. That's a reasonable product choice; the important part is choosing on purpose and documenting it.

**Why is a denial not a stop?** "The user said no" is useful information. The agent might choose a safer action or ask the user. Stopping would make the agent useless every time it proposes something risky.

**Deny by default.** If no `confirm` function is configured, dangerous tools never run. A missing config should fail safe.

**Why check the kill switch after every `await`?** Model calls and confirmations can take seconds or minutes. If the operator hits stop during that time, the result of the call must not trigger more actions.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The loop:

```ts
for (;;) {
  if (killed()) return stop('killed', killSwitch!.reason!);
  if (steps >= maxSteps) return stop('max_steps', `reached maxSteps (${maxSteps})`);

  steps++;
  const step = await llm([...history]);
  tokens += step.tokens;
  trace.push({ type: 'llm', step: steps, tokens: step.tokens, totalTokens: tokens });

  if (killed()) return stop('killed', killSwitch!.reason!);
  if (tokens > maxTokens) return stop('max_tokens', `used ${tokens} of ${maxTokens} tokens`);
  if (step.final !== undefined) return stop('done', 'final answer', step.final);
  if (!step.toolCall) return stop('no_action', 'model returned neither a final answer nor a tool call');

  // ...unknown tool → error observation, continue
  const price = toolCosts[call.name] ?? 0;
  if (cost + price > maxCost) return stop('max_cost', `tool "${call.name}" costs ${price}, ...`);

  if (dangerousTools.includes(call.name)) {
    const ok = confirm ? await confirm(call) : false;
    if (killed()) return stop('killed', killSwitch!.reason!);
    if (!ok) { /* denied event + observation */ continue; }
  }
  // run the tool, catch errors into an observation, charge the price, record a 'tool' event
}
```

`stop()` pushes the final trace event and builds the result in one place, so every exit path produces the same shape.

## Complexity

- **Per step:** O(1) bookkeeping plus one model call and at most one tool call.
- **History copy:** O(h) per step for `h` observations, so O(steps²) overall. That's tiny next to model latency; it protects the loop from a model function that mutates the array.
- **Trace:** O(steps) events. In production, stream them to your logging or tracing system instead of only keeping them in memory.

## Common mistakes

1. **Checking cost after running the tool.** The money is already spent.
2. **Off-by-one on steps,** calling the model `maxSteps + 1` times.
3. **Letting one tool error crash the run** instead of telling the model.
4. **Allowing dangerous tools when no confirmer is configured.** Fail safe, not open.
5. **Not checking the kill switch after long `await`s,** so a stopped agent still takes one more action.
6. **Charging denied calls** (they never ran) or not charging failed ones (they did run).
7. **A trace that says "stopped" but not why.** Without the detail, nobody can tell a stuck loop from a tight budget.
8. **Passing the live history array** to the model function, which can then mutate your state.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| tools run and observations are fed back | The basic agent loop. |
| stops at maxSteps, model called exactly that many times | No off-by-one. |
| over budget beats final answer; exactly at budget is fine | Token check order and boundary. |
| unknown and throwing tools become observations | Recoverable errors. |
| no answer and no tool → `no_action` | Malformed model output ends cleanly. |
| invalid limits | Validation. |
| third call blocked before running | Cost is checked before spending. |
| unlisted tools free, failed calls charged | Cost rules. |
| confirmation called with the call; approved runs | The gate works. |
| denied: not run, not charged, agent told | Denial is information, not a stop. |
| no confirmer → always denied | Fail safe. |
| pre-killed switch → model never called | Top-of-loop check. |
| kill during tool, during model call | Checks after `await`s. |
| exact trace sequence | Event order and fields. |
| `explain` for each reason | Human-readable reasons, exact strings. |
| first kill reason kept | The switch is stable. |

## How to test

```bash
cd practice/ai
npm test -- 099
npx vitest 099                  # watch mode
npx vitest run 099 -t "L2"      # one level
npm run test:solution -- 099
```

## Follow-up questions to expect

- **"How do you add a wall-clock time limit?"** Inject a clock, record the start time, and check elapsed time at the same points as the kill switch. To interrupt a call that's already running, pass an `AbortSignal` to the model and tools, and abort it from a timer.
- **"How would you detect a loop before hitting maxSteps?"** Keep a short window of recent tool calls and stop (or warn the model) if the same tool with the same arguments repeats, say, three times. That's cheaper than waiting for the step limit.
- **"Where does the kill switch live in a real deployment?"** In shared state the agent process can read: a database flag, Redis key, or feature flag, checked at the same points. An operator dashboard sets it per run, per user or globally.
- **"Is a confirmation prompt enough for safety?"** It's one layer. Add least privilege (tools only get the permissions they need), sandboxing for code execution, allow-lists for domains and paths, and rate limits. Show the user exactly what will happen, not just the tool name, or they'll approve blindly.
- **"How should budgets work across a multi-agent system?"** Pass one shared budget object down to sub-agents so they draw from the same pool, and give each sub-agent its own smaller cap so one can't starve the others.
- **"What would you put in the trace in production?"** Model name, prompt and response sizes, latency, tool arguments (with secrets redacted), results (truncated), costs and a run id. Standards like OpenTelemetry's GenAI conventions and tools like LangSmith or Langfuse are built around this.
