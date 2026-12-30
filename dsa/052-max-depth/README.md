# 052 · Maximum Depth of Binary Tree

**Topic:** trees (DFS, BFS) · **Asked at:** Amazon, Microsoft, LinkedIn, Adobe; often the first tree question in a screen

Find how many levels a binary tree has. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 052                # your code
npm run test:solution -- 052   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse, trailing nulls removed
```

`fromArray([3, 9, 20, null, null, 15, 7])` builds:

```
    3
   / \
  9   20
     /  \
    15   7
```

## L1 · Maximum depth

```ts
export function maxDepth(root: TreeNode | null): number
```

- The **depth** of a tree is the number of **nodes** (not edges) on the longest path from the root down to a leaf.
- An empty tree has depth `0`. A single node has depth `1`.
- Values don't matter; only the shape does.

```ts
maxDepth(fromArray([3, 9, 20, null, null, 15, 7]));  // 3
maxDepth(fromArray([1, null, 2]));                    // 2
maxDepth(null);                                       // 0
```

**Constraints:** 0 to 300,000 nodes.

## L2 · Deep trees, no recursion

Same function. The tree can now be a chain **100,000 nodes deep**. Recursion that deep overflows the JavaScript call stack, so use an explicit stack or a level-by-level queue. A 262,143-node perfect tree and a 100,000-node chain must each finish in well under 1.5 s.

## L3 · Minimum depth

```ts
export function minDepth(root: TreeNode | null): number
```

- The number of nodes on the **shortest** path from the root to a **leaf**. A leaf is a node with **no** children. A node with one child is not a leaf, so `minDepth(fromArray([1, 2]))` is `2`, not `1`.
- Empty tree: `0`. Single node: `1`.
- **Stop early.** If the root has a leaf child on one side and a 100,000-node chain on the other, the answer is `2`, and your function should return it without walking the whole chain (the test allows 500 ms).

```ts
minDepth(fromArray([3, 9, 20, null, null, 15, 7]));          // 2  (3 → 9)
minDepth(fromArray([2, null, 3, null, 4, null, 5, null, 6])); // 5  (a chain has one leaf)
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
