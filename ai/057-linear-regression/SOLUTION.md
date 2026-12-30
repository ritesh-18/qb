# 057 · Linear Regression from Scratch: Solution and analysis

## Why interviewers ask this

- **It's the smallest complete training loop.** Forward pass, loss, gradient, update, monitoring, stopping. Fine-tuning an LLM uses the same loop with a bigger model, so interviewers use linear regression to check that the basics are solid.
- **AI products still use small models.** Predicting token cost or latency for a router, calibrating a judge model's scores, or ranking retrieved documents with a few features are all regression problems you might solve in an afternoon.
- **Feature scaling, regularisation and early stopping are practical.** They explain why a training run diverges, why a model overfits a small eval set, and why "train longer" isn't always better.

**What's expected from a 2-year AI engineer:** the closed-form fit and R² (L1), a correct vectorised-style gradient with standardisation and correct conversion back to the original scale (L2), and ridge plus early stopping with best-weight restore (L3). You should be able to explain when you'd use a closed form and when you'd use gradient descent.

## The key idea

**Closed form (one feature).** The best slope is the covariance of x and y divided by the variance of x. There's nothing to tune, and it's exact.

**Gradient descent.** For MSE, the gradient has a simple shape: the error times the input.

```
pred = w·x + b        err = pred − y
∂MSE/∂w = (2/n) Σ err·x        ∂MSE/∂b = (2/n) Σ err
w ← w − lr · ∂MSE/∂w
```

**Why normalise.** If one feature is in the thousands and another is near 1, the loss surface is a long, thin valley. A learning rate small enough for the large feature is far too small for the other, and one large enough for the small feature makes the large one overshoot and explode. Standardising every feature to mean 0 and standard deviation 1 makes the valley round, so one learning rate works for all features.

```
unscaled: x1 ∈ [0, 4000], x2 ∈ [0, 6]     lr = 0.1  → loss grows every step until it overflows
scaled:   both have mean 0, std 1          lr = 0.1  → loss shrinks every step towards 0
```

**Back to the original scale.** The model learns `w'` on `z = (x − μ)/σ`. Since `w'·(x − μ)/σ + b' = (w'/σ)·x + (b' − Σ w'μ/σ)`, the original weights are `w'/σ` and the bias is `b' − Σ w'μ/σ`.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Closed-form 1-D fit, MSE, R² | Centre first (`x − x̄`) for accuracy; explicit errors for degenerate input. |
| L2 | Multi-feature GD, standardisation | Statistics from training data only; std 0 → 1; report weights in the original scale. |
| L3 | Ridge, early stopping | Don't penalise the bias; `minDelta` and `patience`; restore the best weights. |

**Why statistics come from training data only.** If you compute the mean and standard deviation on train + validation, information from the validation set leaks into training. With large datasets the effect is small, but it's a real leak, and interviewers like to hear you say it.

**Why not penalise the bias.** Ridge pulls weights towards 0 to make the model simpler. Pulling the bias towards 0 would just shift every prediction towards 0, which isn't "simpler", only wrong. With centred features, a huge `l2` leaves exactly the mean of y as the prediction, which the test checks.

**Early stopping is regularisation too.** Gradient descent starting from zero moves weights gradually; stopping early keeps them small. The `minDelta` threshold stops training from continuing forever on improvements of `1e-15`. Restoring the best weights matters: the last weights are, by definition, `patience` epochs past the best point.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). One epoch, with ridge:

```ts
const err = Xn.map((r, i) => this.dot(r) - y[i]);
const gw = new Array(d).fill(0);
let gb = 0;
for (let i = 0; i < n; i++) {
  for (let j = 0; j < d; j++) gw[j] += (2 / n) * err[i] * Xn[i][j];
  gb += (2 / n) * err[i];
}
for (let j = 0; j < d; j++) this.w[j] -= lr * (gw[j] + 2 * l2 * this.w[j]);
this.b -= lr * gb;
```

Early stopping:

```ts
const v = mse(validation.y, Vn.map((r) => this.dot(r)));
this._valLoss.push(v);
if (v < best.loss - minDelta) {
  best = { loss: v, w: [...this.w], b: this.b };
  this._bestEpoch = epoch;
} else if (epoch - this._bestEpoch >= patience) {
  break;
}
// after the loop: this.w = best.w; this.b = best.b;
```

Weights in the original scale:

```ts
get weights() { return this.w.map((w, j) => w / this.stds[j]); }
get bias()    { return this.b - this.w.reduce((s, w, j) => s + (w * this.means[j]) / this.stds[j], 0); }
```

## Complexity

With n examples, d features and E epochs:

- `fitSimple`: O(n).
- Standardisation: O(n d).
- Each epoch: O(n d) for predictions and gradients, plus O(n_val d) for validation.
- `fit` total: O(E n d) time, O(n d) space for the scaled copy of X.
- `predict`: O(d) per row.

The closed-form multi-feature solution (normal equations, `(XᵀX)⁻¹Xᵀy`) is O(n d² + d³). It's faster for small d, but it needs a matrix inverse that becomes unstable when features are correlated, and it doesn't scale to large d. Gradient descent, especially mini-batch, scales to any size.

## Common mistakes

1. Forgetting to standardise, then tuning the learning rate for hours.
2. Computing normalisation statistics on the validation or test data.
3. Returning weights in the normalised scale, so `predict` with raw features is wrong.
4. Dividing by a standard deviation of 0 for a constant feature, which gives `NaN` everywhere.
5. Penalising the bias in ridge regression.
6. Stopping early but keeping the **last** weights instead of the best ones.
7. Using `>` instead of `>= patience`, which is an off-by-one in when training stops.
8. Updating weights one at a time inside the gradient loop (using new `w[0]` to compute the gradient for `w[1]`). That's a different algorithm and can behave unexpectedly.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| exact line, noisy points | The closed-form formula, checked by hand. |
| mse, R² including negative | Metrics, including "worse than the mean". |
| degenerate input | Clear errors for mismatched, tiny and vertical data. |
| recovers 3, −2, 5 | Correct GD and correct conversion to the original scale. |
| loss never increases | A stable step size and a correct gradient sign. |
| unscaled features diverge | Shows why normalisation exists. |
| constant feature | No division by zero. |
| validation of options and shapes | Safe API, including predict before fit. |
| ridge shrinks weights | The penalty works. |
| huge penalty → bias = mean | The bias isn't penalised. |
| early stopping timing | Exact patience rule. |
| restores best weights | The final model matches the best validation epoch. |
| no validation → no stopping | Early stopping only runs when it can be measured. |

## How to test

```bash
cd practice/ai
npm test -- 057
npx vitest 057                  # watch mode
npx vitest run 057 -t "L2"      # one level
npm run test:solution -- 057
```

## Follow-up questions to expect

- **"Full-batch, mini-batch or stochastic gradient descent?"** Full batch is simple and smooth but needs the whole dataset per step. Mini-batch (32 to a few thousand examples) is the standard: it fits in memory, uses hardware well, and its noise helps escape flat regions. It needs shuffling, which you'd make deterministic with a seeded RNG.
- **"How do you choose the learning rate?"** Try a range on a log scale (1e-4 to 1) and watch the first few hundred steps. Too high diverges, too low barely moves. In deep learning, add warm-up and a decay schedule, or use an adaptive optimiser like Adam.
- **"Ridge or lasso?"** Ridge (L2) shrinks all weights smoothly and handles correlated features well. Lasso (L1) pushes some weights to exactly zero, so it also selects features. Elastic net mixes both.
- **"Where does early stopping show up in LLM work?"** Fine-tuning: evaluate on a held-out set every N steps, keep the best checkpoint, and stop when validation loss stops improving. Fine-tuning APIs report validation loss for exactly this reason.
- **"Your R² is 0.98 on training and 0.3 on validation. What now?"** That's overfitting. Get more data, add regularisation, remove noisy features, or use a simpler model. Also check for leakage: a feature that encodes the target in training data but not in real use.
