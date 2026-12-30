# 061 · Validate Binary Search Tree

**Topic:** trees (DFS, in-order traversal) · **Asked at:** Amazon, Microsoft, Bloomberg, Meta, Flipkart; a standard first tree question in phone screens

Decide whether a binary tree follows the binary search tree rule at every node, not just between a parent and its children. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 061                # your code
npm run test:solution -- 061   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse
```

`fromArray([5, 1, 4, null, null, 3, 6])` builds:

```
      5
     / \
    1   4
       / \
      3   6
```

## L1 · Is it a valid BST?

```ts
export function isValidBST(root: TreeNode | null): boolean
```

A tree is a valid **binary search tree** when, for every node:

- every value in its **left subtree** is strictly less than the node's value,
- every value in its **right subtree** is strictly greater than the node's value.

Duplicates are **not** allowed (equal values make the tree invalid). The empty tree and a single node are valid. Values can be any safe integer, including `Number.MIN_SAFE_INTEGER` and `Number.MAX_SAFE_INTEGER`, so don't use a magic number as a "no limit" marker.

```ts
isValidBST(fromArray([2, 1, 3]));                    // true
isValidBST(fromArray([5, 1, 4, null, null, 3, 6]));  // false: 4 is in 5's right subtree
isValidBST(fromArray([5, 4, 6, null, null, 3, 7]));  // false: 3 is in 5's right subtree
isValidBST(fromArray([2, 2, 2]));                    // false: duplicates
```

**Constraints:** 0 to 300,000 nodes.

## L2 · O(n) time, and no recursion

Same function. The tree can now be a chain **100,000 nodes deep**. A recursive solution overflows the JavaScript call stack at that depth, so use an explicit stack (or another iterative method). It must still be O(n): a balanced 300,000-node tree is checked in well under 1.5 s.

## L3 · Largest BST subtree

```ts
export function largestBSTSubtree(root: TreeNode | null): number
```

Return the number of nodes in the largest subtree that is a valid (strict) BST. A **subtree** here means a node plus **all** of its descendants. An empty tree returns `0`; any non-empty tree returns at least `1`, because a single leaf is a BST. Aim for one O(n) pass. Trees in these tests are at most a few thousand nodes deep, so recursion is fine.

```ts
largestBSTSubtree(fromArray([10, 5, 15, 1, 8, null, 7]));  // 3  (the subtree 5 → 1, 8)
largestBSTSubtree(fromArray([4, 2, 6, 1, 3, 5, 7]));       // 7  (the whole tree)
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
