# 100 · Graph Valid Tree

**Topic:** graphs (union-find) · **Asked at:** Google, Meta, Amazon, LinkedIn, Salesforce

You get `n` nodes labelled `0` to `n - 1` and a list of undirected edges. Decide whether the edges make up exactly one **tree**: every node connected, and no cycles. Then build the tool that makes this fast, a union-find structure. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 100                  # your code
npm run test:solution -- 100     # the reference solution
```

---

## L1 · Is it a valid tree?

```ts
export function validTree(n: number, edges: [number, number][]): boolean;
```

- Each edge `[a, b]` joins nodes `a` and `b` in both directions.
- Return `true` if the graph is connected **and** has no cycle.
- A self-loop (`[2, 2]`) is a cycle. Two copies of the same edge (`[0, 1]` and `[1, 0]`) also form a cycle.
- A single node with no edges is a tree.
- Throw a `RangeError` if `n` is not an integer of at least 1, or if an edge uses a node outside `0..n-1`.

```ts
validTree(5, [[0, 1], [0, 2], [0, 3], [1, 4]]);          // true
validTree(5, [[0, 1], [1, 2], [2, 3], [1, 3], [1, 4]]);  // false: 1-2-3 is a cycle
validTree(4, [[0, 1], [1, 2], [2, 0]]);                  // false: 3 edges, but node 3 is alone
```

## L2 · Union-find

```ts
export class UnionFind {
  constructor(n: number);              // elements 0..n-1, each in its own set
  find(x: number): number;             // the representative (root) of x's set
  union(a: number, b: number): boolean; // merge; false if already in the same set
  connected(a: number, b: number): boolean;
  get components(): number;            // number of separate sets
  componentSize(x: number): number;    // number of elements in x's set
}
```

- Every method throws a `RangeError` for an element that isn't an integer in `0..n-1`.
- `union(x, x)` returns `false` and changes nothing.
- Operations must be close to O(1): use **path compression** and **union by size** (or by rank). 200,000 unions in a long chain followed by 400,000 `find` calls must finish in well under 1.5 seconds. Without path compression and balancing, the trees become long chains and each `find` is O(n).
- `validTree` on a 200,000-node path must also be fast.

## L3 · Find the redundant connection

```ts
export function findRedundantConnection(edges: [number, number][]): [number, number];
```

- The nodes are `1` to `n`, where `n = edges.length`. The edges are a tree with **one extra edge** added, so there is exactly one cycle.
- Return the edge you can remove so that a tree remains. If several edges would work (any edge on the cycle does), return the one that appears **last** in `edges`.
- Throw a `RangeError` for an empty list or a node outside `1..n`.
- 200,000 edges must be fast.

```ts
findRedundantConnection([[1, 2], [1, 3], [2, 3]]);                  // [2, 3]
findRedundantConnection([[1, 2], [2, 3], [3, 4], [1, 4], [1, 5]]);  // [1, 4]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
