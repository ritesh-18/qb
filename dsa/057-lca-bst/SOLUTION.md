# 057 · Lowest Common Ancestor of a BST: Solution and analysis

## Why interviewers ask this

- **It checks that you use the BST property.** Many candidates write the general-tree LCA, which visits every node. The interviewer wants you to notice that the ordering tells you which way to go at each node, so one root-to-node walk is enough.
- **The general-tree version is a classic follow-up**, and the "what if a node is missing?" twist catches solutions that assume both are present.
- **LCA is everywhere.** Git finds the merge base of two branches with an LCA search in the commit graph (`git merge-base`). Org charts ("who is the lowest manager over both people?"), file systems (the common parent directory of two paths), taxonomy trees and network routing in tree topologies all use it.

**At SDE-2 level, they expect you to:** give the O(h) iterative BST solution in a few minutes, explain why it's correct, and then solve the general-tree version, including the missing-node case.

## The key idea

In a BST, compare both values with the current node:

```
          6               lca(3, 5):
        /   \               at 6: both < 6   → go left
       2     8              at 2: both > 2   → go right
      / \   / \             at 4: 3 <= 4 <= 5 → split here, answer is 4
     0   4 7   9
        / \
       3   5
```

- If both values are smaller than the node, the LCA is in the left subtree.
- If both are larger, it's in the right subtree.
- Otherwise they're on different sides (or one of them is this node), so this node is the lowest one above both.

You never need to look at more than one path, so it's O(h) time and O(1) space with a simple loop.

## How to recognise this pattern

Clues that point to "walk down a BST using the ordering":

- The tree is a **BST** and the question is about specific values (search, insert, floor, ceiling, range, LCA).
- The brute force traverses the whole tree, but the ordering tells you which subtree can't contain the answer.

Other problems that use it: **Validate BST (061)**, **Kth Smallest in a BST**, **Insert into a BST**, **Closest BST Value**, **Inorder Successor in a BST**. For the general LCA, see **Binary Lifting** and **LCA of a Binary Tree III** (with parent pointers).

## Approaches

**1. General-tree LCA, ignoring the ordering: O(n) time per query.** Works, but wastes the BST property.

**2. Two paths and compare: O(h) time, O(h) space.** Search for `p` and for `q`, record both paths, and return the last node they share.

**3. Single walk using the ordering: O(h) time, O(1) space.** The reference solution.

```
cur = root
while cur:
  if p < cur.val and q < cur.val: cur = cur.left
  elif p > cur.val and q > cur.val: cur = cur.right
  else: return cur
```

**How to talk through it:** "Because it's a BST, at each node I can tell which side each value is on. If both are on the same side, the answer is below on that side. As soon as they split, or I land on one of them, that node is the LCA. That's one path from the root, O(h), and since it's a loop it needs no extra space. On a balanced tree h is about log n, about 18 for 200,000 nodes."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | LCA in a BST | Compare both values with the current node. Using `lo = min(p, q)` and `hi = max(p, q)` keeps the comparisons simple. |
| L2 | O(h) time, O(1) space, many queries | A plain loop. No recursion (chains are 100,000 deep), no paths stored. |
| L3 | Ordinary tree, nodes may be missing | One iterative traversal records parents and finds both nodes. Collect `p`'s ancestors in a set, then walk up from `q` to the first one in the set. |

### Why L3 can't use the "split point" trick

Without ordering, you don't know which side a value is on until you've searched. The well-known recursive solution returns "the node if found here, else whatever my children found":

```
lca(node):
  if node is null or node.val in (p, q): return node
  l = lca(node.left); r = lca(node.right)
  if l and r: return node        // found one on each side
  return l or r
```

It's elegant, but it **assumes both values exist**. If only `p` exists, it returns `p`, which is wrong for L3. The parent-map approach separates "find both nodes" from "find their common ancestor", so a missing value is easy to report as `null`. It's also iterative, so the 100,000-deep test passes.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function lcaBST(root: TreeNode | null, p: number, q: number): TreeNode | null {
  const lo = Math.min(p, q);
  const hi = Math.max(p, q);
  let cur = root;
  while (cur) {
    if (hi < cur.val) cur = cur.left;
    else if (lo > cur.val) cur = cur.right;
    else return cur;                       // lo <= cur.val <= hi
  }
  return null;
}

// lcaBinaryTree: after one stack traversal that fills `parent` and finds pNode and qNode
if (!pNode || !qNode) return null;
const ancestors = new Set<TreeNode>();
for (let cur: TreeNode | null = pNode; cur; cur = parent.get(cur) ?? null) ancestors.add(cur);
for (let cur: TreeNode | null = qNode; cur; cur = parent.get(cur) ?? null) {
  if (ancestors.has(cur)) return cur;
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `lcaBST` | O(h): O(log n) balanced, O(n) for a chain | O(1) |
| `lcaBinaryTree` | O(n) | O(n) for the parent map and ancestor set |
| Recursive general LCA | O(n) | O(h) call stack |

## Common mistakes

1. **Ignoring the BST property** and writing an O(n) traversal for L1.
2. **Getting the comparison direction wrong**, for example going left when both values are *larger*. Draw the tree and test one case by hand.
3. **Forgetting that a node is its own ancestor.** `lca(2, 4)` is 2, not 6.
4. **Assuming `p < q`.** Normalise to `lo` and `hi`, or compare both values each time.
5. **Computing `(p - cur.val) * (q - cur.val) > 0`** to test "same side". It's a neat trick, but the product can exceed `Number.MAX_SAFE_INTEGER` and lose precision with large values. Compare directly.
6. **In L3, using the classic recursive LCA and returning `p` when `q` is missing.** Check that both exist.
7. **Recursion on the 100,000-node chains.**

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| values on opposite sides | The basic split. |
| a node is its own ancestor | Mistake 3. |
| argument order, `p === q` | Mistake 4. |
| returns the node object; negatives | The API returns nodes, not values. |
| 200 random BSTs vs a path-based reference | Broad correctness, including duplicated queries. |
| 200,000 queries on a 200,001-node BST | O(h) per query; an O(n) traversal per query is far too slow. Answers are checked by the defining property. |
| 100,000-node right and left chains | No recursion; h = n here. |
| values near `MAX_SAFE_INTEGER` | Mistake 5. |
| L3 classic examples | General tree, LCA can be one of the nodes. |
| L3 missing values | Mistake 6. |
| L3 `p === q`, single node | Base cases. |
| L3 200 random trees, some missing values | Broad correctness against the path reference. |
| L3 deep zigzag | Iterative traversal (mistake 7). |

## How to test

```bash
cd practice/dsa
npm test -- 057
npx vitest 057                  # watch mode
npx vitest run 057 -t "L2"      # one level
npm run test:solution -- 057
```

## Follow-up questions to expect

- **"Millions of LCA queries on a fixed, unbalanced general tree."** Pre-process with **binary lifting**: store each node's 2^k-th ancestor for k up to log n. Each query then lifts the deeper node to the same depth and jumps both up together in O(log n). Pre-processing is O(n log n). Another option is an Euler tour plus a sparse table for range-minimum queries, which gives O(1) per query.
- **"Nodes have parent pointers but you don't have the root."** Treat it like finding the intersection of two linked lists: walk up from both nodes; when one reaches the top, continue from the other's start. They meet at the LCA after at most two passes, with O(1) extra space.
- **"How does Git find a merge base?"** Commit history is a directed acyclic graph, not a tree, so there can be several "best" common ancestors. Git walks back from both commits, marking which side reached each commit, and reports the common commits that aren't ancestors of other common commits. The idea is the same as L3's "mark one side's ancestors, then walk the other".
- **"The BST is too big for one machine."** Range-partition it: each shard owns a key range, like a B-tree split across servers. The LCA of `p` and `q` is determined by the top levels of the tree, which a router or root shard can hold in memory.
- **"What if the BST allows duplicate values?"** Decide a convention (duplicates go to the right, say) and compare with that convention in mind. Searching by value then needs care, because the same value can appear on a path more than once, so the question usually switches to passing node references instead of values.
