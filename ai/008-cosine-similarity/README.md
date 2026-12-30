# 008 · Vector Math Library

**Topic:** embeddings, similarity search · **Why it matters:** every semantic search, RAG retriever, recommendation and semantic cache ends with "find the vectors most similar to this one". Knowing how that's computed, and how to make it fast and small, is basic AI-engineering knowledge.

Build cosine similarity, a fast top-k search over a typed-array matrix, and int8 quantization with a recall check. Write your code in `src/index.ts`.

```bash
npm test -- 008
npm run test:solution -- 008
```

---

## L1 · dot, norm, cosine, normalize

```ts
dot([1, 2, 3], [4, 5, 6]);  // 32
norm([3, 4]);               // 5
cosine([1, 0], [0, 3]);     // 0
normalize([3, 4]);          // [0.6, 0.8]
```

- Vectors are `ArrayLike<number>`, so both `number[]` and `Float32Array` work.
- `dot(a, b)` and `cosine(a, b)` throw a `RangeError` if the lengths differ.
- `cosine(a, b) = dot(a, b) / (norm(a) × norm(b))`. If either vector is all zeros, return `0` (not `NaN`).
- `normalize(a)` returns a new `number[]` of unit length. An all-zero vector stays all zeros.

## L2 · Batch top-k over a matrix

```ts
const m = new VectorMatrix(2);
m.add([1, 0]); m.add([0, 1]); m.add([1, 1]);
m.topK([1, 0.1], 2); // [{ index: 0, score: 0.995 }, { index: 2, score: 0.774 }]
```

- `new VectorMatrix(dim, capacity = 16)`. Store all rows in **one `Float32Array`** that doubles in size when full. `dim` must be an integer ≥ 1, otherwise `RangeError`.
- `add(v)`: store `v` **normalized** (as Float32) and return its row index (0, 1, 2...). Wrong length → `RangeError`.
- `size`, `row(i)` (a copy of the stored, normalized row as a `Float32Array`; out of range → `RangeError`), and `bytes()` = `size × dim × 4`.
- `topK(query, k): { index, score }[]`: cosine similarity of the query with every row, the best `min(k, size)` hits, sorted by score descending. **Equal scores: lower index first.** `k <= 0` gives `[]`. Wrong query length → `RangeError`. Use a size-k heap rather than sorting everything.
- `topKBatch(queries, k)`: `topK` for each query.

## L3 · int8 quantization: smaller, nearly as accurate

- `quantizeInt8(v): { data: Int8Array; scale: number }`, symmetric quantization: `scale = max|v[i]| / 127`, `data[i] = round(v[i] / scale)` clamped to `[-127, 127]`. For an all-zero vector, `scale` is `0` and `data` is all zeros.
- `dequantize(q): Float32Array` gives `data[i] × scale`.
- `new Int8Matrix(dim)` with `size`, `add(v)` (normalize first, then quantize with a per-row scale), `topK(query, k)` (same contract as L2; the score is `scale × Σ data[i] × unitQuery[i]`), and `bytes()` = `size × (dim + 4)`.
- `recallAtK(truth: number[][], approx: number[][])`: for each query, the fraction of the true ids that appear in the approximate result, averaged over queries. A query with an empty truth list counts as `1`; no queries at all gives `1`. Different numbers of queries → `RangeError`.

The tests check that int8 search keeps recall@10 ≥ 0.9 on random data while using less than 30% of the memory.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
