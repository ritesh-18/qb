# 099 · Agent Budget and Safety Guard

**Topic:** agent reliability and safety · **Why it matters:** an agent is an LLM in a loop with tools. Without limits it can loop forever, burn through a token budget, run up paid API calls, or delete something important. Every production agent needs a guard around its loop.

Build the agent loop with hard limits, cost tracking, human confirmation for dangerous tools, a kill switch, and a trace that explains why it stopped. The LLM and tools are injected mocks. Write your code in `src/index.ts`.

```bash
npm test -- 099
npm run test:solution -- 099
```

```ts
type ToolCall = { name: string; args: Record<string, unknown> };
type LLMStep = { tokens: number; final?: string; toolCall?: ToolCall };   // one model response
type Observation = { tool: string; result: string };
type LLM = (history: Observation[]) => Promise<LLMStep>;
type Tool = (args: Record<string, unknown>) => Promise<string>;
```

---

## L1 · Max steps and max tokens

```ts
const result = await runAgent(llm, { search, calculator }, { maxSteps: 8, maxTokens: 4000 });
// { reason: 'done', output: '...', steps: 3, tokens: 1840, cost: 0, trace: [...] }
```

`runAgent(llm, tools, { maxSteps, maxTokens })` resolves with `{ reason, output?, steps, tokens, cost, trace }`. The loop:

1. If `steps >= maxSteps`, stop with `'max_steps'`. (The model is never called more than `maxSteps` times.)
2. `steps++`, call `llm(history)` with a **copy** of the observations so far, and add its `tokens` to the total.
3. If total tokens `> maxTokens`, stop with `'max_tokens'`. This check comes **before** looking at the answer, so a final answer that breaks the budget is not returned. Being exactly at the budget is fine.
4. If the step has `final` (a string), stop with `'done'` and `output: final`.
5. If it has no `toolCall` either, stop with `'no_action'`.
6. Otherwise run the tool and append `{ tool: name, result }` to the history:
   - unknown tool → result `` `error: unknown tool ${name}` ``
   - the tool throws → result `` `error: ${message}` ``
   - then go back to step 1.

`output` is only present when `reason` is `'done'`. `maxSteps` must be a positive integer and `maxTokens > 0`; otherwise reject with a `RangeError`.

## L2 · Per-tool cost and dangerous-tool confirmation

New options: `toolCosts: Record<string, number>` (missing tools cost 0), `maxCost` (default `Infinity`), `dangerousTools: string[]`, `confirm: (call) => Promise<boolean>`.

- **Cost check before running:** if `cost + toolCosts[name] > maxCost`, stop with `'max_cost'` **without** running the tool.
- A tool call that runs is charged, **even if it throws**.
- For a tool in `dangerousTools`, call `await confirm(call)` first. If there's no `confirm` function, treat it as "no".
  - Approved → run it normally.
  - Denied → don't run it and don't charge it. Append `{ tool: name, result: 'denied: the user did not confirm this action' }` and continue the loop so the agent can try something else.
- Unknown tools are not charged.

## L3 · Kill switch and a trace of why it stopped

**`KillSwitch`:** `kill(reason = 'killed by operator')`, `killed: boolean`, `reason: string | undefined`. The first reason wins; later `kill` calls don't change it.

Pass it as `killSwitch`. Check it:
- at the top of every loop iteration (before the steps check),
- right after the model call returns (before the token check),
- right after `confirm` returns.

If it's killed, stop with `'killed'`. A kill during a tool call is noticed at the next check.

**Trace:** `trace` is a list of events in the order they happened:

```ts
| { type: 'llm'; step; tokens; totalTokens }               // after every model call
| { type: 'tool'; step; name; cost; totalCost }             // after every tool that ran
| { type: 'denied'; step; name }                            // dangerous tool refused
| { type: 'error'; step; name; message }                    // unknown tool or tool threw (before its 'tool' event)
| { type: 'stop'; step; reason; detail }                    // always the last event
```

`step` is the current step number (`0` if nothing ran yet). The `detail` strings:

| reason | detail |
| --- | --- |
| `done` | `final answer` |
| `max_steps` | `` `reached maxSteps (${maxSteps})` `` |
| `max_tokens` | `` `used ${tokens} of ${maxTokens} tokens` `` |
| `max_cost` | `` `tool "${name}" costs ${price}, would bring cost to ${cost + price} of ${maxCost}` `` |
| `killed` | the kill switch's reason |
| `no_action` | `model returned neither a final answer nor a tool call` |

**`explain(result): string`:**
- `'done'`: `` `Finished after ${n} step(s): ${tokens} tokens, cost ${cost}.` ``
- otherwise: `` `Stopped (${reason}) after ${n} step(s): ${detail}.` ``

where "step(s)" is `step` when `n === 1` and `steps` otherwise. Example: `Stopped (max_tokens) after 2 steps: used 120 of 100 tokens.`

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
