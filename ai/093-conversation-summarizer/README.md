# 093 · Rolling Summarizer Scheduler

**Topic:** conversation memory · **Why it matters:** long chats outgrow the context window. Summarizing old turns keeps the conversation going without losing what matters, and deciding *when* and *what* to summarize is an everyday AI-engineering job.

Build a conversation memory that keeps recent turns verbatim and replaces older turns with summaries written by an LLM. The LLM and the token counter are injected, so the tests use mocks. Write your code in `src/index.ts`.

```bash
npm test -- 093
npm run test:solution -- 093
```

```ts
type Turn = { role: 'user' | 'assistant'; content: string; pinned?: boolean };
type Summary = { level: number; text: string; turns: number };
type SummarizeFn = (input: { texts: string[]; level: number; pinned: string[] }) => Promise<string>;
```

---

## L1 · Summarize when the token threshold is exceeded

```ts
const mem = new RollingMemory({ countTokens, summarize, maxTokens: 2000, keepRecent: 6 });
await mem.add({ role: 'user', content: 'Plan a trip to Goa' });
mem.context(); // { pinned: [], summaries: [...], recent: [...] }
```

- `new RollingMemory({ countTokens, summarize, maxTokens, keepRecent })`. Throw a `RangeError` if `maxTokens <= 0` or `keepRecent` is not an integer `>= 0`.
- `tokens()` is the sum of `countTokens` over every pinned fact, every summary's `text` and every recent turn's `content`.
- `add(turn): Promise<void>` appends the turn to `recent`. Then, **if `tokens() > maxTokens` and there are more than `keepRecent` recent turns**:
  - take every recent turn except the last `keepRecent` (the "older" turns),
  - format each as `` `${role}: ${content}` ``,
  - call `summarize({ texts, level: 0, pinned })` **once** for the whole batch,
  - append `{ level: 0, text, turns: texts.length }` to the summaries and remove the older turns from `recent`.
- Summarize at most once per `add`. Being exactly at `maxTokens` is fine.
- If `summarize` rejects, `add` rejects with that error and **no turns are removed**.
- `context()` returns copies: `{ pinned, summaries (oldest first), recent }`.

## L2 · Hierarchical summaries of summaries

- New option `fanout` (default `Infinity`, must be `>= 2`, otherwise `RangeError`).
- After adding a summary, if there are `fanout` summaries at level `L`, merge them: call `summarize({ texts: theirTexts, level: L + 1, pinned })` and replace them with one summary `{ level: L + 1, text, turns: sumOfTheirTurns }` at the position of the first one. Then check level `L + 1` the same way (it can cascade).
- The summaries list stays ordered oldest first, so higher levels come first.
- **Concurrent `add` calls are serialized.** If `add` is called again while a summary is being written, the second call waits for the first to finish. A failed `add` must not block later ones.

## L3 · Keep pinned facts across summaries

- New option `maxPinnedTokens` (default `Infinity`).
- `pin(fact)` adds a fact to the pinned list (ignore exact duplicates). If the pinned facts' total tokens would go over `maxPinnedTokens`, throw a `RangeError` whose message contains `maxPinnedTokens`.
- `unpin(fact): boolean` removes it and returns whether it was there.
- When a turn with `pinned: true` is among the older turns being summarized, its `content` is moved to the pinned list **verbatim** instead of going into `texts`. If it would break `maxPinnedTokens`, it's summarized like a normal turn instead.
- Every `summarize` call (level 0 and merges) receives a copy of the current pinned list, after this batch's pinned turns have been moved.
- If every older turn was pinned, there's nothing to summarize: don't call the LLM.
- Pinned facts count toward `tokens()`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
