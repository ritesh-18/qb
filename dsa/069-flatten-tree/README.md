# 069 · Flatten Binary Tree to Linked List

**Topic:** trees (preorder, in-place pointer rewiring, Morris-style traversal) · **Asked at:** Meta, Microsoft, Amazon, Bloomberg, Adobe

Rewire a binary tree, in place, into a single chain in preorder. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 069                # your code
npm run test:solution -- 069   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse
```

## L1 · Flatten in preorder

```ts
export function flatten(root: TreeNode | null): void
```

- Rearrange the tree **in place** so that following `right` pointers from the root visits every node in **preorder** (node, left subtree, right subtree).
- Every `left` pointer must be `null` afterwards.
- Reuse the original node objects. Don't create new nodes or change values.
- `flatten(null)` does nothing.

```ts
const root = fromArray([1, 2, 5, 3, 4, null, 6]);
//        1                 1
//       / \                 \
//      2   5       →         2 → 3 → 4 → 5 → 6   (all via .right)
//     / \   \
//    3   4   6
flatten(root);
```

## L2 · O(1) extra space

Same function, but use **O(1) extra memory**: no recursion, no stack, no array of nodes. Time stays O(n).

The tests can't measure memory directly, so they check what follows from it: a tree **100,000 levels deep** must work (recursion would overflow the call stack), and a random 300,000-node tree must flatten in well under 1.5 s. Flattening an already flat tree must change nothing.

## L3 · BST to a sorted circular doubly linked list

The classic follow-up: the same kind of in-place rewiring, but in **sorted** order and linked both ways.

```ts
export function treeToDoublyList(root: TreeNode | null): TreeNode | null
```

- `root` is a BST with distinct values.
- Rewire it in place so that `right` means **next** and `left` means **previous**, in ascending order.
- The list is **circular**: the largest node's `right` is the smallest node, and the smallest node's `left` is the largest.
- Return the smallest node, or `null` for an empty tree. A single node points to itself both ways.
- Trees can be 100,000 levels deep, so don't recurse.

```ts
const head = treeToDoublyList(fromArray([4, 2, 5, 1, 3]));
// 1 ⇄ 2 ⇄ 3 ⇄ 4 ⇄ 5, and 5 ⇄ 1 closes the circle; head is the node 1
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
