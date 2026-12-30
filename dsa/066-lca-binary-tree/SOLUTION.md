# 066 · Lowest Common Ancestor of a Binary Tree: Solution and analysis

## Why interviewers ask this

- **It's the classic "what does my recursion return?" problem.** The elegant solution returns either `null`, the node it found, or the LCA, and the caller decides which it is from what the two children return. Candidates who can explain why that works understand recursion well.
- **Its follow-ups are real.** "Many queries on the same tree" leads to binary lifting or Euler tour plus range-minimum, which are used for genealogy and taxonomy queries, version control (Git's `merge-base` finds a common ancestor of two commits), and network routing in hierarchies. "One of the nodes may not exist" is the variant Meta likes, because it breaks the elegant solution.
- **It checks reference vs value thinking.** Nodes are objects; values can repeat. A solution that compares values passes simple tests and fails on real trees.

**At SDE-2 level, they expect you to:** write the L1 recursion in about 10 minutes and explain it, know that it assumes both nodes exist, and describe at least one approach for many queries (parent pointers plus depths, or binary lifting) with its complexity.

## The key idea

Search for `p` and `q` in each subtree. At each node:

```
if node is null, p or q → return node
l = search(left), r = search(right)
if both l and r are non-null → p and q are on different sides, so this node is the LCA
otherwise → return whichever is non-null (it is p, q, or an LCA found lower down)
```

```
            3          search(5) returns 5 immediately (it is p)
         /     \       search(1) returns 1 immediately (it is q)
        5       1      at 3: both sides non-null → 3 is the LCA
```

Returning early when the node equals `p` handles the "ancestor of itself" case: if `q` is below `p`, nothing above `p` will see a second match, so `p` bubbles up as the answer. That is also why this version **assumes both exist**: if `q` were missing, it would still return `p`.

### Binary lifting (L2)

Store, for every node, its ancestor 1, 2, 4, 8, … levels up: `up[j][v] = up[j-1][ up[j-1][v] ]`. To answer a query:

1. Lift the deeper node up to the depth of the other, using the binary digits of the depth difference.
2. If they're now the same node, that's the LCA.
3. Otherwise, for j from high to low, if `up[j][a] !== up[j][b]`, move both up by 2^j. They end just below the LCA, so the answer is `up[0][a]`.

Each step is O(log n), and the table is O(n log n).

## How to recognise this pattern

- "Common ancestor", "meeting point in a hierarchy", "distance between two nodes in a tree" (distance = depth(p) + depth(q) − 2·depth(LCA)).
- "Many queries on a static tree" → preprocess: binary lifting, Euler tour plus sparse table, or offline Tarjan.
- Related problems: **LCA of a BST** (just walk down comparing values), **LCA with parent pointers** (like finding where two linked lists intersect, 047's sibling), **Distance Between Two Nodes**, **Smallest Subtree with all the Deepest Nodes**.

## Approaches

**1. Brute force: ancestor paths.** Find the path from the root to `p` and to `q` (or build a parent map and walk up), then walk both paths until they differ. O(n) per query, O(n) space. Easy to explain and correct even if a node is missing.

**2. Single recursive pass (L1).** O(n) time, O(h) stack, very little code. Assumes both nodes exist.

**3. Many queries: binary lifting (L2).** O(n log n) preprocessing, O(log n) per query.

```
depth, parent ← BFS from root
up[0] = parent; up[j][v] = up[j-1][up[j-1][v]]
query(a, b): lift deeper to same depth; if equal return; lift both while ancestors differ; return parent
```

Alternatives worth naming: **Euler tour + sparse table** (O(n log n) preprocessing, O(1) per query) and **Tarjan's offline LCA** with union-find (all queries known in advance, nearly O(n + q)).

**4. Many nodes, any may be missing (L3).** Count how many targets each subtree contains. The lowest node whose count equals the number of distinct targets is the LCA; if the root never reaches that count, something is missing.

**How to talk through it:** start with the parent-map idea (simple, clearly correct), then say "I can do it in one pass without extra memory" and write approach 2. When asked about many queries, say binary lifting and draw the `up` table for a small chain.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | LCA of two nodes that exist | Single post-order recursion returning "what I found in this subtree". Compare by reference. |
| L2 | Many queries, missing nodes return null | Binary lifting. Nodes get integer ids in BFS order so tables are typed arrays (`Int32Array`), which are compact and fast. A `Map<TreeNode, id>` lookup tells us if a node is in the tree. |
| L3 | Any number of nodes, any may be missing | Iterative post-order counting targets per subtree; return the first node whose count reaches the number of distinct targets. |

### Why does the L1 trick fail when a node might be missing?

If `q` isn't in the tree, the search still finds `p`, bubbles it up, and returns `p` as if it were the LCA. To be safe you must confirm that both were actually found: count matches (as L3 does), or run a separate existence check.

### Why typed arrays in L2?

For 100,000 nodes and 17 levels, the table has 1.7 million entries. `Int32Array` stores them in about 7 MB of contiguous memory; an array of objects or a `Map` per level would be several times larger and slower.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function lowestCommonAncestor(root: TreeNode | null, p: TreeNode, q: TreeNode): TreeNode {
  const search = (node: TreeNode | null): TreeNode | null => {
    if (node === null || node === p || node === q) return node;
    const l = search(node.left);
    const r = search(node.right);
    if (l && r) return node;
    return l ?? r;
  };
  const found = search(root);
  if (found === null) throw new RangeError('p and q must both be in the tree');
  return found;
}

// L2 query
query(p: TreeNode, q: TreeNode): TreeNode | null {
  const pa = this.id.get(p);
  const qb = this.id.get(q);
  if (pa === undefined || qb === undefined) return null;   // not in the tree
  let a: number = pa;
  let b: number = qb;
  if (this.depth[a]! < this.depth[b]!) [a, b] = [b, a];
  let diff = this.depth[a]! - this.depth[b]!;
  for (let j = 0; diff > 0; j++, diff >>= 1) if (diff & 1) a = this.up[j]![a]!;
  if (a === b) return this.nodes[a]!;
  for (let j = this.up.length - 1; j >= 0; j--) {
    const ua = this.up[j]![a]!, ub = this.up[j]![b]!;
    if (ua !== ub) { a = ua; b = ub; }
  }
  return this.nodes[this.up[0]![a]!]!;
}

// L3 core: children are processed before parents
for (let i = order.length - 1; i >= 0; i--) {
  const n = order[i]!;
  const c = (targets.has(n) ? 1 : 0) + (n.left ? count.get(n.left)! : 0) + (n.right ? count.get(n.right)! : 0);
  if (c === targets.size) return n;
  count.set(n, c);
}
return null;
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `lowestCommonAncestor` | O(n) | O(h) call stack |
| `LCAIndex` constructor | O(n log n) | O(n log n) |
| `LCAIndex.query` | O(log n) | O(1) |
| `lcaOfNodes` | O(n + k) for k listed nodes | O(n) |

## Common mistakes

1. **Comparing values instead of references.** With repeated values (`[1, 1, 1, 1, 1]`) you match the wrong node.
2. **Assuming both nodes exist** in the variant where they might not. The L1 recursion returns `p` even if `q` is missing.
3. **Treating "p is an ancestor of q" as a special case** with extra code. The early return already handles it.
4. **Using BST logic on a general binary tree.** Comparing values to decide left or right only works for a BST.
5. **Binary lifting off-by-one:** forgetting the "if `a === b` after levelling, return it" check, or returning `a` instead of `up[0][a]` at the end.
6. **Recursion in the L2 preprocessing.** A 100,000-deep tree overflows the call stack. Use BFS.
7. **L3: not de-duplicating the list.** If the same node appears twice and you count list entries, the count can never be reached.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| nodes on different sides | Core behaviour, at the root and deeper. |
| one node below the other | "Ancestor of itself" (mistake 3). |
| p and q are the same node | Edge case. |
| compares by reference | All values equal (mistake 1). |
| 300 random pairs vs brute force | Repeated values; reference uses ancestor sets. |
| L2 example and null for a stranger | A new `TreeNode(4)` isn't the node with value 4 in the tree. Empty tree index. |
| L2 random trees vs brute force | 1,000 queries over 50 trees. |
| L2 100,000-deep tree | No recursion in preprocessing; lifting across many levels. |
| L2 50,000 queries on 100,000 nodes in under 1.5 s | O(log n) queries. |
| L3 empty, single node, repeats | Edge cases (mistake 7). |
| L3 missing node returns null | Mistake 2. |
| L3 300 random sets, sometimes with a stranger | Against the brute-force reference. |
| L3 100,000-deep tree | Iterative counting. |

## How to test

```bash
cd practice/dsa
npm test -- 066
npx vitest 066                  # watch mode
npx vitest run 066 -t "L2"      # one level
npm run test:solution -- 066
```

## Follow-up questions to expect

- **"Nodes have parent pointers and you don't have the root."** Walk up from `p` and record its ancestors in a set, then walk up from `q` until you hit one. With O(1) space: compute both depths, lift the deeper one, then step both up together. It's the same as finding where two linked lists intersect.
- **"It's a BST."** Walk down from the root: if both values are smaller go left, if both are larger go right, otherwise this node is the LCA. O(h), no recursion needed.
- **"Distance between two nodes?"** `depth(p) + depth(q) − 2 · depth(LCA)`. With the L2 index that's O(log n) per query.
- **"The tree changes (nodes are added)."** Binary lifting extends naturally for new leaves: compute the new node's `up` row from its parent's in O(log n). Deletions or re-parenting are harder; link-cut trees support them in O(log n) amortised, but that's rarely expected in interviews.
- **"Git's merge-base is LCA, right?"** Similar, but a commit graph is a DAG where a commit can have two parents, so there can be several "best" common ancestors. Git walks both histories breadth-first, ordered by commit date, marking which side reached each commit.
