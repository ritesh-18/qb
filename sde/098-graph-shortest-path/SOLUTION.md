# 098 · Route Planner: Solution and analysis

## Why interviewers ask this

- **Shortest path is the graph question that maps straight onto real products.** Ride-hailing ETAs, food delivery routing, network packet routing (OSPF uses Dijkstra), dependency resolution and game AI all rely on it. Companies like Uber, Swiggy and Google Maps ask it because their engineers think about it daily.
- **It tests whether you pick the right tool.** BFS is correct only when every edge costs the same. Dijkstra needs non-negative weights. A* needs a heuristic that never overestimates. Knowing these limits matters more than remembering the code.
- **It checks that you can build a heap.** JavaScript has no built-in priority queue. Writing a correct binary heap in ten minutes is a common SDE-2 filter.

**At SDE-2 level, they expect you to:** write BFS and Dijkstra without bugs, explain why Dijkstra fails with negative weights, implement or at least describe a heap, and talk through A* and "alternative routes" as extensions. Yen's algorithm is a strong bonus. Explaining the idea clearly is usually enough.

## The key idea

All three searches are the same loop with a different "what to explore next" rule:

```
 BFS       queue      (FIFO)            → fewest edges
 Dijkstra  min-heap by g = distance     → cheapest total weight
 A*        min-heap by g + h(node)      → cheapest, but steered towards the goal
```

Worked Dijkstra example (the L2 test graph):

```
 edges: A-B 4, A-C 2, C-B 1, B-D 5, C-D 8, C-E 10, D-E 2

 pop A(0)  → C=2, B=4
 pop C(2)  → B=min(4, 2+1)=3, D=10, E=12
 pop B(3)  → D=min(10, 3+5)=8
 pop D(8)  → E=min(12, 8+2)=10
 pop E(10) → done: A C B D E, cost 10
```

Once a node is popped, its distance is final. That's only true because weights are non-negative: nothing found later can be cheaper.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Graph, BFS | `Map<node, Map<neighbour, weight>>` adjacency list. BFS with an index pointer, not `shift()`. Mark nodes when **enqueued**. |
| L2 | Heap, Dijkstra | Stable binary heap. **Lazy deletion**: push a node again when its distance improves, and skip stale copies when popped. |
| L3 | A*, Yen | One `search(from, to, h, bannedNodes, bannedEdges)` function. Dijkstra is `h = 0`. Yen calls it with nodes and edges blocked. |

### Lazy deletion instead of decrease-key

The textbook heap has a `decreaseKey` operation, which needs a position index for every node. The simpler trick is to push a duplicate entry with the new priority and keep a `done` set. When an old entry comes out, `done.has(cur)` is true and we skip it. The heap can hold up to E entries instead of V, so it costs O(E log E) instead of O(E log V), which is the same thing in practice. Most production code (and most interview answers) do this.

### Why A* is still correct

A* orders by `g + h`, where `g` is the distance so far and `h` estimates the rest. If `h` never overestimates (it is **admissible**) and `h(a) <= w(a,b) + h(b)` for every edge (it is **consistent**), the first time the goal is popped its cost is optimal, and the closed set is safe. Straight-line distance is consistent when edge weights are at least the real distance between points, which holds for road networks and our unit grid. If you pass a heuristic that overestimates, A* gets faster but can return a worse path.

### Yen's algorithm in one paragraph

Take the best path. For each node on it (the **spur node**), keep the prefix up to that node (the **root**), block the edge that every already-accepted path with the same root takes next, block the root's earlier nodes so the result stays loopless, and run Dijkstra from the spur node. Root plus spur path is a candidate. Put all candidates in a pool, pick the cheapest as the next answer, and repeat from that new path. It costs about k × V Dijkstra runs, which is why real maps services use faster tricks (see the follow-ups).

## Solution

See [`solution/index.ts`](./solution/index.ts). The core search shared by Dijkstra, A* and Yen:

```ts
private search(from, to, h, bannedNodes = new Set(), bannedEdges = new Set()): PathResult | null {
  if (!this.adj.has(from) || !this.adj.has(to)) return null;
  const dist = new Map([[from, 0]]);
  const parent = new Map<string, string | null>([[from, null]]);
  const done = new Set<string>();
  const heap = new MinHeap<string>();
  heap.push(from, h(from));
  let expanded = 0;
  while (heap.size > 0) {
    const cur = heap.pop()!;
    if (done.has(cur)) continue;              // stale entry
    done.add(cur);
    expanded++;
    if (cur === to) return { path: this.rebuild(parent, to), cost: dist.get(to)!, expanded };
    for (const [next, w] of this.adj.get(cur)!) {
      if (done.has(next) || bannedNodes.has(next) || bannedEdges.has(edgeKey(cur, next))) continue;
      const nd = dist.get(cur)! + w;
      const old = dist.get(next);
      if (old === undefined || nd < old) {
        dist.set(next, nd); parent.set(next, cur);
        heap.push(next, nd + h(next));       // h = 0 gives plain Dijkstra
      }
    }
  }
  return null;
}
```

The heap's tie-break uses an insertion counter, so equal priorities pop in FIFO order and results are deterministic:

```ts
private less(i: number, j: number): boolean {
  const a = this.items[i]!, b = this.items[j]!;
  return a.priority < b.priority || (a.priority === b.priority && a.seq < b.seq);
}
```

## Complexity

V = nodes, E = edges.

| Operation | Time | Space |
| --- | --- | --- |
| `addEdge`, `neighbors` | O(1), O(degree) | O(V + E) for the graph |
| `bfsPath` | O(V + E) | O(V) |
| `MinHeap.push` / `pop` | O(log n) | O(n) |
| `shortestPath` | O(E log E) with lazy deletion | O(V + E) |
| `aStar` | Same worst case as Dijkstra, usually far fewer nodes expanded | O(V + E) |
| `kShortestPaths` | O(k · V · (E log E)) | O(k · V) for candidates |

## Common mistakes

1. **Using BFS on a weighted graph.** It returns the fewest hops, which is often not the cheapest route.
2. **Marking a BFS node visited when it's dequeued, not when it's enqueued.** The same node gets queued many times, and on dense graphs the queue blows up.
3. **`queue.shift()` in a loop.** It's O(n) per call in V8 for large arrays, which makes BFS quadratic. Use an index pointer.
4. **Stopping Dijkstra when the goal is first *discovered*** rather than when it's *popped*. A cheaper route may still be in the heap.
5. **Forgetting to skip stale heap entries.** The node gets relaxed again with an out-of-date distance.
6. **Using Dijkstra with negative weights.** It silently returns wrong answers. Use Bellman-Ford instead, or reject the input like L2 does.
7. **An overestimating A\* heuristic**, for example Manhattan distance on a graph that allows diagonal moves. A* then returns a path that isn't the shortest.
8. **In Yen, not blocking the edges of *every* accepted path that shares the root**, only the latest one. You then rediscover paths you've already returned.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| finds the path with the fewest edges | Core BFS, both directions on an undirected graph. |
| ignores weights | Shows exactly where BFS stops being the right tool. |
| same node, unknown, unreachable | Edge cases that commonly crash (`undefined` adjacency). |
| respects direction | `directed: true` must not add the reverse edge. |
| rejects negative or non-finite weights | Dijkstra's precondition is enforced at the door. |
| MinHeap order and FIFO ties | The heap is correct on its own, and ties are deterministic. |
| cheapest path with more hops | The classic case where greedy-by-first-edge fails. |
| zero weights, same node, unreachable | Boundary weights and `null` handling. |
| re-adding an edge replaces its weight | Adjacency stored as a map, not a list with duplicates. |
| 40k-node grid | An O(V²) "scan for the minimum" Dijkstra is too slow here. |
| A* expands fewer nodes | The heuristic actually steers the search, at the same cost. |
| zero heuristic, missing coordinates | A* degrades gracefully to Dijkstra. |
| Yen top 3 and all 7 paths | Correct order, documented tie-break, no duplicates, no loops. |
| Yen k = 1, no path, invalid k | Boundaries. |

## How to test

```bash
cd practice/sde
npm test -- 098
npx vitest 098                  # watch mode
npx vitest run 098 -t "L2"      # one level
npm run test:solution -- 098
```

## Follow-up questions to expect

- **"Google Maps can't run Dijkstra over a whole country for every request. What do they do?"** They precompute. **Contraction hierarchies** add shortcut edges so a query only explores a few thousand nodes. Other options are bidirectional search (search from both ends and meet in the middle) and ALT (A* with landmark-based heuristics). OSRM, the open-source router, uses contraction hierarchies.
- **"Travel times change with traffic."** Store time-dependent edge weights, or keep the precomputed structure for topology and apply live traffic as a correction layer (customisable route planning does this). Recompute only for the affected region.
- **"What if weights can be negative?"** Bellman-Ford in O(V·E), which also detects negative cycles. Currency arbitrage detection is the classic example. Johnson's algorithm reweights the graph so you can run Dijkstra afterwards.
- **"The graph doesn't fit in memory."** Partition it by region (for example by city or by geohash), keep boundary nodes in an overlay graph, and route across partitions through the overlay. This is also how you shard the service.
- **"How would you give 3 alternatives that are actually different?"** Yen's paths often differ by one street. Real systems use the **penalty method** (increase the weight of edges on the found route and search again) or **plateau** methods, and then filter out routes that overlap too much with ones you already have.
