# 058 · Logistic Regression

**Topic:** ML fundamentals · **Why it matters:** logistic regression is the go-to model for calibrating scores, building cheap classifiers on top of embeddings, and probing what an LLM's hidden states encode. Softmax regression is the last layer of every language model.

Train binary and multiclass logistic regression with full-batch gradient descent. Pure TypeScript, no libraries, deterministic (all weights start at zero). Write your code in `src/index.ts`.

```bash
npm test -- 058
npm run test:solution -- 058
```

---

## L1 · Binary training with gradient descent

```ts
const m = new LogisticRegression({ learningRate: 0.5, epochs: 200 }).fit([[-2], [-1], [1], [2]], [0, 0, 1, 1]);
m.predictProba([[3]]); // [0.98...]
m.predict([[-3]]);     // [0]
```

- `sigmoid(x)`: `1 / (1 + e^(−x))`, numerically stable: never compute `exp` of a large positive number. `sigmoid(1000) === 1`, `sigmoid(-1000) === 0`, never `NaN`.
- `logLoss(yTrue, probs)`: mean binary cross-entropy. Clamp each probability to `[1e-15, 1 − 1e-15]` before taking logs. Mismatched lengths or empty input → `RangeError`.
- `new LogisticRegression({ learningRate, epochs })`: `learningRate > 0`, `epochs` an integer `>= 1`, otherwise `RangeError`.
- `fit(X, y) → this`: labels must be 0 or 1 (`RangeError` otherwise). Start with zero weights and bias. Each epoch:
  - `p_i = sigmoid(w · x_i + b)`, `err_i = p_i − y_i`
  - `grad_w = (1/n) Σ err_i · x_i`, `grad_b = (1/n) Σ err_i`
  - `w −= lr · grad_w`, `b −= lr · grad_b`
  - push the training `logLoss` (after the update) to `lossHistory`.
- `predictProba(X)`, `predict(X)` (positive when `p >= 0.5`), `weights`, `bias`, `lossHistory`.
- Calling `predictProba` or `predict` before `fit` throws an `Error` containing `"fitted"`.

## L2 · Regularisation, thresholds, metrics

- Option `l2` (default 0): the loss becomes `logLoss + (l2 / 2) · ||w||²`. The gradient for `w` gains `l2 · w`. The bias isn't penalised. `lossHistory` still records plain `logLoss`.
- `predict(X, threshold = 0.5)`: positive when `p >= threshold`.
- `binaryMetrics(yTrue, yPred) → { accuracy, precision, recall, f1 }` for 0/1 labels. Division by zero gives 0.

Why it matters: on perfectly separable data, the unregularised weights grow forever (the loss keeps falling as the sigmoid gets steeper). With `l2 > 0` they converge.

## L3 · Multiclass softmax regression

`new SoftmaxRegression({ learningRate, epochs, l2? })` with:

- `fit(X, y, numClasses?) → this`: `y` holds class indices `0 … k−1`. `k` is `numClasses`, or `max(y) + 1` if not given. A label that isn't an integer in `[0, k)`, or `k < 2`, throws a `RangeError`.
  - One weight row and one bias per class, all starting at 0.
  - `p = softmax(W·x + b)`, computed stably (subtract the max logit).
  - Gradient for class `c`: `(1/n) Σ (p_c − [y = c]) · x`, and the same without `x` for the bias. Add `l2 · W` for the weights.
  - `lossHistory` records the mean cross-entropy `−log p_y` (clamp `p_y` to at least `1e-15`) after each update.
- `predictProba(X) → number[][]` (each row sums to 1), `predict(X) → number[]` (the argmax, first on ties), `weights` (`k × d`), `biases` (`k`), `lossHistory`.

Check your understanding: with 2 classes, softmax regression at learning rate `lr` gives the same probabilities as logistic regression at `2 · lr`. The tests check this.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
