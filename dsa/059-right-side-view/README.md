# 059 · Binary Tree Right Side View

**Topic:** trees (BFS) · **Asked at:** Meta, Amazon, Microsoft, Bloomberg, Uber

List the nodes you'd see standing to the right of a binary tree, from top to bottom. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 059                # your code
npm run test:solution -- 059   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse, trailing nulls removed
```

## L1 · Right side view

```ts
export function rightSideView(root: TreeNode | null): number[]
```

- For each level, from the root downwards, return the value of the **rightmost** node on that level.
- The rightmost node isn't always in the right subtree: if the left subtree is deeper, its nodes are visible below the right subtree.
- Empty tree: `[]`.

```
      1            ◄── 1
    /   \
   2     3         ◄── 3
    \
     5             ◄── 5   (the right subtree has nothing this deep)
```

```ts
rightSideView(fromArray([1, 2, 3, null, 5, null, 4]));  // [1, 3, 4]
rightSideView(fromArray([1, 2, 3, 4]));                 // [1, 3, 4]
rightSideView(null);                                    // []
```

**Constraints:** 0 to 300,000 nodes.

## L2 · O(n), deep and wide trees

Same function. O(n) time and no recursion: the tests use a 100,000-node chain, a deep left subtree under a one-node right subtree, a 100,000-node random tree and a 262,143-node perfect tree. Each test allows 1.5 s.

## L3 · Vertical order

```ts
export function verticalOrder(root: TreeNode | null): number[][]
```

- Give each node a **column**: the root is column 0, a left child is its parent's column − 1, a right child is +1.
- Return one array per column, from the **leftmost** column to the rightmost.
- Inside a column, order values **top to bottom** (by depth). If two nodes have the same depth and column, the one further **left** in level order comes first.
- Empty tree: `[]`. It must handle a 100,000-node chain (100,000 columns).

```
       3                 columns:  -2   -1    0    1    2
     /   \                         [4] [9] [3,0,1] [8] [7]
    9     8
   / \   / \
  4   0 1   7            0 and 1 are both in column 0, row 2; 0 is further left, so it comes first.
```

```ts
verticalOrder(fromArray([3, 9, 20, null, null, 15, 7]));  // [[9], [3, 15], [20], [7]]
verticalOrder(fromArray([3, 9, 8, 4, 0, 1, 7]));          // [[4], [9], [3, 0, 1], [8], [7]]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
