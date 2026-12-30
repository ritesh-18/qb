# 031 · Streaming Tool-call Delta Aggregator

**Topic:** streaming, tool calling · **Why it matters:** when you stream a response that contains tool calls, the tool name, id and JSON arguments arrive as small fragments, sometimes for several calls at once. You must rebuild the complete calls before you can run any of them.

Build the aggregator that turns a stream of deltas into a finished assistant message. Write your code in `src/index.ts`. The chunk format is modelled on OpenAI's Chat Completions streaming format, already parsed from SSE (see question 025).

```bash
npm test -- 031
npm run test:solution -- 031
```

```ts
type ToolCallDelta = { index: number; id?: string; name?: string; arguments?: string };
type StreamChunk = {
  role?: 'assistant';
  content?: string | null;
  toolCalls?: ToolCallDelta[];
  finishReason?: 'stop' | 'tool_calls' | 'length' | 'content_filter' | null;
};
```

---

## L1 · Text deltas

```ts
const a = new MessageAggregator();
a.push({ role: 'assistant', content: '' });
a.push({ content: 'Hel' });
a.push({ content: 'lo' });
a.text; // 'Hello'
```

- `new MessageAggregator({ onEvent? })`.
- `push(chunk)`: append `chunk.content` to the text. `null`, `''` and missing content add nothing.
- `text` is everything so far, exactly as received (spaces, newlines and multi-byte characters untouched). It starts as `''`.
- For each non-empty content delta, call `onEvent({ type: 'text', delta })`.

## L2 · Tool-call argument deltas

```ts
a.push({ toolCalls: [{ index: 0, id: 'call_1', name: 'get_weather', arguments: '' }] });
a.push({ toolCalls: [{ index: 0, arguments: '{"ci' }] });
a.push({ toolCalls: [{ index: 0, arguments: 'ty":"Pune"}' }] });
a.parsedToolCalls(); // [{ id: 'call_1', name: 'get_weather', args: { city: 'Pune' } }]
```

- Deltas are grouped by `index`. `index` must be a non-negative integer, or throw a `RangeError`.
- `id`: set when first seen. A **different** `id` later for the same index → `Error` containing `"conflict"`.
- `name` and `arguments`: append each fragment.
- `toolCalls()` returns `{ index, id, name, arguments }` for every index seen, sorted by index. Missing parts are `''`.
- `parsedToolCalls()` returns `{ id, name, args }` with `args = JSON.parse(arguments)`, where empty arguments mean `{}`. If any call's arguments don't parse, throw an `Error` with the message `invalid arguments for tool "<name>"`.
- A chunk may contain text and tool-call deltas.

## L3 · Interleaved calls, events and finish reasons

- One chunk may contain deltas for **several** indices, and fragments of different calls may alternate.
- Events (through `onEvent`):
  - `{ type: 'tool_call_start', index, id, name }` once per call, as soon as it has both an id and a name;
  - `{ type: 'tool_call_delta', index, delta }` for each non-empty argument fragment;
  - when a chunk has a `finishReason`: first process its content and deltas, then emit `{ type: 'tool_call_end', index }` for every call (sorted by index), then `{ type: 'finish', reason }`.
- `finishReason` is `null` until the finish chunk. After it, `push` throws an `Error` containing `"finished"`.
- `result()` throws an `Error` containing `"not finished"` before the finish. After it, it returns:

```ts
{
  role: 'assistant',
  content: string,                 // the text
  toolCalls: Array<{ index, id, name, arguments, args?, error? }>,
  finishReason,
  complete: boolean,               // true only for 'stop' and 'tool_calls'
}
```

- For each tool call in `result()`:
  - missing `id` or `name` → `error: 'missing id or name'`;
  - otherwise, arguments parse → `args` set (empty means `{}`);
  - otherwise `error: 'arguments truncated'` if the finish reason is `'length'`, else `error: 'invalid JSON arguments'`.
  - Leave `args` out when there's an error.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
