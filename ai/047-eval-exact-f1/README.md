# 047 · Eval Metrics: Exact Match and F1

**Topic:** evaluating LLM answers · **Why it matters:** you can't improve a RAG system or a prompt if you can't measure it. Exact match and token F1 are the standard automatic metrics for short factual answers, and confidence intervals tell you whether a change is real or noise.

Implement the SQuAD-style metrics, then a report grouped by category with bootstrap confidence intervals. Write your code in `src/index.ts`. Randomness comes from an injected, seeded `rng`.

```bash
npm test -- 047
npm run test:solution -- 047
```

---

## L1 · Normalized exact match

```ts
normalizeAnswer('  The Eiffel   Tower! ');            // 'eiffel tower'
exactMatch('the eiffel tower', 'Eiffel Tower.');      // 1
exactMatch('NYC', ['New York City', 'NYC']);           // 1
```

- `normalizeAnswer(s)`, in this order (the SQuAD v1.1 evaluation script's order):
  1. lowercase;
  2. **delete** every punctuation or symbol character (Unicode `\p{P}` and `\p{S}`), without inserting a space, so `'$1,000'` becomes `'1000'`;
  3. replace the whole words `a`, `an`, `the` with a space;
  4. split on whitespace, drop empty pieces, join with single spaces.
- `exactMatch(prediction, gold)` where `gold` is a string or an array of acceptable answers. Returns `1` if the normalized prediction equals **any** normalized gold answer, else `0`. An empty gold array throws a `RangeError`.

## L2 · Token-level F1

- `f1Score(prediction, gold)`: tokens are the normalized string split on spaces.
  - Count overlapping tokens as a **multiset**: each gold token can be matched at most once.
  - `precision = common / predTokens`, `recall = common / goldTokens`, `F1 = 2PR / (P + R)`. If `common` is 0, F1 is 0.
  - If either side has no tokens after normalization, F1 is `1` when both are empty, else `0`.
  - With several gold answers, return the **maximum** F1. An empty gold array throws a `RangeError`.

## L3 · Aggregate by category with bootstrap confidence intervals

```ts
type Example = { id: string; category: string; prediction: string; answers: string[] };
evaluate(examples, { rng, resamples: 1000, confidence: 0.95 });
// { overall: Summary, byCategory: { [category]: Summary } }
// Summary = { n, exactMatch, f1, exactMatchCI: [lo, hi], f1CI: [lo, hi] }
```

- `exactMatch` and `f1` in a summary are the means over its examples.
- **Bootstrap**, for one group of `n` scores: repeat `resamples` times (default 1000): draw `n` indices with replacement, each `Math.floor(rng() * n)`, and record the mean EM and mean F1 of the drawn examples. Use the **same** drawn indices for both metrics. Sort each list of means. With `lo = Math.floor((1 - confidence) / 2 × resamples)` and `hi = resamples - 1 - lo`, the interval is `[sorted[lo], sorted[hi]]`. Default `confidence` is `0.95`.
- Compute the overall summary first, then each category in **alphabetical** order, each with its own bootstrap (so `rng` is called `n × resamples` times per group). `byCategory` keys are in alphabetical order.
- Throw a `RangeError` for no examples, `resamples` not an integer `>= 1`, or `confidence` not strictly between 0 and 1.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
