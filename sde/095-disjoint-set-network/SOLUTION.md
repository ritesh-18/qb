# 095 · Union-Find for network connectivity: Solution and analysis

## Why interviewers ask this

- **It's the right tool for a whole family of graph questions.** "Number of connected components", "redundant connection", "accounts merge", "number of islands II", "earliest time everyone becomes friends" and Kruskal's minimum spanning tree all reduce to Union-Find. Interviewers want to see that you recognise the pattern instead of reaching for a BFS every time.
- **It shows whether you know why the optimisations matter.** A naive version is O(n) per `find` on a long chain. Path compression and union by size together make it effectively constant. Being able to explain *why*, not only write it, separates SDE-2 candidates from new graduates.
- **The L3 trick is a classic senior signal.** Union-Find can't delete. When deletions show up, a strong candidate asks "do we know all operations in advance?" and reverses time. That "process offline in reverse" idea also appears in problems like "bricks falling when hit".
- **It's real.** Network operations tools group devices into connected segments, social networks find clusters of linked accounts (fraud rings that share phone numbers or cards), and image tools label connected regions of pixels.

**At SDE-2 level, they expect you to:** write L1 with both optimisations in about 10 minutes, add counts and sizes without being told how, and, for L3, explain the reverse-time idea clearly even if you need a hint to get there.

## The key idea

Every set is a tree. Each node points to a parent. The root points to itself and is the set's representative.

```
 union(0,1), union(2,3), union(1,3)

   0          2               0
   |    +     |     ──►     / | \
   1          3            1  2  ...
                              |
                              3
```

- `find(x)`: follow parent pointers up to the root.
- `union(a, b)`: find both roots. If they differ, make one root the child of the other.

Two optimisations keep the trees flat:

1. **Union by size.** Always hang the smaller tree under the larger one. A node's depth can only grow when its tree at least doubles in size, so depth is at most log₂ n.
2. **Path compression.** After `find(x)` reaches the root, point every node on the path directly at the root. The next `find` on any of them is one step.

With both, a sequence of m operations costs O(m · α(n)). α(n) is at most 4 for any n you'll ever see, so treat it as constant.

### L3: run time backwards

Cuts split components, which Union-Find can't do. But read the operations **in reverse**, and every cut becomes an **add**, which Union-Find does well.

```
 forward:   start graph ──cut──► ... ──cut──► final graph
 backward:  final graph ──add──► ... ──add──► start graph
```

1. Forward pass: apply all cuts to a multiset of edge counts, only to validate them and learn the final graph.
2. Build a Union-Find from the final graph.
3. Walk the operations from last to first. A query is answered from the current structure. A cut is undone with `union`.
4. Reverse the collected answers.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `find`, `union`, `connected` | Parent array, iterative `find` with path compression, union by size. Validate node ids with `RangeError`. |
| L2 | `count`, `sizeOf`, `largest` | Keep a `components` counter, decremented on every real merge. Sizes are already stored at roots for union by size, so `sizeOf` is free. |
| L3 | `processOffline` with cuts | Reverse-time processing. Edge counts in a `Map` keyed by `min-max` so `[1,0]` and `[0,1]` are the same cable, and parallel cables are counted. |

### Why iterative `find`?

The recursive version (`parent[x] = find(parent[x])`) is shorter. But before compression kicks in, a chain can be 200,000 deep, and JavaScript's stack overflows long before that. The two-loop version (find the root, then rewrite the path) has no depth limit.

### Why a count per edge, not a `Set`?

Two parallel cables between the same machines means one cut leaves them connected. A `Set` of edges would lose that. Real networks have redundant links on purpose, so this isn't an artificial edge case.

### What if the operations aren't known in advance?

Then reverse-time doesn't work. You need a fully dynamic connectivity structure (for example, Holm–de Lichtenberg–Thorup, around O(log² n) amortised per update), or you re-run a BFS from the cut point. Mention this as the trade-off: offline is simple and fast, online is much harder.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
find(x: number): number {
  this.check(x);
  let root = x;
  while (this.parent[root] !== root) root = this.parent[root]!;
  let cur = x;                            // path compression
  while (cur !== root) {
    const next = this.parent[cur]!;
    this.parent[cur] = root;
    cur = next;
  }
  return root;
}

union(a: number, b: number): boolean {
  let ra = this.find(a), rb = this.find(b);
  if (ra === rb) return false;
  if (this.sz[ra]! < this.sz[rb]!) [ra, rb] = [rb, ra];   // union by size
  this.parent[rb] = ra;
  this.sz[ra]! += this.sz[rb]!;
  this.components--;
  return true;
}
```

```ts
// L3: forward pass validates cuts; backward pass answers queries.
for (const op of ops) if (op.kind === 'cut') { /* decrement count, throw if 0 */ }
const uf = new UnionFind(n);
/* union every edge copy that survives all cuts */
for (let i = ops.length - 1; i >= 0; i--) {
  const op = ops[i]!;
  if (op.kind === 'cut') uf.union(op.a, op.b);
  else if (op.kind === 'connected') answers.push(uf.connected(op.a, op.b));
  else answers.push(uf.count);
}
return answers.reverse();
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `find`, `union`, `connected`, `sizeOf` | O(α(n)) amortised | Effectively constant. |
| `count` | O(1) | Maintained counter. |
| `largest` | O(n) | Scans roots. Keep a running max if it's called often (it only grows, since there are no splits). |
| `processOffline` | O(n + (E + Q) · α(n)) | One pass forward, one pass backward. |
| Space | O(n + E) | Parent and size arrays, plus the edge-count map. |

## Common mistakes

1. **Recursive `find` on a long chain.** It overflows the stack before compression helps. The 200k chain test catches this.
2. **Linking `a` to `b` instead of `root(a)` to `root(b)`.** `parent[a] = b` silently loses the rest of `a`'s tree.
3. **Decrementing `count` on every `union` call**, including ones where the nodes were already connected.
4. **Reading `sz[x]` instead of `sz[find(x)]`.** Sizes are only correct at roots.
5. **In L3, treating `[0,1]` and `[1,0]` as different edges**, or using a `Set` so parallel cables collapse into one.
6. **In L3, adding cut edges to the starting structure.** The backward pass must start from the *final* graph, otherwise early queries see cables that were already gone.
7. **Forgetting to reverse the answers** at the end of the backward pass.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| connects nodes transitively | The core behaviour, and that `find` gives one root per set. |
| union returns false when already connected | Including the self-union `union(2, 2)`. |
| RangeError for bad `n` and node ids | Input validation, and that the error class is specific. |
| 200k-node chain quickly | Forces iterative `find` and the optimisations (mistake 1). |
| count drops only on real merges | Mistake 3. |
| sizeOf / largest / combined size | Sizes live at roots (mistake 4). |
| empty network | `n = 0` boundary. |
| before and after a cut | Answers must reflect the moment of the query. |
| count queries during cuts | `count` answers in the reverse pass. |
| a cycle survives one cut | Removing an edge doesn't always disconnect anything. |
| parallel edges | Mistake 5. |
| cutting a missing edge throws | Validation, including cutting the same cable twice. |
| matches brute-force BFS | A seeded random check that the whole reverse-time approach is right. |

## How to test

```bash
cd practice/sde
npm test -- 095
npx vitest 095                  # watch mode
npx vitest run 095 -t "L2"      # one level
npm run test:solution -- 095
```

## Follow-up questions to expect

- **"The cuts arrive live, one at a time. Now what?"** Offline reversal no longer works. Options: re-run a BFS or DFS from the cut edge's endpoints to see if they're still connected (O(V + E) per cut, often fine for small networks), keep a spanning forest and search for a replacement edge when a tree edge is cut, or use a fully dynamic connectivity structure such as Holm–de Lichtenberg–Thorup. Most production systems choose the simple recompute and cache it.
- **"Nodes are strings like hostnames, not numbers."** Keep a `Map<string, number>` that assigns ids on first sight, and grow the parent and size arrays as you go. Or store parent and size in `Map`s directly.
- **"The graph has a billion edges across many machines."** Distributed connected components: label propagation (every node repeatedly takes the minimum label among its neighbours) in Spark GraphX or Pregel-style systems, or a union-find per partition followed by merging the boundary edges.
- **"Find the cable whose cut would split the network."** That's a bridge. Use Tarjan's algorithm with discovery times and low-links in one DFS, O(V + E). Union-Find doesn't answer this directly.
- **"Use it for Kruskal's MST."** Sort edges by weight and `union` each one. An edge whose `union` returns `false` would form a cycle and is skipped. The same `boolean` return value you built in L1 does the work.
- **"Can you undo the last union?"** Yes, with a rollback Union-Find: use union by size *without* path compression (so each union changes only two array slots), and push those changes onto a stack. That's what offline dynamic connectivity with a segment tree over time uses.
