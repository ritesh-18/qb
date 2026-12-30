# 023 · Chat Memory Buffer

**Topic:** conversation memory, context windows · **Why it matters:** every chatbot eventually has a conversation longer than the model's context window, and how you shorten it decides whether the bot "forgets" the user's name or its own rules.

Build three memory strategies, from simplest to most useful. Write your code in `src/index.ts`. The LLM that writes summaries is an injected async function, so the tests use a fake one.

```bash
npm test -- 023
npm run test:solution -- 023
```

```ts
type Message = { role: 'system' | 'user' | 'assistant'; content: string };
```

---

## L1 · Keep the last N messages

```ts
const m = new BufferMemory(2);
m.add({ role: 'user', content: '1' });
m.add({ role: 'user', content: '2' });
m.add({ role: 'user', content: '3' });
m.getMessages(); // messages '2' and '3'
```

- `new BufferMemory(maxMessages)`: `maxMessages` must be an integer ≥ 1, or throw a `RangeError`.
- `add(message)` appends. If there are more than `maxMessages`, drop the oldest.
- `getMessages()` returns a **copy** in chronological order. Changing the returned array must not change the memory.
- `clear()` removes everything.

At L1 every message is treated the same, including system messages.

## L2 · Token-budget window that keeps system messages

`new TokenWindowMemory({ maxTokens, countTokens })`. `maxTokens` must be > 0, or throw a `RangeError`.

- `cost(message)` = `countTokens(message.content) + MESSAGE_OVERHEAD`, where `MESSAGE_OVERHEAD = 4`.
- `add(message)` appends. Nothing is thrown away; the window is computed on read.
- `getMessages()` returns:
  1. **All** system messages, in their original order, placed first (even a system message that was added in the middle of the chat).
  2. Then the **newest contiguous run** of non-system messages that fits in what's left of `maxTokens`. Walk back from the newest message and **stop at the first one that doesn't fit**, even if an older, shorter one would fit. The result must not have a gap.
- Errors (message must contain `"budget"`):
  - the system messages alone cost more than `maxTokens`;
  - there are non-system messages but even the newest one doesn't fit.
- An empty memory returns `[]`.
- `totalTokens()` is the total cost of `getMessages()`.

## L3 · Summary buffer

`new SummaryMemory({ maxTokens, countTokens, summarize, summaryReserve })`

```ts
type Summarize = (input: { previousSummary: string | null; messages: Message[] }) => Promise<string>;
```

- `summaryReserve` tokens are held back for the summary. It must be ≥ 0 and < `maxTokens`, or throw a `RangeError`. The window for the other messages is `maxTokens - summaryReserve`, computed exactly as in L2.
- `async getMessages()`:
  - If some non-system messages fall out of the window, call `summarize({ previousSummary, messages: dropped })` **once** with exactly those messages, in order. Store the result as the new summary and remove the dropped messages from memory for good.
  - Return: all system messages, then (if a summary exists) `{ role: 'system', content: SUMMARY_PREFIX + summary }`, then the window. `SUMMARY_PREFIX` is `'Summary of the earlier conversation: '`.
  - If nothing overflows, don't call `summarize`.
  - The same budget errors as L2 apply.
- **Idempotent:** each message is summarized at most once. Calling `getMessages()` again without adding anything must not call `summarize`.
- **Concurrent calls** (`Promise.all([m.getMessages(), m.getMessages()])`) share one summarization: `summarize` is called once.
- **Failure safe:** if `summarize` rejects, `getMessages()` rejects with that error and memory is unchanged, so a later call can try again with the same messages.
- `summaryCalls` counts calls to `summarize`. `currentSummary` is the latest summary or `null`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
