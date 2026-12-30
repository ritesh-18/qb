# 106 · Min Cost to Connect All Points: Solution and analysis

## Why interviewers ask this

- **It checks that you know both MST algorithms and when each wins.** Kruskal (sort edges, add with union-find) is the one most people remember. On a complete graph, though, Prim with an array is better: O(n²) time with O(n) memory, against Kruskal's O(n² log n) time with O(n²) memory. Choosing correctly based on graph density is what the interviewer is looking for.
- **The graph is implicit again.** There's no edge list. You compute distances on the fly, which also means you never need to store n² edges.
- **The follow-up is realistic.** "Some cables already exist" is how network planning actually works: you extend an existing network, you don't build from nothing.
- **Real-world link:** MSTs are used to plan cheap networks of cables, pipes and roads, in clustering (single-linkage clustering is an MST with the longest edges removed), and as a step in approximating the travelling salesman problem.

**At SDE-2 level, they expect you to:** know what an MST is, write either Kruskal or Prim cleanly, explain why Prim with an array suits a dense graph, and adapt the algorithm for pre-connected groups.

## The key idea

An MST connects all n points with n − 1 cables and the smallest possible total. The **cut property** makes greedy algorithms correct: split the points into any two groups, and the cheapest cable crossing between the groups is safe to include in some MST.

**Prim** applies this with one growing group, "the tree":

```
best[v] = cheapest cable from v to any point already in the tree   (∞ at the start)

start with point 0 (best = 0)
repeat n times:
  u = the point outside the tree with the smallest best[u]     ◄── linear scan, O(n)
  add u to the tree; total += best[u]
  for every outside point v: best[v] = min(best[v], dist(u, v))   ◄── O(n)
```

```
 points  A(0,0) B(2,2) C(3,10) D(5,2) E(7,0)

 add A           best: B=4  C=13  D=7  E=7
 add B (+4)      best:      C=9   D=3  E=7
 add D (+3)      best:      C=9        E=4
 add E (+4)      best:      C=9
 add C (+9)      total = 20
```

Each of the n steps costs O(n), so O(n²) in total. There are about n² / 2 edges, so this is linear in the size of the graph. You can't do better without geometry tricks.

## How to recognise this pattern

- "Connect everything as cheaply as possible", "minimum total cost to link all", "build a network", "cheapest set of roads so every city is reachable".
- The answer is a **total cost** of connections, not a shortest path between two specific points (that would be Dijkstra).
- If the graph is complete or very dense (every pair is a candidate), think array-based Prim.

Related problems: Connecting Cities With Minimum Cost, Optimize Water Distribution in a Village (add a virtual "well" node), Find Critical and Pseudo-Critical Edges in an MST, Redundant Connection (102, the union-find half of Kruskal).

## Approaches

**1. Brute force: try every spanning tree.** There are n^(n−2) of them on a complete graph (Cayley's formula). Only worth saying to show you know why greedy is needed.

**2. Better: Kruskal.** Build all n(n − 1)/2 edges, sort them, and add each one that joins two different components (union-find). O(n² log n) time and O(n²) memory. For 4,000 points that's 8 million edge objects, around a few hundred megabytes in JavaScript, plus a long sort.

**3. Optimal for dense graphs: Prim with an array.** O(n²) time, O(n) memory, no edge list, no heap. A heap-based Prim would be O(n² log n) here, because every one of the n² edges can cause a heap push. The heap only helps on sparse graphs.

**How to talk through it in an interview:** "This is a minimum spanning tree over a complete graph. Kruskal needs all n² edges sorted, which costs n² memory. Prim with a plain `best[]` array visits each pair once and needs O(n) memory, so on a dense graph it's strictly better: O(n²) time. If the graph were sparse I'd use Kruskal or heap-based Prim."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | MST cost | Any correct MST algorithm. Validate coordinates. |
| L2 | 4,000 points | Array-based Prim, typed arrays for coordinates and `best`. |
| L3 | Free existing cables | Group points by union-find over existing cables. In Prim, a point in the same group as the newly added point gets `best = 0`. |

### Why does L3 work by setting the cost to zero?

Treat each existing cable as an edge of weight 0, and add zero-weight edges between all points in the same group too. That doesn't change the answer, because those points are already connected for free. Prim then pulls in each whole group at no cost the moment one of its points joins the tree. With Kruskal you'd do the same thing more directly: union the existing cables first, then process the sorted edges.

### Why typed arrays?

`Float64Array` for coordinates and `best`, and `Uint8Array` for "in tree", keep the inner loop tight. The inner loop runs n² times (16 million here), so memory layout matters more than usual. Mention this as a detail, not a headline.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
const best = new Float64Array(n).fill(Infinity);
const inTree = new Uint8Array(n);
best[0] = 0;
let total = 0;
for (let added = 0; added < n; added++) {
  let u = -1;
  for (let v = 0; v < n; v++) if (!inTree[v] && (u === -1 || best[v]! < best[u]!)) u = v;
  inTree[u] = 1;
  total += best[u]!;
  const gu = group ? group[u]! : -1;
  for (let v = 0; v < n; v++) {
    if (inTree[v]) continue;
    const d = group && group[v] === gu ? 0 : Math.abs(xs[u]! - xs[v]!) + Math.abs(ys[u]! - ys[v]!);
    if (d < best[v]!) best[v] = d;
  }
}
```

`minCostConnectPoints` calls this with no groups. `minCostWithExisting` first labels each point with its union-find root over the existing cables.

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `minCostConnectPoints` | O(n²) | O(n) |
| `minCostWithExisting` | O(n² + e · α(n)) | O(n) |
| Kruskal (for comparison) | O(n² log n) | O(n²) |

## Common mistakes

1. **Building all n² edges for a large n.** It works at n = 100 and runs out of memory or time at n = 4,000.
2. **Using Euclidean distance** instead of Manhattan, or forgetting `Math.abs`.
3. **Prim with a "visited when pushed" check**, which locks in a point before its cheapest cable is known.
4. **Adding `best[u]` before checking that `u` is outside the tree**, so a point is counted twice.
5. **Returning n − 1 instead of 0 for duplicates**, or not handling zero or one point.
6. **Heap-based Prim on a complete graph.** It's correct but O(n² log n), with n² heap entries.
7. **In L3, treating existing cables as normal edges with their real length**, or ignoring cables that form cycles. Union-find handles repeats and cycles for free.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example | The core behaviour. |
| zero or one point | Edge cases (mistake 5). |
| duplicates, negatives, a straight line | Zero-cost edges; Manhattan with negatives (mistake 2). |
| large coordinates | Exact arithmetic at ±1,000,000. |
| `RangeError` for non-finite coordinates | Validation. |
| 200 random sets vs Kruskal | Correctness across many layouts. |
| 4,000 random points | Speed and memory (mistakes 1 and 6). |
| 3,000-point grid | A known answer: every grid step is 7. |
| 2,000 identical points | Many ties at zero. |
| 5 sets of 300 points vs Kruskal | Medium-size cross-check. |
| L3 examples, repeats, cycles, self-joins | The free-cable rules (mistake 7). |
| L3 `RangeError` | Index validation. |
| L3 vs Kruskal with free edges | Correctness on 200 random cases. |
| L3 with 3,000 points and 1,500 cables | Stays O(n²); free cables lower the cost. |

## How to test

```bash
cd practice/dsa
npm test -- 106
npx vitest 106                  # watch mode
npx vitest run 106 -t "L2"      # one level
npm run test:solution -- 106
```

## Follow-up questions to expect

- **"n is 1,000,000. O(n²) is too slow."** For Manhattan distance there's a geometric trick: each point only needs edges to its nearest neighbour in each of 8 angular regions (octants), found with a sweep and a Fenwick tree. That leaves O(n) candidate edges and Kruskal runs in O(n log n). For Euclidean distance, the MST is a subset of the Delaunay triangulation, which also has O(n) edges.
- **"Return the cables, not just the cost."** Keep `parent[v]`: the tree point that gave `v` its current `best`. When `v` joins, record `[parent[v], v]`.
- **"Which cables are in every MST, and which in some?"** That's the critical and pseudo-critical edges problem. For each edge, run Kruskal without it (if the cost rises, it's critical) and with it forced in (if the cost stays the same, it's in some MST).
- **"Cables can only be laid along certain routes."** Then you have a sparse graph with given edges, and Kruskal or heap-based Prim is the right choice.
- **"How is this used for clustering?"** Build the MST, then cut its k − 1 longest edges. The remaining components are k clusters (single-linkage clustering). It's simple, but sensitive to chains of noise points.
