# 092 · Clone Graph

**Topic:** graphs (BFS/DFS with a hash map) · **Asked at:** Meta, Google, Amazon, Uber, Bloomberg

You get one node of a connected graph. Return a **deep copy** of the whole graph: brand-new node objects with the same values and the same links, and no references back into the original. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 092                  # your code
npm run test:solution -- 092     # the reference solution
```

---

## Given (already written in the starter, don't change)

```ts
class GraphNode { val: number; neighbors: GraphNode[] }

buildNodes(adj: number[][]): GraphNode[]   // nodes 1..n; adj[i] = neighbour values of node i + 1
buildGraph(adj: number[][]): GraphNode | null  // the same, but returns node 1 (null for [])
reachable(start: GraphNode | null): GraphNode[]  // every node reachable from start, BFS order
toAdjList(start: GraphNode | null): number[][]   // adjacency list of everything reachable
```

The tests use these helpers to build inputs and to compare your copy with the original.

## L1 · Deep-copy the graph

```ts
export function cloneGraph(node: GraphNode | null): GraphNode | null;
```

- Return the copy of `node`. Every node reachable from `node` must be copied **exactly once**, even if the graph has cycles.
- The copy has the same values and the same `neighbors`, in the **same order**, but every node in it is a new object. No node of the copy may be a node of the original.
- `null` returns `null`. A node with no neighbours is copied as a node with no neighbours.
- The graph may contain cycles and self-loops (a node that lists itself as a neighbour).
- Don't change the original graph.

```ts
const original = buildGraph([[2, 4], [1, 3], [2, 4], [1, 3]]); // a square: 1-2-3-4-1
const copy = cloneGraph(original);
copy === original;           // false
toAdjList(copy);             // [[2, 4], [1, 3], [2, 4], [1, 3]]
```

## L2 · Large and deep graphs

Same function, but:

- It must copy a **100,000-node path** (1 - 2 - 3 - ... - 100,000). A recursive copy goes 100,000 calls deep and crashes. Use an explicit queue or stack.
- It must copy 50,000 nodes with about 400,000 neighbour links in well under 1.5 seconds: O(V + E) time.
- Neighbour order and duplicate links (a node listing the same neighbour twice) are kept as they are.
- Only nodes reachable from `node` are copied.

## L3 · Clone several entry points at once

```ts
export function cloneGraphs(nodes: GraphNode[]): GraphNode[];
```

- Return an array of the same length, where `result[i]` is the copy of `nodes[i]`.
- Everything reachable from **any** entry point is copied **once**, and all the copies share nodes. If `nodes[0]` and `nodes[1]` both reach node 5, both copies reach the **same** copy of node 5.
- If the same node appears twice in `nodes`, both positions hold the same copy.
- The graph does not have to be connected, and it may be **directed** (a link from 1 to 2 without one back).
- `cloneGraphs([])` returns `[]`.

```ts
const nodes = buildNodes([[2], [1], [4], [3]]); // two separate pairs: 1-2 and 3-4
const [a, c] = cloneGraphs([nodes[0], nodes[2]]);
a.neighbors[0].val;  // 2
c.neighbors[0].val;  // 4
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
