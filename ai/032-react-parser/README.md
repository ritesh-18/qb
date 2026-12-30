# 032 · ReAct output parser

**Topic:** agents, output parsing · **Why it matters:** a ReAct agent is only as reliable as the code that reads the model's text. One unparsed reply and the agent crashes or loops.

ReAct ("Reason + Act") is the prompting pattern where the model writes a `Thought`, picks an `Action` (a tool) with an `Action Input`, reads the `Observation` (the tool's result) and repeats until it writes a `Final Answer`. Build the parser, then the loop around it. Write your code in `src/index.ts`.

```bash
npm test -- 032
npm run test:solution -- 032
```

`ReActParseError`, `MaxStepsError` and `PARSE_ERROR_OBSERVATION` are given in the starter.

---

## L1 · Parse Thought / Action / Action Input / Final Answer

```ts
parseReAct('Thought: I need the weather\nAction: weather\nAction Input: Delhi');
// { type: 'action', thought: 'I need the weather', action: 'weather', actionInput: 'Delhi' }

parseReAct('Final Answer: Paris');
// { type: 'final', answer: 'Paris' }
```

`parseReAct(text: string): ReActStep`, where

```ts
type ReActStep =
  | { type: 'action'; thought?: string; action: string; actionInput: string }
  | { type: 'final'; thought?: string; answer: string };
```

- A **label** is one of `Thought:`, `Action:`, `Action Input:`, `Final Answer:` at the start of a line. Its value is the rest of that line plus any following lines up to the next label, trimmed.
- Leave out `thought` (the key itself, not `undefined`) when there is no `Thought:` line.
- Throw `ReActParseError` when:
  - there is neither an `Action:` nor a `Final Answer:` (this includes `''`);
  - there is an `Action:` but no `Action Input:` (the message must mention `Action Input`);
  - an `Action:` comes **before** a `Final Answer:` (the message must contain `both`). The model has to choose.

## L2 · Robust to formatting variants

Real models drift from the format. The same `parseReAct` must also handle:

- **Any case and spacing:** `thought:`, `ACTION INPUT :`, leading spaces.
- **Markdown bold:** `**Action:** search` and `**Action**: search`.
- **`Action_Input:`** and `ActionInput:` as spellings of `Action Input:`.
- **Windows line endings** (`\r\n`).
- **Quotes or backticks** around the tool name: `` Action: `search` `` gives `search`.
- **Multi-line Action Input** that is wrapped in a code fence (```` ```json ... ``` ````). Strip the fence and keep the inside, trimmed.
- **Final Answer runs to the end of the text.** Once you have seen `Final Answer:`, every later line is part of the answer, even one that starts with `Action:`.
- **Invented observations.** Models often keep going and write `Observation:` themselves. Stop parsing at the first `Observation:` line and ignore the rest.
- **Two actions in one reply.** Once you have an `Action` and an `Action Input`, a new `Thought:` or `Action:` line ends the parse. Return the first action.

## L3 · The loop, with a scratchpad and observation truncation

```ts
type Tool = (input: string) => Promise<string> | string;
type ReActTraceStep = { thought: string; action: string; actionInput: string; observation: string };

runReAct({ llm, tools, question, maxSteps?, maxObservationChars? })
  : Promise<{ answer: string; steps: ReActTraceStep[] }>
```

- `truncateObservation(obs, max)`: return `obs` if `obs.length <= max`, otherwise `obs.slice(0, max) + '...[truncated]'`.
- `renderScratchpad(steps)`: for each step, `Thought: ${thought}\nAction: ${action}\nAction Input: ${actionInput}\nObservation: ${observation}\n`, joined with nothing in between. An empty list gives `''`.
- Each turn calls `llm(prompt)` with exactly `` `Question: ${question}\n` + renderScratchpad(steps) ``.
- Parse the reply.
  - **Final answer:** return `{ answer, steps }`.
  - **Action:** call `tools[action](actionInput)`. Store the observation **after truncation** (`maxObservationChars`, default 2000) in a new step. A missing `thought` becomes `''`.
  - **Unknown tool:** the observation is `Error: unknown tool "<name>". Available: <names joined by ", ">`.
  - **Tool throws:** the observation is `Error: <message>`. Don't crash the loop.
  - **Parse error:** push a step with `thought`, `action` and `actionInput` all `''` and the observation `PARSE_ERROR_OBSERVATION`. It counts as a step.
- After `maxSteps` steps (default 8) without a final answer, throw `MaxStepsError`, which carries the `steps`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
