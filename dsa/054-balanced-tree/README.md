# 054 · Balanced Binary Tree

**Topic:** trees (post-order DFS) · **Asked at:** Amazon, Microsoft, Google, Bloomberg, Adobe

Decide whether a binary tree is height-balanced. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 054                # your code
npm run test:solution -- 054   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse, trailing nulls removed
```

## L1 · Is it balanced?

```ts
export function isBalanced(root: TreeNode | null): boolean
```

- The **height** of a tree is the number of nodes on its longest root-to-leaf path (`0` for an empty tree).
- A tree is **height-balanced** when, at **every** node, the heights of the left and right subtrees differ by **at most 1**.
- The empty tree and a single node are balanced. Values don't matter.

```ts
isBalanced(fromArray([3, 9, 20, null, null, 15, 7]));         // true
isBalanced(fromArray([1, 2, 2, 3, 3, null, null, 4, 4]));     // false: at node 1, heights 3 and 1
isBalanced(fromArray([1, 2, null, 3]));                       // false
```

```
  [1, 2, 2, 3, 3, null, null, 4, 4]:
          1
         / \
        2   2        left height 3, right height 1 → not balanced
       / \
      3   3
     / \
    4   4
```

**Constraints:** 0 to 300,000 nodes.

## L2 · O(n), one pass, no recursion

Same function. Compute each height **once** (not again for every ancestor), stop as soon as you find an unbalanced node, and don't use recursion: trees can now be chains 100,000 nodes deep. A 262,143-node perfect tree must be checked in well under 1.5 s.

## L3 · Balance a BST

```ts
export function balanceBST(root: TreeNode | null): TreeNode | null
```

- The input is a **binary search tree** with distinct values (smaller values to the left, larger to the right), possibly badly skewed.
- Return a BST with **exactly the same values** that is height-balanced **and as short as possible**: its height must be `ceil(log2(n + 1))` for `n` nodes.
- You may build new nodes or reuse the old ones. `balanceBST(null)` is `null`.
- It must handle a 100,000-node chain (the result of inserting sorted values) in well under 1.5 s.

```ts
balanceBST(fromArray([1, null, 2, null, 3, null, 4]));   // e.g. [2, 1, 3, null, null, null, 4]  (height 3)
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
