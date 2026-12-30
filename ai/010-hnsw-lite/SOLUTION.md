# 010 · Approximate Nearest Neighbour Search (HNSW-lite): Solution and analysis

## Why interviewers ask this

- **HNSW is the default vector index in production.** When someone says "our vector search got slow" or "recall dropped after we changed `ef_search`", you need to know what the graph is doing.
- **It tests real algorithm skills:** two heaps working together, a visited set, greedy search vs beam search, and a probabilistic level assignment, all with determinism for testing.
- **It tests measurement discipline.** "Approximate" means you must measure recall against brute force and choose parameters from data. Engineers who tune `ef` by feel ship either slow or inaccurate search.

**What they expect from a 2-year AI engineer:** explain HNSW in plain words (a skip list made of proximity graphs), implement the beam search correctly, know what `M`, `efConstruction` and `efSearch` do, and run a recall-vs-latency sweep. Nobody expects a production-grade implementation; the original paper is by Malkov and Yashunin, and libraries like `hnswlib` and FAISS are what you'd use.

## The key idea

**Navigable small world (NSW).** Connect each point to some of its nearest neighbours. To search, start anywhere and keep walking to whichever neighbour is closer to the query. Because the graph has both short links (local precision) and some long links (from nodes inserted early, when the graph was sparse), you reach the right area in few hops.

**Greedy walks get stuck.** A local minimum is a node where no neighbour is closer, even though a closer node exists elsewhere. **Beam search** fixes most of this: keep the best `ef` nodes found so far and keep exploring from the closest unexplored one. Bigger `ef` means fewer misses and more work.

```
results (max-heap, size ef)     candidates (min-heap)
worst on top                    closest on top
          ▲                            │
          └──── add neighbour if ──────┘  pop closest; stop when it is
                closer than worst          farther than the worst result
```

**HNSW adds layers, like a skip list.** Every node is on layer 0. About 1 in M nodes is also on layer 1, 1 in M² on layer 2, and so on. Search starts at the sparse top layer, where links span long distances, and drops down layer by layer, each time starting from the best node found above. The top layers do the long-distance travel cheaply, and layer 0 does the precise local search.

```
layer 2:  A ─────────────────────────── B
layer 1:  A ───── C ────────── D ────── B
layer 0:  A ─ e ─ C ─ f ─ g ── D ─ h ── B ─ i
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | NSW graph | Beam search with two heaps; link to the M closest, both ways; cap degree at 2M by keeping the closest. |
| L2 | layers | Level from an injected rng with exponential decay; greedy descent with ef = 1; M links on upper layers, 2M on layer 0. |
| L3 | evaluation | Brute-force ground truth; recall@k; distance computations as a deterministic stand-in for latency; pick the smallest ef that meets the target. |

**Why count distance computations instead of timing?** Wall-clock time in a test is noisy and depends on the machine. The number of distance computations is deterministic and is what dominates search cost, so it's a good stand-in. In a real benchmark you'd measure p50 and p99 latency as well.

**Why is `rng` required?** Levels are random. With `Math.random()`, every build produces a different graph, so a test that passed yesterday can fail today. Injecting a seeded generator makes builds reproducible, which also helps when you debug a production index.

**What the knobs do:**
- `M`: links per node. Higher means better recall and more memory (each link is an integer per node per layer) and slower inserts.
- `efConstruction`: beam width while building. Higher means a better graph and slower builds. It's set once.
- `efSearch`: beam width while searching. It's the per-query recall/latency dial, and you can change it at any time without rebuilding.

**A small detail that bit us:** `-Math.log(1 - r)` with `r = 0` is `-0`, and `Math.floor(-0)` is `-0`. Tests using `toEqual` treat `-0` and `0` as different. Writing it as `Math.log(1 / (1 - r))` avoids it.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The beam search:

```ts
protected searchLayer(q: number[], entries: number[], ef: number, level: number): Cand[] {
  const visited = new Set<number>(entries);
  const candidates = new Heap<Cand>(closer);  // closest on top
  const results = new Heap<Cand>(farther);    // worst on top
  for (const e of entries) { /* push to both, trim results to ef */ }
  while (candidates.size > 0) {
    const c = candidates.pop()!;
    if (results.size >= ef && c.dist > results.peek()!.dist) break;
    for (const n of this.links[c.node]![level] ?? []) {
      if (visited.has(n)) continue;
      visited.add(n);
      const d = this.dist(q, n);
      if (results.size < ef || d < results.peek()!.dist) {
        candidates.push({ node: n, dist: d });
        results.push({ node: n, dist: d });
        if (results.size > ef) results.pop();
      }
    }
  }
  return results.toArray().sort((a, b) => (closer(a, b) ? -1 : 1));
}
```

HNSW insert:

```ts
const level = this.randomLevel();
let ep = [this.entry];
for (let lc = this.top; lc > level; lc--) ep = [this.searchLayer(vector, ep, 1, lc)[0]!.node];
for (let lc = Math.min(level, this.top); lc >= 0; lc--) {
  const found = this.searchLayer(vector, ep, this.efConstruction, lc);
  this.connect(node, found, lc, lc === 0 ? 2 * this.M : this.M);
  ep = found.map((c) => c.node);
}
if (level > this.top) { this.entry = node; this.top = level; }
```

The real HNSW paper uses a **neighbour selection heuristic** instead of "the M closest": it skips a candidate if it is closer to an already-chosen neighbour than to the new node. That keeps links pointing in different directions and helps on clustered data. Mention it; it's a common follow-up.

## Complexity

- **Search:** roughly O(log n) hops through the layers, times O(ef × M) distance computations on layer 0, each O(d). In practice, a few hundred distance computations instead of n.
- **Insert:** about the cost of a search with `efConstruction` on each of the node's layers, plus pruning (sorting up to 2M + 1 links).
- **Memory:** n × d floats for vectors, plus about n × 2M links on layer 0 and much less on upper layers.
- **Brute force (L3):** O(n × d) per query, used only to measure recall.

## Common mistakes

1. Stopping the beam search as soon as one neighbour isn't better (that's greedy search, and recall collapses).
2. Forgetting the visited set, so the search revisits nodes and may loop.
3. Getting the heap orders backwards: the results heap must have the **worst** result on top, so you can compare and evict it.
4. Linking only one way. Without back-links, old nodes never learn about new ones and become hard to reach.
5. Never pruning, so popular nodes collect thousands of links and searches slow down.
6. Using `Math.random()` for levels, so builds and tests aren't reproducible.
7. Tuning `efSearch` without a ground-truth recall measurement.
8. Measuring recall only on queries that are copies of indexed points. Real queries aren't in the index, and recall is usually lower for them.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| l2sq | The distance function. |
| empty and single node | Edge cases for both search types. |
| line of points | Exact neighbours, ordering, and greedy search on easy data. |
| NSW recall | Beam search works on random data. |
| degree cap and back-links | Pruning and bidirectional linking. |
| validation | Duplicate ids, dimensions, bad M. |
| levels from rng | The level formula, including the `-0` trap. |
| same seed, same index | Determinism. |
| HNSW recall ≥ 0.95 | The full algorithm is correct. |
| degree per layer | M on upper layers, 2M on layer 0. |
| fewer distances than brute force | The point of the index. |
| bruteForce | Ground truth. |
| sweepEf | Higher ef costs more and gives at least as much recall. |
| tuneEf | Picks the smallest ef that meets the target, or null. |

## How to test

```bash
cd practice/ai
npm test -- 010
npx vitest 010                  # watch mode
npx vitest run 010 -t "L2"      # one level
npm run test:solution -- 010
```

## Follow-up questions to expect

- **"How do you delete from HNSW?"** Most implementations mark the node as deleted, skip it in results but still use it for navigation, and rebuild or repair the graph when too many nodes are deleted. Real deletion requires reconnecting the node's neighbours, which is expensive.
- **"Recall is low on our data. What do you try?"** Measure first. Then raise `efSearch` (cheap, no rebuild); if that's not enough, raise `M` or `efConstruction` and rebuild. Check that the distance metric matches the embedding model, and that vectors are normalized if the model expects it.
- **"HNSW vs IVF?"** HNSW gives better recall at low latency but uses more memory and is slower to build. IVF (question 011) is cheaper on memory, pairs well with compression like product quantization, and is easier to rebuild, but needs training and is sensitive to `nprobe`.
- **"How does filtering work with HNSW?"** Filtering during the walk can break navigation when the filter is very selective, because the allowed nodes aren't connected to each other. Databases switch to brute force for very selective filters, or add extra links for filtered subsets.
- **"How much memory for 10 million 768-dimensional vectors?"** Vectors: 10M × 768 × 4 bytes ≈ 31 GB. Layer-0 links with M = 16: 10M × 32 × 4 bytes ≈ 1.3 GB. That's why quantization (question 008) and disk-based indexes matter at this scale.
