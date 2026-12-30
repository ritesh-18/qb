# 010 · Approximate Nearest Neighbour Search (HNSW-lite)

**Topic:** vector indexes · **Why it matters:** HNSW is the index behind most vector databases (Qdrant, Weaviate, Milvus, pgvector's `hnsw` index, Elasticsearch and OpenSearch k-NN). Its two knobs, `M` and `ef`, decide your recall, latency and memory.

Build a navigable small-world graph, extend it to a multi-layer HNSW, then measure recall and tune `ef`. Write your code in `src/index.ts`.

```bash
npm test -- 010
npm run test:solution -- 010
```

All distances are **squared Euclidean** (`l2sq`). Results are `{ id, distance }[]`, closest first. When two distances are equal, the node added earlier comes first.

---

## L1 · Single-layer navigable small world (NSW)

```ts
const g = new NSW({ M: 8, efConstruction: 32 });
g.add('a', [0, 0]); g.add('b', [1, 1]); g.add('c', [5, 5]);
g.search([0.9, 0.9], 2);   // [{ id: 'b', distance: 0.02 }, { id: 'a', distance: 1.62 }]
g.greedySearch([4, 4]);    // { id: 'c', distance: 2 }
```

- `l2sq(a, b)`: sum of squared differences.
- `new NSW({ M = 8, efConstruction = 32 })`. `M` must be an integer ≥ 2 and `efConstruction` an integer ≥ 1, otherwise `RangeError`.
- The **beam search** on the graph (you'll reuse it everywhere): start from entry nodes, keep a "to explore" queue ordered closest first and a "results" set of at most `ef` nodes. Repeatedly take the closest unexplored node; stop when it is farther than the worst result and results are full. Otherwise look at its unvisited neighbours and add each one that is closer than the worst result (or while results aren't full). Return the results, closest first.
- `add(id, vector)`: the first vector fixes the dimension. The first node becomes the **entry point**. Every later node runs a beam search from the entry point with `ef = efConstruction`, links to the `M` closest nodes found, and each of those links back. If a neighbour now has more than `2M` links, keep only its `2M` closest.
- `greedySearch(query)`: start at the entry point and keep moving to the closest neighbour while that improves the distance. Return where you stop (this can be a local minimum). `undefined` for an empty index.
- `search(query, k, ef = max(k, 16))`: beam search with `max(ef, k)`, then the first `k`. Empty index or `k <= 0` gives `[]`.
- `neighbors(id, level = 0)`: the ids linked to `id` (unknown id → `Error` containing `unknown`). `size`. `stats()` returns `{ distanceComputations }`, counting every distance computed during `add` and `search` (but not during link pruning), and `resetStats()` sets it to 0.
- Errors: a duplicate id throws an `Error` containing `exists`. A vector or query of the wrong dimension throws a `RangeError`.

## L2 · Multi-layer HNSW

- `new HNSW({ M = 8, efConstruction = 64, rng })`. `rng` returns numbers in `[0, 1)` and is **required**, so builds are reproducible.
- Each new node gets a level: `min(16, floor(ln(1 / (1 - rng())) × mL))` with `mL = 1 / ln(M)`. Call `rng` exactly once per successful `add`. The node exists on every layer from 0 up to its level.
- `add(id, vector)`:
  1. The first node becomes the entry point, and its level is the graph's `maxLevel`.
  2. Otherwise, from the entry point, on each layer **above** the new node's level, do a beam search with `ef = 1` and move to the closest node found.
  3. On each layer from `min(level, maxLevel)` down to 0, beam search with `efConstruction` from the current entry nodes, link to the `M` closest, link back, and prune any neighbour above the limit: `2M` on layer 0, `M` on higher layers. Use all the nodes found as the entry nodes for the next layer down.
  4. If the new node's level is above `maxLevel`, it becomes the new entry point.
- `search(query, k, efSearch = max(k, 16))`: descend from the top with `ef = 1` on each layer above 0, then beam search layer 0 with `max(efSearch, k)`.
- Also: `levelOf(id)`, `maxLevel`, `neighbors(id, level)`, `size`, `stats()`, `resetStats()`, with the same errors as L1.

## L3 · Measure recall and tune ef

- `bruteForce(data: { id, vector }[], query, k)`: the exact k nearest, closest first (ties: earlier in `data` first).
- `recallAt(index, data, queries, k, ef)`: for each query, the fraction of the true top-k ids (from `bruteForce`) that `index.search(query, k, ef)` returns, averaged over queries. No queries gives `1`.
- `sweepEf(index, data, queries, k, efValues)`: one row per `ef`, **sorted by ef ascending**: `{ ef, recall, avgDistanceComputations }`, where the average counts only the distances computed by `index.search` for these queries (reset the stats first).
- `tuneEf(index, data, queries, k, targetRecall, efValues)`: the row with the **smallest** `ef` whose recall is `>= targetRecall`, or `null`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
