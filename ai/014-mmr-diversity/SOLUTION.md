# 014 · MMR Re-ranking: Solution and analysis

## Why interviewers ask this

- **Redundant context is a real production problem.** Documents get chunked with overlap, the same FAQ is copied into three help pages, and a vector search returns five almost identical chunks. The LLM then sees one fact five times and misses the second fact it needed. MMR is the standard fix. LangChain and LlamaIndex both ship it as a retriever option (`search_type="mmr"`), and many vector databases offer it.
- **It tests greedy algorithm design with a clear trade-off.** One knob, `lambda`, moves you between "most relevant" and "most diverse". The interviewer wants to see that you understand both ends, and that you can measure the effect instead of guessing.
- **The L3 constraint is a product requirement in disguise.** "Don't show more than two results from the same website" is a common request in search and recommendation systems.

**What they expect from a 2-year AI engineer:** implement MMR correctly with sensible tie-breaking (L1), measure redundancy and pick lambda with data rather than by feel (L2), and add a hard business constraint without breaking the algorithm (L3).

## The key idea

MMR is a greedy loop. Each step asks: "which remaining item adds the most **new** relevant information?"

```
value(c) = λ · sim(query, c)  −  (1 − λ) · max over picked p of sim(c, p)
             relevance               redundancy with what we already have
```

Worked through with the test data (query = x axis):

```
          rel     sim to a    value at λ = 0.5
a        0.995      -         pick first (highest relevance)
b        0.993    ~1.00       0.5·0.993 − 0.5·1.00 ≈ −0.003
c        0.800     0.86       0.5·0.800 − 0.5·0.86 ≈ −0.03
d        0.707     0.70       0.5·0.707 − 0.5·0.70 ≈ +0.002   ← picked second
```

`b` is almost as relevant as `a`, but it adds nothing new, so it loses to `d`.

The important implementation detail: keep a running `maxSim[i]` for each candidate. When you pick something, update every remaining candidate's `maxSim` with one cosine. You never recompute similarity to all picked items.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | MMR select k | Greedy loop with an incremental `maxSim`. Deterministic tie-break by input order. |
| L2 | Redundancy metrics, lambda tuning | Measure the selected set (mean pairwise cosine and mean relevance), then pick lambda against a redundancy budget. |
| L3 | Max per source | A hard filter inside the loop. Return fewer than k rather than break the cap. |

**Why a redundancy budget instead of one combined score?** "Relevance minus redundancy" hides what you're trading. A budget states the requirement in plain terms ("the selected chunks should not average more than 0.9 similarity to each other"), then maximises relevance within it. Product people can reason about that. The fallback (least redundant) means the function always returns something useful.

**Why is the per-source cap a filter, not a penalty?** A penalty can be outweighed by relevance, so it doesn't guarantee anything. Requirements like "at most 2 per site" are rules, so they are enforced as rules. The cost is that you can return fewer than k results. Say so in the interview: the caller can widen the candidate pool if that happens often.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts).

```ts
while (picked.length < k) {
  let best = -1, bestVal = -Infinity;
  for (let i = 0; i < candidates.length; i++) {
    if (used[i]) continue;
    const src = candidates[i]!.source;
    if (maxPerSource !== undefined && src !== undefined && (perSource.get(src) ?? 0) >= maxPerSource) continue;
    const penalty = picked.length === 0 ? 0 : maxSim[i]!;
    const val = lambda * rel[i]! - (1 - lambda) * penalty;
    if (val > bestVal) { bestVal = val; best = i; }   // strict >: earlier candidate wins ties
  }
  if (best === -1) break;                             // constraints left nothing
  used[best] = true;
  const chosen = candidates[best]!;
  picked.push(chosen.id);
  // count the source, then:
  for (let i = 0; i < candidates.length; i++)
    if (!used[i]) maxSim[i] = Math.max(maxSim[i]!, cosine(candidates[i]!.embedding, chosen.embedding));
}
```

`tuneLambda` runs `mmr` for each lambda, measures the result with `averageRelevance` and `redundancy`, then filters by the budget and takes the best.

## Complexity

Let `n` be the number of candidates, `k` the picks and `d` the dimension.

- **mmr:** O(n × d) for relevance, then O(k × n × d) for the loop with the incremental `maxSim`. A naive version that compares each candidate with every picked item is O(k² × n × d).
- **redundancy:** O(m² × d) for m items.
- **tuneLambda:** O(L × k × n × d) for L lambdas.
- **space:** O(n).

If embeddings are normalised to length 1 in advance, cosine becomes a dot product and you save the square roots.

## Common mistakes

1. Recomputing similarity to every picked item at every step instead of keeping `maxSim`.
2. Using the **sum** or **average** similarity to picked items instead of the **max**. The max is what makes a near-duplicate of any one pick lose.
3. Applying the redundancy penalty to the first pick, which with `lambda < 1` can make it pick something other than the most relevant item.
4. A non-deterministic tie-break (for example iterating a `Set` built in a different order), so results change between runs.
5. Implementing the source cap as a score penalty, which doesn't guarantee the cap.
6. Filling up to `k` by breaking the cap when candidates run out.
7. Running MMR over a tiny pool (the top 5). MMR needs a larger pool (for example the top 20 to 50) to have diverse options to pick from.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| cosine basics | Zero vectors and dimension checks. |
| lambda = 1 | Pure relevance ranking. |
| lambda = 0.5 skips the near-duplicate | The core MMR behaviour, worked through above. |
| lambda = 0 | No penalty on the first pick, tie-break by input order. |
| k > pool, empty pool | Edge cases. |
| validation | Specific errors for bad k, lambda and duplicate ids. |
| redundancy, averageRelevance | The metrics are defined exactly. |
| MMR lowers redundancy | The metric agrees with the algorithm's purpose. |
| tuneLambda within budget, with tie | Budget filter, max relevance, tie to the larger lambda. |
| tuneLambda fallback | Least redundant when nothing fits. |
| maxPerSource 1 and 2 | The cap is hard, and fewer than k is allowed. |
| no source → no limit | Only labelled candidates are capped. |
| cap + penalty together | The filter and the MMR score compose. |

## How to test

```bash
cd practice/ai
npm test -- 014
npx vitest 014                  # watch mode
npx vitest run 014 -t "L2"      # one level
npm run test:solution -- 014
```

## Follow-up questions to expect

- **"What lambda would you use by default?"** Something between 0.5 and 0.7 is a common starting point. Then measure answer quality on an evaluation set, not only redundancy, because diversity that drops the one relevant chunk makes answers worse.
- **"How large should the candidate pool be?"** Several times k, for example 20 to 50 candidates for k = 5. MMR can only choose among what retrieval gave it.
- **"Is MMR expensive at scale?"** The loop is O(k × n × d), which is small for n in the tens or hundreds. It's a post-processing step on a short list, not something you run over the whole index.
- **"What are alternatives to MMR?"** Clustering the candidates and taking the best item per cluster, or determinantal point processes (DPPs), which choose a set that is diverse as a whole. Both cost more. Simple dedupe by document id (question 013) often gets most of the benefit.
- **"Where does MMR sit relative to a reranker?"** Usually after it: retrieve broadly, rerank for relevance, then apply MMR and business caps to choose what goes into the prompt.
