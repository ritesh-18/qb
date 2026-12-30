# 060 · K-Means Clustering: Solution and analysis

## Why interviewers ask this

- **Clustering embeddings is everyday AI engineering work.** Grouping thousands of user questions to see what people actually ask, finding near-duplicate documents before indexing, picking diverse examples for a prompt, and labelling topics in chat logs all start with k-means on embeddings.
- **Vector databases use it internally.** IVF indexes (in FAISS, pgvector's `ivfflat`, and others) run k-means to split the vectors into lists, then search only the nearest lists. Product quantisation also uses k-means. Knowing it helps you tune those indexes.
- **It's a compact test of careful engineering:** deterministic randomness, empty clusters, convergence rules, and choosing a hyperparameter (k) without labels.

**What's expected from a 2-year AI engineer:** a correct Lloyd's loop with deterministic init and empty-cluster handling (L1), k-means++ and multiple restarts (L2), and a principled way to choose k (L3). You should be able to explain why k-means can get stuck and what restarts do about it.

## The key idea

Lloyd's algorithm alternates two steps, and each step can only lower the inertia (the sum of squared distances to the assigned centroid):

```
assign:  each point → nearest centroid
update:  each centroid → mean of its points
repeat until nothing moves
```

Because inertia never increases and there are finitely many assignments, it always converges, but only to a **local** optimum. A bad start can lock two centroids into one cluster:

```
points:  0 1     10 11     20 21
bad start (0, 1, 10):   {0} {1} {10 11 20 21}   inertia 101   ← stuck
good start (0, 10, 20): {0 1} {10 11} {20 21}   inertia 1.5
```

**K-means++** fixes most bad starts by spreading the initial centres out: each new centre is picked with probability proportional to its squared distance from the nearest centre already chosen. Arthur and Vassilvitskii proved this gives an expected result within O(log k) of the optimum, and it's the default in scikit-learn.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Random init, Lloyd's loop | Injected RNG; ties to the lower index; empty clusters keep their centroid; final labels from final centroids. |
| L2 | k-means++, `tol`, `nInit` | D² sampling that skips existing centres; best of several runs by inertia. |
| L3 | Silhouette, elbow | Silhouette for cluster quality; a geometric "farthest from the chord" rule for the elbow. |

**Empty clusters.** If a centroid gets no points, its mean is `0/0 = NaN`, and a `NaN` centroid then breaks every distance. Options: keep the old centroid (done here), move it to the point farthest from its centroid (scikit-learn's approach), or drop the cluster. Say which one you chose and why.

**Why restarts (`nInit`).** K-means is cheap, and local optima are common. Running it several times and keeping the lowest inertia is the standard remedy. The RNG continues across runs, so each run starts differently but the whole thing is reproducible.

**Choosing k.** Inertia always goes down as k grows (with k = n it's 0), so you can't simply minimise it. Two common tools:
- **Elbow:** find the k after which adding clusters stops helping much. The "farthest point from the chord" rule (the idea behind the Kneedle method) turns the visual elbow into a number.
- **Silhouette:** for each point, compare how close it is to its own cluster (a) with how close it is to the next best cluster (b). Values near 1 mean tight, separate clusters; near 0, overlapping; negative, probably in the wrong cluster.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). One Lloyd's iteration:

```ts
const labels = points.map((p) => nearest(p, centroids)[0]);
// ... sum and count the points of each cluster ...
const next = centroids.map((c, j) => (counts[j] === 0 ? [...c] : sums[j].map((s) => s / counts[j])));
const shift = Math.max(...next.map((c, j) => Math.sqrt(sqDist(c, centroids[j]))));
centroids = next;
if (shift <= tol) { converged = true; break; }
```

K-means++ sampling:

```ts
const total = d2.reduce((s, v) => s + v, 0);
if (total === 0) throw new RangeError('fewer distinct points than k');
const r = rng() * total;
let cum = 0, pick = -1;
for (let i = 0; i < points.length; i++) {
  if (d2[i] === 0) continue;          // already a centre (or a duplicate of one)
  pick = i;
  cum += d2[i];
  if (r < cum) break;
}
chosen.push(pick);
points.forEach((p, i) => { d2[i] = Math.min(d2[i], sqDist(p, points[pick])); });
```

## Complexity

With n points, dimension d, k clusters, I iterations and R restarts:

- One Lloyd iteration: O(n k d).
- `kmeans`: O(R × I × n k d) time, O(n + k d) extra space.
- `initPlusPlus`: O(n k d), because D² is updated incrementally after each pick.
- `silhouetteScore`: O(n² d), because it needs all pairwise distances. On large data, compute it on a sample.
- `elbowCurve`: one full `kmeans` per k.

For millions of embeddings, use mini-batch k-means (update centroids from small random batches) or the GPU implementation in FAISS.

## Common mistakes

1. Using `Math.random()`, so results and tests aren't reproducible.
2. Letting an empty cluster's centroid become `NaN`.
3. Returning labels from the last assignment step but centroids from the update after it, so they don't match.
4. In k-means++, picking a point that's already a centre because the loop doesn't skip `D² = 0`.
5. Sampling proportional to D instead of D² in k-means++.
6. Choosing k by minimising inertia, which always picks the largest k.
7. Forgetting that k-means assumes roughly round clusters of similar size, and using it on data where that's clearly false.
8. Clustering raw embeddings from a model whose similarity is cosine without normalising them first. Normalise to unit length so Euclidean distance matches cosine similarity.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| initRandom re-draws duplicates | Exact, deterministic init rule. |
| finds the clusters | Labels, centroids, inertia and convergence on a known case. |
| bad start gets stuck | Shows the local-optimum problem, with its exact inertia. |
| empty cluster | No `NaN`; exact recovery path and iteration count. |
| maxIter | Bounded work; `converged = false`. |
| bad k and points | Validation. |
| k-means++ picks by D² | The exact sampling walk, computed by hand. |
| never picks an existing centre | Skips `D² = 0`; clear error with too few distinct points. |
| blobs for 20 seeds | k-means++ is robust on well-separated data. |
| nInit keeps the best | Restarts fix the bad start. |
| tol | Early stop rule. |
| silhouette by hand | The a/b definition. |
| singletons, good vs bad | Singleton rule; the score ranks clusterings sensibly. |
| silhouette cluster count | Validation. |
| chooseElbow on a known curve | The geometric rule. |
| elbow finds k = 3 on blobs | The full pipeline works. |

## How to test

```bash
cd practice/ai
npm test -- 060
npx vitest 060                  # watch mode
npx vitest run 060 -t "L2"      # one level
npm run test:solution -- 060
```

## Follow-up questions to expect

- **"You have 5 million query embeddings. How do you cluster them?"** Mini-batch k-means or FAISS on a GPU, with k-means++ (or random) init on a sample. Compute the silhouette on a random sample of a few thousand points. Normalise embeddings to unit length first.
- **"How do you name the clusters for a product team?"** Take the points nearest each centroid, plus a few random members, and ask an LLM to summarise what they have in common. Check the names by hand for the biggest clusters.
- **"K-means gives poor results on your data. What else would you try?"** HDBSCAN when clusters have different densities or you want an "unclustered noise" bucket; agglomerative clustering when you want a hierarchy; Gaussian mixtures when you want soft assignments. Reducing dimensions with UMAP first is common for embeddings.
- **"How does an IVF vector index use k-means?"** It clusters the vectors into, say, a few thousand lists. At query time it finds the nearest few centroids (the `nprobe` setting) and searches only those lists. More probes give better recall and slower queries.
- **"How do you keep cluster IDs stable when you re-run next week?"** Start from last week's centroids instead of a new random init, and match new clusters to old ones by centroid distance. Otherwise cluster 3 this week can be unrelated to cluster 3 last week.
