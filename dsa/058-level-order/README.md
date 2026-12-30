# 058 · Binary Tree Level Order Traversal

**Topic:** trees (BFS) · **Asked at:** Amazon, Microsoft, Meta, LinkedIn, Bloomberg; the standard BFS question

Return a tree's values one level at a time. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 058                # your code
npm run test:solution -- 058   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse, trailing nulls removed
```

## L1 · Level order

```ts
export function levelOrder(root: TreeNode | null): number[][]
```

- Return one array per level, from the root's level downwards.
- Within a level, values go **left to right** across the whole level, even when neighbours have different parents.
- Empty tree: `[]`. Don't include empty levels.

```
    3
   / \
  9   20          → [[3], [9, 20], [15, 7]]
     /  \
    15   7
```

```ts
levelOrder(fromArray([3, 9, 20, null, null, 15, 7]));  // [[3], [9, 20], [15, 7]]
levelOrder(fromArray([1]));                            // [[1]]
levelOrder(null);                                      // []
```

**Constraints:** 0 to 300,000 nodes.

## L2 · O(n) on deep and wide trees

Same function. It must be **O(n)** and not use recursion. The tests use a chain 100,000 nodes deep (100,000 levels), a perfect tree of 262,143 nodes (its last level has 131,072 nodes), and a 100,000-node random tree. Each must finish in well under 1.5 s.

Watch out: `array.shift()` on a JavaScript array can cost O(length), which makes a naive queue quadratic in the worst case. Use a head index, or build each level as its own array.

## L3 · Zigzag level order

```ts
export function zigzagLevelOrder(root: TreeNode | null): number[][]
```

Same as `levelOrder`, but the direction alternates: level 0 left to right, level 1 right to left, level 2 left to right, and so on. Same performance requirements (it is tested on a 100,000-node chain).

```ts
zigzagLevelOrder(fromArray([3, 9, 20, null, null, 15, 7]));  // [[3], [20, 9], [15, 7]]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
