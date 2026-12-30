# 022 · Few-shot Example Selector

**Topic:** prompt construction, embeddings · **Why it matters:** picking the right examples for each request is one of the cheapest ways to improve an LLM's accuracy, and it has to fit inside the token budget.

Given a pool of labelled examples, choose which ones to put into the prompt for a new query. Write your code in `src/index.ts`. The embedder is injected, so the tests use a fake one with hand-made vectors.

```bash
npm test -- 022
npm run test:solution -- 022
```

```ts
type Example = { id: string; input: string; output: string; label?: string };
type Embedder = (text: string) => number[];
type CountTokens = (text: string) => number;
```

---

## L1 · Select the k most similar examples

```ts
const s = new FewShotSelector(examples, embed);
s.select('How do I reset my password?', 3); // the 3 examples whose input is closest to the query
```

- `cosine(a, b)` returns the cosine similarity. If either vector is all zeros, return `0`. Vectors of different lengths throw a `RangeError`.
- `new FewShotSelector(examples, embed)` embeds each example's `input` **once**, in the constructor. Duplicate ids throw an `Error` whose message contains `"duplicate"`.
- `size` is the number of examples.
- `select(query, k)` embeds the query (once per call), scores every example by cosine similarity, and returns the top `k`, best first.
  - Ties keep insertion order.
  - `k = 0` returns `[]`. `k` larger than the pool returns the whole pool, sorted.
  - `k` that is negative or not an integer throws a `RangeError`.

## L2 · Fit a token budget

- `formatExample(e)` returns exactly `` `Input: ${e.input}\nOutput: ${e.output}` ``. This is how an example appears in the prompt, so it's what you count.
- `selectWithinBudget(query, { k, maxTokens, countTokens })` walks the examples in similarity order and adds each one whose cost `countTokens(formatExample(e))` fits in the budget that's left.
  - If an example doesn't fit, **skip it and keep going**. A shorter, slightly less similar example may still fit.
  - Stop when you have `k` examples.
  - `maxTokens = 0` returns `[]`. A negative `maxTokens` throws a `RangeError`. Bad `k` throws a `RangeError` as in L1.

## L3 · Diversity and label balance

`selectDiverse(query, { k, lambda?, maxPerLabel?, maxTokens?, countTokens? })` uses **maximal marginal relevance (MMR)**. Pick examples one at a time. Each round, give every remaining candidate this score, and take the highest:

```
score = lambda * sim(query, candidate) - (1 - lambda) * max over chosen p of sim(candidate, p)
```

The second term is 0 when nothing is chosen yet.

- `lambda` defaults to `0.5`. It must be in `[0, 1]`, or throw a `RangeError`. `lambda = 1` gives the same order as `select`.
- On equal scores, prefer the candidate that comes first in the L1 order (more similar, then older).
- `maxPerLabel` (default: no cap): skip a candidate whose label already has that many chosen examples. Examples with no label share the label `''`.
- `maxTokens` (optional) works as in L2: skip candidates that don't fit the remaining budget. If `maxTokens` is set without `countTokens`, throw an `Error` whose message contains `"countTokens"`.
- Return fewer than `k` if no candidate is allowed.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
