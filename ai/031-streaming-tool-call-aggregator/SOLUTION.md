# 031 · Streaming Tool-call Delta Aggregator: Solution and analysis

## Why interviewers ask this

- **Streaming plus tools is the normal case for agents.** You want the user to see text as it's generated, but the model may also decide to call tools halfway through. With streaming on, OpenAI's Chat Completions API sends tool calls as `delta.tool_calls` entries keyed by `index`: the first fragment carries `id` and `function.name`, and later fragments carry small pieces of `function.arguments`. Anthropic's Messages API does the same idea with `content_block_start` and `input_json_delta` events. SDK helpers (OpenAI's stream helpers, the Vercel AI SDK) hide this, but anyone writing a proxy, a custom client or a framework has to do it by hand.
- **It's a small state machine with real traps:** grouping by index rather than by arrival order, keeping arguments as strings until the end, knowing when a call is finished, and treating a cut-off stream (`finish_reason: "length"`) as different from a successful one.
- **It shows whether you'd run a half-built tool call.** Executing tools before the stream finishes, or with truncated arguments, is a real production bug.

**What they expect from a 2-year AI engineer:** correct text accumulation (L1), correct per-index assembly and parsing (L2), and interleaving plus finish-reason handling that never runs an incomplete call (L3). You should know what each finish reason means and what you do in each case.

## The key idea

Keep one **slot per index**. A delta only says "add this to slot N". Arrival order doesn't matter; the index does.

```
chunk 1: [ {index:1, id:'b', name:'get_time'}, {index:0, id:'a', name:'get_weather'} ]
chunk 2: [ {index:0, args:'{"city":'}, {index:1, args:'{"tz":"Asia/'} ]
chunk 3: [ {index:1, args:'Kolkata"}'} ]
chunk 4: [ {index:0, args:'"Delhi"}'} ], finish: tool_calls

slots:
  0: id=a name=get_weather args='{"city":' + '"Delhi"}'          -> {"city":"Delhi"}
  1: id=b name=get_time    args='{"tz":"Asia/' + 'Kolkata"}'     -> {"tz":"Asia/Kolkata"}
```

Arguments stay a **string** until the end. Fragments are cut at arbitrary points (`{"ci` + `ty"`), so you can't parse them early. Use the partial parser from question 026 if you need a preview, but never act on it.

The finish reason decides what the result means:

| finish reason | meaning | what you do |
| --- | --- | --- |
| `stop` | natural end of a text answer | show it |
| `tool_calls` | the model wants these tools run | validate and run them |
| `length` | hit the max-tokens limit | incomplete; don't run truncated calls; retry with a higher limit or ask to continue |
| `content_filter` | output was blocked | incomplete; show a safe fallback |

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Text deltas | Collect parts in an array and join on read; emit one event per non-empty delta. |
| L2 | Tool-call fragments | `Map<index, slot>`; id set once (conflict check); name and arguments appended; parse only on request. |
| L3 | Interleaving, events, finish | Start event when id and name are known; end events only at finish; `result()` reports per-call errors instead of throwing. |

**Why end events only come at the finish.** With interleaved calls you can't tell that call 0 is finished just because call 1 started; the test stream sends more of call 0 after call 1 began. The only reliable end signal is the finish reason. (Anthropic's format is different: it sends `content_block_stop` per block, so there you can end each call earlier.)

**Why `result()` reports errors per call instead of throwing.** One truncated call shouldn't hide the other valid calls or the text. The caller decides: send errors back to the model as tool results (question 030), or retry. `parsedToolCalls()` (L2) does throw, for callers who want all-or-nothing.

**Why distinguish "truncated" from "invalid".** They need different fixes. Truncation means raise `max_tokens` or ask the model to continue. Invalid JSON after a normal finish means the model made a mistake, which you report back for it to correct (question 028).

**Why check id conflicts.** A different id at the same index means you've mixed two streams (for example two choices with `n > 1`, or a bug in a proxy). Failing loudly is better than gluing two calls together.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The delta step:

```ts
private applyToolDelta(d: ToolCallDelta): void {
  if (!Number.isInteger(d.index) || d.index < 0) throw new RangeError(`bad tool call index: ${d.index}`);
  let slot = this.slots.get(d.index);
  if (!slot) {
    slot = { index: d.index, id: '', name: '', arguments: '', started: false };
    this.slots.set(d.index, slot);
  }
  if (d.id) {
    if (slot.id && slot.id !== d.id) throw new Error(`tool call id conflict at index ${d.index}`);
    slot.id = d.id;
  }
  if (d.name) slot.name += d.name;
  if (!slot.started && slot.id && slot.name) {
    slot.started = true;
    this.emit({ type: 'tool_call_start', index: slot.index, id: slot.id, name: slot.name });
  }
  if (d.arguments) {
    slot.arguments += d.arguments;
    this.emit({ type: 'tool_call_delta', index: slot.index, delta: d.arguments });
  }
}
```

Building the final message:

```ts
const toolCalls = this.toolCalls().map((c) => {
  if (!c.id || !c.name) return { ...c, error: 'missing id or name' };
  try {
    return { ...c, args: JSON.parse(c.arguments || '{}') };
  } catch {
    return { ...c, error: reason === 'length' ? 'arguments truncated' : 'invalid JSON arguments' };
  }
});
return { role: 'assistant', content: this.text, toolCalls, finishReason: reason,
         complete: reason === 'stop' || reason === 'tool_calls' };
```

## Complexity

With `n` total characters and `k` tool calls:

- **push:** O(size of the chunk) plus O(1) map work per delta. Appending to strings is cheap in modern JavaScript engines. For text, an array of parts joined on read avoids building many intermediate strings.
- **toolCalls / result:** O(k log k) to sort plus O(n) to parse arguments.
- **Memory:** O(n).

## Common mistakes

1. Assembling by arrival order ("the current call") instead of by `index`, which breaks as soon as calls interleave.
2. Trying `JSON.parse` on each fragment, or running a tool as soon as its arguments "look complete".
3. Expecting `id` and `name` on every delta. They come only in the first fragment for that index.
4. Treating `finish_reason: "length"` as success and running a call with truncated arguments, for example writing half a file.
5. Throwing away the text when tool calls are present. A message can contain both.
6. Accepting pushes after the finish, which hides bugs where two streams are mixed.
7. Trimming text deltas, which glues words together (deltas often start with a space).

## The tests, and what they prove

| Test | Why |
| --- | --- |
| text deltas joined, null/missing ignored | Basic accumulation. |
| multi-byte characters and whitespace kept | No trimming or mangling. |
| starts empty; text events | Initial state and the event contract. |
| one call from fragments | Arguments split mid-key and mid-value. |
| several calls in sequence, sorted | Index-based assembly. |
| text plus tool call; empty arguments | Mixed messages and the `{}` default. |
| broken arguments name the tool | Useful error from `parsedToolCalls`. |
| id conflict, bad index | Defensive checks. |
| interleaved calls | Fragments for different calls alternate. |
| event order | Start when known, deltas as they arrive, ends and finish last. |
| `length` → incomplete, truncated | Cut-off calls are never treated as runnable. |
| missing id/name, invalid JSON after normal finish | The other per-call error cases. |
| plain text with `stop` | The simple case end to end. |
| result before finish, push after finish, `content_filter` | Lifecycle rules. |

## How to test

```bash
cd practice/ai
npm test -- 031
npx vitest 031                  # watch mode
npx vitest run 031 -t "L3"      # one level
npm run test:solution -- 031
```

## Follow-up questions to expect

- **"Can you start running a tool before the stream finishes?"** Only when you know that call is complete and safe. With Anthropic's format, `content_block_stop` tells you a tool-use block is complete, so you can start it while the model is still writing other blocks. With OpenAI's index format you only know at the finish. Either way, only start read-only tools early; wait for side-effecting ones.
- **"How would you show tool calls in the UI while streaming?"** Use the start event to show "Calling get_weather...", and the partial JSON parser (question 026) on the argument string to preview fields. Mark it clearly as in progress.
- **"What about `n > 1` (several choices)?"** Each choice has its own index and its own tool calls. Keep one aggregator per choice index and route chunks by `choice.index`.
- **"How do you handle a stream that disconnects without a finish reason?"** Treat it as incomplete, like `length`: don't run any tool calls. Retry the request (it's not resumable with most providers), and log it with the request id.
- **"How would you support a second provider's format?"** Put a small adapter in front that converts each provider's events (Anthropic's `content_block_*`, Gemini's function-call parts) into one internal delta format, and keep this aggregator provider-neutral. That's the same approach the Vercel AI SDK and LiteLLM take.
