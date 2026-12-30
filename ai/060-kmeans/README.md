# 060 · K-Means Clustering

**Topic:** unsupervised learning · **Why it matters:** AI engineers cluster embeddings all the time: grouping user queries to find what people ask about, de-duplicating documents, picking diverse few-shot examples, and building the coarse index behind vector search (IVF).

Implement k-means with a seeded random start, then k-means++, then tools for choosing k. Pure TypeScript, no libraries. All randomness comes from an injected `rng: () => number` returning values in `[0, 1)`. Write your code in `src/index.ts`.

```bash
npm test -- 060
npm run test:solution -- 060
```

A `Point` is `number[]`. All points must have the same non-zero dimension, and there must be at least one point, otherwise `RangeError`. `k` must be an integer in `[1, n]`, otherwise `RangeError`. Distances are Euclidean.

---

## L1 · K-means with seeded random init

```ts
const r = kmeans([[0], [1], [10], [11]], 2, { rng });
r.labels;    // e.g. [0, 0, 1, 1]
r.centroids; // [[0.5], [10.5]]
r.inertia;   // 1  (sum of squared distances to the assigned centroid)
```

- `initRandom(points, k, rng) → number[]`: pick `k` distinct point **indices**. Each draw is `Math.floor(rng() * n)`. If the index was already picked, draw again.
- `kmeans(points, k, { rng, maxIter = 100 }) → { centroids, labels, inertia, iterations, converged }`:
  1. Initial centroids are the points at the indices from `initRandom`, in that order.
  2. Repeat for `iter = 1 … maxIter`:
     - **Assign** each point to the nearest centroid (squared distance; ties go to the lower centroid index).
     - **Update** each centroid to the mean of its points. A centroid with **no** points keeps its previous position.
     - If no centroid moved (largest move `<= tol`, and `tol` is 0 for now), set `converged = true` and stop.
  3. `iterations` is the number of assign-update rounds run.
  4. Finally, assign every point to the nearest **final** centroid to get `labels` and `inertia`.
- If `maxIter` runs out first, `converged` is `false`.

## L2 · K-means++ and convergence

- `initPlusPlus(points, k, rng) → number[]`:
  1. First index: `Math.floor(rng() * n)`.
  2. For each next centre, compute `D²(x)`: the squared distance from each point to its nearest chosen centre. Let `total = Σ D²`. If `total` is 0, throw a `RangeError` whose message contains `"distinct"`.
  3. Draw `r = rng() * total`. Walk the points in index order, **skipping points with `D² = 0`**, adding `D²` to a running sum. Pick the first point where `r < sum` (if rounding leaves none, the last point with `D² > 0`).
- New `kmeans` options:
  - `init: 'random' | 'kmeans++'` (default `'random'`).
  - `tol` (default 0): stop when the largest centroid move is `<= tol`.
  - `nInit` (default 1): run the whole algorithm `nInit` times, each with a new initialisation drawn from the **same** `rng` (continuing its sequence), and return the run with the lowest inertia (the first one on ties).
  - `maxIter` and `nInit` must be integers `>= 1`, otherwise `RangeError`.

## L3 · Silhouette score and choosing k

- `silhouetteScore(points, labels) → number`, the mean over all points of:
  - `a` = mean distance to the **other** points in its own cluster,
  - `b` = the smallest mean distance to the points of any **other** cluster,
  - `s = (b − a) / max(a, b)` (0 if `max(a, b)` is 0). A point alone in its cluster has `s = 0`.
  - The number of distinct labels must be between 2 and `n − 1`, otherwise `RangeError`.
- `elbowCurve(points, ks, opts) → { k, inertia }[]`: run `kmeans` for each `k` in order with the same options (and the same continuing `rng`).
- `chooseElbow(curve) → number`: scale `k` and `inertia` to `[0, 1]` (min-max), draw the straight line from the first point to the last, and return the `k` of the point **farthest** from that line (ties: the earlier point). Fewer than 3 points → `RangeError`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
