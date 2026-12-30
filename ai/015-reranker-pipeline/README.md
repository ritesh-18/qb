# 015 · Re-ranking Pipeline

**Topic:** retrieval, reranking, reliability · **Why it matters:** a cross-encoder reranker is often the biggest quality win in a RAG system, and also a slow, rate-limited network call. You need it to be fast, cheap and safe to fail.

Wrap an injected scorer (think: Cohere Rerank, a Voyage or Jina reranker, or your own cross-encoder) in a production-ready reranking component. Write your code in `src/index.ts`.

```bash
npm test -- 015
npm run test:solution -- 015
```

```ts
type Candidate = { id: string; text: string };
type Scorer = (query: string, texts: string[]) => Promise<number[]>;   // one score per text, same order
```

---

## L1 · Rerank with an injected scorer

```ts
const r = new Reranker(async (q, texts) => texts.map((t) => t.length));
await r.rerank('query', [{ id: 'a', text: 'hi' }, { id: 'b', text: 'hello' }]);
// [{ id: 'b', text: 'hello', score: 5 }, { id: 'a', text: 'hi', score: 2 }]
```

- `new Reranker(scorer, opts?)`.
- `rerank(query, candidates, topN?): Promise<Ranked[]>` where `Ranked = Candidate & { score: number }`.
- Call the scorer with the query and the candidate texts, attach each score, and sort by score **descending**. Equal scores keep their original order (a stable sort).
- If `topN` is given, return only the first `topN`. `topN` must be a positive integer, or the promise rejects with a `RangeError`.
- No candidates → `[]`, and the scorer is **not** called.
- If the scorer returns a different number of scores than texts, reject with an `Error` whose message contains `"length"`.

## L2 · Batching and concurrency

Reranking APIs limit how many documents one request may contain, and how many requests you may run at once.

- Options `maxBatch` (default `32`) and `concurrency` (default `4`). Both must be positive integers, or the **constructor** throws a `RangeError`.
- Split the texts to score into consecutive batches of at most `maxBatch`, in input order, and call the scorer once per batch.
- Never have more than `concurrency` scorer calls running at the same time, but do run up to that many in parallel.
- If any scorer call rejects, `rerank` rejects with that error, and no **new** batches are started after the failure.

## L3 · Cache scores, fall back on timeout

- **Cache:** remember each score by `(query, text)`. Only texts that aren't cached are sent to the scorer. Duplicate texts within one request are scored once. If everything is cached, the scorer isn't called.
- Store each batch's scores **as soon as that batch finishes**, so work completed before a timeout or failure isn't lost.
- `cacheStats(): { hits, misses }`, counted per **unique text** in each request: a hit if it was already cached, a miss if it had to be sent to the scorer.
- `rerankWithFallback(query, candidates, topN?): Promise<FallbackResult>`:
  - If reranking finishes within `timeoutMs` (constructor option; no timeout if unset): `{ items: <reranked list>, fallback: false }`.
  - If it takes longer: `{ items: <candidates in their ORIGINAL order, topN applied, score: null>, fallback: true, reason: 'timeout' }`.
  - If the scorer fails: the same fallback with `reason: 'error'`.
  - It never rejects because of the scorer. (A bad `topN` still rejects with `RangeError`.)
  - Clear the timer when you're done.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
