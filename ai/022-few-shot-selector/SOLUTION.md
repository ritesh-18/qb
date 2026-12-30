# 022 · Few-shot Example Selector: Solution and analysis

## Why interviewers ask this

- **Few-shot prompting is everywhere.** A few-shot prompt shows the model a handful of solved examples before the real question. Classification, extraction and text-to-SQL systems often keep a library of hundreds of good examples and pick a few per request. LangChain ships this as `SemanticSimilarityExampleSelector` and `MaxMarginalRelevanceExampleSelector`, and many teams build their own.
- **It joins three skills in one small problem:** vector similarity (the same maths as retrieval), budgeting tokens, and a greedy selection algorithm with a clear tie-break.
- **The interesting part is what goes wrong.** Plain top-k often returns five near-copies of the same example, or five examples that all have the same label. That pushes the model towards that label. Interviewers want to hear that you've noticed this.

**What they expect from a 2-year AI engineer:** a correct cosine and top-k with stable ordering (L1), a budget-aware greedy loop that skips rather than stops (L2), and an explanation of MMR and label balance with a working implementation (L3). You should also know that in production the example embeddings are computed once and stored, often in a vector database.

## The key idea

Turn every example into a vector once. For each query, rank examples by how close they are to the query. Then filter that ranking through constraints: the token budget, the label caps and redundancy.

```
query q = [1, 0]

example   vector        sim(q, ·)   note
a         [1, 0]        1.00
b         [0.9, 0.1]    0.99        nearly the same as a
c         [0.89, 0.11]  0.99        nearly the same as b
d         [0.5, 0.5]    0.71        different direction

top-2:              a, b      (b adds almost nothing new)
MMR, lambda = 0.3:  a, d      (d is less relevant but adds information)
```

After `a` is chosen, `b`'s MMR score is `0.3 × 0.99 − 0.7 × 0.99 ≈ −0.40`, and `d`'s is `0.3 × 0.71 − 0.7 × 0.71 ≈ −0.28`, so `d` wins.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Cosine, top-k | Embed examples once in the constructor; sort by similarity with an index tie-break. |
| L2 | Token budget | Greedy in similarity order; **skip** what doesn't fit instead of stopping. |
| L3 | MMR, label caps | Pick one at a time; score = relevance minus redundancy; filter by label cap and budget each round. |

**Embed once.** Embedding calls cost money and time. The example pool rarely changes, so embed it at start-up (or offline) and only embed the query per request. The test counts embedder calls to check this.

**Stable ties.** `Array.prototype.sort` is stable in modern JavaScript, but adding `a.idx - b.idx` as the second key makes the intent obvious. Stable output matters because a prompt that changes between identical requests is hard to debug and defeats prompt caching (where the provider reuses work for a prompt prefix it has seen before).

**Skip, don't stop (L2).** Stopping at the first example that doesn't fit wastes budget. Examples vary a lot in length, and a short, slightly less relevant example is still useful. This differs from chat-history truncation (question 023), where you must stop to avoid a gap in the conversation. Examples are independent of each other, so gaps don't matter.

**MMR (L3).** Maximal marginal relevance was introduced for search results (Carbonell and Goldstein, 1998). `lambda` trades relevance against novelty. `lambda = 1` is plain top-k, and `lambda = 0` picks the most different examples regardless of the query. Values around 0.5 to 0.7 are common.

**Label caps (L3).** If the five nearest examples are all labelled `refund`, the model tends to answer `refund`. This is called majority-label bias, and research on in-context learning has shown it. A per-label cap is the simplest fix. Some teams go further and pick the same number from each label.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The parts that matter:

```ts
private ranked(query: string): Scored[] {
  const q = this.embed(query);
  return this.items
    .map((it, idx) => ({ ex: it.ex, vec: it.vec, sim: cosine(q, it.vec), idx }))
    .sort((a, b) => b.sim - a.sim || a.idx - b.idx);
}

selectWithinBudget(query: string, opts: BudgetOptions): Example[] {
  const out: Example[] = [];
  let left = opts.maxTokens;
  for (const s of this.ranked(query)) {
    if (out.length === opts.k) break;
    const cost = opts.countTokens(formatExample(s.ex));
    if (cost > left) continue; // skip, a shorter one may still fit
    out.push(s.ex);
    left -= cost;
  }
  return out;
}
```

The MMR loop:

```ts
while (chosen.length < opts.k) {
  let best: Scored | undefined;
  let bestScore = -Infinity;
  for (const c of pool) {
    if ((perLabel.get(c.ex.label ?? '') ?? 0) >= maxPerLabel) continue;
    if (opts.countTokens && opts.countTokens(formatExample(c.ex)) > left) continue;
    let redundancy = 0;
    for (const p of chosen) redundancy = Math.max(redundancy, cosine(c.vec, p.vec));
    const score = lambda * c.sim - (1 - lambda) * redundancy;
    if (score > bestScore) { bestScore = score; best = c; } // strict '>' keeps L1 order on ties
  }
  if (!best) break;
  // move best from pool to chosen, update label count and budget
}
```

## Complexity

With `n` examples, dimension `d`, and `k` picks:

- **Constructor:** `n` embedder calls, then O(n·d) memory.
- **select / selectWithinBudget:** O(n·d) to score, O(n log n) to sort.
- **selectDiverse:** O(k · n · k · d) in this simple version, because each round compares each candidate with each chosen example. You can bring it down to O(k · n · d) by keeping a running "max similarity to chosen" for every candidate and updating it only against the newest pick. With `k` around 5 this doesn't matter.
- For large pools (100k+ examples), first take the top few hundred with a vector index (approximate nearest neighbour search), then run MMR only on those.

## Common mistakes

1. Embedding every example on every request. It works in a demo and becomes slow and expensive in production.
2. Dividing by zero in cosine for an empty or all-zero vector, which gives `NaN` and silently breaks the sort.
3. Stopping at the first example that exceeds the budget, which wastes most of the budget when one long example is ranked high.
4. Counting tokens for the raw `input` and `output` instead of the formatted text that actually goes into the prompt.
5. Writing MMR with `>=`, which picks the *last* of several equal candidates and makes the output depend on pool order in a surprising way.
6. Forgetting to remove the chosen candidate from the pool, so the same example gets picked twice.
7. No label balance, so a skewed example library pushes every answer towards its majority label.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| cosine: parallel, orthogonal, zero, mismatch | Basic maths, and the zero-vector guard that avoids `NaN`. |
| top-k best first | Sorting is by similarity, descending. |
| k larger than pool, k = 0, empty pool | Boundaries. |
| ties keep insertion order | Deterministic output. |
| embeds each example once | The cost-saving design is actually there. |
| bad k, duplicate ids | Input validation. |
| formatExample template | You count the text that goes in the prompt. |
| stops when the budget is used up | Exact boundary: 40 fits two 20-token examples, 39 does not. |
| skips an example that does not fit | Skip, don't stop. |
| respects k | Budget and k both limit the result. |
| zero / negative budget | Boundaries and validation. |
| lambda = 1 is plain top-k | MMR reduces to L1 when redundancy has no weight. |
| lower lambda skips near-duplicates | The core MMR behaviour. |
| label cap / runs out of labels | Balance, and returning fewer than k. |
| budget inside MMR, missing countTokens | The constraints combine correctly. |
| lambda out of range | Validation. |

## How to test

```bash
cd practice/ai
npm test -- 022
npx vitest 022                  # watch mode
npx vitest run 022 -t "L2"      # one level
npm run test:solution -- 022
```

## Follow-up questions to expect

- **"How would you scale this to a million examples?"** Store example vectors in a vector index (pgvector, FAISS, Pinecone and similar). Take the top 100 to 200 by approximate search, then run MMR and the budget logic on that shortlist.
- **"Does the order of examples in the prompt matter?"** Yes. Models are sensitive to order, and often weigh the last examples more. A common choice is to put the most similar example last, closest to the query. Whatever you choose, keep it deterministic and measure it.
- **"How do you know few-shot is helping?"** Build an evaluation set and compare zero-shot, random examples, top-k and MMR on accuracy and cost. Sometimes a fine-tuned model or a better instruction beats more examples.
- **"What if the example library contains bad or outdated answers?"** Version the library, add a review step for new examples, and track which examples appear in failing requests. Bad examples are copied faithfully by the model.
- **"How does this interact with prompt caching?"** Dynamic examples change the prompt for each request, so put the fixed system prompt and instructions first (cacheable) and the selected examples after them.
