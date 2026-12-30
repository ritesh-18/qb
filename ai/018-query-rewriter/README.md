# 018 · Query Rewriting and Expansion

**Topic:** retrieval, query understanding · **Why it matters:** users ask "how much is it?" as a follow-up. Searching for those words finds nothing. Rewriting and expanding the query is often a bigger retrieval win than changing the embedding model.

Build a `QueryRewriter` around an injected LLM, search function and embedder (all mocks in the tests). Write your code in `src/index.ts`.

```bash
npm test -- 018
npm run test:solution -- 018
```

```ts
type Turn = { role: 'user' | 'assistant'; content: string };
type Llm = (prompt: string) => Promise<string>;
type Scored = { id: string; score: number };
type Search = (query: string, k: number) => Promise<Scored[]>;
type Embed = (text: string) => Promise<number[]>;
type VectorSearch = (vector: number[], k: number) => Promise<Scored[]>;
```

---

## L1 · Rewrite a follow-up using chat history

```ts
const r = new QueryRewriter({ llm });
await r.rewrite(
  [{ role: 'user', content: 'Tell me about the Pixel 9' }, { role: 'assistant', content: 'It is a Google phone.' }],
  'how much is it?',
); // e.g. 'Pixel 9 price'
```

- `buildRewritePrompt(history, question, maxHistory = 6)` returns these lines joined with `\n`, using only the **last** `maxHistory` turns, each as `role: content`:

  ```
  Rewrite the follow-up question as a standalone search query. Use the conversation for context. Reply with the query only.

  Conversation:
  user: ...
  assistant: ...

  Follow-up: <question>
  Standalone query:
  ```

- `new QueryRewriter({ llm, maxHistory = 6 })`. `maxHistory` must be an integer ≥ 1, or throw a `RangeError`.
- `rewrite(history, question)`:
  - Trim the question. Empty → reject with an `Error` containing `"question"`.
  - Empty history → return the trimmed question **without** calling the LLM.
  - Otherwise call the LLM with `buildRewritePrompt(history, question, maxHistory)`. Clean the reply: trim, remove one pair of matching surrounding quotes (`"` or `'`), trim again.
  - If the LLM rejects, or the cleaned reply is empty, return the trimmed question.

## L2 · Multi-query expansion

- `buildExpandPrompt(question, n)` = `` `Write ${n} different search queries for the question below, one per line.\n\nQuestion: ${question}` ``.
- `parseQueryList(text)`: split into lines; from each line remove **one** leading marker (`1.`, `2)`, `-`, `*` or `•`) and the spaces after it; trim; remove surrounding quotes; drop empty lines.
- `expand(question, n): Promise<string[]>`: returns the trimmed question **first**, then up to `n` variants from the LLM, skipping any that duplicate an earlier entry after lowercasing and collapsing whitespace. `n` must be a positive integer (`RangeError`). If the LLM fails, return `[question]`.
- `multiSearch(question, n, k)`: needs the `search` option (otherwise reject with an `Error` containing `"search"`). Run `search(query, k)` for **every** query from `expand` in parallel. Merge the results by `id`, keeping the **highest** score. Sort by score descending, ties by `id` ascending, and return the top `k`. If some searches fail, use the others. If all fail, reject with the first error.

## L3 · HyDE: search with a hypothetical answer

HyDE (Hypothetical Document Embeddings): an answer-shaped passage is often closer in embedding space to the real answer than the short question is.

- `buildHydePrompt(question)` = `` `Write a short passage that answers the question.\n\nQuestion: ${question}\nPassage:` ``.
- `hydeSearch(question, k): Promise<{ results, usedHypothetical }>`: needs `embed` and `vectorSearch` (otherwise reject with an `Error` containing `"embed"`).
  1. In parallel: embed the trimmed question, and ask the LLM for a hypothetical passage (trim it).
  2. If the passage is non-empty, embed it too.
  3. Run `vectorSearch(vector, k)` for each vector, merge by `id` with the max score, sort as in L2, take the top `k`.
  4. `usedHypothetical` is `true` only if the passage was used.
- If the LLM fails or returns nothing, search with the question vector alone. Don't reject.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
