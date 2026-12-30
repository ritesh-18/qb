# 052 · Classification Metrics: Solution and analysis

## Why interviewers ask this

- **AI engineers ship classifiers all the time**, even when the model is an LLM: intent routing, "is this a jailbreak?", toxicity filters, "does this answer cite the source?", document type detection. Each one needs a number that tells you whether a prompt change made things better or worse.
- **The averaging choice is where real mistakes hide.** A support bot that sees 95% "billing" questions can reach 95% accuracy by answering "billing" every time. Macro F1 exposes that; accuracy and micro F1 don't. Interviewers want to hear you say which average you'd report and why.
- **Thresholds are product decisions.** A guardrail that blocks harmful content needs high recall; an auto-reply feature needs high precision. A threshold sweep and the ROC curve are how you choose the operating point with the product owner.

**What's expected from a 2-year AI engineer:** a correct confusion matrix with a clear row/column convention (L1), correct macro, micro and weighted averages with safe zero division (L2), and an ROC curve that handles ties correctly (L3). You should also know when ROC AUC is misleading (heavy class imbalance) and that precision-recall curves are often better there.

## The key idea

Everything comes from the confusion matrix. Rows are the truth, columns are the prediction. For one class `k`:

```
                 predicted k     predicted not k
true k               TP                FN          ← row sum = support
true not k           FP                TN
                     ↑ column sum = everything predicted as k
```

- TP is the diagonal cell `matrix[k][k]`.
- FN is the rest of row `k`; FP is the rest of column `k`.

ROC is just the confusion matrix recomputed at every possible threshold. Sort the items by score, highest first, and walk down the list. Each positive moves the curve up by `1/P`; each negative moves it right by `1/N`.

```
y = [0, 0, 1, 1], scores = [0.1, 0.4, 0.35, 0.8]
sorted: 0.8(+)  0.4(-)  0.35(+)  0.1(-)
points: (0,0) → (0,.5) → (.5,.5) → (.5,1) → (1,1)      area = 0.75
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Confusion matrix, accuracy | Rows = true, columns = predicted. Stable label order: sorted, or the caller's list. |
| L2 | Per-class P/R/F1, macro, micro, weighted | Compute everything from the matrix. Zero division returns 0. Macro F1 = mean of per-class F1. |
| L3 | Threshold sweep, ROC, AUC | Sort once by score. Emit a point only at the end of a group of tied scores. Trapezoid area. |

**Why a fixed label order matters.** Without an explicit order, two runs over different data subsets give matrices whose rows mean different things. That's why the API accepts a `labels` list: in an eval dashboard you always want the same rows, even for a class that didn't appear this week.

**Why numbers sort numerically.** `[10, 2, 1].sort()` in JavaScript gives `[1, 10, 2]`, because the default sort compares strings. That's a classic bug the test `sorts numeric labels numerically` catches.

**Macro vs micro vs weighted.**
- *Macro* treats every class as equally important. One terrible rare class drags it down. This is what you want when rare classes matter, such as "self-harm" in a moderation model.
- *Micro* pools all decisions. For single-label multiclass, micro P = micro R = micro F1 = accuracy, because every wrong prediction is one FP (for the predicted class) and one FN (for the true class).
- *Weighted* is macro weighted by support. It looks like accuracy and can hide the same problems.

There are two definitions of macro F1 in the wild: "mean of per-class F1" (scikit-learn) and "F1 of macro P and macro R". They give different numbers (0.444 vs 0.5 in the test). Pick one, write it down, and keep it stable across reports.

**Why ties matter in ROC.** If two items have the same score, no threshold can separate them. Emitting two separate points would make the result depend on the input order. Grouping them produces a diagonal segment, and the trapezoid over that segment counts each tied positive/negative pair as half a win. That's what makes AUC equal to the Mann-Whitney probability.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The parts that matter:

```ts
// per class, from the matrix
const tp = matrix[i][i];
let rowSum = 0, colSum = 0;
for (let j = 0; j < n; j++) { rowSum += matrix[i][j]; colSum += matrix[j][i]; }
const fp = colSum - tp, fn = rowSum - tp;
const precision = safeDiv(tp, tp + fp);
const recall = safeDiv(tp, tp + fn);
```

```ts
// ROC: walk items by descending score; one point per distinct score
const order = yTrue.map((_, i) => i).sort((a, b) => scores[b] - scores[a]);
for (let k = 0; k < order.length; k++) {
  const i = order[k];
  if (yTrue[i] === 1) tp++; else fp++;
  const next = order[k + 1];
  if (next !== undefined && scores[next] === scores[i]) continue; // still inside a tie group
  thresholds.push(scores[i]); fpr.push(fp / N); tpr.push(tp / P);
}
```

```ts
// AUC: trapezoids, so a tie group becomes a diagonal and counts as half
for (let i = 1; i < fpr.length; i++) area += (fpr[i] - fpr[i - 1]) * (tpr[i] + tpr[i - 1]) / 2;
```

## Complexity

With n items and c classes:

- `confusionMatrix`: O(n + c²) time (the c² is creating the matrix), O(c²) space.
- `classificationReport`: O(n + c²).
- `thresholdSweep`: O(n × t) for t thresholds. For many thresholds, sort once and use prefix counts for O(n log n + t log n).
- `rocCurve` and `rocAuc`: O(n log n) for the sort, O(n) for the walk.

## Common mistakes

1. Swapping rows and columns. Then precision and recall swap too, and nobody notices until someone checks a single cell by hand.
2. Returning `NaN` for a class the model never predicts. A single `NaN` turns the macro average into `NaN` and breaks the dashboard.
3. Computing macro F1 as the F1 of macro precision and macro recall while the rest of the team uses the per-class mean.
4. Using the default JavaScript `sort()` on numeric labels.
5. Producing one ROC point per item instead of per distinct score, which makes AUC depend on the input order when there are ties.
6. Using `>` instead of `>=` for the threshold, so the curve never reaches the point for the highest score.
7. Reporting only accuracy on an imbalanced dataset.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| rows are true, columns predicted | Fixes the convention everything else depends on. |
| numeric labels sort numerically | Catches the string sort bug. |
| given labels order, unseen labels | Stable dashboards; zero rows for missing classes. |
| unknown label, length mismatch | Bad data fails loudly. |
| per-class metrics | TP/FP/FN read from the right cells. |
| macro F1 is the mean of per-class F1 | Pins down the definition (0.444, not 0.5). |
| micro equals accuracy | Shows you understand micro averaging. |
| weighted uses support | Correct weights. |
| zero division gives 0 | No `NaN` leaks into averages. |
| sweep uses `>=` | Exact counts at a boundary score. |
| ROC points and thresholds | Starts at `(0,0)` with `Infinity`, one point per distinct score. |
| textbook, perfect, inverted AUC | 0.75, 1 and 0. |
| ties count as half | Correct tie grouping. |
| AUC = pairwise win probability | Checks against a brute-force definition. |
| both classes required | ROC is undefined otherwise. |

## How to test

```bash
cd practice/ai
npm test -- 052
npx vitest 052                  # watch mode
npx vitest run 052 -t "L2"      # one level
npm run test:solution -- 052
```

## Follow-up questions to expect

- **"Your dataset is 1% positive. Is ROC AUC a good metric?"** It can look great while precision is terrible, because FPR divides by the huge number of negatives. Use a precision-recall curve and average precision, and report precision at the recall level the product needs.
- **"How do you pick a threshold for a jailbreak detector?"** Agree on the cost of each error type with the product and safety owners. Usually you fix a minimum recall (for example "catch at least 95% of the eval set's attacks") and choose the highest threshold that achieves it, then check precision on real traffic.
- **"How would you compute these metrics over 100 million predictions?"** The confusion matrix is additive. Compute partial matrices per shard and sum them. For ROC, bucket scores into a fixed histogram per class and merge histograms; that gives an approximate curve in one pass.
- **"How do you evaluate a multi-label classifier, such as tagging a ticket with several topics?"** Treat each label as its own binary problem with its own confusion matrix. Micro and macro averaging then work across labels, and micro no longer equals accuracy.
- **"Your LLM classifier returns text, not scores. How do you get an ROC curve?"** Ask for log-probabilities of the label tokens and use them as scores, or sample several times and use the vote fraction. Without scores you only get one point on the curve.
