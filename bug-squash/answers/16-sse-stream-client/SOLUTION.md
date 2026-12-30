# 16 · Streaming SSE client: Bugs, fixes and analysis

## What this round tests

- **Debugging method.** Can you go from a failing test to the line that causes it, without guessing?
- **Reading unfamiliar code fast.** Four small files, one data flow: bytes → text → lines → events → tokens. Once you see that pipeline, every bug has an obvious "which stage?" question.
- **Using AI critically.** Streaming code is where assistants give the most plausible wrong fixes, such as "just buffer the whole response" or "wrap JSON.parse in try/catch".
- **Explaining fixes.** Each bug here is one or two lines. The interviewer wants to hear *why* it was wrong.

Interviewers score: number of bugs fixed, quality of each fix (small, at the right layer), whether you wrote a test for the tickets, and how you used the AI.

## Suggested approach for the 45 minutes

1. **(3 min)** Run `npm test -- 16`. Note the 5 failures. Group them: three are parser tests, two are client tests.
2. **(5 min)** Map the code. Draw the pipeline: `connect()` → `ChunkDecoder.decode` → `SSEParser.feed` → `parseDelta` → `yield`.
3. **(15 min)** Fix the parser failures first. The client failures may be the same bugs showing up one level higher.
4. **(10 min)** Fix the remaining client failures.
5. **(12 min)** Tickets. Write a failing test for each (the outage one needs an injected `sleep`; the Hindi one needs byte-level chunking), then fix.
6. Run the full suite after every fix. One bug per commit.

## The bugs

### Bug 1 (L1): multi-line data joined without newlines

- **Symptom:** `keeps an event that has several data lines` gets `'line oneline two'`.
- **Where:** `src/parser.ts`, `dispatch()`.
- **Root cause:** The SSE spec says the `data:` lines of one event are joined with `\n`. The code joins them with `''`.
- **Fix:**
  ```diff
  -      data: this.dataLines.join(''),
  +      data: this.dataLines.join('\n'),
  ```
- **How to find it:** The failure message shows the two lines glued together. Search for `join` in the parser.
- **Good prompt for the AI:** "In the SSE spec, how should multiple `data:` lines in one event be combined? Compare that with `dispatch()` in this file."
- **Where AI goes wrong:** Rarely here. Some assistants suggest `join('\r\n')` "for compatibility". The spec says `\n`.

### Bug 2 (L2): `data:` with no space loses its first character

- **Symptom:** `works with servers that omit the space after "data:"` fails with a `StreamGaveUpError` that mentions a `SyntaxError`. Nothing in the error points at the parser.
- **Where:** `src/parser.ts`, `processLine()`.
- **Root cause:** The code assumes every field looks like `data: value` and slices at `colon + 2`. The spec says the space after the colon is optional, and only one leading space is removed. With `data:{"choices"...}` the `{` is cut off, `JSON.parse` throws, the client treats it as a network failure and reconnects until it gives up.
- **Fix:**
  ```diff
  -    const value = colon === -1 ? '' : line.slice(colon + 2);
  +    let value = colon === -1 ? '' : line.slice(colon + 1);
  +    if (value.startsWith(' ')) value = value.slice(1);
  ```
- **How to find it:** The error mentions `SyntaxError`, so ask "what string did `JSON.parse` get?" Add one `console.log(event.data)` in the client and you see `"choices":...` with the brace missing. Then go to where `data` is built.
- **Good prompt for the AI:** "parseDelta receives `\"choices\":[...]}` with the opening brace missing when the server sends `data:{...}` with no space. Find where the parser extracts the field value and fix it per the SSE spec."
- **Where AI goes wrong:** Given only the failing test, assistants often suggest `line.slice(colon + 1).trim()`. That passes this test but is wrong: it strips meaningful whitespace (`data:  indented` must give `' indented'`), which the checks catch. Another common wrong fix is a `try/catch` around `JSON.parse` in `parseDelta` that returns `''`. That hides the symptom by silently dropping tokens.

### Bug 3 (L2): an event split across two chunks is lost

- **Symptom:** `handles an event split across two chunks` and `yields tokens whose events arrive in small pieces` fail. Tokens go missing.
- **Where:** `src/parser.ts`, `feed()`.
- **Root cause:** `feed()` saves the incomplete last line in `this.buffer`, but never puts it back in front of the next chunk. It splits only the new `text`, so the first half of a split line is thrown away.
- **Fix:**
  ```diff
  -    const lines = text.split('\n');
  +    this.buffer += text;
  +    const lines = this.buffer.split('\n');
       this.buffer = lines.pop() ?? '';
  ```
- **How to find it:** Write a minimal reproduction: `feed('data: {"tok')` then `feed('en":1}\n\n')`. Then ask "where does the leftover go?" A variable that is written but never read is the clue.
- **Good prompt for the AI:** "SSEParser.feed stores the trailing partial line in this.buffer. Is this.buffer ever read? Show the smallest change so a line split across feed() calls is parsed correctly."
- **Where AI goes wrong:** This is the **AI-trap bug** of this question. If you paste only the failing client test, a common suggestion is to "collect all chunks first, then parse", for example by concatenating every chunk in `streamTokens` before calling `feed`. That makes the tests pass but removes streaming: the user sees nothing until the whole answer has arrived. The test `yields the first token before the response has finished` is there to catch that "fix". The real bug is one missing line in the parser.

### Bug 4 (L1): reading continues after `[DONE]`

- **Symptom:** `closes the connection at [DONE] even if the server keeps sending` gets `['Hi', 'stray']`, and the connection is not closed.
- **Where:** `src/client.ts`, `streamTokens()`.
- **Root cause:** On `[DONE]` the code sets `finished = true` and `break`s, but that `break` only leaves the inner `for (const event of ...)` loop. The outer `for await` over chunks keeps reading, and later events are still turned into tokens. The line that should leave the outer loop (`if (finished) break;`) is missing.
- **Fix:**
  ```diff
         if (parser.retryMs !== undefined) retryMs = parser.retryMs;
  +      if (finished) break;
       }
  ```
- **How to find it:** Read the loop structure. Ask "which loop does this `break` leave?"
- **Good prompt for the AI:** "In streamTokens, after [DONE] is seen, which loop does `break` exit? Make the client stop reading the connection at [DONE] with the smallest change."
- **Where AI goes wrong:** Some assistants suggest skipping events after `[DONE]` with `if (finished) continue;`. Tokens stop, but the client still reads the connection to the end. With a server that keeps the connection open, the stream never ends. Breaking out of `for await` also calls the iterator's `return()`, which closes the HTTP stream. That's what the test checks.

### Bug 5 (L3): `retry:` treated as seconds

- **Symptom:** Ticket #4471. After an outage, clients don't come back.
- **Where:** `src/parser.ts`, the `retry` case in `processLine()`.
- **Root cause:** The SSE `retry:` field is in **milliseconds**. The code multiplies by 1000, so `retry: 10000` becomes 10,000,000 ms, about 2.8 hours. Clients "reconnect", just not today.
- **Fix:**
  ```diff
  -        if (/^\d+$/.test(value)) this.retryMs = Number(value) * 1000;
  +        if (/^\d+$/.test(value)) this.retryMs = Number(value);
  ```
- **How to find it:** Check units. The ticket says "almost no reconnects", not "too many". Inject a fake `sleep` and log what it receives.
- **Good prompt for the AI:** "What unit is the SSE `retry:` field in, according to the WHATWG spec? Check whether SSEParser stores it in the same unit that streamTokens passes to sleep()."
- **Where AI goes wrong:** Assistants often suggest capping the delay (`Math.min(retryMs, 30000)`). That hides the bug instead of fixing the unit. It also ignores what the server asked for.

### Bug 6 (L3): multi-byte characters broken at chunk boundaries

- **Symptom:** Ticket #4502. Hindi (and emoji) sometimes shows `�`.
- **Where:** `src/decoder.ts`, `decode()`.
- **Root cause:** A Devanagari character is 3 bytes in UTF-8 and an emoji is 4. If a network chunk ends in the middle of one, `TextDecoder.decode(chunk)` without `{ stream: true }` treats the partial bytes as invalid and outputs `U+FFFD`. With `stream: true`, the decoder holds the partial bytes and joins them with the next chunk. It's "random" because it depends on where TCP happened to split the data.
- **Fix:**
  ```diff
  -    return this.decoder.decode(chunk);
  +    return this.decoder.decode(chunk, { stream: true });
  ```
- **How to find it:** "English fine, Hindi broken" means bytes vs characters. Write a test that splits the UTF-8 bytes of `'नमस्ते'` at every position.
- **Good prompt for the AI:** "Our SSE client decodes each network chunk with TextDecoder separately. What happens when a 3-byte UTF-8 character is split across two chunks? Show the fix in ChunkDecoder."
- **Where AI goes wrong:** A common suggestion is to "strip `\uFFFD` characters". That deletes the broken letter. Another is to decode the whole body at the end, which removes streaming again.

## Regression tests to write

```ts
it('waits the number of milliseconds the server asked for', async () => {
  const server = fakeServer(['retry: 10000\n\n', delta('a'), new Error('ECONNRESET')], [delta('b'), 'data: [DONE]\n\n']);
  const sleep = vi.fn(() => Promise.resolve());
  await collect(streamTokens({ connect: server.connect, sleep }));
  expect(sleep).toHaveBeenCalledWith(10000);
});

it('keeps Hindi text intact when characters are split across chunks', async () => {
  const body = delta('नमस्ते') + 'data: [DONE]\n\n';
  for (let size = 1; size <= 6; size++) {
    const server = fakeServer(byteChunks(body, size));
    expect(await collectText(streamTokens({ connect: server.connect, sleep: async () => {} }))).toBe('नमस्ते');
  }
});
```

Testing every split size (1 to 6 bytes) matters: a single fixed split may happen to land on a character boundary.

## Using AI well in this round

1. **Give it the pipeline, not just the test.** "Bytes go through ChunkDecoder, then SSEParser, then parseDelta" turns a vague "tokens are missing" into a question about one stage.
2. **Ask it to explain before it fixes.** "Why would `JSON.parse` get a string with the first brace missing?" gets a better answer than "fix this test".
3. **Ask for the spec.** SSE has a short, precise spec (WHATWG HTML, "Server-sent events"). Ask the AI what the spec says about the space after the colon, `retry`, and joining data lines. Then compare it with the code.
4. **Refuse fixes that change behaviour you didn't test.** "Buffer the whole response" and `.trim()` both pass the failing test and break something else. Ask: "what else does this change affect?"
5. **Watch for try/catch "fixes".** Catching the `SyntaxError` hides bugs 2 and 3. A parse error in a streaming client usually means the framing is wrong, not the JSON.
6. **Check it didn't touch tests or helpers.** `tests/helpers.ts` is part of the tests.
7. **Run the full suite after each fix.** Bugs 2 and 3 both show up as client failures.

## How to test

```bash
npm test -- 16                 # visible tests against src/
npm run check -- 16            # plus the hidden-style checks
npm run test:solution -- 16    # visible tests against solution/
npm run check:solution -- 16   # everything against solution/
```

## What interviewers ask afterwards

- **How would you stop this class of bug in future?** Test the parser with property-based tests: take any valid stream, split it at every possible position (bytes and characters), and check the output is the same. That one test finds bugs 3 and 6.
- **Why not use `EventSource`?** The browser `EventSource` only does GET, can't send an `Authorization` header or a POST body, so LLM clients usually parse SSE themselves over `fetch`. In Node, the same parsing applies.
- **What should happen to tokens already shown when a reconnect replays events?** That's why the client sends `Last-Event-ID`: the server resumes after that id. Without ids, the client would need to deduplicate or restart the answer.
- **How do you choose the reconnect delay?** Use the server's `retry` if given, otherwise exponential backoff with jitter, so thousands of clients don't reconnect at the same moment after an outage.
- **Where else does the "split across chunks" bug appear?** Anywhere you frame messages over a stream: newline-delimited JSON, TCP protocols, log tailing. Always keep the partial tail.
