# 013 · Hybrid Search with RRF: Solution and analysis

## Why interviewers ask this

- **Hybrid search is the production default.** Elasticsearch, OpenSearch, Azure AI Search, Weaviate, Qdrant and Pinecone all offer "keyword + vector" retrieval, and most of them use **reciprocal rank fusion (RRF)** or a weighted score blend to merge the two lists. When a RAG app gives a bad answer, the cause is often in this merge step.
- **It tests whether you understand that scores from different systems aren't comparable.** A BM25 score of 14.2 and a cosine similarity of 0.83 are on different scales with different meanings. Adding them directly is a classic bug.
- **It checks product thinking:** five chunks from the same PDF page don't help the LLM. Deduping by document and diversifying with MMR shows you think about what goes into the context window, not only about recall.

**What they expect from a 2-year AI engineer:** write RRF in a few lines and explain why it's robust (L1), explain when weighted fusion is better and why normalisation is needed (L2), and design the post-processing step that turns a ranked list into a good context set (L3).

## The key idea

RRF ignores raw scores and uses **positions only**:

```
           BM25 list        vector list        RRF (k = 60)
rank 1     a                b                  b: 1/62 + 1/61  = 0.03252
rank 2     b                c                  c: 1/63 + 1/62  = 0.03200
rank 3     c                d                  a: 1/61         = 0.01639
                                               d: 1/63         = 0.01587
```

Being near the top of **both** lists beats being first in only one. The constant `k = 60` comes from the original paper by Cormack, Clarke and Büttcher (2009). A larger `k` flattens the curve, so lower ranks still matter. A small `k` lets rank 1 dominate.

Weighted fusion uses the scores, but first puts each list on a 0..1 scale:

```
bm25:   a 12, b 6, c 0        → a 1.0, b 0.5, c 0.0     × 0.3
vector: b .9, c .8, d .7      → b 1.0, c 0.5, d 0.0     × 0.7
fused:  b 0.85, c 0.35, a 0.30, d 0.0
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | RRF | Positions only, so no calibration is needed. First position wins for repeated ids. |
| L2 | Weighted fusion | Normalise each list separately, then blend with weights you can tune. |
| L3 | Dedupe + MMR | Collapse to one chunk per document, then trade relevance against redundancy. |

**RRF or weighted fusion?** RRF needs no tuning and can't be thrown off by one system's score scale. That's why it's the usual default. Its weakness: it throws away **how much** better rank 1 is than rank 2. If the vector search is very confident about one result and BM25 has nothing, RRF can't tell. Weighted fusion keeps that information and lets you tune `alpha` on an evaluation set, but min-max normalisation is sensitive to outliers: one huge BM25 score squashes all the others towards 0.

**Why normalise relevance before MMR?** MMR subtracts a cosine similarity (0..1) from a relevance score. RRF scores are tiny (around 0.03). Without normalisation, the redundancy penalty would dominate completely, and `lambda` would stop meaning what you think.

**Why dedupe before MMR?** Dedupe is a hard rule ("never two chunks from one doc"). MMR is a soft trade-off. Doing the hard rule first makes the pool smaller and the MMR step cheaper. Some products want "at most 2 per document" instead. Question 014 generalises this to a per-source cap.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts).

```ts
export function rrf(lists: string[][], k = 60): Scored[] {
  const scores = new Map<string, number>();
  for (const list of lists) {
    const seen = new Set<string>();
    list.forEach((id, i) => {
      if (seen.has(id)) return;
      seen.add(id);
      scores.set(id, (scores.get(id) ?? 0) + 1 / (k + i + 1));
    });
  }
  return [...scores].map(([id, score]) => ({ id, score })).sort(byScoreThenId);
}
```

The MMR loop keeps a running `maxSim[i]` for each candidate, so each pick costs one pass over the pool instead of recomputing similarities to every picked item:

```ts
while (picked.length < k && used.size < pool.length) {
  let best = -1, bestVal = -Infinity;
  for (let i = 0; i < pool.length; i++) {
    if (used.has(i)) continue;
    const penalty = picked.length === 0 ? 0 : maxSim[i]!;
    const val = lambda * rel[i]! - (1 - lambda) * penalty;
    if (val > bestVal) { bestVal = val; best = i; }
  }
  // ...add pool[best], then update maxSim for the rest
}
```

## Complexity

Let `L` be the total length of all lists, `n` the number of unique ids, `P` the deduped pool size and `d` the embedding dimension.

- **rrf:** O(L + n log n).
- **weightedFusion:** O(L + n log n).
- **fuseAndDiversify:** O(L + n log n) for fusion, then O(k × P × d) for MMR with the incremental `maxSim`. Without it, MMR is O(k² × P × d).

## Common mistakes

1. Adding raw BM25 and cosine scores without normalising them.
2. Using 0-based ranks in RRF (`1 / (k + i)`), which gives rank 1 the weight of rank 2 in the standard formula. With `k = 0` it divides by zero.
3. Letting an id repeated in one list score twice from that list.
4. Normalising **after** merging instead of per list, so the larger-scale list still dominates.
5. Forgetting the all-equal case in min-max (`0 / 0 = NaN`).
6. Running MMR on raw RRF scores, so the redundancy penalty swamps relevance.
7. Recomputing every similarity on every MMR step instead of keeping a running maximum.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| sums 1/(k + rank) | The formula, 1-based ranks and sorting. |
| k = 0 | `k` is used correctly and ranks are 1-based (no division by zero). |
| repeated id in one list | Only the first position counts, later positions still occupy a rank. |
| empty input, ties | Edge cases and deterministic order. |
| negative k | Validation. |
| minMaxNormalize | Range, empty input and the all-equal case. |
| weightedFusion exact values | Per-list normalisation, weights, missing ids contribute 0. |
| scale invariance | The point of normalising. |
| repeated id keeps max | Dedupe within a list before normalising. |
| best chunk per document | Doc-level dedupe. |
| lambda = 1 keeps fused order | MMR with no penalty is just ranking. |
| lambda = 0.5 skips near-duplicates | The diversity trade-off actually works. |
| unknown chunk, k, lambda | Validation with specific errors. |

## How to test

```bash
cd practice/ai
npm test -- 013
npx vitest 013                  # watch mode
npx vitest run 013 -t "L2"      # one level
npm run test:solution -- 013
```

## Follow-up questions to expect

- **"How would you choose between RRF and a weighted blend?"** Start with RRF because it needs no tuning. If you have a labelled evaluation set, try a weighted blend with a few values of alpha and compare recall@k or nDCG. Keep whichever wins, and re-check when you change the embedding model, because score distributions change.
- **"Where should a cross-encoder reranker go?"** After fusion. Fusion gives a candidate set of 50 to 100, and the reranker (question 015) reorders it with a more expensive model. Dedupe and MMR then run on the reranked list.
- **"How many results should each retriever return?"** More than the final k, for example 50 each for a final 5 to 10. If a retriever returns only 10, a document ranked 11th there can never benefit from fusion.
- **"What breaks with min-max normalisation?"** Outliers and tiny lists. One very high BM25 score pushes all others towards 0. A list with one result normalises to 1 regardless of quality. Alternatives are z-score normalisation or calibrating each retriever's scores on held-out data.
- **"How would you run this at scale?"** Run both retrievers in parallel with their own timeouts. If one fails, fuse what you have rather than failing the request, and log it, because silent loss of the keyword side lowers quality without any error.
