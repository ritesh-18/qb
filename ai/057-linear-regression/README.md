# 057 · Linear Regression from Scratch

**Topic:** ML fundamentals · **Why it matters:** gradient descent, feature scaling, regularisation and early stopping are the same ideas used to fine-tune LLMs and train the small models (rankers, calibrators, cost predictors) that sit around them.

Fit a line in closed form, then train a multi-feature model with gradient descent. Pure TypeScript, no libraries, fully deterministic (weights start at zero). Write your code in `src/index.ts`.

```bash
npm test -- 057
npm run test:solution -- 057
```

---

## L1 · Closed-form simple regression

```ts
fitSimple([0, 1, 2, 3], [1, 3, 5, 7]); // { slope: 2, intercept: 1 }
r2Score([1, 2, 3], [2, 2, 2]);         // 0 (no better than predicting the mean)
```

- `fitSimple(xs, ys) → { slope, intercept }` using least squares:
  `slope = Σ(x − x̄)(y − ȳ) / Σ(x − x̄)²`, `intercept = ȳ − slope · x̄`.
- Throw a `RangeError` if the lengths differ or there are fewer than 2 points. If all `x` are equal, throw a `RangeError` whose message contains `"slope"`.
- `mse(yTrue, yPred)`: mean squared error.
- `r2Score(yTrue, yPred)`: `1 − SS_res / SS_tot`. It can be negative. If `SS_tot` is 0, return 1 for a perfect prediction and 0 otherwise.
- `mse` and `r2Score` throw a `RangeError` for different lengths or empty input.

## L2 · Gradient descent with normalisation

`new LinearRegression({ learningRate, epochs, normalize = true })`. `learningRate` must be `> 0` and `epochs` an integer `>= 1`, otherwise `RangeError`.

- `fit(X, y) → this`. `X` is `n × d`. Mismatched lengths, an empty set or ragged rows → `RangeError`.
  - If `normalize`, standardise each feature with the **training** mean and population standard deviation. A feature with standard deviation 0 uses 1 instead.
  - Start with all weights and the bias at **0**.
  - Each epoch is one full-batch step on the MSE loss:
    `err_i = pred_i − y_i`, `grad_w = (2/n) Σ err_i · x_i`, `grad_b = (2/n) Σ err_i`, then `w −= lr · grad_w`, `b −= lr · grad_b`.
  - After each step, push the training MSE to `lossHistory`.
- `predict(X) → number[]`. Throws an `Error` containing `"fitted"` before `fit`, and a `RangeError` if a row has the wrong number of features.
- `weights` and `bias` are reported in the **original** feature scale, so `predict(x) = weights · x + bias`.

## L3 · L2 regularisation and early stopping

New options: `l2 = 0`, `patience = Infinity`, `minDelta = 0`. And `fit(X, y, validation?: { X, y })`.

- **Ridge:** the loss becomes `MSE + l2 · ||w||²` in the normalised space. The bias is **not** penalised. The gradient for `w` gains `2 · l2 · w`. `lossHistory` still records plain training MSE.
- **Early stopping** (only when `validation` is given). After each epoch's update, compute validation MSE and push it to `valLossHistory`. For epoch `e` (0-based):
  - if `valLoss < bestLoss − minDelta`: it's the new best; remember the weights and set `bestEpoch = e`;
  - else if `e − bestEpoch >= patience`: stop training.
- When training ends (early or not) with validation data, **restore the best weights**.
- `bestEpoch` is `-1` without validation. `epochsRun` is the number of epochs actually run.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
