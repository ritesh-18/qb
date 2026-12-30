# 030 · Tool-calling Agent Loop: Solution and analysis

## Why interviewers ask this

- **It is the agent.** Strip away the frameworks and every agent (ChatGPT with tools, Claude Code, Cursor's agent, the OpenAI Agents SDK, LangGraph's ReAct agent) runs this loop: call the model; if it asked for tools, run them and append the results; call the model again; stop when it answers in plain text. Anthropic's guide "Building effective agents" describes agents in exactly these terms.
- **The interesting engineering is in the edges.** What happens when a tool throws, when the model invents a tool name, when it asks for three tools at once, or when it calls `search("x")` forever? Interviewers use this question to see whether you think about cost, safety and termination, not just the happy path.
- **It combines earlier pieces:** the tool registry (029), structured arguments (027 and 028), and token budgets (001, 023).

**What they expect from a 2-year AI engineer:** a correct loop with the right message shapes and errors fed back to the model (L1), concurrent tool execution with ordered results and a concurrency limit (L2), and several independent stop conditions with a clear reason for each (L3). You should also talk about observability: you need to see every step of a run in your logs.

## The key idea

The conversation history is the agent's only memory. Each step appends to it:

```
user:       Weather in Pune and Delhi?
assistant:  toolCalls: [get_weather(Pune) id=1, get_weather(Delhi) id=2]     step 1
tool(1):    {"city":"Pune","tempC":31}
tool(2):    {"city":"Delhi","tempC":24}
assistant:  "Pune is 31°C and Delhi is 24°C."                                 step 2 -> done
```

Two invariants keep it working:

1. **Every tool call gets exactly one tool message, with the same id.** The model and the provider API pair calls with results by id. A missing result makes the next API call fail. That's why even skipped calls get a `Skipped: ...` message.
2. **Errors go into the history, not up the stack.** "unknown tool" or "invalid JSON" is information the model can act on. It usually fixes the call on the next step.

Termination is a set of independent guards, checked at fixed points:

```
loop:
  steps == maxSteps?                 -> stop 'max_steps'
  call LLM, add usage
  no tool calls?                     -> stop 'done'
  usage >= maxTokens?                -> skip calls, stop 'budget'
  any call repeated > maxRepeats?    -> skip calls, stop 'repeated_call'
  run calls (concurrently), append results in call order
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Loop, tool results, errors as messages | Copy history; one tool message per call; never throw for tool problems. |
| L2 | Parallel calls | A small worker pool (`mapLimit`); results written by index so order is kept. |
| L3 | Step limit, budget, repeat detection | Check guards before side effects; canonical call identity; keep the transcript valid when stopping. |

**Why concurrency matters (L2).** When the model asks for weather in five cities, running them one after another makes the user wait five times longer. Concurrent execution is easy, but unlimited concurrency can overload a rate-limited API, hence `maxConcurrency`. Results are stored by index, so the history order doesn't depend on which call finished first. That keeps runs reproducible.

**Why check the budget after the LLM call but before the tools (L3).** The LLM call has already been paid for. The tools haven't run yet, and they may have side effects (send an email, write a file) or cost money. Stopping there avoids doing work you'll never use. A final answer is returned even over budget, because throwing away a paid-for answer helps nobody.

**Why repeated-call detection.** A common failure is the model repeating the same search because the result didn't satisfy it, or alternating between two calls. `maxSteps` eventually stops it, but only after wasting every remaining step. Spotting identical calls stops it early. Canonical JSON makes `{"q":"x","page":1}` and `{"page":1,"q":"x"}` the same call; the test alternates key order to check this.

**Why skip the whole turn on a repeat.** Running some of a turn's calls and not others leaves a confusing state. Skipping all of them and stopping is simple and predictable. A softer alternative is to return "you already called this with the same arguments, the result was ..." and let the model continue. Mention it as an option.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The loop:

```ts
for (;;) {
  if (steps >= maxSteps) return finish('max_steps', null);
  steps++;
  const res = await opts.llm([...messages]);
  usage.inputTokens += res.usage?.inputTokens ?? 0;
  usage.outputTokens += res.usage?.outputTokens ?? 0;

  const calls = res.toolCalls ?? [];
  messages.push(calls.length ? { role: 'assistant', content: res.content, toolCalls: calls }
                             : { role: 'assistant', content: res.content });
  if (calls.length === 0) return finish('done', res.content);

  if (opts.maxTokens !== undefined && usage.inputTokens + usage.outputTokens >= opts.maxTokens) {
    skipAll(calls, 'token budget exceeded');
    return finish('budget', null);
  }

  const counts = new Map(seen);                     // count this turn without committing
  let repeated = false;
  for (const c of calls) {
    const n = (counts.get(callKey(c)) ?? 0) + 1;
    counts.set(callKey(c), n);
    if (n > maxRepeats) repeated = true;
  }
  if (repeated) { skipAll(calls, 'repeated call'); return finish('repeated_call', null); }
  for (const [k, n] of counts) seen.set(k, n);

  const results = await mapLimit(calls, maxConcurrency, (c) => runTool(opts.tools, c));
  calls.forEach((c, i) => messages.push({ role: 'tool', toolCallId: c.id, content: results[i]! }));
}
```

The worker pool keeps order by writing into an index:

```ts
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) { const i = next++; results[i] = await fn(items[i]!); }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
```

`next++` is safe without locks because JavaScript runs one piece of code at a time; workers only switch at `await`.

## Complexity

With `s` steps and `c` tool calls in total:

- **LLM calls:** at most `maxSteps`. This is what costs money and time.
- **History size:** grows with every step, and the whole history is sent each time, so total input tokens grow roughly quadratically with the number of steps. That's why long agent runs need summarization or trimming of old tool results (question 023).
- **Repeat detection:** O(argument size) per call for canonical JSON, O(1) map lookups.
- **Wall-clock time per step:** the slowest tool (with unlimited concurrency) instead of the sum of all tools.

## Common mistakes

1. Throwing when a tool fails, which ends the run instead of letting the model recover.
2. Forgetting to append the assistant message that contains the tool calls before the tool results. Provider APIs reject a tool result that doesn't follow its call.
3. Leaving a tool call without a result when stopping early, so the saved conversation can't be continued.
4. Appending results in completion order, which makes runs non-deterministic and confuses debugging.
5. No step limit, or a step limit as the only guard.
6. Comparing raw argument strings for repeat detection, so key order or whitespace hides repeats.
7. Running tools before checking the budget, which wastes money and causes side effects you then ignore.
8. Mutating the caller's messages, so a retry of the whole run starts with a polluted history.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| no tools → done in one step | The exit condition and message shape (no `toolCalls` key). |
| tool result fed back | Exact tool message and that the next LLM call sees it. |
| unknown tool, throw, bad JSON, non-object | Every error becomes a readable message. |
| string / undefined results, empty arguments | Content rules. |
| caller messages unchanged, usage summed | Immutability and accounting. |
| all calls start before any finishes | Real concurrency, using deferred promises. |
| results in call order | Order is independent of timing. |
| maxConcurrency = 2 peak | The pool limit works. |
| one failure doesn't affect others | Isolation between calls. |
| maxConcurrency < 1 | Validation. |
| canonicalJson | Key-order-independent identity. |
| maxSteps | Hard stop, exact number of calls, validation. |
| budget | Pending tools skipped, transcript kept valid. |
| final answer over budget | A paid-for answer is not thrown away. |
| repeated call with shuffled keys | Canonical repeat detection across turns. |
| duplicates within one turn | Counting includes the current batch; different arguments don't count. |

## How to test

```bash
cd practice/ai
npm test -- 030
npx vitest 030                  # watch mode
npx vitest run 030 -t "L3"      # one level
npm run test:solution -- 030
```

## Follow-up questions to expect

- **"How do you add human approval for dangerous tools?"** Mark tools as needing approval. When the model calls one, pause the run, save the history, and ask the user. On approval run it; on rejection append a tool message like "User declined" and continue. Saving the history means the pause can last minutes or days.
- **"How would you make runs observable?"** Emit a trace span per step and per tool call with inputs, outputs (redacted), timing, tokens and the stop reason. Tools such as OpenTelemetry-based tracing, LangSmith or Langfuse are used for this. Without traces, agent bugs are nearly impossible to debug.
- **"What if a tool is slow or hangs?"** Wrap each tool with a timeout and an abort signal (question 029), and return a timeout error to the model so it can try something else.
- **"How do you stop the history from exploding?"** Truncate large tool results, summarize old steps, or drop raw tool outputs once the model has used them and keep only a short note.
- **"How do you test an agent?"** Unit-test the loop with scripted fake LLMs (as here). Then run scenario evaluations with the real model: a set of tasks with checks on the final answer, the tools used, the number of steps and the cost. Track those numbers across prompt and model changes.
