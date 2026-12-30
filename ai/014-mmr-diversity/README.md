# 014 · MMR Re-ranking

**Topic:** retrieval, diversity · **Why it matters:** the top 5 results of a vector search are often 5 copies of the same paragraph. MMR picks results that are relevant **and** different, so the LLM's context window holds more information.

Implement maximal marginal relevance (MMR) in pure TypeScript. Write your code in `src/index.ts`.

```bash
npm test -- 014
npm run test:solution -- 014
```

---

## L1 · Select k with MMR

```ts
const q = [1, 0, 0];
mmr(q, [
  { id: 'a', embedding: [1, 0.1, 0] },
  { id: 'b', embedding: [1, 0.12, 0.01] },   // nearly the same as a
  { id: 'd', embedding: [0.7, 0, 0.7] },
], { k: 2, lambda: 0.5 });                   // ['a', 'd']
```

- `cosine(a, b)`: cosine similarity. `0` if either vector is all zeros. Different lengths throw an `Error` containing `"dimension"`.
- `mmr(query, candidates, { k, lambda = 0.5 }): string[]` returns candidate ids in the order they were picked.
- Relevance of a candidate is `cosine(query, embedding)`. At each step pick the unpicked candidate with the highest

  ```
  lambda × relevance − (1 − lambda) × (max cosine to any already-picked candidate)
  ```

  For the first pick the penalty is `0`. On a tie, the candidate that comes **earlier** in the input array wins.
- Stop at `k` picks or when the candidates run out. An empty list returns `[]`.
- `k` must be a positive integer and `lambda` in `[0, 1]`, or throw a `RangeError`. Duplicate candidate ids throw an `Error` containing `"duplicate"`.

## L2 · Redundancy metrics and tuning lambda

- `redundancy(embeddings)`: the mean cosine similarity over all pairs. `0` for fewer than two items.
- `averageRelevance(query, embeddings)`: the mean cosine similarity to the query. `0` for an empty list.
- `tuneLambda(query, candidates, { k, lambdas, maxRedundancy }): { lambda, ids, relevance, redundancy }`:
  - Run `mmr` once for each lambda in `lambdas` and measure the selected set.
  - Among the settings with `redundancy ≤ maxRedundancy`, return the one with the **highest relevance**.
  - If none fits, return the one with the **lowest redundancy**.
  - Ties (equal relevance, or equal redundancy in the fallback) go to the **larger** lambda.
  - An empty `lambdas` array throws a `RangeError`.

## L3 · Metadata diversity: at most N per source

- Candidates may have a `source` (for example a document id, website or author).
- `mmr(query, candidates, { k, lambda, maxPerSource })`: once `maxPerSource` candidates from one source have been picked, skip the remaining candidates from that source. Candidates without a `source` are never limited.
- If the constraint leaves nothing to pick, return fewer than `k` ids. Don't break the cap to fill the list.
- `maxPerSource` must be a positive integer, or throw a `RangeError`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
