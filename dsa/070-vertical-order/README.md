# 070 · Vertical Order Traversal of a Binary Tree

**Topic:** trees (BFS with coordinates, hashing) · **Asked at:** Meta (very often), Amazon, Microsoft, Bloomberg, Google

Read a tree column by column, as if you were looking at it from above. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 070                # your code
npm run test:solution -- 070   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse
```

## Coordinates

Give every node a **column** and a **row**: the root is at column 0, row 0. A left child is at `column - 1`, a right child at `column + 1`, and both are one row lower.

```
              3  (col 0, row 0)
            /   \
   (-1, 1) 9     8 (1, 1)
          / \   / \
 (-2, 2) 4   0 1   7 (2, 2)
         (0, 2) (0, 2)       ← 0 and 1 share a row and a column
```

## L1 · Vertical order

```ts
export function verticalOrder(root: TreeNode | null): number[][]
```

Return one array per column, from the leftmost column to the rightmost. Inside a column:

1. nodes in a **higher row** (closer to the root) come first;
2. nodes in the **same row** come in **left-to-right** order, as a level-order (BFS) walk would meet them.

An empty tree returns `[]`. Values can repeat and be negative.

```ts
verticalOrder(fromArray([3, 9, 20, null, null, 15, 7]));  // [[9], [3, 15], [20], [7]]
verticalOrder(fromArray([3, 9, 8, 4, 0, 1, 7]));          // [[4], [9], [3, 0, 1], [8], [7]]
```

## L2 · O(n), for deep and wide trees

Same function. It must be O(n) (sorting is not needed for this rule), and work on trees **100,000 levels deep** with **100,000 columns**. The test uses a "comb" (a long right spine where every node also has a left child): it is too deep for recursion, and scanning every node once per column would be O(n²).

## L3 · Ties sorted by value

The other common version of the problem (LeetCode 987 style):

```ts
export function verticalTraversal(root: TreeNode | null): number[][]
```

Same columns and the same row rule, but nodes in the **same row and column** are sorted by **value**, ascending, instead of left to right. O(n log n) is fine. Same depth rules as L2.

```ts
verticalTraversal(fromArray([1, 2, 3, 4, 6, 5, 7]));  // [[4], [2], [1, 5, 6], [3], [7]]
// 6 and 5 share row 2 and column 0; verticalOrder would give [1, 6, 5]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
