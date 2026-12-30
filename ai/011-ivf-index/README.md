# 011 · IVF Index with k-means

**Topic:** vector indexes, clustering · **Why it matters:** the inverted file index (IVF) is the other main family of vector indexes, next to HNSW. FAISS, Milvus and pgvector's `ivfflat` use it. It's cheap on memory, easy to rebuild, and its main knob, `nprobe`, is a clear recall-vs-cost dial.

Build seeded k-means, an IVF index on top of it, and the tooling to measure recall vs cost and to rebuild when the data drifts. Write your code in `src/index.ts`.

```bash
npm test -- 011
npm run test:solution -- 011
```

All distances are **squared Euclidean**. All randomness comes from the injected `rng` (numbers in `[0, 1)`).

---

## L1 · Seeded k-means

```ts
const r = kMeans([[0], [0.1], [10], [10.1]], 2, { rng });
// r.assignments like [0, 0, 1, 1], r.centroids like [[0.05], [10.05]]
```

- `l2sq(a, b)` and `nearest(v, centroids)`: the index of the closest centroid, **ties to the lower index**.
- `kMeans(vectors, k, { rng, maxIter = 50 }): { centroids, assignments, iterations, inertia }`:
  1. **Init:** pick `k` distinct starting points with a partial Fisher–Yates shuffle: start with `idx = [0, 1, ..., n-1]`; for `i = 0..k-1`, let `j = i + floor(rng() × (n - i))` and swap `idx[i]` and `idx[j]`. The first `k` entries are the starting centroids (copies).
  2. Assign every vector to its nearest centroid.
  3. Repeat up to `maxIter` times: **update** each centroid to the mean of its vectors, **re-assign**, and count one iteration. Stop early when no assignment changed.
  4. **Empty clusters:** during the update, a centroid with no vectors is replaced by (a copy of) the vector that is farthest from its own updated centroid. Each vector can be used for this only once per update.
  - `inertia` is the sum of squared distances of each vector to its assigned centroid.
- Every vector in the result must be assigned to its nearest returned centroid.
- Throw a `RangeError` if `vectors` is empty, `k` is not an integer in `[1, n]`, or the vectors have different lengths.

## L2 · IVF search with nprobe

```ts
const idx = new IVFIndex({ nlist: 16, rng });
idx.train(sample);               // k-means with k = nlist
idx.add('doc-1', vector);        // filed under its nearest centroid
idx.search(query, 10, 4);        // scan only the 4 closest lists
```

- `new IVFIndex({ nlist, rng, maxIter? })`. `nlist` must be an integer ≥ 1 (`RangeError`).
- `train(vectors)`: run `kMeans(vectors, nlist, ...)` and keep the centroids. Fewer than `nlist` vectors → `RangeError`. If vectors were already added, re-file them under the new centroids. `trained` tells whether `train` has run.
- `add(id, vector)`: put the vector in the list of its nearest centroid. Before training → `Error` containing `train`. Duplicate id → `Error` containing `exists`. Wrong dimension → `RangeError`.
- `search(query, k, nprobe = 1)`: rank centroids by distance to the query (ties: lower index), scan the lists of the closest `nprobe` (capped at `nlist`), and return the `k` closest `{ id, distance }`, closest first, ties by insertion order. Before training → `Error` containing `train`; wrong dimension or `nprobe` not an integer ≥ 1 → `RangeError`; `k <= 0` → `[]`.
- `size`, `listSizes()` (vectors per list), and `stats()` / `resetStats()` with `{ scanned }`: the number of stored vectors compared during searches.

## L3 · Recall vs cost, and rebuild on drift

- `bruteForce(data: { id, vector }[], query, k)`: the exact answer (ties: earlier in `data` first).
- `evaluate(index, data, queries, k, nprobeValues)`: one row per `nprobe`, **sorted ascending**: `{ nprobe, recall, avgScanned }`. Recall is the average fraction of the true top-k ids found. `avgScanned` is the vectors scanned per query for that `nprobe` (reset the stats first). This is the report you'd use to pick `nprobe`.
- **Drift.** When you train, record the baseline: the mean squared distance from each training vector to its nearest centroid (`inertia / n`). For every vector added after training, track its squared distance to the centroid it was filed under.
  - `driftRatio()`: mean distance of vectors added since training ÷ baseline. `1` if nothing was added since training. If the baseline is `0`: `1` when the added mean is also `0`, otherwise `Infinity`.
  - `needsRebuild(threshold = 1.5)`: `driftRatio() > threshold`.
  - `rebuild()`: retrain on **every stored vector** (in insertion order), re-file them all, and reset the drift tracking.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
