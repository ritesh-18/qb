# 043 · Embedding Cache: Solution and analysis

## Why interviewers ask this

- **Embedding is the hidden cost of RAG.** Indexing a document set means embedding every chunk. Every re-index after a chunking change, every retry after a crash and every query that repeats costs another call. LangChain ships a `CacheBackedEmbeddings` wrapper for this reason, and most production RAG teams build something like it.
- **The model-version bug is real and silent.** Vectors from `text-embedding-model-A` and `model-B` live in different spaces. Comparing them doesn't throw; it just returns nonsense similarity scores and bad search results. An interviewer wants to see that your cache key makes this mistake impossible.
- **It combines a classic data structure (LRU) with AI-specific concerns**: hashing, batching API calls, ordering results and persistence.

**What's expected from a 2-year AI engineer:** an O(1) LRU, keys that include the model, batched embedding with correct result ordering, and an opinion on where the cache should live in production (in memory, Redis, or a table next to the vector store).

## The key idea

The cache key is a hash of everything that determines the vector:

```
key = sha256( model + "\0" + text )
```

- **Hash, don't store the raw text as the key.** Chunks can be thousands of characters. A 64-character key keeps memory predictable and is safe to use as a Redis key or file name.
- **Include the model.** Change the model and every key changes, so old vectors can't be returned by accident.
- **Use a separator that can't appear naturally.** Without it, `("ab", "c")` and `("a", "bc")` hash the same input.

The LRU uses a JavaScript `Map`, which remembers insertion order. To mark an entry as recently used, delete it and insert it again. The first key is always the least recently used.

```
set a, set b, get a, set c (capacity 2)
Map order: [a] → [a,b] → [b,a] → [b,a,c] → evict first → [a,c]
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | LRU text → vector | `Map` delete-and-reinsert for recency. `has` doesn't touch recency. Store a copy. |
| L2 | Hash keys, model version | `sha256(model \0 text)`. Remember which model wrote each entry, so it can be purged. |
| L3 | Batch and persistence | One embed call for unique misses, results in input order. Serialize LRU order; validate the version. |

**Batching.** Embedding APIs accept many texts per request, and one request with 100 texts is far cheaper in latency than 100 requests. `embedMany` collects the unique misses, makes one call, then rebuilds the output in the caller's order. Getting the order wrong is the most dangerous bug here, because it assigns vectors to the wrong chunks and nothing crashes.

**Check the response length.** If the provider drops an item (for example, an empty string it refuses to embed), zipping results to inputs by index would shift every vector after it. Throwing is better than silently mismatching.

**Persistence and versioning.** Writing the cache to disk or Redis lets a re-index skip work it already did. The `version` field lets you change the format later and refuse old files loudly instead of misreading them.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The parts that matter:

```ts
static keyFor(text: string, model: string): string {
  return createHash('sha256').update(model).update('\u0000').update(text).digest('hex');
}

get(text: string): Vector | undefined {
  const k = this.key(text);
  const e = this.map.get(k);
  if (!e) return undefined;
  this.map.delete(k); // move to most-recent position
  this.map.set(k, e);
  return e.vector;
}

async embedMany(texts: string[], embed: BatchEmbedder): Promise<Vector[]> {
  const { found, missing } = this.getMany(texts);
  if (missing.length > 0) {
    const vectors = await embed(missing);
    if (vectors.length !== missing.length) {
      throw new Error(`embedder returned ${vectors.length} vectors for ${missing.length} texts (length mismatch)`);
    }
    missing.forEach((t, i) => {
      this.set(t, vectors[i]!);
      found.set(t, vectors[i]!);
    });
  }
  return texts.map((t) => found.get(t)!);
}
```

## Complexity

- `get`, `set`, `has`: O(L) to hash a text of length L, then O(1) map work.
- `getMany`: O(total text length). `embedMany`: the same plus one embed call.
- `purgeOtherModels`: O(N).
- `toJSON`/`fromJSON`: O(N × d) for N entries of dimension d.
- Space: O(N × d). For example, 10,000 vectors of 1,536 numbers each is about 15 million numbers. In JavaScript arrays that's over 100 MB, so a real cache stores `Float32Array`s (4 bytes per number) or keeps vectors out of process.

## Common mistakes

1. Keying by text only. Switching models then returns vectors from the wrong space, and search quality drops with no error.
2. Concatenating model and text without a separator, which allows collisions.
3. Making `has` update recency, so a simple existence check changes what gets evicted.
4. Calling the embedder once per text instead of once per batch, or sending duplicates.
5. Returning vectors in "missing first, then found" order instead of the caller's order.
6. Storing the caller's array directly, so a later mutation corrupts the cache.
7. Losing LRU order on save and load, so a restored cache evicts the wrong entries.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| stores and returns; evicts LRU | Basic LRU behaviour. |
| `has` doesn't change recency | Read-only checks stay read-only. |
| re-set updates without growing; stores a copy | No duplicate entries, no aliasing bugs. |
| keyFor is stable SHA-256 hex | Keys are deterministic and depend on text and model. |
| no boundary collisions | The separator is there. |
| switching model hides old vectors; purge | Model versions can never mix. |
| getMany dedupes, keeps order | The missing list is what you'd send to the API. |
| embedMany one call, input order, skip when all cached | Batching and ordering are correct. |
| embedMany length mismatch | Misaligned results fail loudly. |
| JSON round trip keeps LRU order; smaller capacity; bad version | Persistence is faithful and versioned. |

## How to test

```bash
cd practice/ai
npm test -- 043
npx vitest 043                  # watch mode
npx vitest run 043 -t "L2"      # one level
npm run test:solution -- 043
```

## Follow-up questions to expect

- **"Where would this cache live in production?"** For one process, in memory. For many workers, a shared store such as Redis or a database table keyed by the hash. Many teams store the hash next to each chunk in the vector database itself and skip re-embedding chunks whose hash hasn't changed.
- **"How do you handle provider limits in `embedMany`?"** Split the missing list into chunks that respect the provider's maximum items and tokens per request, send chunks with limited concurrency, and retry failed chunks with backoff.
- **"Two workers miss the same text at the same time. What happens?"** Both embed it, which wastes one call but is harmless because the result is the same. If it matters, deduplicate in-flight requests with a map of pending promises (single-flight).
- **"Should you normalize text before hashing?"** Light normalization such as trimming and Unicode NFC is fine. Don't lowercase or strip punctuation unless the embedding pipeline does the same, because the vector depends on the exact text.
- **"How do you migrate to a new embedding model?"** Build a new index alongside the old one with the new model's keys, backfill it, compare retrieval quality on an eval set, switch reads, then purge the old entries.
