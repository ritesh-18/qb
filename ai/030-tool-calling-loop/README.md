# 030 · Tool-calling Agent Loop

**Topic:** agents · **Why it matters:** this loop (ask the model, run the tools it asks for, send back the results, repeat) is the core of every LLM agent. The hard part is making it stop: agents that loop forever burn money and can repeat side effects.

Write `runAgent` in `src/index.ts`. The LLM and the tools are injected functions, so tests use scripted fakes.

```bash
npm test -- 030
npm run test:solution -- 030
```

```ts
type ToolCall = { id: string; name: string; arguments: string }; // arguments is a JSON string
type Message =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; toolCalls?: ToolCall[] }
  | { role: 'tool'; toolCallId: string; content: string };
type LLMResponse = { content: string | null; toolCalls?: ToolCall[]; usage?: { inputTokens: number; outputTokens: number } };
```

---

## L1 · The loop

```ts
const result = await runAgent({ llm, tools: { get_weather }, messages: [{ role: 'user', content: 'Weather in Pune?' }] });
result.output;     // 'It is 31°C in Pune.'
result.stopReason; // 'done'
```

`runAgent({ llm, tools, messages })` returns `{ output, messages, steps, stopReason, usage }`.

- Work on a **copy** of `messages`; never change the caller's array. Pass a copy of the current history to each `llm` call.
- Each **step** calls `llm(history)` once and appends the assistant message:
  - with no tool calls (missing or empty): `{ role: 'assistant', content }` (no `toolCalls` key), then stop with `stopReason: 'done'` and `output: content`;
  - with tool calls: `{ role: 'assistant', content, toolCalls }`, then run every call and append one `{ role: 'tool', toolCallId, content }` per call, **in the order of the calls**. Then take another step.
- Running one call. Each problem becomes the tool message's `content`; nothing throws:
  - tool name not in `tools`: `Error: unknown tool "<name>"`
  - arguments not valid JSON: `Error: invalid JSON arguments` (empty string `''` means `{}`)
  - arguments valid JSON but not an object: `Error: arguments must be a JSON object`
  - the tool throws or rejects: `Error: <message>`
  - success: a string result as is, `undefined` as `''`, anything else `JSON.stringify`.
- `usage` is the sum of all responses' `usage` (missing counts as 0). `steps` is the number of LLM calls.

## L2 · Parallel tool calls

- Models often ask for several tools in one turn. Run them **concurrently**: all of them should start before any finishes.
- `maxConcurrency` (default `Infinity`) limits how many run at once. If it's below 1, reject with a `RangeError`.
- Tool messages are still appended in **call order**, not completion order.
- One failing call doesn't affect the others.

## L3 · Stopping safely

- `canonicalJson(value)`: JSON with object keys sorted at every level, so key order doesn't matter.
- **`maxSteps`** (default 10, must be an integer ≥ 1 or `RangeError`): before each LLM call, if `steps === maxSteps`, stop with `stopReason: 'max_steps'` and `output: null`.
- **`maxTokens`** (optional): after an LLM call that has tool calls, if total usage (input + output) ≥ `maxTokens`, don't run those tools. Stop with `'budget'`, `output: null`. A response **without** tool calls is still a normal `'done'`, even over budget.
- **`maxRepeats`** (default 2): a call's identity is `name` + `canonicalJson` of its parsed arguments (or the raw string if they don't parse). Before running a turn's calls, count them together with all calls already run, including duplicates within the turn. If any identity would exceed `maxRepeats`, run **none** of the turn's calls and stop with `'repeated_call'`, `output: null`.
- When you stop with tool calls that were not run, keep the transcript valid: append a tool message for each, with content `Skipped: token budget exceeded` or `Skipped: repeated call`. (Provider APIs reject a history where a tool call has no result.)

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
