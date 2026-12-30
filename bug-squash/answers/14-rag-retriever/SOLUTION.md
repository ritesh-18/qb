# 14 · RAG retriever: Bugs, fixes and analysis

## What this round tests

- **Debugging method.** Retrieval bugs rarely crash. They return *plausible but wrong* chunks, so you need to check numbers (scores, counts, offsets), not just "did it return something".
- **Reading unfamiliar code fast.** The pipeline is chunk → embed → store → search → filter → format. Most symptoms show at the end; most causes are early.
- **Using AI critically.** AI assistants know RAG vocabulary well and will confidently suggest tuning (bigger k, re-ranking, different chunk size) when the problem is a plain code bug.
- **Explaining fixes.** "Why does a dot product prefer long chunks?" and "why does filtering after top-k lose results?" are standard AI-engineer interview questions.

What interviewers score: number of bugs fixed, whether each fix is in the right layer, whether you wrote tests for the two tickets first, and whether you pushed back on AI suggestions that tune around a bug.

## Suggested approach for the 45 minutes

1. **(3 min)** `npm test -- 14`. Five failures. Read the assertion messages: ordering, coverage, ranking, parallel indexing. (Once the sort is fixed, a score above 1 shows up too.)
2. **(5 min)** Read `retriever.ts` top to bottom, then open each helper it calls.
3. **(20 min)** Fix the failing tests one at a time. Start with the store's sort (it makes three tests fail), then rerun and see what's left.
4. **(12 min)** The two tickets: write a test for each, then fix.
5. **(5 min)** `npm run check -- 14`, notes.

## The bugs

| # | Level | File | Short name |
| --- | --- | --- | --- |
| 1 | L1 | `store.ts` | Top-k sorted ascending (worst matches first) |
| 2 | L1 | `chunker.ts` | Chunk count rounds down, so the end of the document is lost |
| 3 | L2 | `vectors.ts` | "Cosine" is really a dot product (no normalization) |
| 4 | L2 | `embedding.ts` | `embedAll` reads the index after `await`, so vectors get mixed up |
| 5 | L3 | `retriever.ts` | Metadata filter applied after top-k |
| 6 | L3 | `store.ts` | Re-indexing doesn't remove the old version's chunks |

### Bug 1 (L1): worst matches first

- **Symptom:** "the best match comes first" fails; the scores come back in increasing order. "returns at most k hits" also fails: the k lowest-scoring chunks are often 0 and get dropped by `minScore`.
- **Where:** `store.ts`, `VectorStore.search`.
- **Root cause:** `a.score - b.score` sorts ascending. Then `slice(0, k)` keeps the k *least* similar chunks.
- **Fix:**

```diff
-    hits.sort((a, b) => a.score - b.score || (a.chunk.id < b.chunk.id ? -1 : 1));
+    hits.sort((a, b) => b.score - a.score || (a.chunk.id < b.chunk.id ? -1 : 1));
```

- **How to find it:** print the scores of the returned hits. They increase. Read the comparator.
- **Good prompt for the AI:** "Does this comparator sort scores high-to-low or low-to-high? Answer before suggesting changes."
- **Where AI goes wrong:** some assistants add `.reverse()` after `slice`. That reverses the k worst hits; it doesn't select the k best ones.

### Bug 2 (L1): last part of the document never indexed

- **Symptom:** the last chunk ends before the end of the text. The last sentence of the leave policy ("…carried forward to the next year.") is missing.
- **Where:** `chunker.ts`, `chunkText`.
- **Root cause:** the number of windows is `(length - overlap) / step`, rounded **up**: a partial last window still needs a chunk. `Math.floor` drops it whenever the length doesn't fit exactly.
- **Fix:**

```diff
-  const count = Math.max(1, Math.floor((text.length - overlap) / step));
+  const count = Math.max(1, Math.ceil((text.length - overlap) / step));
```

- **How to find it:** check the invariant directly: `chunks.at(-1).end === text.length`. Try a few lengths by hand: size 10, overlap 3 (step 7), length 20 gives windows 0–10, 7–17, and you still need 14–20. `(20 - 3) / 7 = 2.43`, so you need 3.
- **Good prompt for the AI:** "For size 10, overlap 3 and text length 20, list the windows `chunkText` produces and the ones it should produce."
- **Where AI goes wrong:** it may suggest appending `text.slice(lastEnd)` as an extra chunk after the loop. That works for this case but creates a duplicate tiny chunk when the length fits exactly. Fix the count.

### Bug 3 (L2): long chunks win because "cosine" isn't normalized

- **Symptom:** "is the lunch in the canteen free" returns the long leave-policy chunk instead of the one-line canteen policy. Scores above 1 appear.
- **Where:** symptom in retrieval ranking. Cause in `vectors.ts`, `cosineSimilarity`.
- **Root cause:** the function computes the denominator and then returns `dot(a, b)` without dividing. The hash embedder's vectors are word counts, so a long chunk full of "the", "is", "in" has a large dot product with almost any query. Cosine divides by both lengths so only the *direction* matters.
- **Fix:**

```diff
-  return dot(a, b);
+  return dot(a, b) / denominator;
```

- **How to find it:** a cosine score of 7 is impossible; cosine is between -1 and 1. Any time a score leaves its documented range, check the formula. Here the unused `denominator` variable is the giveaway.
- **Good prompt for the AI:** "The docs say scores are cosine similarities in [-1, 1], but I see 7. Check `cosineSimilarity` against the formula."
- **Where AI goes wrong (the AI trap):** paste only the ranking test and the assistant reaches for RAG tuning: "use smaller chunks", "add a length penalty in `retrieve`", "remove stop words in the embedder", or "re-rank with an LLM". Each of these might make *this* test pass and none of them fixes the formula. A related half-fix is normalizing only the query vector: that scales every score by the same amount, so the ranking doesn't change at all. (Normalizing **every** vector in the embedder and keeping a dot product is a valid design, but it isn't the smallest fix, and the function name would still be a lie.)

### Bug 4 (L2): parallel embedding mixes up vectors

- **Symptom:** with `concurrency: 4`, the top hit for "doctor certificate for sick leave" doesn't contain "doctor certificate". With the default concurrency of 1 everything is fine.
- **Where:** symptom in retrieval. Cause in `embedding.ts`, `embedAll`.
- **Root cause:** each worker reads `texts[next]`, then `await`s, then writes `results[next++]`. While it was waiting, other workers read the same `next` (so the same text is embedded several times) and later increment it, so each vector is written to whatever index `next` happens to be by then. Vectors end up attached to the wrong chunks. Classic check-then-act across `await`.
- **Fix:** claim the index before awaiting.

```diff
     while (next < texts.length) {
-      const vector = await embedder.embed(texts[next]!);
-      results[next++] = vector;
+      const i = next++;
+      results[i] = await embedder.embed(texts[i]!);
     }
```

- **How to find it:** the bug only shows with concurrency above 1 and uneven latency. Compare `embedAll(texts, 4)` with embedding each text one by one: they should be equal. Then log `next` before and after the `await` in each worker.
- **Good prompt for the AI:** "Four workers share `next`. Walk through the first few steps, showing the value of `next` each worker reads before and after its `await`."
- **Where AI goes wrong:** the quick suggestion is "set concurrency to 1" (the default already is). That hides the bug and makes indexing 4× slower. Another is to replace the pool with `Promise.all(texts.map(embed))`, which is correct but drops the concurrency limit, so a 2,000-chunk document fires 2,000 requests at a rate-limited API.

### Bug 5 (L3): filter applied after top-k

- **Symptom:** ticket HRBOT-52. With a `dept` filter, fewer than k hits come back, often none. The smaller the department, the worse it is.
- **Where:** `retriever.ts`, `retrieve`.
- **Root cause:** `retrieve` asks the store for the global top k and *then* drops hits from other departments. If the top 3 overall are finance chunks, an HR-filtered query gets nothing. The store already supports filtering before ranking; it just wasn't passed the filter.
- **Fix:**

```diff
-    const hits = this.store.search(queryVector, k);
-    return hits.filter((hit) => hit.score > minScore && (!filter || matchesFilter(hit.chunk.metadata, filter)));
+    const hits = this.store.search(queryVector, k, filter);
+    return hits.filter((hit) => hit.score > minScore);
```

(and drop the now-unused `matchesFilter` import.)

- **How to find it:** reproduce with a query that matches finance well and filter to `hr`. Count the hits. Then read the order of operations: rank, cut to k, filter. Filtering must come before the cut.
- **Good prompt for the AI:** "In `retrieve`, in what order are ranking, the top-k cut and the metadata filter applied? What happens if the top k are all from another department?"
- **Where AI goes wrong:** a very common suggestion is over-fetching: `search(queryVector, k * 10)` then filter and slice. It makes the ticket less frequent, not impossible, and costs 10× the work. (Vector databases do over-fetch internally with approximate indexes, but here the exact filter is free.)

### Bug 6 (L3): re-indexing leaves old chunks behind

- **Symptom:** ticket HRBOT-61. After uploading a shorter version, the bot still quotes deleted text.
- **Where:** `store.ts`, `upsertDocument`.
- **Root cause:** chunk ids are `${docId}#${index}`. Writing the new chunks overwrites `#0` and `#1`, but `#2`, `#3`, `#4` from the old version stay. The doc comment says "Replaces every chunk of the document".
- **Fix:**

```diff
   upsertDocument(docId: string, chunks: StoredChunk[]): void {
+    this.removeDocument(docId);
     for (const chunk of chunks) this.chunks.set(chunk.id, chunk);
   }
```

- **How to find it:** index the long version, then the short one, and print `store.chunksOf(docId)`. You get 5 chunks, 4 of them old (and with the old metadata).
- **Good prompt for the AI:** "Index a document with 5 chunks, then a new version with 1 chunk. Which chunk ids are in the map afterwards?"
- **Where AI goes wrong:** it may suggest content-hash ids or timestamps in the id. That makes it worse: now *no* old chunk is overwritten and every version stays searchable. Delete before insert.

## Regression tests to write

```ts
it('a filtered query returns k hits when enough matching chunks exist', async () => {
  const r = new Retriever(embedder(), { size: 160, overlap: 30 });
  await r.index(handbook());
  const hits = await r.retrieve('rupees reimbursed per day for travel, home and leave', { k: 3, filter: { dept: 'hr' } });
  expect(hits).toHaveLength(3);
  expect(hits.every((h) => h.chunk.metadata.dept === 'hr')).toBe(true);
});

it('re-indexing a shorter version removes the old chunks', async () => {
  const r = new Retriever(embedder(), { size: 160, overlap: 30 });
  await r.index(handbook());
  await r.index([{ id: 'reimbursement', metadata: { dept: 'finance', year: 2027 }, text: 'Use the Zoho expense app.' }]);
  expect(r.store.chunksOf('reimbursement')).toHaveLength(1);
});
```

## Using AI well in this round

1. **Give it the whole pipeline**, or at least `retriever.ts` plus the helper you suspect. Most symptoms here appear two files away from the cause.
2. **Ask it to check invariants, not to "improve retrieval".** "Is the score in [-1, 1]?", "Does the last chunk end at text.length?", "Are results in input order?"
3. **Reject tuning as a fix.** Bigger k, smaller chunks, re-rankers and over-fetching are product decisions. They aren't bug fixes.
4. **For async code, ask for a step-by-step interleaving** of the workers before accepting a fix.
5. **Ask for the smallest change** and check it didn't touch `tests/fixtures.ts`. Changing the handbook text makes tests pass too.
6. **Run the whole suite after each fix.** The sort bug makes three tests fail on its own; fix it first and the remaining failures are much clearer.
7. **Keep a fix log** with the cause in one line.

## How to test

```bash
npm test -- 14                 # visible tests against your src/
npx vitest 14                  # watch mode
npm run check -- 14            # visible tests + checks for the tickets
npm run test:solution -- 14    # reference solution
npm run check:solution -- 14   # reference solution with checks
```

## What interviewers ask afterwards

- **"How do you evaluate a retriever?"** A labelled set of questions with the chunks that should be found. Measure recall@k and MRR (or NDCG) on every change, in CI. Bugs 1, 3 and 5 would each drop recall@k sharply.
- **"Pre-filter or post-filter in a real vector DB?"** Pre-filtering is exact but can be slow with approximate indexes (HNSW) when the filter is very selective; post-filtering is fast but loses results (bug 5). Most vector DBs (pgvector, Qdrant, Pinecone) do filtered search inside the index. Know which one yours does.
- **"Do you need to normalize embeddings?"** Many models (OpenAI, Cohere, most sentence-transformers) already return unit vectors, so dot product equals cosine. Normalize anyway at write time if you're not sure, and assert the norm in a test.
- **"How do you keep the index in sync with source documents?"** Keep a document version or content hash; on change, delete all chunks for the doc and re-insert, ideally in a transaction. Track deletions too (a deleted doc must disappear from the index).
- **"How would you choose chunk size and overlap?"** Start around 300 to 800 tokens with 10 to 20% overlap, split on headings and sentences rather than raw characters, then tune with the eval set. Too small loses context, too large dilutes the embedding.
