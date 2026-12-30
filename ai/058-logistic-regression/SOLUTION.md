# 058 · Logistic Regression: Solution and analysis

## Why interviewers ask this

- **It's the most useful small model in AI engineering.** A logistic regression on top of sentence embeddings is a strong, cheap baseline for intent detection, spam, or "does this need a human?" routing. It trains in seconds, is easy to explain, and often comes close to an LLM classifier at a fraction of the cost.
- **Softmax regression is how an LLM picks the next token.** The final layer of a language model multiplies the hidden state by a weight matrix and applies softmax over the vocabulary. The gradient `p − y` you derive here is exactly the gradient of that layer during training.
- **It's the standard tool for probes and calibration.** "Linear probes" (logistic regressions on hidden states) are used to study what a model represents, and Platt scaling (a 1-D logistic regression on scores) is a standard way to turn a raw score into a calibrated probability.

**What's expected from a 2-year AI engineer:** a correct gradient and stable sigmoid (L1), knowing why weights diverge on separable data and how L2 fixes it, plus thresholds and metrics (L2), and a stable softmax regression (L3). You should be able to derive `p − y` on a whiteboard.

## The key idea

For both the binary and multiclass case, the gradient of cross-entropy with respect to the logit has the same simple form:

```
∂loss/∂z = p − y
```

- Binary: `z = w·x + b`, `p = sigmoid(z)`, so `∂loss/∂w = (p − y)·x`.
- Multiclass: `z_c = W_c·x + b_c`, `p = softmax(z)`, `y` is one-hot, so `∂loss/∂W_c = (p_c − y_c)·x`.

That's why the code for both loops looks almost the same.

**Stable sigmoid.** For `x = -1000`, `exp(-x) = exp(1000) = Infinity`. In JavaScript `1 / (1 + Infinity)` happens to be 0, but other formulas built on it (like `log(sigmoid(x))`) break. The stable form uses `exp(x) / (1 + exp(x))` for negative x, so `exp` only ever sees non-positive numbers.

**Why weights explode on separable data.** If a line separates the classes perfectly, making the weights twice as large keeps the same predictions but pushes every probability closer to 0 or 1, which lowers the loss. So gradient descent keeps growing them forever. L2 adds a cost for large weights, and the two forces balance at a finite point.

```
separable data, no L2:  ||w|| after 200 epochs < ||w|| after 2000 epochs < ...  (never converges)
with L2 = 0.1:          ||w|| after 2000 epochs ≈ ||w|| after 4000 epochs      (converged)
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Binary GD, stable sigmoid, log loss | Gradient `(p − y)·x / n`; clamp probabilities in the loss; zero init for determinism. |
| L2 | L2 penalty, threshold, metrics | Penalise weights, not bias; threshold is a separate decision from the model. |
| L3 | Softmax regression | One weight row per class; stable softmax; one-hot target; same `p − y` gradient. |

**Threshold is a product decision.** The model outputs probabilities. Whether to act at 0.5, 0.8 or 0.2 depends on the cost of each error. Keeping the threshold as a parameter of `predict` (not of training) makes that clear.

**The 2-class check.** With two classes, softmax gives `p_1 = sigmoid(z_1 − z_0)`. Each step changes `W_1` by `−lr·(p_1 − y_1)·x` and `W_0` by the exact opposite, so the difference moves twice as fast. Softmax regression at `lr` equals logistic regression at `2·lr`. A test checks this, which is a good way to catch gradient bugs in the multiclass code.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). Binary epoch:

```ts
for (let i = 0; i < n; i++) {
  const err = this.proba(X[i]) - y[i];            // p − y
  for (let j = 0; j < d; j++) gw[j] += (err * X[i][j]) / n;
  gb += err / n;
}
for (let j = 0; j < d; j++) this.w[j] -= lr * (gw[j] + l2 * this.w[j]);
this.b -= lr * gb;
```

Stable sigmoid:

```ts
export function sigmoid(x: number): number {
  if (x >= 0) return 1 / (1 + Math.exp(-x));
  const e = Math.exp(x);
  return e / (1 + e);
}
```

Multiclass epoch:

```ts
const p = this.proba(X[i]);                         // stable softmax of W·x + b
for (let c = 0; c < k; c++) {
  const err = p[c] - (y[i] === c ? 1 : 0);
  for (let j = 0; j < d; j++) gW[c][j] += (err * X[i][j]) / n;
  gb[c] += err / n;
}
```

## Complexity

With n examples, d features, k classes and E epochs:

- Binary `fit`: O(E n d) time, O(d) extra space.
- Softmax `fit`: O(E n d k) time, O(k d) space.
- `predictProba`: O(d) per row (binary), O(k d) per row (multiclass).
- `binaryMetrics`, `logLoss`: O(n).

For large data you'd use mini-batches and a better optimiser (L-BFGS for small models, as scikit-learn does by default; Adam for neural networks).

## Common mistakes

1. Writing the gradient as `(y − p)·x` and then also subtracting it, which climbs the loss instead of descending.
2. A softmax without max subtraction, which overflows with large features or weights.
3. `log(0)` in the loss when a probability saturates, giving `Infinity` or `NaN` in the loss history.
4. Penalising the bias.
5. Forgetting that unregularised logistic regression never converges on separable data, and blaming the learning rate.
6. Using one-vs-rest binary models and calling it softmax regression. One-vs-rest probabilities don't sum to 1.
7. Choosing the threshold on the test set, which leaks information. Choose it on validation data.
8. Treating labels like `1.5` or `2` as valid in a binary model.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| sigmoid values and extremes | Correct and stable. |
| logLoss formula and clamp | Matches the definition; no `Infinity`. |
| separable 1-D problem | End-to-end training works. |
| first step equals the gradient | Exact gradient formula and sign, from zero init. |
| loss decreases | The optimiser descends. |
| validation | Bad labels, bad options, predict before fit. |
| weights grow without L2 | Shows the separable-data effect. |
| L2 converges and shrinks | The penalty works. |
| threshold with `>=` | Exact boundary behaviour. |
| binaryMetrics | Correct counts and zero division. |
| three blobs | Multiclass training end to end; probabilities sum to 1. |
| loss starts below log k and falls | Starting point and descent. |
| very large features | Stable softmax and clamped loss. |
| 2-class softmax = logistic at 2·lr | Catches gradient bugs in the multiclass code. |
| numClasses, bad labels | Validation and empty classes. |

## How to test

```bash
cd practice/ai
npm test -- 058
npx vitest 058                  # watch mode
npx vitest run 058 -t "L2"      # one level
npm run test:solution -- 058
```

## Follow-up questions to expect

- **"Why cross-entropy and not MSE for classification?"** With a sigmoid, MSE's gradient includes `p(1 − p)`, which goes to 0 when the model is confidently wrong, so learning stalls. Cross-entropy cancels that term, leaving `p − y`, which is large exactly when the model is badly wrong.
- **"How would you classify support tickets with embeddings and logistic regression?"** Embed each ticket with an embedding model, standardise the features, train a softmax regression on a few hundred labelled tickets per class, and pick thresholds per class on validation data. Route low-confidence tickets to an LLM or a person.
- **"Are the probabilities calibrated?"** Logistic regression trained with cross-entropy is usually reasonably calibrated on data like its training data. Check with a reliability diagram. Strong regularisation or class imbalance can distort it, and then you can recalibrate with Platt scaling or isotonic regression.
- **"What changes with 1,000 classes or 100,000, like a vocabulary?"** The softmax over all classes becomes the bottleneck. Language models compute it on GPUs in batches; older systems used sampled softmax or hierarchical softmax to avoid the full sum during training.
- **"How do you handle class imbalance?"** Weight the loss of each example by the inverse class frequency, resample, or keep the model as is and move the threshold. Report per-class precision and recall, not only accuracy.
