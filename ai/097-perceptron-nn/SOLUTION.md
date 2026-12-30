# 097 · Tiny Neural Network: Solution and analysis

## Why interviewers ask this

- **It tests whether you understand training, not just inference.** An AI engineer increasingly fine-tunes, trains adapters (LoRA), reads loss curves and picks hyperparameters. You can't reason about "the loss went to NaN" or "it overfits at epoch 3" without knowing what a step of gradient descent does.
- **XOR is the classic lesson.** Minsky and Papert's 1969 book *Perceptrons* showed a single-layer perceptron can't learn XOR. One hidden layer with a nonlinearity fixes it. Explaining why is a quick test of real understanding.
- **Backprop by hand is the chain rule in practice,** and the gradient check is how you prove your maths. It's the same habit as testing your code.

**What's expected from a 2-year AI engineer:** the perceptron rule and why it fails on XOR (L1), a correct forward and backward pass with a gradient check (L2), and mini-batch SGD with reproducible randomness (L3). You should be able to talk about learning rate, batch size, initialisation and what a loss curve tells you.

## The key idea

**A perceptron draws one straight line.** XOR's positive points `(0,1)` and `(1,0)` sit on opposite corners, so no single line separates them from `(0,0)` and `(1,1)`:

```
x2
1 │  1      0          AND: one line works      XOR: no single line works
  │                    ┌─────────               the 1s are on a diagonal
0 │  0      1
  └──────────── x1
     0      1
```

**A hidden layer bends space.** Each hidden unit draws its own line, and `tanh` turns "which side of the line" into a number between −1 and 1. In that new space, XOR becomes separable. That's all "representation learning" means at this size.

**Backprop is the chain rule, applied from the output backwards.** With a sigmoid output and cross-entropy loss, the gradient at the output simplifies beautifully:

```
z = W2·h + b2,  p = sigmoid(z),  L = −[y ln p + (1−y) ln(1−p)]
dL/dz = p − y                                  (the sigmoid and log cancel)
dL/dW2 = (p − y)·h          dL/db2 = p − y
dL/dh  = (p − y)·W2
dL/dpre = dL/dh · (1 − h²)  (tanh′ = 1 − tanh²)
dL/dW1 = dL/dpre ⊗ x        dL/db1 = dL/dpre
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Perceptron | Zero init, strict `> 0`, samples in order, stop on the first clean epoch. |
| L2 | MLP and backprop | Xavier init from a seeded generator; sigmoid + cross-entropy; analytic gradients verified numerically. |
| L3 | Mini-batch SGD | Fisher-Yates with the same seeded generator; record full-data loss per epoch. |

**Why random init, not zeros, for the MLP?** If every hidden unit starts with the same weights, they get the same gradient and stay identical forever. Random init breaks that symmetry. Xavier scaling keeps `tanh` inputs in its useful range, where its slope isn't near zero.

**Why cross-entropy rather than squared error?** With a sigmoid output, squared error's gradient includes `p(1 − p)`, which is tiny when the model is confidently wrong, so learning stalls. Cross-entropy cancels that term, leaving `p − y`.

**Why clamp `p` in the loss?** `ln(0)` is `−Infinity`. A confident wrong prediction would turn the loss into `Infinity` and then `NaN`. Real frameworks compute the loss from the logit directly ("BCE with logits") for the same reason.

**Full batch vs mini-batch.** Full batch gives the exact gradient but one update per pass. Mini-batches give noisier but many more updates, and the noise can help escape flat regions. With `batchSize: 1` (pure SGD), seed 1 learns XOR; some other seeds get stuck, which is a real thing to say in an interview: small networks on XOR can land in poor local minima, and the fix is more hidden units, a different seed or a different learning rate.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The backward pass:

```ts
X.forEach((x, n) => {
  const h = this.hiddenOf(x);                              // tanh(W1 x + b1)
  const out = sigmoid(h.reduce((s, hj, j) => s + hj * this.p.W2[j]!, this.p.b2));
  const dz = (out - y[n]!) / N;                            // mean loss → divide by N
  g.b2 += dz;
  h.forEach((hj, j) => {
    g.W2[j]! += dz * hj;
    const dpre = dz * this.p.W2[j]! * (1 - hj * hj);
    g.b1[j]! += dpre;
    x.forEach((xi, i) => (g.W1[j]![i]! += dpre * xi));
  });
});
```

The training loop:

```ts
for (let e = 0; e < epochs; e++) {
  if (shuffle) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));          // Fisher-Yates, seeded
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
  }
  for (let s = 0; s < order.length; s += batchSize) {
    const idx = order.slice(s, s + batchSize);
    this.step(idx.map((i) => X[i]!), idx.map((i) => y[i]!), lr);
  }
  losses.push(this.loss(X, y));
}
```

## Complexity

Let `N` be samples, `d` inputs and `H` hidden units.

- **forward:** O(d × H) per sample.
- **gradients:** O(N × d × H), the same order as a forward pass. Backprop costs about as much as the forward pass, which is why training big models is feasible.
- **train:** O(epochs × N × d × H) regardless of batch size; smaller batches just mean more, smaller steps.
- **Perceptron:** O(epochs × N × d).
- **Memory:** O(d × H) parameters plus the same for gradients.

## Common mistakes

1. **Initialising the MLP to zeros,** so hidden units never become different.
2. **Forgetting to divide by `N`** in the gradient while dividing in the loss, so the gradient check fails by a factor of `N` and the effective learning rate depends on batch size.
3. **Using `tanh′ = 1 − x²` with the pre-activation `x`** instead of the activation `h`.
4. **Updating weights while still computing gradients** for the same batch, so later samples see half-updated weights.
5. **Using `Math.random()`,** which makes results unreproducible and tests flaky.
6. **A biased shuffle** such as `arr.sort(() => rng() - 0.5)`. Fisher-Yates is uniform.
7. **Recording the last mini-batch's loss as the epoch loss.** It's noisy and misleading. Measure on the full dataset (or a validation set).
8. **`>= 0` in the perceptron** instead of `> 0`, which changes every update and the epoch count.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| zero start, strict threshold | The perceptron rule exactly as specified. |
| AND: exact epochs, errors, weights | Sample order and the update rule are right. |
| OR learned | A second separable case. |
| XOR never converges | The famous limit of a single layer. |
| validation | Bad shapes and labels fail fast. |
| seeded init, zero biases | Reproducible and correctly shaped. |
| forward formula with set params | The architecture is exactly tanh then sigmoid. |
| backprop = numerical gradient | The derivation and code are correct (central differences). |
| one step lowers loss | Updates go downhill. |
| full-batch learns XOR | The hidden layer solves what the perceptron couldn't. |
| deep-copied params | No accidental shared state. |
| createRng deterministic, in range | The randomness is controlled. |
| SGD with batch 1 learns XOR | Mini-batches and shuffling work. |
| same seed same curve; shuffle matters | Reproducibility, and that shuffling is real. |
| oversize batch = full batch | Batching edge case. |
| validation of training options | Bad hyperparameters fail fast. |

## How to test

```bash
cd practice/ai
npm test -- 097
npx vitest 097                  # watch mode
npx vitest run 097 -t "L2"      # one level
npm run test:solution -- 097
```

## Follow-up questions to expect

- **"What happens if the learning rate is too high or too low?"** Too high: the loss jumps around or explodes to `NaN`. Too low: it crawls. In practice you try a few values on a log scale, and use schedules (warmup then decay) for large models.
- **"Why do large models use Adam instead of plain SGD?"** Adam keeps running averages of the gradient and its square per parameter, which adapts the step size to each weight and copes with noisy, badly scaled gradients. It usually converges faster with less tuning; SGD with momentum sometimes generalises slightly better.
- **"How does batch size affect training?"** Larger batches give smoother gradients and better hardware use but fewer updates per epoch, and often need a larger learning rate. Very small batches are noisy. The batch size you can afford is usually set by GPU memory.
- **"Why ReLU instead of tanh in deep networks?"** `tanh` saturates: its slope is near 0 for large inputs, so gradients vanish through many layers. ReLU's slope is 1 for positive inputs. Transformers use GELU or SwiGLU, smooth relatives of ReLU.
- **"How would you know if the model overfits?"** Hold out a validation set and track its loss per epoch next to the training loss. When training loss keeps falling and validation loss rises, stop (early stopping) or add regularisation.
- **"How does this relate to fine-tuning an LLM?"** Same loop: forward pass, cross-entropy loss on the next token, backprop, optimizer step, with mini-batches and a seed. The differences are scale, the optimizer, and tricks like LoRA that train only small added matrices.
