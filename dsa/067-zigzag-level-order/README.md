# 067 · Binary Tree Zigzag Level Order Traversal

**Topic:** trees (BFS, level by level) · **Asked at:** Amazon, Microsoft, Bloomberg, Meta, Walmart

Read a tree level by level, switching direction on every level: left to right, then right to left, and so on. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 067                # your code
npm run test:solution -- 067   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
class NaryNode { val: number; children: NaryNode[] }             // for L3
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse
```

## L1 · Zigzag level order

```ts
export function zigzagLevelOrder(root: TreeNode | null): number[][]
```

- Return one array per level, from the root level down.
- Level 0 (the root) is read **left to right**, level 1 **right to left**, level 2 left to right, and so on.
- An empty tree returns `[]`. Values can repeat and be negative.
- Don't modify the tree.

```ts
zigzagLevelOrder(fromArray([3, 9, 20, null, null, 15, 7]));
//      3
//     / \
//    9   20
//       /  \
//      15   7
// → [[3], [20, 9], [15, 7]]
```

## L2 · O(n) for any shape

Same function, but it must be O(n) for every tree shape:

- A complete tree of **300,000 nodes** (its last levels hold over 100,000 nodes each) must finish well under 1.5 s. Adding values to the front of an array with `unshift` costs O(width) per call, so a 100,000-wide level becomes O(width²). Avoid it.
- A chain **100,000 levels deep** must work, so don't recurse on depth.

## L3 · N-ary trees

```ts
export function zigzagNary(root: NaryNode | null): number[][]
```

The same zigzag for a tree where each node has any number of `children` (in left-to-right order). Same O(n) rule; the test includes a node with 200,000 children.

```ts
// 1 has children [2, 3, 4]; 2 has [5, 6]; 4 has [7, 8, 9]
zigzagNary(root);  // [[1], [4, 3, 2], [5, 6, 7, 8, 9]]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
