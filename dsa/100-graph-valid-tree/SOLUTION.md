# 100 · Graph Valid Tree: Solution and analysis

## Why interviewers ask this

- **It checks that you know what a tree is, precisely.** A tree on n nodes is connected, has no cycles, and has exactly n − 1 edges. Any two of these imply the third. Candidates who know this write a three-line check; those who don't write a long DFS with bugs.
- **It's the standard way to introduce union-find** (also called disjoint set union, DSU). Union-find answers "are these two things already connected?" in nearly constant time while connections are being added. Interviewers often ask you to write the class from scratch, with path compression and union by size.
- **Union-find is used in real systems.** Kruskal's algorithm for minimum spanning trees (network design, clustering), detecting redundant links in a network (the job of the Spanning Tree Protocol in Ethernet switches), merging duplicate user accounts that share an email or phone number, grouping pixels in image processing, and type inference in compilers (unification).

**At SDE-2 level, they expect you to:** state the n − 1 edges fact, write union-find with both optimisations from memory in about 10 minutes, explain why each optimisation matters, and solve Redundant Connection by noticing that the first failed union is the answer.

## The key idea

Use two facts:

1. A tree on n nodes has **exactly n − 1 edges**. If the count is wrong, stop.
2. With exactly n − 1 edges, the graph is a tree **if and only if it has no cycle** (and if and only if it's connected).

To detect a cycle, add edges one by one into a union-find. If an edge joins two nodes that are **already** in the same set, there was already a path between them, so this edge closes a cycle.

```text
 n = 5, edges: [0,1] [1,2] [2,3] [1,3] [1,4]      5 edges ≠ n − 1 = 4   →  false

 n = 5, edges: [0,1] [0,2] [0,3] [1,4]            4 edges, now union them:
   union(0,1) {0,1}          union(0,2) {0,1,2}
   union(0,3) {0,1,2,3}      union(1,4) {0,1,2,3,4}    no union failed  →  true
```

### Union-find in one picture

Each set is a tree of parent pointers; the root is the set's representative.

```text
 without balancing          union by size              after find(4) with path compression
   0 ← 1 ← 2 ← 3 ← 4          0                           0
   (find(4) walks 4 steps)  ↗ ↑ ↖                       ↗ ↑ ↖ ↖
                           1  2  3 ← 4                 1  2  3  4
```

- **Union by size**: hang the smaller tree under the root of the bigger one. Tree height stays O(log n).
- **Path compression**: during `find`, point every node on the path straight at the root. Later finds are one step.

Together, each operation costs O(α(n)) amortised, where α is the inverse Ackermann function. It's at most 4 for any input that fits in the universe, so treat it as constant.

## How to recognise this pattern

- "Are these connected?", "how many groups?", "does adding this edge create a cycle?", especially when **edges arrive one at a time**.
- Merging things that are "the same" by transitivity: accounts sharing an email, synonyms, equal variables (`a == b`, `b == c`).
- Undirected graphs only. For directed cycle detection, use the methods in 098.

Same pattern: Number of Connected Components in an Undirected Graph, Redundant Connection (this L3), Accounts Merge, Number of Islands II (091 L3), Satisfiability of Equality Equations, Kruskal's minimum spanning tree.

## Approaches

**1. DFS or BFS.** Check `edges.length === n - 1`, then BFS from node 0 and check that all n nodes are reached. O(n + E). Perfectly good for L1. A DFS that tracks the parent to detect cycles also works, but duplicate edges and self-loops make the parent check fiddly.

**2. Union-find.** Check the edge count, then union every edge; fail on the first union that returns false. O(E · α(n)). Same speed in practice, simpler code, and it extends naturally to L3 and to streaming edges.

**3. For L3, brute force.** For each edge from last to first, remove it and check whether the rest is a tree. O(n²). The tests use this as the reference.

**4. For L3, the first failed union.** Union the edges in order. The first edge whose endpoints are already connected closes the cycle, and since the cycle is only complete once its last edge is added, that edge is the cycle edge that appears last in the input. O(n · α(n)).

**How to talk through it:** "A tree has exactly n − 1 edges, and with n − 1 edges, no cycle means connected. So I check the count, then add edges into a union-find; if an edge connects two nodes that are already connected, that's a cycle." Then, for L3: "The cycle edge that appears last is exactly the one that fails the union, because before it the cycle wasn't complete."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Valid tree check | Edge count, then cycle check with union-find. Validate node ids before anything else. |
| L2 | Union-find as a class | `Int32Array` parents and sizes, iterative `find` with path compression, union by size, a running count of sets. |
| L3 | Redundant connection | The first union that fails is the answer. Nodes are 1-based, so allocate n + 1 slots. |

### Why iterative `find`?

The recursive `find(x) { if (parent[x] !== x) parent[x] = find(parent[x]); return parent[x]; }` is short and popular. Before compression, a path can be long (if union by size is missing, up to n), and recursion that deep crashes. The two-loop version (find the root, then repoint the path) has no recursion.

### Why keep a `sets` counter?

Every successful union merges two sets into one, so `sets--`. That gives `components` in O(1), and it's another way to check a tree: after the unions, `components === 1`.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
find(x: number): number {
  let root = x;
  while (this.parent[root] !== root) root = this.parent[root];
  while (this.parent[x] !== root) {          // path compression
    const next = this.parent[x];
    this.parent[x] = root;
    x = next;
  }
  return root;
}

union(a: number, b: number): boolean {
  let ra = this.find(a), rb = this.find(b);
  if (ra === rb) return false;
  if (this.size[ra] < this.size[rb]) [ra, rb] = [rb, ra];   // union by size
  this.parent[rb] = ra;
  this.size[ra] += this.size[rb];
  this.sets--;
  return true;
}

export function validTree(n: number, edges: [number, number][]): boolean {
  // validate n and every node id first
  if (edges.length !== n - 1) return false;
  const uf = new UnionFind(n);
  for (const [a, b] of edges) if (!uf.union(a, b)) return false;
  return true;
}

export function findRedundantConnection(edges: [number, number][]): [number, number] {
  const uf = new UnionFind(edges.length + 1);
  for (const [a, b] of edges) if (!uf.union(a, b)) return [a, b];
  throw new RangeError('no redundant edge found');
}
```

## Complexity

| Part | Time | Space |
| --- | --- | --- |
| `UnionFind` operations | O(α(n)) amortised, effectively O(1) | O(n) |
| `validTree` | O(n + E · α(n)) | O(n) |
| `findRedundantConnection` | O(n · α(n)) | O(n) |

## Common mistakes

1. **Checking only "no cycle"** or only "connected". A cycle plus an isolated node has the right edge count but isn't a tree; a forest has no cycle but isn't connected. The n − 1 check plus one of the two is enough.
2. **Union-find without path compression or union by size.** Long chains make `find` O(n), and 200,000 operations become billions of steps.
3. **Recursive `find`** on an unbalanced structure, which can overflow the stack.
4. **Linking the nodes instead of their roots** (`parent[a] = b` instead of `parent[find(a)] = find(b)`). It silently splits sets.
5. **Ignoring self-loops and duplicate edges.** Both are cycles.
6. **In L3, returning the first edge of the cycle** instead of the last one in input order.
7. **Off-by-one with 1-based nodes in L3.** Allocate `n + 1` slots, or subtract 1.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| two classic examples | The standard cases. |
| single node | n = 1, no edges. |
| cycle plus isolated node | The right edge count is not enough (mistake 1). |
| forest, self-loop, duplicate edge | Mistakes 1 and 5. |
| bad input | `RangeError` for n = 0 and out-of-range nodes. |
| 400 random graphs vs brute force | Broad correctness, with trees, near-trees and random graphs. |
| union-find sets, sizes, components | The class API. |
| `union(x, x)` | Returns false, changes nothing. |
| out-of-range elements | `RangeError` on every method. |
| 200,000-element chain, 400,000 finds | Mistakes 2 and 3. |
| 200,000-node path in `validTree` | Linear time end to end. |
| L3 classic examples | The standard answers. |
| L3 last cycle edge | Mistake 6. |
| L3 self-loop, duplicate | Smallest cycles. |
| L3 bad input | `RangeError`. |
| L3 random vs remove-and-check | Broad correctness of the "last in input" rule. |
| L3 200,000 edges | Speed. |

## How to test

```bash
cd practice/dsa
npm test -- 100
npx vitest 100                  # watch mode
npx vitest run 100 -t "L2"      # one level
npm run test:solution -- 100
```

## Follow-up questions to expect

- **"The graph is directed: a rooted tree plus one extra edge."** That's Redundant Connection II (LeetCode 685). Now a node can end up with two parents. Check for a node with in-degree 2 first: one of its two incoming edges is the answer, and union-find tells you which.
- **"Support deleting edges."** Plain union-find can't split sets. Options: process offline in reverse (deletions become unions), use a link-cut tree, or rebuild periodically.
- **"Union by size or union by rank?"** Both give O(log n) height on their own and O(α(n)) with path compression. Size is often more useful because you get component sizes for free.
- **"Where is union-find used at scale?"** Kruskal's minimum spanning tree (sort edges by weight, union if not connected) for network design or clustering; identity resolution (merging customer records that share an email, phone or device); and connected components in large graph systems, where a distributed version runs in rounds.
- **"Is this thread-safe?"** No. Concurrent unions can race on the parent pointers. There are lock-free union-find designs using compare-and-swap; in practice, partition the work or use a lock.
