# 104 · Network Delay Time

**Topic:** shortest paths, Dijkstra's algorithm, heaps · **Asked at:** Google, Amazon, Microsoft, Uber, Akamai-style networking teams

A signal starts at node `k` in a network of `n` nodes. Each one-way link takes some time to cross. How long until every node has the signal? Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 104                 # your code
npm run test:solution -- 104    # the reference solution
```

---

## L1 · Time to reach every node

```ts
export type Edge = [number, number, number]; // [from, to, time]
export function networkDelayTime(times: Edge[], n: number, k: number): number;

networkDelayTime([[2, 1, 1], [2, 3, 1], [3, 4, 1]], 4, 2);              // 2
networkDelayTime([[1, 2, 1]], 2, 2);                                    // -1  (edges are one-way)
networkDelayTime([[1, 2, 10], [1, 3, 1], [3, 4, 1], [4, 2, 1]], 4, 1);  // 3   (1 -> 3 -> 4 -> 2 beats the direct link)
```

- Nodes are `1..n`. Each edge `[u, v, w]` is **directed**: the signal can go from `u` to `v` in time `w`.
- The signal travels every route at once, so each node receives it at its **shortest-path distance** from `k`. Return the largest of those distances.
- Return `-1` if any node can't be reached. A single node (`n = 1`) returns `0`.
- Weights are finite and `>= 0`. They may be zero or fractional. There may be parallel edges and self-loops.
- **Errors:** throw a `RangeError` if `n` is not a positive integer, if `k` or any edge endpoint is outside `[1, n]`, or if a weight is negative, `NaN` or infinite.

## L2 · Heap-based Dijkstra

- Handle **100,000 nodes and 300,000 edges** within the time limit. The array-scanning version of Dijkstra (find the closest unvisited node with a linear scan) is O(n²), about 10 billion steps here, and Bellman-Ford is O(n · m). Neither will finish.
- Use a **binary min-heap** (priority queue) keyed by distance. JavaScript has no built-in heap, so write a small one.
- Your code must not recurse on path length. A 100,000-node chain must work.

## L3 · Reconstruct the fastest route

```ts
export function shortestPath(
  times: Edge[], n: number, k: number, target: number,
): { time: number; path: number[] } | null;

shortestPath([[1, 2, 10], [1, 3, 1], [3, 4, 1], [4, 2, 1]], 4, 1, 2);
// { time: 3, path: [1, 3, 4, 2] }
```

- `path` lists the nodes from `k` to `target`, inclusive. `target === k` returns `{ time: 0, path: [k] }`.
- If `target` is unreachable, return `null`.
- When several routes tie for the shortest time, **any** of them is accepted. The tests check that your route uses real edges, starts at `k`, ends at `target`, and costs exactly `time`.
- Same `RangeError` rules as L1, plus one for a `target` outside `[1, n]`.
- A 50,000-hop route must work, so don't rebuild it recursively.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
