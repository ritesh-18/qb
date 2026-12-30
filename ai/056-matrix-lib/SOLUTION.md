# 056 · Small Tensor / Matrix Library: Solution and analysis

## Why interviewers ask this

- **Every AI engineer reads tensor code.** Even if you mostly call APIs, you'll write embedding maths, cosine similarity in batches, evaluation scripts in NumPy, or small PyTorch models. The most common errors there are shape mismatches and silent broadcasting that produces the wrong shape without an error.
- **It tests memory layout thinking.** Storing a matrix as one flat typed array with strides is how NumPy, PyTorch and ONNX Runtime work. Knowing that explains why `transpose` can be free (change the strides) and why some operations need a copy.
- **Numerics separate careful engineers from the rest.** The variance formula and the GELU overflow are small, concrete examples of floating-point traps that cause real `NaN` losses in training.

**What's expected from a 2-year AI engineer:** a flat row-major store with correct indexing (L1), the broadcasting rule with clear errors (L2), and stable layer norm and GELU implementations (L3). You should be able to explain broadcasting the same way NumPy documents it.

## The key idea

### Flat storage
```
[[1, 2, 3],
 [4, 5, 6]]   →   data = [1, 2, 3, 4, 5, 6],   (i, j) → data[i * cols + j]
```
One `Float64Array` is compact, cache friendly and fast to copy, unlike an array of arrays.

### Broadcasting
Compare the shapes dimension by dimension. Sizes must be equal, or one must be 1. A size-1 dimension is read at index 0 for every position, so no data is copied.

```
(2×3) + (1×3)          (2×1) * (1×3)
[a b c]   [x y z]      [p]   [x y z]    [px py pz]
[d e f] + ↓ stretched  [q] * ↓       =  [qx qy qz]
```

### Numerically stable variance
The textbook shortcut `Var = E[x²] − E[x]²` subtracts two huge, nearly equal numbers. For values around `1e8`, the squares are around `1e16`, where a float64 can only represent every second integer. The true variance (0.67) disappears in rounding, and you can even get a negative variance and a `NaN` from `sqrt`. Subtracting the mean first (two passes) avoids this.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Storage, matmul, transpose, add | Row-major `Float64Array`; immutable operations; `ShapeError` for shape problems, `RangeError` for bad indices. |
| L2 | Broadcasting, `sum` / `mean` by axis | One private `zip` that handles all four arithmetic operations; size-1 dims read index 0; results keep two dimensions. |
| L3 | `erf`, GELU, layer norm | Polynomial `erf`; `Math.tanh` instead of hand-written exponentials; two-pass variance. |

**One `zip` for all operations.** `add`, `sub`, `mul` and `div` only differ in the function applied to each pair. Writing the broadcasting loop once avoids four copies of the same index logic and four places for bugs.

**Why `sum(axis)` keeps two dimensions.** NumPy calls this `keepdims=True`. A `rows × 1` result broadcasts back against the original `rows × cols` matrix, which is exactly what layer norm, softmax and centring need. If you return a flat array instead, you have to reshape every time.

**GELU and overflow.** GELU is the activation in GPT-2, BERT and many later transformers. The tanh form was introduced because it was cheaper than `erf` on old hardware. If you implement `tanh(u)` as `(e^{2u} − 1)/(e^{2u} + 1)`, then for `u` around 1000 you compute `Infinity / Infinity = NaN`. `Math.tanh` handles saturation correctly. For `erf`, the formula `1 − poly·e^{−x²}` underflows to `1` for large x, which is the right answer.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). Broadcasting:

```ts
private zip(other: Operand, fn: (a: number, b: number) => number): Matrix {
  const b = typeof other === 'number' ? new Matrix(1, 1, [other]) : other;
  const rows = broadcastDim(this.rows, b.rows, this, b);
  const cols = broadcastDim(this.cols, b.cols, this, b);
  const out = new Matrix(rows, cols);
  for (let i = 0; i < rows; i++) {
    const ai = this.rows === 1 ? 0 : i, bi = b.rows === 1 ? 0 : i;
    for (let j = 0; j < cols; j++) {
      const aj = this.cols === 1 ? 0 : j, bj = b.cols === 1 ? 0 : j;
      out.data[i * cols + j] = fn(this.data[ai * this.cols + aj], b.data[bi * b.cols + bj]);
    }
  }
  return out;
}
```

Layer norm, per row:

```ts
let mean = 0;
for (const v of row) mean += v;
mean /= n;
let variance = 0;
for (const v of row) variance += (v - mean) ** 2;   // subtract first, then square
variance /= n;
const inv = 1 / Math.sqrt(variance + eps);
for (let j = 0; j < n; j++) out.data[i * n + j] = (row[j] - mean) * inv * gamma[j] + beta[j];
```

## Complexity

For an `r × c` matrix:

- `get`, `set`: O(1).
- `add`, `sub`, `mul`, `div`, `map`, `transpose`, `sum`, `mean`: O(r × c) time and space for the result.
- `matmul` `(n × k)·(k × m)`: O(n k m). The i-p-j loop order reads both inputs row by row, which is much faster than i-j-p for large matrices.
- `layerNorm`: O(r × c), two passes per row.
- `gelu`: O(r × c).

## Common mistakes

1. Using `E[x²] − E[x]²` for the variance, which fails for large values or nearly constant rows.
2. Writing tanh with `Math.exp`, which returns `NaN` for large inputs.
3. Broadcasting only one side, so `(2×1) * (1×3)` fails or gives a `2×1` result.
4. Silent broadcasting of incompatible shapes (for example, padding with zeros) instead of throwing.
5. Indexing with `i * rows + j` instead of `i * cols + j`. It works for square matrices, so tests on square matrices don't catch it.
6. Mutating the input in `add` and friends, which causes bugs far away from the call.
7. Using the sample variance (divide by n − 1) in layer norm. Layer norm uses the population variance.
8. Forgetting `eps`, which divides by zero for a constant row.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| row-major storage, `toArray` | Correct layout and indexing on a non-square matrix. |
| out-of-range indices | No silent `undefined` reads. |
| matmul, transpose | Basic operations. |
| add returns a new matrix | Immutability. |
| empty, ragged, wrong length | `ShapeError` at construction time. |
| scalar, row and column broadcasting | Each broadcasting case, including both sides stretching. |
| incompatible shapes, message | Clear errors naming both shapes. |
| `sum` / `mean` by axis | Two-dimensional results that broadcast back. |
| `erf` values | Accuracy to 1e-6. |
| GELU exact and tanh | Both formulas, known values. |
| GELU at ±1000 | No overflow to `NaN`. |
| layer norm mean 0, variance 1, gamma, beta | The definition. |
| constant row | `eps` prevents division by zero. |
| `1e8` row with `eps = 0` | Catches the cancellation bug. |
| gamma length | Validation. |

## How to test

```bash
cd practice/ai
npm test -- 056
npx vitest 056                  # watch mode
npx vitest run 056 -t "L2"      # one level
npm run test:solution -- 056
```

## Follow-up questions to expect

- **"How would you make transpose O(1)?"** Store strides (how far to jump in `data` for each dimension) instead of assuming row-major. A transpose swaps the strides and shares the same buffer. NumPy and PyTorch do this, which is why some operations later need `.contiguous()`.
- **"How would you support N-dimensional tensors?"** Keep a shape array and a strides array. Broadcasting then aligns shapes from the right, adding leading 1s to the shorter shape, and compares each dimension the same way.
- **"What's the difference between layer norm and batch norm?"** Batch norm normalises each feature across the batch, so it depends on the other examples in the batch and behaves differently at inference. Layer norm normalises each example across its own features, so it doesn't depend on batch size. That's why transformers use layer norm (or RMSNorm, which skips the mean subtraction).
- **"Why do people train in float16 or bfloat16, and what breaks?"** They halve memory and are faster on GPUs. float16 has a small range, so large values overflow and small gradients underflow; bfloat16 keeps float32's range with less precision. Layer norm and softmax are usually computed in float32 for exactly the reasons in L3.
- **"How would you compute the variance in one pass over a stream?"** Welford's algorithm: update the mean and the sum of squared differences incrementally. It's stable and needs only O(1) memory.
