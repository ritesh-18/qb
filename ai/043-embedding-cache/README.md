# 043 · Embedding Cache

**Topic:** caching embeddings · **Why it matters:** RAG pipelines re-embed the same chunks and queries over and over. Each call costs money and latency, and re-indexing a large corpus can take hours. A correct cache makes re-runs cheap, and a wrong one silently mixes vectors from different models.

Build an LRU cache from text to embedding vector, then make it safe across model versions, then add batching and persistence. Write your code in `src/index.ts`.

```bash
npm test -- 043
npm run test:solution -- 043
```

---

## L1 · LRU cache text → vector

```ts
const cache = new EmbeddingCache(2);
cache.set('hello', [0.1, 0.2]);
cache.get('hello');   // [0.1, 0.2]  (and 'hello' becomes most recently used)
cache.set('a', [1]);
cache.set('b', [2]);  // evicts 'hello', the least recently used
cache.has('hello');   // false
```

- `new EmbeddingCache(capacity, model = 'default')`. `capacity` must be an integer `>= 1`, or throw a `RangeError`.
- `get(text)` returns the vector or `undefined`, and marks the entry as most recently used.
- `has(text)` checks presence **without** changing recency.
- `set(text, vector)` inserts or replaces and marks it most recently used. When the size goes over capacity, evict the least recently used entry.
- `set` stores a **copy** of the vector, so the caller mutating its array later doesn't change the cache.
- `size` is the number of entries.

## L2 · Content hash keys and model version

- `EmbeddingCache.keyFor(text, model)` returns the lowercase hex SHA-256 of `model + "\u0000" + text` (use `node:crypto`). The cache stores entries under this key, never under the raw text.
- `model` returns the current model name. `useModel(model)` switches it. After switching, `get`/`has`/`set` use keys for the new model, so vectors from other models are invisible. Switching back makes them visible again (if they weren't evicted).
- `purgeOtherModels()` deletes every entry written while a different model was active and returns how many it deleted.

## L3 · Batch get, batch embed, persistence

- `getMany(texts)` returns `{ found: Map<text, vector>, missing: string[] }`. `missing` has no duplicates and keeps the order of first appearance. Each found text counts as a `get` (it becomes most recent).
- `embedMany(texts, embed)`, where `embed: (texts: string[]) => Promise<number[][]>`:
  - calls `embed` **once** with exactly the `missing` list, or not at all if nothing is missing;
  - if it returns a different number of vectors, reject with an `Error` whose message contains `"length"`;
  - stores the new vectors and returns one vector per input text, **in input order** (duplicates included).
- `toJSON()` returns `{ version: 1, model, entries: [{ key, model, vector }] }` with entries ordered least recently used first. It must survive `JSON.stringify`/`JSON.parse`.
- `EmbeddingCache.fromJSON(data, capacity)` rebuilds the cache with the same model, entries and LRU order. If there are more entries than `capacity`, keep the most recently used ones. If `data.version !== 1`, throw an `Error` whose message contains `"version"`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
