# 011 · IVF Index with k-means: Solution and analysis

## Why interviewers ask this

- **IVF is one of the two index families you'll meet in production.** FAISS's `IndexIVFFlat` and `IndexIVFPQ`, Milvus's IVF indexes and pgvector's `ivfflat` all work this way. You need to know what `nlist` and `nprobe` mean to configure them.
- **k-means is a classic ML algorithm** and a fair whiteboard question: initialization, the assign/update loop, convergence and empty clusters.
- **Drift is a real operational problem.** IVF centroids are learned from the data at training time. When new data looks different (a new product line, a new language, a new embedding model), lists become unbalanced and search gets slow or inaccurate. Knowing how to detect this and when to rebuild is what separates someone who has run an index from someone who has only created one.

**What they expect from a 2-year AI engineer:** a correct, deterministic k-means; an IVF index with `nprobe`; a recall-vs-cost table; and a sensible rebuild policy with a measurable trigger.

## The key idea

**Cluster first, then search only the nearby clusters.**

```
train:   k-means on a sample → nlist centroids (C0 ... C15)
add:     each vector goes into the list of its nearest centroid
search:  rank centroids by distance to q → scan only the nprobe closest lists

            C3 ●  ○○○                   q ✕ is closest to C7 and C2.
       ○○ ○                               nprobe = 1 → scan list 7 only
   C7 ● ○○ ✕  ○ ● C2                      nprobe = 2 → scan lists 7 and 2
       ○○      ○○
```

The true nearest neighbour can be just across a cluster boundary, in a list you didn't scan. That's why recall at `nprobe = 1` is often low and climbs quickly with a few more probes. In the tests, with 1,000 random 8-dimensional vectors and 16 lists, the reference gets:

| nprobe | recall@10 | vectors scanned per query |
| --- | --- | --- |
| 1 | 0.55 | 61 |
| 2 | 0.78 | 127 |
| 4 | 0.93 | 249 |
| 8 | 1.00 | 499 |
| 16 | 1.00 | 1000 |

Those numbers come from this small, uniform dataset. Real embeddings are clustered, which usually makes IVF work better, but you have to measure on your own data.

**k-means (Lloyd's algorithm):** pick k starting points, then repeat "assign each point to its nearest centroid" and "move each centroid to the mean of its points" until nothing changes. Each step can only lower the inertia (the total squared distance), so it converges, but to a local optimum that depends on the starting points. That's why the seed matters.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | k-means | Seeded Fisher–Yates init; assign/update loop; stop when stable; repair empty clusters; report inertia. |
| L2 | IVF | Train on a sample; file vectors by nearest centroid; probe the `nprobe` closest lists; count scanned vectors. |
| L3 | evaluation + drift | Recall and cost per `nprobe`; drift = distance of new data to centroids vs the baseline; rebuild retrains on everything. |

**Why repair empty clusters?** With duplicate points or a bad start, a centroid can lose all its points. Its mean is then 0/0 = `NaN`, and `NaN` distances break every comparison afterwards. Moving it to the worst-served point is the standard fix (FAISS does something similar), and it puts the centroid where it's most needed.

**Why measure drift as a distance ratio?** If new vectors are, on average, much farther from their centroid than the training vectors were, the centroids no longer describe the data. It's cheap (one distance per insert, which you compute anyway) and needs no labels. The 1.5 threshold is a starting point; tune it by watching recall and cost on a fixed query set.

**A surprise in the drift test.** Before the rebuild, all 800 shifted vectors sit in one list, so `nprobe = 1` on a shifted query scans that whole list and gets recall 1.0 by accident, at a high cost (853 vectors scanned per query). After the rebuild, the shifted region has its own centroids, so scanning drops to about 120 vectors, and recall at `nprobe = 1` drops to about 0.5, as for normal data. Drift showed up as **cost**, not as lost recall. The lesson: watch both recall and list-size balance, and always compare configurations at equal cost.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). k-means:

```ts
const idx = vectors.map((_, i) => i);
for (let i = 0; i < k; i++) {
  const j = i + Math.floor(opts.rng() * (n - i));
  [idx[i], idx[j]] = [idx[j]!, idx[i]!];
}
let centroids = idx.slice(0, k).map((i) => [...vectors[i]!]);
let assignments = vectors.map((v) => nearest(v, centroids));
for (let iter = 1; iter <= maxIter; iter++) {
  centroids = update(vectors, assignments, centroids, k, dim); // means + empty-cluster repair
  const next = vectors.map((v) => nearest(v, centroids));
  iterations = iter;
  const changed = next.some((a, i) => a !== assignments[i]);
  assignments = next;
  if (!changed) break;
}
```

IVF search:

```ts
const probe = this.centroids
  .map((c, i) => ({ i, d: l2sq(query, c) }))
  .sort((a, b) => a.d - b.d || a.i - b.i)
  .slice(0, nprobe);
for (const { i } of probe) for (const e of this.lists[i]!) {
  this.scanned++;
  hits.push({ id: e.id, distance: l2sq(query, e.vector), seq: e.seq });
}
```

Drift:

```ts
// on add:   this.addedSum += l2sq(vector, this.centroids[c]!); this.addedCount++;
driftRatio(): number {
  if (this.addedCount === 0) return 1;
  return (this.addedSum / this.addedCount) / this.baseline;
}
```

## Complexity

- **k-means:** O(iterations × n × k × d) time, O(n + k × d) extra space.
- **add:** O(nlist × d) to find the nearest centroid.
- **search:** O(nlist × d + nlist log nlist) to rank centroids, plus O(scanned × d). With balanced lists, scanned ≈ `nprobe × n / nlist`.
- **rebuild:** a full k-means over all stored vectors plus re-filing. Usually done offline: build a new index next to the old one, then switch.
- **Rule of thumb from FAISS's documentation:** `nlist` on the order of the square root of n (scaled up for large collections), and train on many more vectors than `nlist`.

## Common mistakes

1. Using `Math.random()` for initialization, so builds and tests aren't reproducible.
2. Not handling empty clusters, which gives `NaN` centroids.
3. Training on too few vectors, or on a sample that doesn't look like the data you'll add (for example, only English documents when half your traffic is Hindi).
4. Stopping k-means after a fixed number of iterations without checking whether assignments changed (wasted work), or never capping iterations (can run for a long time).
5. Forgetting that `nprobe` can exceed `nlist`. Cap it.
6. Judging IVF by recall at `nprobe = 1` alone. Always look at recall and cost together.
7. Never rebuilding. Centroids from launch day slowly stop matching the data, and one list grows huge.
8. Rebuilding in place while serving traffic, so searches see a half-built index.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| two obvious clusters | k-means works and centroids are the means. |
| nearest-centroid property | Assignments match the returned centroids. |
| deterministic + inertia | Same seed, same result; more iterations never make it worse. |
| k = n | Each point is its own centroid. |
| empty clusters | Repaired, no `NaN`. |
| validation | Bad k, empty input, mixed dimensions. |
| must train first | Clear errors before training; training needs enough vectors. |
| lists | Every vector is filed exactly once. |
| probing all lists | Exactly equal to brute force (and `nprobe` capped). |
| nprobe = 1 is cheap | The whole point of IVF. |
| validation | Duplicates, dimensions, nprobe. |
| evaluate | Recall and cost both grow with `nprobe`. |
| no drift | Similar data keeps the ratio near 1. |
| drift + rebuild | Shifted data triggers a rebuild, and the rebuild cuts the cost. |
| helpers | `l2sq` and the tie-break in `nearest`. |

## How to test

```bash
cd practice/ai
npm test -- 011
npx vitest 011                  # watch mode
npx vitest run 011 -t "L2"      # one level
npm run test:solution -- 011
```

## Follow-up questions to expect

- **"How do you choose nlist and nprobe?"** Start from the library's guidance (FAISS suggests roughly 4√n to 16√n lists for large collections), then run the L3 table on real queries and pick the smallest `nprobe` that meets your recall target at your latency budget.
- **"What is k-means++?"** A smarter initialization: pick each new starting centroid with probability proportional to its squared distance from the nearest one already chosen. It spreads the starting points out and usually converges faster to a better result. It's the default in scikit-learn.
- **"How does IVF save memory?"** On its own (IVF-Flat), it doesn't save much; vectors are stored in full. The savings come from IVF-PQ: store each vector as a short product-quantization code, often 16 to 64 bytes instead of 3 KB, and re-rank the top candidates with full vectors if needed.
- **"How would you rebuild without downtime?"** Train new centroids on a fresh sample, build a new index in the background, double-write new inserts to both, compare recall on a fixed query set, then switch reads and delete the old index.
- **"HNSW or IVF for 50 million vectors on one machine?"** IVF-PQ if memory is the constraint, since HNSW with full float vectors may not fit in RAM. HNSW if latency and recall matter most and you have the memory. Many systems combine them: HNSW over IVF centroids, or HNSW with quantized vectors.
