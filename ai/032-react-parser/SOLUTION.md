# 032 · ReAct output parser: Solution and analysis

## Why interviewers ask this

- **Agents fail at the edges, not in the happy path.** Models write `**Action:**`, forget the input, wrap JSON in code fences, or keep going and invent the tool's result. A parser that only handles the textbook format breaks in the first hour of real traffic. The interviewer wants to see you expect this.
- **It shows you understand the agent loop.** ReAct was published by Yao et al. (2022). LangChain's original agents used exactly this text format and parser, and its `OutputParserException` with "Could not parse LLM output" became one of the most common errors people hit. Most providers now offer native tool calling (structured JSON tool calls), but text-based ReAct is still used with open models, in small local setups, and in interviews because it makes the loop visible.
- **It's a good LLD exercise:** a small state machine over lines, clear error types, and a loop with limits.

**What they expect from a 2-year AI engineer:** a correct parser with clear errors (L1), sensible tolerance of formatting drift without accepting nonsense (L2), and a loop that turns every failure into feedback for the model instead of crashing, with step and size limits (L3). Mention that with native tool calling you'd skip the text parsing, but the loop, the limits and the error feedback stay the same.

## The key idea

Scan **line by line** and track which label you're inside. A label line starts a new field; any other line continues the current field.

~~~
Thought: I should search          -> thought = "I should search"
Action: search                    -> action  = "search"
Action Input: ```json             -> input   = "```json"
{"q": "llamas"}                   ->   + '{"q": "llamas"}'
```                               ->   + "```"   (fence stripped at the end)
Observation: llamas are...        -> STOP: the model invented this
~~~

Three rules make it robust:

1. **One label regex** handles case, spaces, `_`, and `**` bold: `^\s*\**\s*(thought|action\s*_?\s*input|action|final\s*answer|observation)\s*\**\s*:\s*\**`. Put `action input` **before** `action` in the alternation, or `Action Input:` matches as `Action` with value ` Input: ...`. (In this regex the colon has to follow directly, so it's safe either way. It's still a good habit.)
2. **Final Answer swallows the rest.** Answers often contain words like "Action:" in a numbered plan. Once you're in the final answer, stop looking for labels.
3. **Observation means stop.** The model has no tool results. If it writes `Observation:`, it's making them up, and anything after that (including a "Final Answer") is based on a hallucination. Also pass `stop: ["\nObservation:"]` to the real API so the model stops generating there and you don't pay for the tokens.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Strict parse into a tagged union | Errors are a specific class with a helpful message, because the message is shown to the model in L3. |
| L2 | Variants, fences, invented observations, multiple actions | Normalise labels with one regex; fixed priority rules instead of guessing. |
| L3 | The loop | Every failure (bad tool, tool error, parse error) becomes an observation. Hard limits on steps and observation size. |

### Why "both Action and Final Answer" is an error
If the model writes an action and then a final answer, it answered without seeing the tool result. Picking either one is a guess. Throwing (and in L3 feeding the error back) is what LangChain's ReAct parser does too. Note the order: a `Final Answer` followed by text that looks like an `Action:` is just a long answer, by rule 2.

### Why errors become observations
The model can fix its own mistakes if you tell it what went wrong: "unknown tool X, available: a, b" usually gets a correct retry. Crashing the whole request for a recoverable mistake wastes the work done so far. The step still counts toward `maxSteps`, so a model that keeps getting it wrong can't loop forever.

### Why truncate observations
A tool can return a 200 KB web page. The scratchpad is resent on **every** turn, so one big observation costs tokens again on each later step and can overflow the context window. Truncate (and better, summarise or extract) before it goes in. In production you'd truncate by tokens, not characters (see question 001).

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The parser's core:

```ts
for (const line of text.split(/\r?\n/)) {
  const m = LABEL_RE.exec(line);
  if (current === 'final') { fields.final!.push(line); continue; }   // answer runs to the end
  if (m) {
    const label = labelOf(m[1]!);
    if (label === 'observation') break;                               // invented observation
    if (label === 'final' && fields.action) throw new ReActParseError('...both...');
    if ((label === 'thought' || label === 'action') && fields.action && fields.input) break;
    if (fields[label]) break;                                         // repeated label: new step
    fields[label] = [m[2]!];
    current = label;
  } else if (current) {
    fields[current]!.push(line);                                      // multi-line value
  }
}
```

And the loop:

```ts
while (steps.length < maxSteps) {
  const output = await opts.llm(`Question: ${opts.question}\n${renderScratchpad(steps)}`);
  let step: ReActStep;
  try { step = parseReAct(output); }
  catch (err) {
    if (!(err instanceof ReActParseError)) throw err;
    steps.push({ thought: '', action: '', actionInput: '', observation: PARSE_ERROR_OBSERVATION });
    continue;
  }
  if (step.type === 'final') return { answer: step.answer, steps };
  // look up tool, run it, catch errors, truncate, push step
}
throw new MaxStepsError(steps);
```

## Complexity

- **parseReAct:** O(n) in the length of the text. One pass over the lines; each line is matched once against a regex without nested quantifiers that could backtrack badly.
- **runReAct:** O(S) LLM calls for S steps. Each prompt is O(total scratchpad size), so the total characters sent grow as O(S²) in the worst case. That's the real cost of ReAct, and the reason observation truncation and step limits matter.

## Common mistakes

1. Matching `Action:` before `Action Input:`, so the input is parsed as an action called `Input: ...`.
2. Taking only the first line of the Action Input, which breaks JSON inputs that span lines.
3. Trusting a `Final Answer` that comes after an invented `Observation:`. The answer is based on a made-up tool result.
4. Throwing out of the loop on a parse error or a tool error, instead of telling the model and letting it retry.
5. No step limit. A confused model can call the same tool forever, and every call costs money.
6. Putting the raw tool output into the scratchpad. One large page fills the context window and is resent on every turn.
7. Catching **every** error in the parse step. A network error from the LLM is not the model's fault. Only `ReActParseError` should become an observation.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| standard action, final with or without thought | The basic contract and the tagged union shape. |
| no action and no answer, missing input, both present | Each error rule, with a specific class or message. |
| case, bold, spacing | The label regex is tolerant. |
| multi-line input with a code fence | Values span lines; fences are stripped. |
| final answer containing "Action:" | The answer runs to the end. |
| invented observation | Parsing stops at `Observation:`. |
| two actions | Only the first is returned. |
| `Action_Input`, backticks, CRLF | Less common drift that still happens. |
| truncate and scratchpad format | Exact strings, so the prompt is predictable. |
| full loop with prompt check | The observation is fed back in the right place. |
| truncation in the loop | The scratchpad stores the cut version. |
| unknown tool, tool error, parse error | All become observations; the loop continues. |
| max steps | The loop always ends, and the error carries the trace. |

## How to test

```bash
cd practice/ai
npm test -- 032
npx vitest 032                  # watch mode
npx vitest run 032 -t "L2"      # one level
npm run test:solution -- 032
```

## Follow-up questions to expect

- **"Would you still parse text today?"** With providers that support native tool calling, no: the API returns structured tool calls and you validate their JSON arguments against a schema (question 028). Text ReAct is still useful for models without tool calling, and the loop design (limits, error feedback, truncation) is identical.
- **"How do you stop the model inventing observations?"** Pass a stop sequence such as `"\nObservation:"` to the API, so generation stops there. Keep the parser check as a second line of defence.
- **"The scratchpad grows every turn. What do you do in a long task?"** Truncate or summarise observations, summarise older steps into one note, or keep only the last few steps verbatim. Count tokens, not characters.
- **"How would you debug an agent that loops?"** Log the full trace (prompt, reply, parsed step, observation) per step. Look for the same action and input repeating; detect it in code and stop early, or tell the model "you already tried this".
- **"Is it safe to pass the Action Input straight to a tool?"** No. The input comes from the model, which may have read injected text from a web page. Validate inputs, allow-list tools, and require approval for anything with side effects (question 034).
