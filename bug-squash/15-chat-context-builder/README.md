# 15 · LLM chat context builder

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

This is the part of TiffinBox's customer-support chatbot (a home-food delivery app in Pune) that decides which messages are sent to the LLM on every turn. The model has a fixed context window, so long chats must be trimmed: the system prompt is always kept, then as many recent messages as fit, and room is left for the reply. Assistant tool calls and their tool results must stay together, or the chat API rejects the request.

Quick tour of `src/`:

- `types.ts`: `Message` (with `toolCalls` and `toolCallId`), `BuildOptions`, `BuiltContext`, `ContextOverflowError`.
- `tokens.ts`: a cheap token estimate (`estimateTokens`, `messageTokens`, `totalTokens`).
- `messages.ts`: `groupMessages` (what must be kept or dropped together) and `findOrphanToolMessages`.
- `builder.ts`: `buildContext`, which picks the messages. Read its doc comment; it is the spec.

## Your job
1. Run `npm test -- 15`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 15` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Several tests in `tests/` fail. Start there.

### From customers and support

> **Ticket CS-3307 (support lead, Hindi-language queue):** "Long chats in Hindi fail with `400 context_length_exceeded` from the LLM provider. The same length of chat in English is fine. The logs say our builder estimated the Hindi request at about 560 tokens, well under the limit, but the provider counted far more."

> **Ticket CS-3342 (customer, via app review):** "I pasted my whole order history to ask about a refund, and the bot suddenly stopped acting like TiffinBox support. It called itself 'an AI language model', said it couldn't see any orders, and recommended other food apps."

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in `tests/` or `checks/`.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands

```bash
npm test -- 15                # visible tests against src/
npx vitest 15                 # watch mode
npm run check -- 15           # visible tests + hidden-style checks
npm run test:solution -- 15   # the reference solution (should be all green)
```

When you're done, read [SOLUTION.md](../answers/15-chat-context-builder/SOLUTION.md). It contains spoilers.
