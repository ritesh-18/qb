# 101 · Number of Connected Components: Solution and analysis

## Why interviewers ask this

- **It's the cleanest way to see if you know union-find.** Many candidates can do a DFS flood fill. Fewer can write a correct disjoint set union (DSU) from memory, with both of its optimisations, and explain why each one matters.
- **It shows up in real systems.** Grouping things that are linked: duplicate customer accounts, clusters of servers that can talk to each other, pixels in the same region of an image, the "people you may know" graph. Kruskal's minimum spanning tree algorithm (question 106) is built on it.
- **It has a natural streaming follow-up.** DFS needs the whole graph up front. Union-find handles edges as they arrive, which is why it's the tool of choice when the graph keeps growing.

**At SDE-2 level, they expect you to:** solve L1 in under 10 minutes with either DFS or union-find, know why recursive DFS can crash on deep graphs in JavaScript, write union by size plus path compression without hesitation, and say the complexity is "almost constant, inverse Ackermann" without having to prove it.

## The key idea

Every node starts in its own set. Each edge says "these two belong together", so merge their sets. The answer is the number of sets left.

```
 n = 5, edges (0,1) (1,2) (3,4)

 start:  {0} {1} {2} {3} {4}      count = 5
 (0,1):  {0,1} {2} {3} {4}        count = 4
 (1,2):  {0,1,2} {3} {4}          count = 3
 (3,4):  {0,1,2} {3,4}            count = 2
```

Union-find stores each set as a tree. `parent[x]` points towards the root, and the root is the set's name.

- **find(x):** follow parents to the root.
- **union(a, b):** find both roots. If they differ, point one root at the other and decrease the count.

Two tricks keep the trees flat:

- **Union by size:** always hang the smaller tree under the larger one. Tree height stays O(log n).
- **Path compression:** after finding the root, point every node you passed straight at it. Later finds on those nodes take one step.

With both, a sequence of m operations costs O(m · α(n)), where α is the inverse Ackermann function. It's at most 4 for any input that fits in the universe, so treat it as a constant.

## How to recognise this pattern

Clues in the problem statement:

- "Groups", "clusters", "connected", "same network", "friends of friends", "merge if they share something".
- Edges or relationships **arrive over time** and you need answers in between.
- You only need to know **whether** two things are connected, not the path between them.
- You need to detect a cycle while adding undirected edges.

Other problems that use it: Redundant Connection (102), Accounts Merge (110), Number of Islands II, Graph Valid Tree (100), Kruskal's MST (106), Satisfiability of Equality Equations.

## Approaches

**1. Brute force: flood fill over an adjacency matrix.** Build an n × n matrix and, for each unvisited node, scan every row to find neighbours. O(n²) time and space. Fine for n = 30, hopeless for n = 200,000 (40 billion cells).

**2. Better: DFS or BFS over an adjacency list.** O(n + m) time and space.

```
for each node s not yet seen:
  count++
  push s onto a stack; mark it seen
  while the stack is not empty: pop u, push each unseen neighbour
```

Use an **explicit stack**. A recursive DFS on a 200,000-node path goes 200,000 calls deep, and V8's default stack fits roughly ten thousand frames. That's the L2 trap.

**3. Optimal for streams: union-find.** O((n + m) · α(n)) time, O(n) space, and you don't need an adjacency list at all. It's the same speed as DFS for a single batch, but it's the only one of the two that answers "how many components now?" after each new edge without starting over.

**How to talk through it in an interview:** "A matrix flood fill works but is O(n²). An adjacency list plus iterative DFS gets O(n + m). If edges arrive over time, or I need to answer many connectivity questions between updates, I'd switch to union-find with union by size and path compression, which gives near-constant time per edge." Then ask which one they want you to write.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Count components | Union every edge, return the set count. Validate input with `RangeError`. |
| L2 | 200k-deep graph, reusable `UnionFind`, adversarial unions | Iterative `find` (no recursion). Union by size plus path compression. `Int32Array` storage. |
| L3 | Count after each edge | Same structure, keep it alive between edges, read `count` after each `union`. |

### Why iterative `find`?

The textbook one-liner is `find(x) { return parent[x] === x ? x : (parent[x] = find(parent[x])); }`. It's recursive. Before path compression has had a chance to run, a tree can be long (especially without union by size), and the first `find` on its deepest node recurses that many times. The two-pass loop (walk up to find the root, walk up again to repoint each node) does the same work with no stack risk.

### Why union by size *and* path compression?

Either one alone gives O(log n) amortised. The test that calls `union(0, i)` for every `i` is the classic worst case for a naive union that always does `parent[find(a)] = find(b)`: node 0's root keeps moving down a growing chain, so each call walks the whole chain. That's about 2 × 10¹⁰ steps for 200,000 nodes. Union by size keeps the big set's root as the root, so `find(0)` stays one step.

### Why does L3 come for free?

Union-find is incremental by nature. Each `union` changes the count by 0 or 1, so you read it after every edge. DFS would need a full recount, O(m · (n + m)) in total. The harder version of this follow-up is **deleting** edges. Union-find can't split sets. The usual answer is to process the operations in reverse (deletes become adds), or use a much more complex dynamic connectivity structure.

## Solution

See [`solution/index.ts`](./solution/index.ts). The heart of it:

```ts
find(x: number): number {
  this.check(x);
  let root = x;
  while (this.parent[root]! !== root) root = this.parent[root]!;
  while (this.parent[x]! !== root) {        // path compression, no recursion
    const next = this.parent[x]!;
    this.parent[x] = root;
    x = next;
  }
  return root;
}

union(a: number, b: number): boolean {
  let ra = this.find(a);
  let rb = this.find(b);
  if (ra === rb) return false;
  if (this.size[ra]! < this.size[rb]!) [ra, rb] = [rb, ra];
  this.parent[rb] = ra;                     // smaller tree goes under the larger
  this.size[ra]! += this.size[rb]!;
  this.components--;
  return true;
}

export function componentsAfterEach(n: number, edges: Edge[]): number[] {
  const uf = new UnionFind(n);
  return edges.map(([a, b]) => { uf.union(a, b); return uf.count; });
}
```

## Complexity

| Operation | Time | Space |
| --- | --- | --- |
| `countComponents` | O((n + m) · α(n)), effectively O(n + m) | O(n) |
| `UnionFind` constructor | O(n) | O(n) |
| `find`, `union`, `connected` | O(α(n)) amortised | O(1) |
| `componentsAfterEach` | O((n + m) · α(n)) | O(n + m) for the output |

## Common mistakes

1. **Recursive DFS or recursive `find`** on deep inputs. It works on small tests and throws `RangeError: Maximum call stack size exceeded` on a long chain.
2. **Forgetting to call `find` before linking.** Writing `parent[a] = b` instead of `parent[find(a)] = find(b)` connects the wrong nodes and silently splits sets.
3. **Decrementing the count when the two nodes were already connected.** Duplicate edges and self-loops then produce a wrong (even negative) answer. Only decrement when the roots differ.
4. **Union by size, but updating the size of the wrong root** (the one you attached instead of the one you kept).
5. **Treating an isolated node as zero components.** Every node counts, even with no edges. `n = 4, edges = []` is 4.
6. **Counting components as `new Set(parent).size`** without calling `find` on each node first. Non-root nodes point to intermediate parents, so you overcount.
7. **Recounting from scratch for the stream version**, which turns O(m) into O(m²).

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| small graph, two shapes | The core behaviour. |
| no nodes, no edges, isolated nodes | Edge cases: `n = 0` gives 0, isolated nodes count (mistake 5). |
| duplicate edges and self-loops | The count only drops when two different sets merge (mistake 3). |
| `RangeError` for bad `n` and bad nodes | Input validation with a specific error type. |
| 200 random graphs vs a brute-force flood fill | Catches any logic slip the hand-written cases miss. |
| `UnionFind` API | `union` returns whether a merge happened; `count` is tracked. |
| `UnionFind` rejects bad input | Including a non-integer node. |
| 200,000-node path | Fails a recursive DFS (mistake 1). |
| 200k `union(0, i)` then 200k `connected` | The adversarial case for naive union; needs union by size or compression. |
| 300k random unions, order-independent | Speed, and the answer doesn't depend on edge order. |
| L3 stream examples, empty stream, monotonic counts, every prefix vs brute force | The stream answer is right at every step, never increases, and ends at the batch answer. |

## How to test

```bash
cd practice/dsa
npm test -- 101
npx vitest 101                  # watch mode
npx vitest run 101 -t "L2"      # one level
npm run test:solution -- 101
```

## Follow-up questions to expect

- **"What if edges can be removed?"** Union-find can't split a set. If all operations are known up front, process them in reverse so deletions become additions (an offline trick). For a truly online version you need dynamic connectivity structures (for example, link-cut trees or the Holm–de Lichtenberg–Thorup structure), which are rarely expected in an interview. Rebuilding periodically is the practical answer.
- **"The graph has a billion nodes and doesn't fit on one machine."** Run connected components as a distributed job: label propagation (each node repeatedly takes the smallest label among its neighbours) in Spark GraphX or Pregel-style systems, or a distributed union-find over partitioned edges with a merge step. Each round is a full pass, so the number of rounds (roughly the graph's diameter) matters.
- **"Nodes are strings, not integers."** Map each string to an integer id with a hash map the first time you see it, then use the array-based union-find. Question 110 does exactly this with email addresses.
- **"Can you also return the size of the largest component?"** Track the maximum of `size[root]` inside `union`. It only grows, so it's O(1) extra per union.
- **"Why not just BFS?"** For one static batch, BFS is equally good and arguably simpler. Union-find wins when edges arrive over time, when you need many connectivity queries, or when you don't want to build an adjacency list. Say this trade-off out loud.
