# 097 · Tiny Neural Network

**Topic:** neural network fundamentals · **Why it matters:** every model you call is layers, nonlinearities, a loss and gradient descent. Writing the smallest version by hand makes words like "backprop", "learning rate", "batch size" and "loss curve" concrete.

Build a perceptron, then a 2-layer network that learns XOR with backpropagation, then train it with mini-batch SGD. Pure TypeScript, no libraries, all randomness seeded. Write your code in `src/index.ts`.

```bash
npm test -- 097
npm run test:solution -- 097
```

The data used throughout:

```ts
const X = [[0, 0], [0, 1], [1, 0], [1, 1]];
const AND = [0, 0, 0, 1], OR = [0, 1, 1, 1], XOR = [0, 1, 1, 0];
```

---

## L1 · Perceptron training

```ts
const p = new Perceptron(2);
p.train(X, AND); // { converged: true, epochs: 6, errors: [1, 3, 3, 2, 1, 0] }
p.predict([1, 1]); // 1
```

- `new Perceptron(inputs)`: weights and bias start at **0**. `inputs` must be a positive integer, otherwise `RangeError`.
- `weights` (a copy) and `bias` getters.
- `predict(x)`: `1` if `w·x + b > 0` (strictly), else `0`. Wrong input length → `RangeError`.
- `train(X, y, { epochs = 100, lr = 1 })`: for each epoch, go through the samples **in order**. For each, `err = y − predict(x)`; if `err ≠ 0`, update `w ← w + lr·err·x` and `b ← b + lr·err`, and count a mistake.
  - Push each epoch's mistake count to `errors`. Stop as soon as an epoch has 0 mistakes: `{ converged: true, epochs: thatEpochNumber (1-based), errors }`.
  - If it never converges: `{ converged: false, epochs, errors }`.
- Validation (`RangeError`): `X` and `y` lengths differ, empty data, a sample of the wrong length, or a label that isn't 0 or 1.

## L2 · 2-layer MLP with backprop on XOR

`new MLP({ inputs, hidden, seed = 1 })`. Network: `h = tanh(W1·x + b1)`, `p = sigmoid(W2·h + b2)`, one output.

- **Init:** create `createRng(seed)` (see L3) and draw weights from it, `W1` row by row and then `W2`, uniform in `[−limit, limit]` with the Xavier limit `√(6 / (fanIn + fanOut))` (`fanIn + fanOut` is `inputs + hidden` for `W1` and `hidden + 1` for `W2`). All biases start at 0. The same seed must give the same weights.
- `getParams()` returns a **deep copy** of `{ W1: hidden×inputs, b1: hidden, W2: hidden, b2 }`. `setParams(p)` replaces them (copying).
- `forward(x)` returns `p`. `predict(x)` returns `1` if `p >= 0.5`.
- `loss(X, y)`: mean binary cross-entropy `−[y·ln p + (1−y)·ln(1−p)]`, with `p` clamped to `[1e−12, 1 − 1e−12]`.
- `gradients(X, y)`: the gradient of the mean loss for every parameter, same shape as the params. They must match numerical gradients.
- `step(X, y, lr)`: one gradient-descent update on that data. Returns the loss **before** the update.
- `train(X, y, { epochs, lr, shuffle: false })` with no `batchSize` is full-batch gradient descent: one `step` on all the data per epoch. It returns the **full-dataset loss after each epoch**.
- `inputs` and `hidden` must be positive integers, otherwise `RangeError`.

## L3 · Mini-batch SGD with seeded init and loss tracking

- `createRng(seed)`: a seeded random number generator returning floats in `[0, 1)` (mulberry32 is fine).
- `train(X, y, { epochs, lr, batchSize = X.length, shuffle = true })`:
  - At the start of each epoch, if `shuffle`, shuffle the sample order with **Fisher-Yates** using the model's own seeded generator (the same one used for init).
  - Walk the order in batches of `batchSize` (the last batch may be smaller) and call `step` on each.
  - After each epoch, push the full-dataset loss. Return the list.
  - `batchSize` and `epochs` must be positive integers, otherwise `RangeError`.
- The same seed and options must always produce the same loss curve.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
