# 053 · Diameter of Binary Tree

**Topic:** trees (post-order DFS) · **Asked at:** Meta, Amazon, Google, Microsoft, Uber; a favourite "height plus something" question

Find the length of the longest path between any two nodes of a binary tree. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 053                # your code
npm run test:solution -- 053   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse, trailing nulls removed
```

`fromArray([1, 2, 3, 4, 5])` builds:

```
      1
     / \
    2   3
   / \
  4   5
```

## L1 · The diameter

```ts
export function diameterOfBinaryTree(root: TreeNode | null): number
```

- A **path** goes from one node to another along parent-child links, never visiting a node twice. It may go up and then down, and it **doesn't have to pass through the root**.
- The **diameter** is the number of **edges** on the longest path.
- Empty tree: `0`. Single node: `0`. Values don't matter.

```ts
diameterOfBinaryTree(fromArray([1, 2, 3, 4, 5]));  // 3  (4 → 2 → 1 → 3, or 5 → 2 → 1 → 3)
diameterOfBinaryTree(fromArray([1, 2]));           // 1
diameterOfBinaryTree(null);                        // 0
```

**Constraints:** 0 to 300,000 nodes.

## L2 · O(n) and no recursion

Same function. Computing the height from scratch at every node is O(n²) on a chain. Do it in **one pass**, O(n), and **without recursion**, because trees can now be 100,000 nodes deep. A 100,000-node chain and a 262,143-node perfect tree must each finish in well under 1.5 s.

## L3 · Return the path itself

```ts
export function diameterPath(root: TreeNode | null): number[]
```

- Return the node **values** along one longest path, in order from one end to the other. Its length is `diameter + 1`.
- If several paths are equally long, return any one of them, in either direction.
- Empty tree: `[]`. Single node: `[val]`.
- The tests use unique values so they can check that consecutive values are really parent and child.
- It must also handle a "V" of two 50,000-node chains.

```ts
diameterPath(fromArray([1, 2, 3, 4, 5]));  // [4, 2, 1, 3]  (or [3, 1, 2, 4], [5, 2, 1, 3], ...)
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
