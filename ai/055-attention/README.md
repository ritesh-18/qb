# 055 · Scaled Dot-Product Attention

**Topic:** transformer internals · **Why it matters:** attention is the operation inside every LLM. Knowing its shapes and masks explains context-window cost, the KV cache, and why a model can't "see the future" while generating.

Implement attention from "Attention Is All You Need" with plain arrays. Pure TypeScript, no libraries. Write your code in `src/index.ts`.

```bash
npm test -- 055
npm run test:solution -- 055
```

A `Matrix` is `number[][]` (an array of rows). Every function that takes a matrix throws a `RangeError` if it is empty (no rows or no columns) or ragged (rows of different lengths).

---

## L1 · Matrix multiply and single-head attention

```ts
matmul([[1, 2], [3, 4]], [[5, 6], [7, 8]]); // [[19, 22], [43, 50]]
const { output, weights } = attention(Q, K, V);
```

- `matmul(a, b)`: `(n × k) · (k × m) → (n × m)`. Throw a `RangeError` if the inner sizes differ.
- `transpose(a)`: `(n × m) → (m × n)`.
- `softmaxRows(m)`: softmax of each row, numerically stable (subtract the row max). A row that is **entirely** `-Infinity` becomes all zeros (you'll need that in L2).
- `attention(Q, K, V) → { output, weights }`:
  - `Q` is `nq × d`, `K` is `nk × d`, `V` is `nk × dv`.
  - `scores = Q · Kᵀ / √d`, `weights = softmaxRows(scores)` (`nq × nk`), `output = weights · V` (`nq × dv`).
  - Throw a `RangeError` if `Q` and `K` have different column counts, or `K` and `V` have different row counts.

## L2 · Causal mask

- `causalMask(nq, nk = nq) → boolean[][]` of shape `nq × nk`. `true` means "query `i` may attend to key `j`".
  - Query `i` may see key `j` when `j <= i + (nk − nq)`. For a square mask that's the lower triangle including the diagonal.
  - When `nk > nq`, the queries are the **last** `nq` positions of the sequence. That's the case when new tokens attend to cached keys.
  - Throw a `RangeError` unless `1 <= nq <= nk` and both are integers.
- `attention(Q, K, V, { causal?, mask? })`:
  - `causal: true` applies `causalMask(nq, nk)`.
  - `mask` is an `nq × nk` boolean matrix (wrong shape → `RangeError`). If both are given, a key must be allowed by **both**.
  - A blocked score becomes `-Infinity` before the softmax, so its weight is exactly 0.
  - A query with **every** key blocked gets a row of zero weights and a zero output row, never `NaN`.

## L3 · Multi-head attention

- `splitHeads(m, numHeads) → Matrix[]`: split the **columns** into `numHeads` equal slices. Head `h` gets columns `h·dh … (h+1)·dh − 1` where `dh = cols / numHeads`. If the column count doesn't divide evenly (or `numHeads < 1`), throw a `RangeError`.
- `concatHeads(heads) → Matrix`: the inverse, joining each row's slices back together.
- `multiHeadAttention(X, { Wq, Wk, Wv, Wo }, numHeads, { causal? }) → { output, weights }`:
  1. `Q = X·Wq`, `K = X·Wk`, `V = X·Wv` (all weights are `dModel × dModel`).
  2. Split Q, K and V into heads.
  3. Run `attention` on each head (with the causal mask if asked). Each head scales by `√dh`, its own width.
  4. Concatenate the head outputs and multiply by `Wo`.
  - `weights` is the list of per-head weight matrices.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
