# 042 · Semantic Cache

**Topic:** caching LLM responses · **Why it matters:** many users ask the same question in slightly different words. Serving a cached answer saves money and seconds of latency, but a bad cache can serve a wrong or harmful answer to everyone.

Build a response cache for LLM calls: exact matching first, then "close enough" matching with embeddings, then the production guards. Write your code in `src/index.ts`. The embedder and clock are injected, so tests are deterministic.

```bash
npm test -- 042
npm run test:solution -- 042
```

---

## L1 · Exact cache keyed by normalized prompt + model

```ts
const cache = new SemanticCache();
cache.set('What is RAG?', 'gpt-small', 'Retrieval-augmented generation is ...'); // true
cache.get('  what is   rag? ', 'gpt-small');  // 'Retrieval-augmented generation is ...'
cache.get('What is RAG?', 'gpt-large');       // undefined (different model)
```

- `normalizePrompt(prompt)`: trim, collapse every run of whitespace to one space, lowercase. `''` stays `''`.
- `new SemanticCache(opts?)`. With no options it's an exact-only cache.
- `set(prompt, model, response, meta?)` stores the response under the key **(model, normalized prompt)** and returns `true`. Setting the same key again overwrites it (one entry).
- `get(prompt, model)` returns the cached response or `undefined`.
- `size` is the number of live entries.

## L2 · Similarity threshold with embeddings

- `cosineSimilarity(a, b)`: dot product divided by the product of the lengths. If either vector is all zeros, return `0`. Different lengths throw a `RangeError`.
- Options: `embed: (text) => number[]` and `threshold` (default `0.9`). The embedder is always called with the **normalized** prompt. `set` embeds the prompt and stores the vector.
- `lookup(prompt, model)` returns `{ response, kind, similarity } | undefined`:
  - an exact key match returns `kind: 'exact'`, `similarity: 1`, and **must not call the embedder**;
  - otherwise embed the prompt, compare with every entry **of the same model**, and take the most similar one. If its similarity is `>= threshold`, return it with `kind: 'semantic'`. On ties, the entry stored first wins.
- `get` is `lookup(...)?.response`.

## L3 · TTL, poisoning guard, hit-rate stats

- Options: `ttlMs` and `now: () => number` (default `Date.now`). An entry created at time `t` is expired when `now() - t >= ttlMs`. Expired entries are never returned (exact or semantic) and are removed when found. `size` doesn't count them.
- **Poisoning guard:** `set` refuses to store, and returns `false`, when:
  - `meta.error` is `true`;
  - the response is empty or only whitespace;
  - the response starts (after leading spaces, case-insensitive) with a refusal: `I'm sorry`, `I am sorry`, `I cannot`, `I can't`, `I can not` or `As an AI`.

  A refused `set` leaves any existing entry for that key untouched.
- `stats()` returns `{ hits, exactHits, semanticHits, misses, rejected, hitRate }`. Every `get`/`lookup` counts as exactly one hit or miss. `rejected` counts refused `set` calls. `hitRate = hits / (hits + misses)`, or `0` before any lookup.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
