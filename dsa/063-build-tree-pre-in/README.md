# 063 · Construct Binary Tree from Preorder and Inorder Traversal

**Topic:** trees (divide and conquer, hashing) · **Asked at:** Amazon, Microsoft, Google, Bloomberg, Adobe

You are given two traversals of the same tree. Rebuild the tree. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 063                # your code
npm run test:solution -- 063   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse; the tests compare trees with it
```

Reminder of the traversal orders:

- **preorder:** node, then left subtree, then right subtree
- **inorder:** left subtree, then node, then right subtree
- **postorder:** left subtree, then right subtree, then node

## L1 · Build from preorder and inorder

```ts
export function buildTree(preorder: readonly number[], inorder: readonly number[]): TreeNode | null
```

- All values are **distinct** (they can be negative).
- The two arrays are always valid traversals of the same tree, except that if their **lengths differ**, throw a `RangeError`.
- Empty arrays give `null`.
- Don't modify the input arrays.

```ts
buildTree([3, 9, 20, 15, 7], [9, 3, 15, 20, 7]);
//      3
//     / \
//    9   20
//       /  \
//      15   7
// toArray(result) → [3, 9, 20, null, null, 15, 7]
```

## L2 · O(n), and no recursion

Same function, two harder constraints:

- **O(n) time.** Searching the inorder array for each root with `indexOf`, or slicing arrays at every step, is O(n²) on unbalanced trees. A random 200,000-node tree must rebuild in well under 1.5 s.
- **Deep trees.** The tree can be 100,000 levels deep (a chain or a zigzag). Recursion overflows the call stack at that depth, so build it iteratively.

## L3 · Build from postorder and inorder

```ts
export function buildTreeFromPostIn(postorder: readonly number[], inorder: readonly number[]): TreeNode | null
```

The same rules as L1 and L2 (distinct values, `RangeError` on a length mismatch, O(n), deep trees up to 100,000 levels).

```ts
buildTreeFromPostIn([9, 15, 7, 20, 3], [9, 3, 15, 20, 7]);  // the same tree as the L1 example
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
