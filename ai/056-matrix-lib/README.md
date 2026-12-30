# 056 · Small Tensor / Matrix Library

**Topic:** numerical computing · **Why it matters:** NumPy and PyTorch shape errors, broadcasting surprises and `NaN`s from bad numerics are daily life when you build or debug model code, embeddings maths or evaluation scripts.

Build a tiny 2-D matrix library backed by a `Float64Array`, with broadcasting, then use it for two layers every transformer has: layer normalisation and GELU. Pure TypeScript, no libraries. Write your code in `src/index.ts`.

```bash
npm test -- 056
npm run test:solution -- 056
```

---

## L1 · Storage, matmul, transpose, add

```ts
const a = Matrix.from([[1, 2], [3, 4]]);
a.shape;                       // [2, 2]
a.matmul(Matrix.from([[5, 6], [7, 8]])).toArray(); // [[19, 22], [43, 50]]
a.add(a).toArray();            // [[2, 4], [6, 8]]
```

- `class ShapeError extends Error` with `name === 'ShapeError'` (given in the starter).
- `new Matrix(rows, cols, data?)`: `rows` and `cols` are integers `>= 1`. `data` (optional) holds `rows × cols` numbers in **row-major** order: element `(i, j)` is at `data[i * cols + j]`. Without `data`, all zeros. Bad shape or wrong `data` length → `ShapeError`.
- `Matrix.from(number[][])`: empty or ragged input → `ShapeError`. `Matrix.zeros(rows, cols)`.
- `rows`, `cols`, `data` (a `Float64Array`), `shape` (`[rows, cols]`), `get(i, j)`, `set(i, j, v)`, `toArray()`. An out-of-range index throws a `RangeError`.
- `matmul(other)`: `(n × k)·(k × m) → (n × m)`. Mismatched inner sizes → `ShapeError`.
- `transpose()`.
- `add(other)`: element-wise for the same shape.
- Every operation returns a **new** matrix and never changes its inputs (except `set`).

## L2 · Broadcasting and shape errors

- `add`, `sub`, `mul`, `div` accept a `Matrix` or a `number`.
- **Broadcasting rule** (the NumPy rule for 2-D): for each dimension, the sizes must be equal, or one of them must be 1. A size-1 dimension is stretched to match. A number behaves like a `1 × 1` matrix.
  - `(2×3) + (1×3)` → `(2×3)`: the row is added to every row.
  - `(2×3) + (2×1)` → `(2×3)`: the column is added to every column.
  - `(2×1) * (1×3)` → `(2×3)`: both sides stretch.
  - `(3×2) + (2×1)` → `ShapeError` whose message contains both shapes as `3x2` and `2x1`.
- `map(fn)`: apply a function to every element.
- `sum()` returns a number. `sum(0)` sums each column into a `1 × cols` matrix; `sum(1)` sums each row into a `rows × 1` matrix. `mean()` / `mean(axis)` work the same way. Keeping two dimensions means the result broadcasts straight back: `m.sub(m.mean(1))` centres every row.

## L3 · Layer norm and GELU numerics

- `erf(x)`: the error function, accurate to at least `1e-6`. (Abramowitz and Stegun formula 7.1.26 is a good choice.)
- `gelu(x, approximate = 'none')`, element-wise:
  - `'none'`: `0.5 · v · (1 + erf(v / √2))`.
  - `'tanh'`: `0.5 · v · (1 + tanh(√(2/π) · (v + 0.044715 · v³)))`.
  - Both must return finite values for inputs like ±1000 (`gelu(1000) === 1000`, `gelu(-1000) ≈ 0`).
- `layerNorm(x, gamma, beta, eps = 1e-5)`: for **each row**, `y = (v − mean) / √(variance + eps) · gamma[j] + beta[j]`, where variance is the population variance (divide by n).
  - `gamma` and `beta` have length `cols`, otherwise `ShapeError`.
  - It must stay accurate for rows like `[1e8 + 1, 1e8 + 2, 1e8 + 3]` with `eps = 0`. Think about how you compute the variance.
  - A constant row becomes `beta`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
