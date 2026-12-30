# 091 · Streaming Response Cache

**Topic:** caching streamed LLM output · **Why it matters:** users expect tokens to stream in, but most caches only store finished values. If the same prompt arrives again (or ten times at once, when a popular question goes round), you want to replay the stream from cache and send only one request upstream.

Build a cache that records an LLM's streamed chunks, replays them later, lets concurrent identical requests share one upstream stream, and handles failures and expiry. The upstream stream and clock are injected. Write your code in `src/index.ts`.

```bash
npm test -- 091
npm run test:solution -- 091
```

---

## L1 · Record stream chunks and replay them

```ts
const cache = new StreamCache({ source: (prompt) => llm.stream(prompt) });
for await (const chunk of cache.stream('What is RAG?')) process.stdout.write(chunk); // from the model
for await (const chunk of cache.stream('What is RAG?')) process.stdout.write(chunk); // same chunks, from cache
```

- `new StreamCache({ source, key? })`. `source(prompt)` returns an `AsyncIterable<string>`. `key(prompt)` gives the cache key (default: the prompt itself).
- `stream(prompt)` returns an `AsyncIterable<string>`. The cache lookup happens **when `stream()` is called**, and on a miss `source(prompt)` is called right then.
- On a miss, chunks pass through to the reader as they arrive and are recorded. When the source finishes, the recorded chunks become a completed cache entry.
- On a hit (a completed entry for the key), the same chunks are replayed in the same order, without calling `source`.
- An empty stream (zero chunks) is cached like any other.
- `stats()` returns `{ hits, misses, shared, failures }`. A miss is every call that starts the source. A hit is every replay of a completed entry.

## L2 · Concurrent identical requests share one stream

- If `stream(prompt)` is called while the same key is **still streaming**, don't call `source` again. Count it as `shared`.
- Every reader has its own position. A reader that joins late first gets all the chunks already received, then the live ones as they arrive. Readers can read at different speeds.
- A reader that stops early (`break` out of `for await`) must not stop the upstream for the others. The upstream runs to the end **even if all readers stop**, and the result is cached.

## L3 · Partial failure handling and TTL

- If the source throws or rejects part-way (or `source()` itself throws synchronously): every current reader gets the chunks received so far, then the **same error** is thrown from its iterator. Count one `failure`.
- A failed stream is **never cached**: the entry is removed, and the next `stream(prompt)` is a miss that calls `source` again.
- `now` (default `Date.now`) and `ttlMs` (default `Infinity`): a completed entry expires when `now() - finishedAt >= ttlMs`, where `finishedAt` is the time the source finished. An expired entry is treated as a miss. A stream that is still live never expires.
- `size()` returns the number of completed, non-expired entries. `clear()` removes every entry. (Streams already running keep feeding their current readers.)

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
