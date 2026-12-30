# 066 · Lowest Common Ancestor of a Binary Tree

**Topic:** trees (DFS, binary lifting) · **Asked at:** Meta (very often), Amazon, Microsoft, LinkedIn, Google

Given two nodes in a binary tree, find the deepest node that has both of them below it. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 066                # your code
npm run test:solution -- 066   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse
```

## L1 · LCA of two nodes

```ts
export function lowestCommonAncestor(root: TreeNode | null, p: TreeNode, q: TreeNode): TreeNode
```

The **lowest common ancestor** (LCA) of `p` and `q` is the deepest node that has both `p` and `q` as descendants. A node counts as a descendant of **itself**, so if `p` is above `q`, the answer is `p`.

- `p` and `q` are **node references**, and both are in the tree. Compare by reference (`===`), not by value: values can repeat.
- `p` and `q` can be the same node.
- If neither is found (only possible with bad input), throw a `RangeError`.

```ts
const root = fromArray([3, 5, 1, 6, 2, 0, 8, null, null, 7, 4]);
//            3
//         /     \
//        5       1
//       / \     / \
//      6   2   0   8
//         / \
//        7   4
lowestCommonAncestor(root, node5, node1);  // node 3
lowestCommonAncestor(root, node5, node4);  // node 5 (an ancestor of itself)
```

## L2 · Many queries

The same tree is queried many times. Preprocess it once so each query is fast.

```ts
export class LCAIndex {
  constructor(root: TreeNode | null)
  query(p: TreeNode, q: TreeNode): TreeNode | null   // null if p or q is not in the tree
}
```

- Preprocessing must be O(n log n) or better, and each query **O(log n)** or better. The test builds an index on a random 100,000-node tree and runs 50,000 queries in under 1.5 s; an O(n) search per query is far too slow.
- The tree can be 100,000 levels deep, so build the index without recursion.
- A node that has the same value as a tree node but isn't in the tree is "not in the tree": `query` returns `null`.

## L3 · LCA of many nodes, any of which may be missing

```ts
export function lcaOfNodes(root: TreeNode | null, nodes: readonly TreeNode[]): TreeNode | null
```

- Return the LCA of **all** the nodes in the list (the deepest node with every one of them below it or equal to it).
- Return `null` if the list is empty, the tree is empty, or **any** node in the list is not in the tree.
- The list may contain the same node more than once.
- One O(n) pass; trees can be 100,000 levels deep.

```ts
lcaOfNodes(root, [node7, node6, node4]);         // node 5
lcaOfNodes(root, [node7, new TreeNode(4)]);       // null (the second node is not in the tree)
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
