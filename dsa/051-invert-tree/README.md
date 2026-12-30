# 051 · Invert Binary Tree

**Topic:** trees (DFS, BFS) · **Asked at:** Google, Amazon, Microsoft, Meta; a common warm-up before a harder tree question

Turn a binary tree into its mirror image: every node's left and right children swap places. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 051                # your code
npm run test:solution -- 051   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse, trailing nulls removed
```

`fromArray([4, 2, 7, 1, 3, 6, 9])` builds the tree on the left. Inverting it gives the tree on the right:

```
       4                 4
     /   \             /   \
    2     7    ──►    7     2
   / \   / \         / \   / \
  1   3 6   9       9   6 3   1
```

## L1 · Invert in place

```ts
export function invertTree(root: TreeNode | null): TreeNode | null
```

- Swap the `left` and `right` children of **every** node. Change the existing nodes; don't build new ones.
- Return the same `root` object you were given (`null` for an empty tree).
- Values can be any integers, including negatives and duplicates. Only the shape changes, never the values.

```ts
const root = fromArray([4, 2, 7, 1, 3, 6, 9]);
toArray(invertTree(root));          // [4, 7, 2, 9, 6, 3, 1]
toArray(invertTree(fromArray([2, 1])));  // [2, null, 1]
invertTree(null);                   // null
```

**Constraints:** 0 to 300,000 nodes.

## L2 · Deep trees, no recursion

Same function. The tree can now be a chain **100,000 nodes deep**. A recursive solution overflows the JavaScript call stack at that depth (Node's default stack holds roughly 10,000 frames), so use an explicit stack or a queue. It must stay O(n): a 262,143-node perfect tree and a 100,000-node chain must each be inverted in well under 1.5 s.

## L3 · A mirrored copy, and the symmetric check

```ts
export function invertedCopy(root: TreeNode | null): TreeNode | null
export function isSymmetric(root: TreeNode | null): boolean
```

- `invertedCopy` returns a **new** tree that is the mirror of `root`. The input tree must be exactly the same afterwards, and the result must not share any nodes with it. `invertedCopy(null)` is `null`.
- `isSymmetric` returns `true` when the tree is its own mirror image (the left subtree mirrors the right subtree). The empty tree and a single node are symmetric. It should also cope with two mirrored chains 50,000 nodes deep, so make it iterative too.

```ts
isSymmetric(fromArray([1, 2, 2, 3, 4, 4, 3]));        // true
isSymmetric(fromArray([1, 2, 2, null, 3, null, 3]));  // false: same values, wrong shape
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
