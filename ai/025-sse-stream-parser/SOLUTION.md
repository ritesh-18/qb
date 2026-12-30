# 025 · Server-Sent Events Parser: Solution and analysis

## Why interviewers ask this

- **Streaming is the default UX for LLM apps.** Users see tokens appear as they are generated. The OpenAI Chat Completions and Responses APIs, the Anthropic Messages API and most other providers deliver those tokens as server-sent events (SSE) over a normal HTTP response. SDKs hide this, but AI engineers often write their own proxy, edge function or backend-for-frontend that has to parse and re-emit the stream.
- **The network doesn't respect your message boundaries.** TCP delivers bytes in whatever chunks it likes. A chunk can end in the middle of `data: {"te`, between `\r` and `\n`, or in the middle of a 4-byte emoji. Code that does `chunk.split('\n\n')` works on localhost and breaks in production behind a proxy.
- **It tests protocol reading.** The SSE rules are short and precise (the WHATWG HTML spec). Interviewers like seeing you follow a spec rather than guess.

**What they expect from a 2-year AI engineer:** a line-buffered parser that is correct for any chunking (L1, L2), knowledge of `[DONE]` and UTF-8 streaming decode, and an understanding of how `Last-Event-ID` and `retry` make reconnects resumable (L3), plus a fair comment on when LLM streams can and can't actually resume.

## The key idea

Keep a **buffer**. Append each chunk, cut off every complete line, and leave the incomplete tail in the buffer for next time. Lines drive a tiny state machine: data lines collect, and a blank line dispatches.

```
chunk 1: "event: delta\nda"        -> line "event: delta"   buffer "da"
chunk 2: "ta: hi\n"                -> line "data: hi"       buffer ""
chunk 3: "\n"                      -> line ""  -> dispatch {type:'delta', data:'hi'}
```

Two details make it correct for every chunking:

1. **CR at the end of a buffer.** `\r` might be a whole line ending, or the first half of `\r\n`. You can't know until the next chunk arrives, so wait. Otherwise you'd see `\r` as one line end and then `\n` as an extra blank line, which dispatches an event too early.
2. **Bytes, not strings.** `fetch` gives you `Uint8Array` chunks. Decode with one `TextDecoder` and `{ stream: true }` so it holds back the first bytes of a character split across chunks.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Fields, blank-line dispatch, comments | Line state machine; reset type and data after each dispatch. |
| L2 | Any chunk boundary, CRLF, bytes, BOM, `[DONE]` | Buffer the incomplete tail; hold a trailing CR; streaming `TextDecoder`; a `done` latch. |
| L3 | `id`, `retry`, reconnecting client | `lastEventId` persists across events and connections; `resetConnection` drops half-events only. |

**Why `[DONE]` is special.** It isn't part of the SSE standard. OpenAI's Chat Completions stream sends `data: [DONE]` as an end marker. If you pass it to `JSON.parse` you crash, and if you ignore it you can't tell a finished stream from a dropped one. Anthropic's API instead sends a typed `message_stop` event. A good parser layer makes the end of the stream explicit.

**Why `id` persists.** The spec says the last event id stays until a new `id` field changes it. On reconnect, the client sends it as the `Last-Event-ID` header, and a server that supports it resumes after that event. That's why the test reconnects with `'2'`: event `b` was the last one fully received.

**Why discard the half-event on reconnect.** The first connection dropped while sending `data: half`. That event was never finished. If you kept it, the next connection's first line would be glued onto it. `resetConnection()` throws away the partial state but keeps `lastEventId` and `retry`.

**Why count only consecutive failures.** A long chat stream might drop twice in ten minutes and recover each time. That's healthy. Five drops in a row with no events means the server is down, and you should give up and show an error.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). Line splitting:

```ts
private drain(atEnd: boolean): void {
  for (;;) {
    if (this._done) return;
    const lf = this.buf.indexOf('\n');
    const cr = this.buf.indexOf('\r');
    const idx = lf === -1 ? cr : cr === -1 ? lf : Math.min(lf, cr);
    if (idx === -1) return;
    let next = idx + 1;
    if (this.buf[idx] === '\r') {
      if (idx === this.buf.length - 1 && !atEnd) return; // maybe half of CRLF: wait
      if (this.buf[idx + 1] === '\n') next = idx + 2;
    }
    const line = this.buf.slice(0, idx);
    this.buf = this.buf.slice(next);
    this.line(line);
  }
}
```

Field handling and dispatch:

```ts
private line(line: string): void {
  if (line === '') return this.dispatch();
  if (line.startsWith(':')) return;                 // comment / keep-alive
  const colon = line.indexOf(':');
  const field = colon === -1 ? line : line.slice(0, colon);
  let value = colon === -1 ? '' : line.slice(colon + 1);
  if (value.startsWith(' ')) value = value.slice(1); // only ONE space
  // data -> push, event -> type, id -> lastEventId (no NUL), retry -> digits only
}

private dispatch(): void {
  // reset type and data first, then:
  if (!hasData) return;
  if (data === '[DONE]') { this._done = true; this.opts.onDone?.(); return; }
  this.onEvent({ type, data, id: this._lastEventId });
}
```

The client loop:

```ts
for (;;) {
  gotEvent = false;
  try {
    for await (const chunk of this.opts.connect(parser.lastEventId)) {
      parser.push(chunk);
      if (parser.done) break;
    }
  } catch { /* treated like an early close */ }
  if (parser.done) return { events, reconnects };
  parser.resetConnection();
  failures = gotEvent ? 1 : failures + 1;
  if (failures > maxRetries) throw new Error(`gave up after ${maxRetries} retries`);
  await this.opts.sleep(parser.retry ?? this.opts.defaultRetryMs ?? 1000);
  reconnects++;
}
```

## Complexity

- **push:** O(chunk length) amortized for scanning. The `slice` per line copies the rest of the buffer, so a huge chunk with thousands of lines is O(n²) in the worst case. Fix it by tracking a start index and slicing once at the end of `drain`. Real LLM chunks are small, so the simple version is fine.
- **Memory:** O(longest line + current event's data).
- **Client:** O(1) extra state; the reconnect delay comes from the server or the default.

## Common mistakes

1. `chunk.split('\n\n')` per chunk, which breaks whenever an event spans two chunks.
2. Decoding each `Uint8Array` with a fresh `TextDecoder` (or `Buffer.toString`), which turns a split emoji or Hindi character into `�`.
3. Treating `\r\n` split across chunks as two line endings, producing a spurious blank line and an early dispatch.
4. Trimming the value (`value.trim()`) instead of removing exactly one leading space. Token deltas often start with a space, and trimming glues words together.
5. Passing `[DONE]` to `JSON.parse`.
6. Forgetting to reset the event type after dispatch, so every later event gets the old type.
7. Reconnecting in a tight loop with no delay, which hammers a server that is already struggling.
8. Keeping a half-received event across a reconnect.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| simple data event, event type reset | Basic dispatch and the reset after each event. |
| one leading space, comments, unknown fields | Exact field rules. |
| blank line without data / `data:` alone | Empty-data edge cases from the spec. |
| no dispatch without blank line; end discards | Unfinished events are never emitted. |
| split at every possible position | The parser is correct for any chunking. |
| multi-line data | Joined with `\n`. |
| CRLF, lone CR, CRLF split across chunks | All three line endings, and the trailing-CR wait. |
| UTF-8 split mid-character, BOM | Streaming decode. |
| `[DONE]` | End marker handled, nothing after it. |
| id persists, id-only block | `lastEventId` semantics. |
| NUL id, bad retry ignored | Spec validation rules. |
| reconnect with Last-Event-ID and retry delay | Resume, server-controlled delay, half-event discarded. |
| default delay | Fallback when the server sends no `retry`. |
| gives up after maxRetries | Bounded retries. |
| events reset the failure count | Only consecutive failures count. |

## How to test

```bash
cd practice/ai
npm test -- 025
npx vitest 025                  # watch mode
npx vitest run 025 -t "L3"      # one level
npm run test:solution -- 025
```

## Follow-up questions to expect

- **"Can you resume an LLM stream after a drop?"** Usually not with the provider directly: most LLM APIs don't support `Last-Event-ID`, so the generation is lost. To support resume, put your own server in between. It consumes the provider stream, stores events (for example in Redis with ids), and lets the browser reconnect with `Last-Event-ID` to replay what it missed.
- **"Why SSE and not WebSockets?"** SSE is plain HTTP, one direction (server to client), works through most proxies and CDNs, and has reconnect built in. Chat replies only need server-to-client streaming, so SSE is simpler. WebSockets make sense for two-way, low-latency traffic such as voice.
- **"Why do some streams arrive all at once?"** A proxy or load balancer is buffering the response (nginx `proxy_buffering`, some CDNs, compression middleware). Disable buffering for that route and send `Cache-Control: no-cache`.
- **"How do you cancel a stream when the user clicks Stop?"** Abort the `fetch` with an `AbortController`. That closes the connection, and most providers stop generating, so you stop paying for tokens nobody will read.
- **"What would you log?"** Time to first token, total duration, number of events, reconnects and the finish reason. Time to first token is the latency users feel most.
