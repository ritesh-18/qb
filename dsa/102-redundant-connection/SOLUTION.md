# 102 · Redundant Connection: Solution and analysis

## Why interviewers ask this

- **It tests whether you can use union-find for cycle detection**, not only for counting groups. "Adding this edge joins two nodes that are already connected" is exactly "this edge closes a cycle".
- **The tie-break rule hides a neat proof.** "Return the last one in the input" sounds like it needs extra work. It doesn't: the first edge union-find rejects is automatically the right answer. Interviewers like to ask why.
- **The directed follow-up is a real step up.** It has three separate cases, and most candidates who try to patch the undirected solution miss one. It checks how carefully you reason about cases before coding.
- **Real-world link:** network loop detection. Ethernet switches run the Spanning Tree Protocol to switch off redundant links, because a loop in a switched network makes broadcast frames circulate forever. Package managers and build tools detect cycles in dependency graphs in a similar way.

**At SDE-2 level, they expect you to:** solve L1 with union-find in about 10 minutes, explain why the first rejected edge is the last cycle edge, and at least lay out the three cases of the directed version clearly, even if the code takes longer.

## The key idea

Add edges one at a time to a union-find. Before adding `[a, b]`, check whether `a` and `b` are already in the same set. If they are, there's already a path between them, so this edge would close a cycle. Return it.

```
 edges: [1,2] [2,3] [3,4] [1,4] [1,5]

 [1,2]  join        {1,2}
 [2,3]  join        {1,2,3}
 [3,4]  join        {1,2,3,4}
 [1,4]  1 and 4 are already connected  ──►  answer [1,4]
```

**Why is this the cycle edge that appears last?** The cycle exists only once all of its edges have been added. Before the last cycle edge arrives, the edges seen so far contain no cycle, so union-find accepts them all. The first rejection must therefore happen exactly at the last cycle edge in input order.

## How to recognise this pattern

- "A tree plus one extra edge", "remove one edge so that...", "detect whether adding this edge creates a cycle".
- An undirected graph where you process edges in order and care about the moment two things first become connected.
- Clues that it's **not** union-find: you need the actual path, or edge directions matter (then think DFS colouring or topological sort).

Related problems: Graph Valid Tree (100), Number of Connected Components (101), Kruskal's MST (106), Accounts Merge (110).

## Approaches

**1. Brute force: try removing each edge.** For `i` from last to first, drop edge `i` and check with a DFS whether the rest is a connected tree. O(n) checks of O(n) each, so O(n²). Correct, and a good thing to say first, but it times out at n = 100,000.

**2. Better: DFS per edge.** Before adding `[a, b]`, run a DFS to see whether `a` can already reach `b`. Still O(n²) in the worst case (a long path).

**3. Optimal: union-find.** One pass, near-O(1) per edge, O(n · α(n)) in total. (A single DFS that finds the cycle, then picks the cycle edge with the largest index, is also O(n). It's longer to write.)

**How to talk through it in an interview:** "The brute force is remove-and-check, O(n²). The expensive part is asking 'are these two already connected?' over and over. Union-find answers that in near-constant time, so I'll add edges in order and return the first one whose endpoints are already joined. Because the cycle only completes on its last edge, that's automatically the last valid answer."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Undirected, return last cycle edge | Union-find, return the first rejected edge. |
| L2 | n = 100,000 | Union by size plus iterative path compression. No recursion. |
| L3 | Directed edges, rooted tree | Find a node with two parents first, then use union-find with one candidate skipped. |

### The directed version: three cases

The extra edge `u → v` can break a rooted tree in three ways:

```
 Case A: v already had a parent, no cycle      Case B: v is the root, so a cycle     Case C: v had a parent AND a cycle
        1                                              1 ◄──┐                              ┌──► 1 ◄── 3
       / \                                             │    │                              │    │
      2   3                                            2    4                              2    4
       \ ↗                                             └──► 3 ┘                            ▲    │
        (2→3 extra)                                                                        └────┘
```

- **Case A:** some node has two parents and there is no cycle. Remove the later of the two incoming edges (the tie-break).
- **Case B:** no node has two parents, but there's a cycle (the extra edge points at the root). Remove the last cycle edge, exactly like L1.
- **Case C:** a node has two parents and one of those incoming edges is on a cycle. You must remove that one, even if it came **first** in the input. Removing the other leaves the cycle in place.

The algorithm:

1. Scan the edges. If some node has two incoming edges, call them `first` and `second` (in input order).
2. Run union-find on every edge **except `second`**.
3. If a cycle still appears: if there was no two-parent node, return the edge that closed the cycle (case B). Otherwise return `first` (case C: `second` wasn't the problem, so `first` is on the cycle).
4. If no cycle appears, return `second` (case A).

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function findRedundantConnection(edges: Edge[]): Edge {
  const n = validate(edges);
  const dsu = new DSU(n);
  for (const [a, b] of edges) {
    if (!dsu.union(a, b)) return [a, b];   // a and b were already connected
  }
  throw new Error('no redundant edge: input is not a tree plus one edge');
}

export function findRedundantDirectedConnection(edges: Edge[]): Edge {
  const n = validate(edges);
  const parentEdge = new Array<number>(n + 1).fill(-1);
  let first = -1, second = -1;
  edges.forEach(([, child], i) => {
    if (parentEdge[child] === -1) parentEdge[child] = i;
    else { first = parentEdge[child]!; second = i; }
  });
  const dsu = new DSU(n);
  for (let i = 0; i < n; i++) {
    if (i === second) continue;
    const [u, v] = edges[i]!;
    if (!dsu.union(u, v)) return first === -1 ? edges[i]! : edges[first]!;
  }
  return edges[second]!;
}
```

The `DSU` class is the same union by size plus path compression structure as question 101.

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `findRedundantConnection` | O(n · α(n)) | O(n) |
| `findRedundantDirectedConnection` | O(n · α(n)) (one scan plus one union-find pass) | O(n) |

## Common mistakes

1. **Returning the first cycle edge in input order** instead of the last. Running union-find in order already gives the last one; scanning in reverse with union-find does not.
2. **Returning a new array in a different order**, like `[min, max]`. The tests expect the edge exactly as it appeared.
3. **Recursive `find` without union by size** on a 100,000-node ring. It can overflow the stack.
4. **Using the undirected solution on the directed version.** Ignoring direction, every case does contain a cycle, but the undirected answer (its last edge) is often an ordinary tree edge. In case A you must remove one of the two edges into the two-parent node, whichever position they have in the input.
5. **Always removing the later of the two parent edges** in the directed version. That fails case C, where the earlier edge is the one on the cycle.
6. **Forgetting case B**, where nobody has two parents because the extra edge points at the root.
7. **Ignoring duplicate edges.** `[[1, 2], [2, 1]]` is a valid undirected input. Union-find handles it naturally, but an adjacency-set approach can drop the duplicate and find no cycle.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| triangle | The simplest cycle. |
| last cycle edge in input order, two orderings | The tie-break rule (mistake 1). |
| two nodes joined twice | Duplicate edges (mistake 7) and the smallest input. |
| `RangeError` for empty input and bad nodes | Input validation, including 0-based labels. |
| 300 random graphs vs remove-and-check brute force | Catches logic errors on many cycle shapes. |
| 100,000 random tree plus hidden edge | Speed, checked without brute force: the result's removal leaves a tree, and every other cycle edge comes earlier. |
| 100,000-node ring | Deep structure (mistake 3). |
| star with the extra edge first | The answer is a tree edge that came later, not the "odd" edge. |
| 20 graphs of 150 nodes vs brute force | Medium-size cross-check. |
| directed cases A, B and C | One test for each case (mistakes 5 and 6). |
| 400 random directed cases vs brute force | Hits all three cases many times. |

## How to test

```bash
cd practice/dsa
npm test -- 102
npx vitest 102                  # watch mode
npx vitest run 102 -t "L2"      # one level
npm run test:solution -- 102
```

## Follow-up questions to expect

- **"Return all edges whose removal gives a tree."** That's every edge on the cycle. Find the cycle once: after union-find spots the closing edge `[a, b]`, take the tree path between `a` and `b` (BFS parents in the tree built so far) plus `[a, b]`. O(n).
- **"What if there could be k extra edges?"** Then you're asking for a spanning tree: union-find accepts n − 1 edges and rejects the rest. With weights, minimise the total of what you keep, which is Kruskal's minimum spanning tree (106).
- **"Edges arrive as a stream and you must flag the first loop immediately."** Union-find is already online: keep it in memory and check each edge as it arrives. This is how a simple loop guard for a network topology service could work.
- **"How would a switch network solve this for real?"** Spanning Tree Protocol: switches elect a root, compute the shortest path to it, and block the ports that would form loops. It's the distributed version of this problem.
- **"Why not just DFS?"** DFS works and is O(n) for one batch, but you'd need to find the cycle and then pick its edge with the largest index. Union-find gets the tie-break for free in one pass.
