# 047 · Eval Metrics: Exact Match and F1: Solution and analysis

## Why interviewers ask this

- **Evaluation is the core skill of an AI engineer.** Every prompt change, model swap or retrieval tweak needs a number that says "better" or "worse". Exact match (EM) and token F1 come from the SQuAD question-answering benchmark and are still the default automatic metrics for short factual answers in RAG and extraction tasks.
- **The details change the numbers.** Whether you strip articles, how you handle punctuation and repeated words, and whether you take the best of several gold answers can move a score by many points. Interviewers want to see that you know a metric is a precise definition, not a vibe.
- **Confidence intervals separate engineers from demo builders.** On a 50-question eval set, a two-point improvement is often noise. Bootstrapping is the simplest way to show that, and it needs a seeded random number generator to be reproducible.

**What's expected from a 2-year AI engineer:** implement both metrics exactly, explain where each is fair or unfair, and report results per category with an uncertainty estimate before claiming an improvement.

## The key idea

**Normalize, then compare.** Both metrics run on normalized text, so "The Eiffel Tower!" and "eiffel tower" are equal.

**F1 gives partial credit by token overlap:**

```
prediction: "Paris Paris Paris"   → [paris, paris, paris]
gold:       "Paris"               → [paris]
common (multiset) = 1   (the single gold 'paris' can only be matched once)
precision = 1/3, recall = 1/1, F1 = 2·(1/3)·1 / (1/3 + 1) = 0.5
```

With a plain set, common would be counted wrongly and repeating the answer would look perfect.

**Bootstrap confidence interval:** the eval set is one sample of all possible questions. Resample it with replacement many times, compute the mean each time, and look at the spread of those means.

```
scores: [1, 0, 1, 1, 0, 1]   mean 0.67
resample 1: idx [2,2,0,5,1,3] → mean 0.83
resample 2: idx [1,4,4,0,3,5] → mean 0.50
... 1000 times → sort → take the 2.5th and 97.5th percentile → 95% interval
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Normalized EM | SQuAD normalization order; best of several gold answers. |
| L2 | Token F1 | Multiset overlap; explicit empty-answer rules; max over golds. |
| L3 | Per-category report with CIs | Percentile bootstrap with an injected seeded `rng`; same indices for EM and F1. |

**Punctuation is deleted, not replaced.** This matches the SQuAD script, which is why `'$1,000'` becomes `'1000'`. It has a side effect the tests show: `'forty-two'` becomes `'fortytwo'`, which doesn't match `'forty two'`. Knowing such quirks is how you explain surprising scores.

**Why per category.** An overall score can hide a collapse in one area. If "math" drops from 0.8 to 0.3 while "geography" rises a little, the average may look flat. Always break results down by the categories your product cares about.

**Why the same indices for EM and F1.** Both intervals then describe the same resampled datasets, and the code consumes the random stream in a predictable way, which keeps results reproducible.

**Seeded randomness.** `Math.random()` would make the interval change on every run, so CI pipelines would flap. Injecting `rng` lets tests (and your eval runs) use a fixed seed.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The metrics:

```ts
export function normalizeAnswer(s: string): string {
  return s.toLowerCase()
    .replace(/[\p{P}\p{S}]/gu, '')
    .replace(/\b(a|an|the)\b/g, ' ')
    .split(/\s+/).filter(Boolean).join(' ');
}

function f1Single(prediction: string, gold: string): number {
  const p = normalizeAnswer(prediction).split(' ').filter(Boolean);
  const g = normalizeAnswer(gold).split(' ').filter(Boolean);
  if (p.length === 0 || g.length === 0) return p.length === g.length ? 1 : 0;
  const counts = new Map<string, number>();
  for (const t of g) counts.set(t, (counts.get(t) ?? 0) + 1);
  let common = 0;
  for (const t of p) {
    const c = counts.get(t) ?? 0;
    if (c > 0) { common++; counts.set(t, c - 1); }
  }
  if (common === 0) return 0;
  const precision = common / p.length, recall = common / g.length;
  return (2 * precision * recall) / (precision + recall);
}
```

The bootstrap:

```ts
for (let b = 0; b < resamples; b++) {
  let se = 0, sf = 0;
  for (let i = 0; i < n; i++) {
    const j = Math.floor(rng() * n);
    se += em[j]!; sf += f1[j]!;
  }
  emMeans.push(se / n); f1Means.push(sf / n);
}
const lo = Math.floor(((1 - confidence) / 2) * resamples);
const hi = resamples - 1 - lo;
```

## Complexity

- `normalizeAnswer`, `exactMatch`, `f1Score`: O(L × G) for answer length L and G gold answers.
- `evaluate`: O(N × L × G) for the metrics, plus O(B × N + B log B) per group for B resamples. With 1,000 resamples and a few thousand examples this is a few million operations, which is fast.
- Space: O(N + B).

## Common mistakes

1. Counting F1 overlap with a `Set`, so repeated tokens are over-credited.
2. Comparing only against the first gold answer instead of taking the best.
3. Returning `NaN` for empty answers (0/0) instead of following an explicit rule.
4. Replacing punctuation with a space when you meant to match SQuAD, or the other way round, and then comparing your numbers with published ones.
5. Using `Math.random()` in the bootstrap, so results change every run.
6. Reporting only the overall average and missing a regression in one category.
7. Treating non-overlapping confidence intervals as the only valid test. For comparing two systems on the same questions, a **paired** bootstrap on per-question differences is more sensitive.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| normalization of case, punctuation, articles, symbols | Exact SQuAD-style rules. |
| articles only as whole words | `\b` boundaries; "theatre" survives. |
| EM best over golds; empty gold list | Multiple answers and invalid input. |
| partial overlap 2/3; multiset 0.5 | The F1 formula and the repeated-token trap. |
| empty-after-normalization rules | No `NaN`, explicit behaviour. |
| max over golds (0.8) | F1 uses the best reference. |
| per-category means, `forty-two` quirk | Grouping and a real normalization side effect. |
| CI ordered, in range, contains mean | The bootstrap is sane. |
| same seed, same result | Reproducibility. |
| identical scores give a zero-width interval | Degenerate case is exact. |
| rng call count | The resampling procedure follows the spec. |
| invalid inputs | Clear `RangeError`s. |

## How to test

```bash
cd practice/ai
npm test -- 047
npx vitest 047                  # watch mode
npx vitest run 047 -t "L2"      # one level
npm run test:solution -- 047
```

## Follow-up questions to expect

- **"EM and F1 punish correct answers phrased differently. What else would you use?"** For short answers, add aliases to the gold list. For long answers, use an LLM judge with a rubric (question 050) or semantic similarity, and calibrate it against human labels.
- **"How do you decide if system B is really better than A?"** Run both on the same questions and do a paired bootstrap (resample question indices, compute the mean difference each time). If the 95% interval for the difference excludes zero, the improvement is unlikely to be noise.
- **"How many eval examples do you need?"** It depends on the effect size you want to detect. The interval width shrinks roughly with the square root of n, so to halve the width you need about four times as many examples. Start with a few hundred, stratified by category.
- **"How would this scale to a nightly eval of 100,000 examples?"** Compute per-example scores once and store them, then bootstrap from the stored scores. Each resample is just index sampling and averaging, which is cheap and can run in parallel.
- **"What about multilingual answers?"** Article removal is English-only. Use language-specific normalization, or character-level F1 for languages without spaces, such as Chinese or Japanese.
