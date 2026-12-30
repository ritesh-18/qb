# 16 · Streaming SSE client

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

This is the client our chat app uses to stream an LLM reply token by token over server-sent events (SSE). `src/parser.ts` turns raw text into SSE events, `src/decoder.ts` turns network bytes into text, `src/tokens.ts` reads the JSON payload of each event, and `src/client.ts` ties it together: it connects, yields tokens, stops at `[DONE]`, and reconnects with `Last-Event-ID` when the connection drops.

## Your job
1. Run `npm test -- 16`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 16` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Some tests in `tests/index.test.ts` fail. Start there.

### From customers and support

> **Ticket #4471 (P1, SRE team):** "During last night's 10-minute outage of the model gateway, the chat widget never came back for most users. We send `retry: 10000` so clients wait 10 seconds before reconnecting. Our gateway logs show almost no reconnects at all after the outage. Users had to refresh the page."

> **Ticket #4502 (from a customer in Pune):** "When I ask questions in Hindi, the answer sometimes has � symbols in the middle of words. Same question in English is always fine. It looks random: asking again sometimes fixes it."

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in `tests/` or `checks/`.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands
```bash
npm test -- 16                 # visible tests against your code in src/
npx vitest 16                  # watch mode while you work
npm run check -- 16            # visible tests + hidden-style checks
npm run test:solution -- 16    # the same tests against the reference solution
```

When you're done, read [SOLUTION.md](../answers/16-sse-stream-client/SOLUTION.md). It contains spoilers.
