# 098 · Route Planner

**Topic:** graphs, shortest paths, heaps · **Asked at:** Uber, Ola, Swiggy, Zomato, Google, Amazon (logistics and maps teams)

Build a small route planner over a graph of named places. You'll start with breadth-first search, move to Dijkstra with your own heap, and finish with A* and "show me 3 alternative routes". Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 098                  # your code
npm run test:solution -- 098     # the reference solution
```

---

## L1 · BFS shortest path (fewest hops)

```ts
const g = new RoutePlanner();          // undirected by default
g.addEdge('home', 'market');           // weight defaults to 1
g.addEdge('market', 'office');
g.addEdge('home', 'park');
g.bfsPath('home', 'office');           // ['home', 'market', 'office']
g.bfsPath('home', 'mars');             // null (unknown node)
```

- `new RoutePlanner({ directed?: boolean })`. The default is `directed: false`, so `addEdge(a, b)` also adds `b → a`.
- `addNode(node)` adds a node with no edges. `addEdge(from, to, weight = 1)` adds both nodes if needed. Adding the same edge again **replaces** its weight.
- `addEdge` throws a `RangeError` if `weight` is negative, `NaN` or infinite.
- `neighbors(node)` returns the neighbours in the order their edges were first added, or `[]` for an unknown node.
- `bfsPath(from, to)` returns the path with the **fewest edges**, ignoring weights, as an array of nodes from `from` to `to`.
  - `bfsPath(x, x)` returns `[x]`.
  - Unknown or unreachable nodes return `null`.
  - Explore neighbours in insertion order, so the result is deterministic.

## L2 · Dijkstra with a binary heap

- Export a `MinHeap<T>` with `push(value, priority)`, `pop()`, `peek()` and `size`. `pop` and `peek` return `undefined` when empty. **Equal priorities come out in insertion order** (first in, first out). `push` and `pop` must be O(log n).
- `shortestPath(from, to)` returns `{ path, cost, expanded }` for the cheapest path by total weight, or `null` if there is none.
  - `cost` is the sum of the edge weights. `shortestPath(x, x)` gives `{ path: [x], cost: 0, ... }`.
  - `expanded` is the number of nodes **settled**: popped from the heap for the first time. Stale heap entries don't count.
  - Zero-weight edges are allowed.
- It must handle a 200 × 200 grid (40,000 nodes) in well under a second.

## L3 · A* and alternative routes

- `setCoordinates(node, x, y)` stores a position (and adds the node if it's new).
- `aStar(from, to, heuristic?)` returns the same shape as `shortestPath`. `heuristic(node, goal)` estimates the remaining cost. If you don't pass one, use the straight-line (Euclidean) distance between the stored coordinates, and `0` if either node has no coordinates.
  - On a grid with coordinates, A* must find the same cost as Dijkstra while expanding **fewer** nodes.
- `kShortestPaths(from, to, k)` returns up to `k` **loopless** paths as `{ path, cost }[]`, cheapest first, using Yen's algorithm.
  - Order: by `cost`, then fewer nodes first, then by `path.join(',')` in normal string order.
  - Returns fewer than `k` if there aren't that many paths, and `[]` if there is no path at all.
  - Throws a `RangeError` if `k` is not an integer of at least 1.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
