# 025 · Server-Sent Events Parser

**Topic:** streaming LLM responses · **Why it matters:** OpenAI, Anthropic and most LLM APIs stream tokens as server-sent events (SSE). If your parser mishandles a chunk boundary, users see broken text or a stream that never finishes.

Build an SSE parser that works on raw network chunks, then a client that reconnects. Write your code in `src/index.ts`. The connection and `sleep` are injected, so tests run instantly.

```bash
npm test -- 025
npm run test:solution -- 025
```

The format in one paragraph: the stream is text made of lines. A line `field: value` sets a field. `data` lines add to the event's data. A **blank line** ends the event and dispatches it. Lines starting with `:` are comments. (Full rules: the WHATWG HTML spec, "Server-sent events".)

```ts
type SSEEvent = { type: string; data: string; id: string | null };
```

---

## L1 · Parse fields

```ts
const p = new SSEParser((e) => console.log(e));
p.push('event: delta\ndata: hello\n\n'); // { type: 'delta', data: 'hello', id: null }
```

- `new SSEParser(onEvent, opts?)`. `push(chunk)` feeds text. At L1 every chunk contains whole lines ending in `\n`.
- A line is split at the **first** `:` into field and value. If the value starts with a space, remove **one** space. A line with no colon is a field with an empty value.
- Fields: `data` (append to the data lines), `event` (sets the type). Unknown fields are ignored. Lines starting with `:` are comments and are ignored.
- On a blank line: if at least one `data` line was seen, call `onEvent({ type, data, id })` where `type` is the `event` value or `'message'`, and `data` is the data lines joined with `'\n'`. Then reset data and type for the next event. If no `data` line was seen, dispatch nothing (but still reset). `data:` with an empty value counts as a data line, so it dispatches `data: ''`.
- `id` is `null` until L3.
- `end()` signals the end of the stream. An event without its closing blank line is **discarded**.

## L2 · Real network chunks

- A chunk can end **anywhere**: mid-field, mid-line, between `\r` and `\n`.
- Line endings can be `\n`, `\r\n` or a lone `\r`. When a chunk ends with `\r`, wait for the next chunk to see whether a `\n` follows. (At `end()`, a final `\r` ends the line.)
- `push` also accepts a `Uint8Array` of UTF-8 bytes. A multi-byte character may be split across chunks. Use `TextDecoder` with `{ stream: true }`.
- If the stream starts with a byte-order mark (U+FEFF), drop it.
- `[DONE]`: OpenAI-style streams end with `data: [DONE]`. When an event's data is exactly `[DONE]`, don't emit it. Call `opts.onDone()` once, set `done` to `true`, and ignore everything after it, including later `push` calls.

## L3 · Event ids, retry and reconnecting

Parser additions:
- `id: x` sets `lastEventId` to `x` (unless the value contains a NUL character `\u0000`, which is ignored). It **persists** across events until changed, and it is set even if that block has no data. Every emitted event carries the current `lastEventId` as `id`.
- `retry: 2500` sets `retry` to `2500` if the value is only ASCII digits; otherwise ignore it. `retry` is `null` until set.
- `resetConnection()` throws away a half-received line or event (data, type, decoder state, BOM state) but **keeps** `lastEventId` and `retry`.

Client:

```ts
type Connect = (lastEventId: string | null) => AsyncIterable<string | Uint8Array>;
new SSEClient({ connect, onEvent, sleep, maxRetries = 3, defaultRetryMs = 1000 }).run(); // Promise<{ events, reconnects }>
```

- Use **one** parser for the whole run. Call `connect(parser.lastEventId)` and push every chunk into the parser.
- If `[DONE]` arrives, stop and resolve with `{ events, reconnects }` (events emitted, reconnections made).
- If the stream ends or throws before `[DONE]`, it counts as a drop: call `parser.resetConnection()`, `await sleep(parser.retry ?? defaultRetryMs)`, then reconnect (and count it in `reconnects`).
- Give up when a drop would make more than `maxRetries` **consecutive failed connections** (connections that delivered no events): reject with an `Error` whose message contains `"retries"`. A connection that delivered at least one event resets the count, so its own drop counts as 1.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
