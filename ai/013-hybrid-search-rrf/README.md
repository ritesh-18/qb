# 013 · Hybrid Search with RRF

**Topic:** retrieval, rank fusion · **Why it matters:** hybrid search (keyword + vector) is the default retrieval setup in production RAG, and the fusion step decides which results the LLM actually sees.

You get two or more ranked result lists (for example from BM25 and from a vector index). Merge them into one good list. Write your code in `src/index.ts`.

```bash
npm test -- 013
npm run test:solution -- 013
```

---

## L1 · Reciprocal rank fusion

```ts
rrf([['a', 'b', 'c'], ['b', 'c', 'd']]);
// [{ id: 'b', score: 1/61 + 1/62 }, { id: 'c', ... }, { id: 'a', score: 1/61 }, { id: 'd', score: 1/63 }]
```

- `rrf(lists: string[][], k = 60): Scored[]` where `Scored = { id: string; score: number }`.
- Each list is ordered best first. An id at **position** `rank` (1-based) in a list adds `1 / (k + rank)` to its score. Ids missing from a list get nothing from it.
- If an id appears more than once in the same list, only its **first** position counts. Later positions are still counted as positions (in `['a', 'a', 'b']`, `b` has rank 3).
- Return every id, sorted by score descending, ties by `id` ascending.
- `k` must be a finite number ≥ 0, or throw a `RangeError`.

## L2 · Weighted fusion with score normalisation

- `minMaxNormalize(results)`: map each score to `(score - min) / (max - min)`. If all scores are equal, every score becomes `1`. Keep the input order. `[]` → `[]`.
- `weightedFusion(lists: { results: Scored[]; weight: number }[]): Scored[]`:
  1. In each list, if an id repeats, keep its **highest** score.
  2. Min-max normalise each list on its own.
  3. Each id's fused score is the sum of `weight × normalisedScore` over the lists it appears in.
  4. Sort by score descending, ties by `id` ascending.
- A negative (or non-finite) weight throws a `RangeError`.

## L3 · Dedupe by document, then diversify with MMR

RAG indexes store **chunks**. Several chunks from the same document often rank together and waste the context window. Implement:

```ts
fuseAndDiversify({ lists, chunks, k, lambda = 0.7, rrfK = 60 }): HybridHit[]
// HybridHit = { id: string; docId: string; score: number }
// chunks: Record<chunkId, { docId: string; embedding: number[] }>
```

1. Fuse `lists` (ranked chunk ids) with `rrf(lists, rrfK)`. Any id not in `chunks` throws an `Error` containing `"unknown chunk"`.
2. **Dedupe by document:** keep only the highest-ranked chunk of each `docId`.
3. **MMR** (maximal marginal relevance) to pick `k` results. Relevance `rel` is the fused score, **min-max normalised** over the deduped pool. At each step choose the unpicked candidate with the highest
   `lambda × rel − (1 − lambda) × maxCosineToAlreadyPicked` (the penalty is 0 for the first pick). On a tie, take the one earlier in fused order.
4. Return the picks in pick order, each with its fused RRF `score`.

- `cosine(a, b)`: cosine similarity. Returns `0` if either vector is all zeros. Different lengths throw an `Error` containing `"dimension"`.
- `k` must be a positive integer and `lambda` in `[0, 1]`, or throw a `RangeError`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
