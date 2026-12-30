# 049 · Retrieval Metrics: Solution and analysis

## Why interviewers ask this

- **Retrieval quality caps RAG quality.** If the right chunk isn't in the top k, the model either says "I don't know" or makes something up. Teams evaluate the retriever on its own, separately from the final answer, so they know which half of the system to fix. Benchmarks like BEIR and the retrieval tasks of MTEB report exactly these metrics, with nDCG@10 as the headline number, and tools like Ragas and TruLens have retrieval metrics built in.
- **The definitions have traps.** Dividing precision by the number of results instead of k, counting duplicates twice, or computing the ideal DCG from the retrieved list instead of from all relevant documents all give plausible but wrong numbers.
- **The comparison is the real-world part.** "nDCG went up by 0.02" is not enough. Engineers need to see which queries got worse, because a new embedding model can fix 30 easy queries and break the 3 that matter most.

**What's expected from a 2-year AI engineer:** exact metric definitions, a clear opinion on which metric fits which use case, and a per-query diff that points straight at regressions.

## The key idea

Each metric answers a different question about one ranked list:

| Metric | Question it answers | Good for |
| --- | --- | --- |
| recall@k | Did we find the relevant docs at all, within k? | RAG, where the model reads all k chunks |
| precision@k | How much of what we returned is useful? | Context-window budget, noise |
| reciprocal rank | How high is the first useful result? | "One right answer" lookups |
| nDCG@k | Are the *most* relevant docs near the top? | Graded relevance, reranker tuning |

nDCG worked example, grades `{ d1: 3, d2: 2, d3: 0 }`, retrieved `[d3, d1, d2]`:

```
position:      1        2              3
doc:           d3       d1             d2
gain 2^g-1:    0        7              3
discount:      log2(2)  log2(3)        log2(4)
DCG  = 0/1 + 7/1.585 + 3/2   = 5.92
IDCG = 7/1 + 3/1.585         = 8.89   (ideal order: d1, d2)
nDCG = 5.92 / 8.89           = 0.67
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | recall@k, precision@k | Deduplicate results; precision ÷ k; grade 0 isn't relevant. |
| L2 | RR, nDCG | First relevant position; IDCG from the best k grades of all relevant docs. |
| L3 | Dataset eval and system diff | Skip queries with no relevant docs; compare by query id; sort diffs worst first. |

**Precision divides by k.** If a retriever returns 1 result for k = 5 and it's relevant, precision@5 is 0.2, not 1. Otherwise a retriever could look precise by returning almost nothing.

**Skipping queries with no relevant docs.** Recall is 0/0 for them, and every system scores the same, so they only dilute the averages. Recording them in `skipped` keeps the decision visible instead of silently dropping data. Not calling the retriever for them also saves cost.

**Comparing by query id.** Two runs might process queries in different orders, or one might have failed on a query. Matching by id, and refusing to compare different query sets, prevents averaging apples with oranges.

**Worst regressions first.** The first rows of the diff are what a reviewer should read before approving a change. This is the retrieval version of "show me the failing tests".

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The parts that matter:

```ts
function topK(retrieved: string[], k: number): string[] {
  return [...new Set(retrieved)].slice(0, k); // a document can only count once
}

export function precisionAtK(retrieved: string[], relevant: Relevance, k: number): number {
  checkK(k);
  const rel = relevantSet(relevant);
  return topK(retrieved, k).filter((id) => rel.has(id)).length / k;
}

export function ndcgAtK(retrieved: string[], relevant: Relevance, k: number): number {
  checkK(k);
  const g = grades(relevant);
  const gain = (grade: number) => 2 ** grade - 1;
  const dcg = topK(retrieved, k).reduce((s, id, i) => s + gain(g.get(id) ?? 0) / Math.log2(i + 2), 0);
  const ideal = [...g.values()].filter((x) => x > 0).sort((a, b) => b - a).slice(0, k);
  const idcg = ideal.reduce((s, grade, i) => s + gain(grade) / Math.log2(i + 2), 0);
  return idcg === 0 ? 0 : dcg / idcg;
}
```

The comparison:

```ts
const diffs = a.perQuery.map((ra) => {
  const rb = bById.get(ra.id)!;
  return { id: ra.id, a: ra[metric], b: rb[metric], delta: rb[metric] - ra[metric] };
});
const wins = diffs.filter((d) => d.delta > epsilon).map((d) => d.id);
const losses = diffs.filter((d) => d.delta < -epsilon).map((d) => d.id);
diffs.sort((x, y) => x.delta - y.delta || x.id.localeCompare(y.id));
```

The `epsilon` avoids calling `0.30000000000000004` vs `0.3` a regression.

## Complexity

- recall, precision, RR: O(n + R) for n retrieved ids and R relevant ids.
- nDCG: O(n + R log R) because of the ideal sort.
- `evaluateRetriever`: Q retriever calls plus O(Q × (n + R log R)).
- `compareSystems`: O(Q log Q) for the sort.

## Common mistakes

1. Precision ÷ number returned instead of ÷ k.
2. Counting a duplicated document twice, which can push recall above 1.
3. Computing IDCG by re-sorting the **retrieved** list instead of using all known relevant documents. That makes nDCG ignore relevant documents the system never found.
4. Using `log2(i + 1)` with 0-based positions, which divides by zero at the first position.
5. Averaging over queries with no relevant documents, which drags every system towards 0 equally and hides differences.
6. Comparing two systems by their means only, without a per-query view.
7. Treating graded relevance as binary when the dataset has grades, which throws away the reason you labelled them.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| recall@1/3/10 | The basic definition at several cut-offs. |
| precision divides by k | The fewer-results trap. |
| duplicates count once | No inflated scores. |
| graded: grade 0 not relevant | Both relevance formats work. |
| empty relevant, invalid k | Edge cases and `RangeError`s. |
| RR basic, k cut-off, duplicates | Position rules. |
| nDCG worked example; perfect order = 1 | The formula. |
| IDCG uses the best k grades | The ideal-ranking trap. |
| nDCG with no relevant docs; binary lists | Zero rule and grade-1 lists. |
| evaluateRetriever skips and averages | Dataset-level means. |
| skipped queries don't call the retriever | No wasted calls. |
| compareSystems wins/losses/ties and order | The per-query diff. |
| compare on recall | Works for any metric. |
| mismatched query sets | Refuses invalid comparisons. |

## How to test

```bash
cd practice/ai
npm test -- 049
npx vitest 049                  # watch mode
npx vitest run 049 -t "L2"      # one level
npm run test:solution -- 049
```

## Follow-up questions to expect

- **"Where do relevance labels come from?"** Human annotation of a sample of real queries, clicks or citations from production logs, or an LLM labelling (query, chunk) pairs, checked against a human-labelled subset. Synthetic questions generated from your own chunks are a cheap start but are biased towards easy matches.
- **"Which k should you use for RAG?"** The k you actually put in the prompt. If you pass 5 chunks to the model, recall@5 is the number that matters. Look at recall@20 or @50 too if you add a reranker, since the reranker can only promote what the first stage found.
- **"Is a 0.02 nDCG gain significant?"** Run a paired test over queries, such as a paired bootstrap on per-query deltas (see question 047) or a Wilcoxon signed-rank test. Look at the per-query diff too: a small mean gain with a few big regressions may not be worth shipping.
- **"How do retrieval metrics relate to answer quality?"** They are upstream measures. A change can improve recall but add noisy chunks that confuse the model. Evaluate end-to-end answer quality as well, and check that both move in the same direction.
- **"How would you evaluate at scale?"** Cache retriever results per (system version, query) so metrics can be recomputed cheaply, run queries with limited concurrency, and store per-query scores so any two runs can be diffed later.
