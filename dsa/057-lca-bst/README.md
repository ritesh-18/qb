# 057 · Lowest Common Ancestor of a Binary Search Tree

**Topic:** trees, binary search trees · **Asked at:** Amazon, Meta, Microsoft, LinkedIn, Oracle

Find the lowest node that has two given nodes as descendants, using the BST ordering to go straight there. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 057                # your code
npm run test:solution -- 057   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse, trailing nulls removed
```

## L1 · LCA in a BST

```ts
export function lcaBST(root: TreeNode | null, p: number, q: number): TreeNode | null
```

- `root` is a **binary search tree** with distinct values: every value in a node's left subtree is smaller than the node's value, and every value in its right subtree is larger.
- `p` and `q` are **values** of two nodes that are both in the tree (they may be equal).
- Return the **node object** that is the lowest common ancestor (LCA): the deepest node that has both as descendants. A node counts as a descendant of itself.
- If `root` is `null`, return `null`.

```
          6
        /   \
       2     8
      / \   / \
     0   4 7   9
        / \
       3   5
```

```ts
const root = fromArray([6, 2, 8, 0, 4, 7, 9, null, null, 3, 5]);
lcaBST(root, 2, 8)?.val;   // 6
lcaBST(root, 2, 4)?.val;   // 2   (a node is its own ancestor)
lcaBST(root, 3, 5)?.val;   // 4
```

**Constraints:** up to 200,001 nodes; values are safe integers (they may be negative or near `Number.MAX_SAFE_INTEGER`).

## L2 · O(h) time, O(1) extra space

Same function. Use the BST order so each query walks **one path** from the root, O(h) time, with no recursion, no stack and no extra arrays. The tests run **200,000 queries** on a balanced 200,001-node BST (a full traversal per query would take far too long) and also use 100,000-node chains, where h = n. Each test allows 1.5 s.

## L3 · LCA in an ordinary binary tree

```ts
export function lcaBinaryTree(root: TreeNode | null, p: number, q: number): TreeNode | null
```

- `root` is now **any** binary tree (no ordering), with unique values.
- Return the LCA node of the nodes with values `p` and `q`.
- If **either** value is not in the tree, return `null`. If `p === q` and it's present, return that node.
- It must handle a 100,000-node deep tree, so don't recurse.

```ts
const t = fromArray([3, 5, 1, 6, 2, 0, 8, null, null, 7, 4]);
lcaBinaryTree(t, 5, 1)?.val;   // 3
lcaBinaryTree(t, 5, 4)?.val;   // 5
lcaBinaryTree(t, 5, 10);       // null: 10 isn't in the tree
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
