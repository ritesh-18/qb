# 049 · Retrieval Metrics

**Topic:** evaluating search and RAG retrieval · **Why it matters:** in a RAG system, the model can only answer from what the retriever finds. If retrieval misses the right document, no prompt can save the answer. These metrics tell you whether a new chunking strategy, embedding model or reranker actually helps.

Implement the standard ranking metrics, then evaluate a retriever over a dataset and compare two systems query by query. Write your code in `src/index.ts`. The retriever is an injected async function.

```bash
npm test -- 049
npm run test:solution -- 049
```

**Relevance** is either a list of relevant ids (each counts as grade 1) or a map `{ id: grade }` where grade `0` means not relevant. In every function, duplicate ids in `retrieved` count only at their **first** position, and `k` must be an integer `>= 1` (else `RangeError`) wherever it is required.

---

## L1 · recall@k and precision@k

```ts
const retrieved = ['d1', 'd9', 'd2', 'd8', 'd3'];
recallAtK(retrieved, ['d1', 'd2', 'd3', 'd4'], 3);    // 2/4: found d1, d2 of 4 relevant
precisionAtK(retrieved, ['d1', 'd2', 'd3', 'd4'], 3); // 2/3: 2 of the top 3 are relevant
```

- `recallAtK(retrieved, relevant, k)`: relevant docs in the top `k` ÷ total relevant docs. If there are no relevant docs, `0`.
- `precisionAtK(retrieved, relevant, k)`: relevant docs in the top `k` ÷ **`k`** (not ÷ the number of results returned).

## L2 · MRR and nDCG

- `reciprocalRank(retrieved, relevant, k = Infinity)`: `1 / position` (1-based) of the first relevant doc within the top `k`, or `0` if none. The mean of this over queries is MRR.
- `ndcgAtK(retrieved, relevant, k)`:
  - gain of a doc = `2^grade - 1` (grade 0 or unknown id → 0);
  - `DCG = Σ gain(doc at position i) / log2(i + 2)` over the top `k`, with `i` starting at 0;
  - `IDCG` = the same formula over the **k highest grades** of all relevant docs, sorted descending;
  - return `DCG / IDCG`, or `0` when `IDCG` is 0.

## L3 · Evaluate a retriever and compare two systems

```ts
type QueryCase = { id: string; query: string; relevant: Record<string, number> };
const result = await evaluateRetriever(dataset, retrieve, 5);
const diff = compareSystems(baselineResult, candidateResult, 'ndcg');
```

- `evaluateRetriever(dataset, retrieve, k)` processes queries in order:
  - a query with no relevant doc (no grade `> 0`) goes into `skipped` (by id) and the retriever is **not** called for it;
  - otherwise call `retrieve(query)` and score `{ id, recall, precision, rr, ndcg }` at `k`;
  - return `{ k, perQuery, mean: { recall, precision, rr, ndcg }, skipped }`. Means are over scored queries (0 if none).
- `compareSystems(a, b, metric, epsilon = 1e-9)` compares system `b` against baseline `a`:
  - both must score exactly the same set of query ids, otherwise throw an `Error` whose message contains `"mismatch"`;
  - for each query, `delta = b - a`. `wins`: `delta > epsilon`; `losses`: `delta < -epsilon`; `ties`: the rest. These three lists keep the order of `a.perQuery`;
  - `meanDelta`: the mean of the deltas;
  - `diffs`: `{ id, a, b, delta }` for every query, sorted by `delta` ascending (worst regression first), ties by id.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
