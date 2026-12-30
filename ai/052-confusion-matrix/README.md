# 052 · Classification Metrics

**Topic:** evaluation metrics · **Why it matters:** every intent classifier, guardrail, moderation filter and LLM-as-classifier you ship is judged by precision, recall and AUC, and the averaging choice can hide a broken class.

Build a confusion matrix, a per-class report with macro, micro and weighted averages, and a threshold sweep with ROC AUC. Pure TypeScript, no libraries. Write your code in `src/index.ts`.

```bash
npm test -- 052
npm run test:solution -- 052
```

A **label** is a `string | number`. All functions throw a `RangeError` if `yTrue` and `yPred` (or `scores`) have different lengths.

---

## L1 · Confusion matrix and accuracy

```ts
const cm = confusionMatrix(['cat', 'cat', 'dog'], ['cat', 'dog', 'dog']);
cm.labels; // ['cat', 'dog']
cm.matrix; // [[1, 1],   row = TRUE 'cat': 1 predicted cat, 1 predicted dog
           //  [0, 1]]   row = TRUE 'dog': 1 predicted dog
accuracy(['a', 'b'], ['a', 'a']); // 0.5
```

- `confusionMatrix(yTrue, yPred, labels?) → { labels, matrix }`. `matrix[i][j]` counts items whose **true** label is `labels[i]` and **predicted** label is `labels[j]`.
- Without `labels`, use the sorted set of every label seen in `yTrue` and `yPred`. Numbers sort numerically (`[1, 2, 10]`); strings sort by the default `<` comparison. You may assume the inputs don't mix strings and numbers.
- With `labels`, use exactly that order, including labels that never appear (their row and column are all zero). If a value in `yTrue` or `yPred` isn't in `labels`, throw a `RangeError`.
- `confusionMatrix([], [])` returns `{ labels: [], matrix: [] }`.
- `accuracy(yTrue, yPred)` is the fraction of exact matches. Empty input throws a `RangeError`.

## L2 · Precision, recall, F1, and averaging

`classificationReport(yTrue, yPred, labels?) → ClassificationReport`, using the same label rules as L1.

- `perClass`: one entry per label, in label order: `{ label, precision, recall, f1, support }`.
  - precision = TP / (TP + FP), recall = TP / (TP + FN), F1 = 2PR / (P + R), support = number of items whose **true** label is this class.
  - **Any division by zero gives 0**, never `NaN`.
- `macro`: the plain mean over all labels of per-class precision, recall and F1. Labels with zero support still count. **Macro F1 is the mean of the per-class F1 scores**, not the F1 of macro precision and macro recall.
- `micro`: add up TP, FP and FN over all classes, then compute P, R and F1 from the totals.
- `weighted`: mean of per-class values weighted by support (0 if the total support is 0).
- `accuracy`: as in L1, but return 0 for empty input instead of throwing.

## L3 · Threshold sweep and ROC AUC

Binary problems with scores: `yTrue` holds `0 | 1`, `scores` holds the model's score for class 1. Any other label throws a `RangeError`.

- `thresholdSweep(yTrue, scores, thresholds) → SweepRow[]`, one row per threshold in the given order. An item is predicted positive when `score >= threshold`. Each row is `{ threshold, tp, fp, tn, fn, precision, recall, fpr }`, with fpr = FP / (FP + TN). Division by zero gives 0.
- `rocCurve(yTrue, scores) → { thresholds, fpr, tpr }`:
  - The first point is `threshold = Infinity`, `fpr = 0`, `tpr = 0`.
  - Then one point per **distinct** score, from highest to lowest, using `score >= threshold`. Tied scores produce a single point.
  - The last point is therefore `(1, 1)`.
  - If there are no positives or no negatives, throw a `RangeError`.
- `rocAuc(yTrue, scores)`: the area under that curve with the trapezoid rule. With tied scores this equals the probability that a random positive scores higher than a random negative, counting ties as one half.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
