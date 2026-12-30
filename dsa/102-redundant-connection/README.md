# 102 · Redundant Connection

**Topic:** union-find, cycle detection · **Asked at:** Google, Amazon, Uber, Bloomberg

A network started as a tree (connected, no cycles) on nodes `1` to `n`. Someone added one extra cable, so now there are `n` edges and exactly one cycle. Find the cable to remove so the network is a tree again. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 102                 # your code
npm run test:solution -- 102    # the reference solution
```

---

## L1 · Find the redundant edge (undirected)

```ts
export type Edge = [number, number];
export function findRedundantConnection(edges: Edge[]): Edge;

findRedundantConnection([[1, 2], [1, 3], [2, 3]]);                 // [2, 3]
findRedundantConnection([[1, 2], [2, 3], [3, 4], [1, 4], [1, 5]]); // [1, 4]
findRedundantConnection([[1, 2], [2, 1]]);                         // [2, 1]
```

- **Input:** `n = edges.length` undirected edges over nodes `1..n`. The input is always a tree plus one extra edge. The extra edge never joins a node to itself, but it may duplicate a tree edge (as in `[[1, 2], [2, 1]]`).
- **Output:** the edge whose removal leaves a tree. Several edges usually qualify (any edge on the cycle). Return **the one that appears last in the input**, exactly as it appears there (same array contents and order).
- **Errors:** throw a `RangeError` if `edges` is empty or any node is not an integer in `[1, n]`.

## L2 · Near-linear time

- Handle `n = 100,000`. The tests include a 100,000-node ring and a random 100,000-node tree with the extra edge hidden in the middle of the list.
- The obvious brute force ("remove each edge, from last to first, and check whether a tree remains") is O(n²) and won't finish. Aim for O(n · α(n)) with union-find, or O(n) with a cycle-finding DFS that uses an explicit stack.

## L3 · The directed version

Now each edge `[u, v]` means "u is the parent of v". The graph was a **rooted tree** (one root with no parent, every other node with exactly one parent, everything reachable from the root) plus one extra directed edge.

```ts
export function findRedundantDirectedConnection(edges: Edge[]): Edge;

findRedundantDirectedConnection([[1, 2], [1, 3], [2, 3]]);                 // [2, 3]  (3 had two parents)
findRedundantDirectedConnection([[1, 2], [2, 3], [3, 4], [4, 1], [1, 5]]); // [4, 1]  (a cycle, nobody has two parents)
findRedundantDirectedConnection([[2, 1], [3, 1], [4, 2], [1, 4]]);         // [2, 1]  (two parents AND a cycle)
```

- Return the edge whose removal leaves a valid rooted tree. If several qualify, return the one that appears last in the input.
- The extra edge is never a self-loop and never repeats an existing edge in either direction.
- The same `RangeError` rules apply.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
