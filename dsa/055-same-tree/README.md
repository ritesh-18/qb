# 055 · Same Tree

**Topic:** trees (simultaneous traversal) · **Asked at:** Amazon, Microsoft, Bloomberg, Apple; usually a warm-up or part of Subtree of Another Tree (056)

Decide whether two binary trees are identical. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 055                # your code
npm run test:solution -- 055   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse, trailing nulls removed
```

## L1 · Same tree

```ts
export function isSameTree(p: TreeNode | null, q: TreeNode | null): boolean
```

- Two trees are the **same** when they have exactly the same shape and the same value at every position.
- Two empty trees are the same. An empty tree and a non-empty tree are not.
- Compare values with `===`. Don't modify either tree.

```ts
isSameTree(fromArray([1, 2, 3]), fromArray([1, 2, 3]));     // true
isSameTree(fromArray([1, 2]), fromArray([1, null, 2]));     // false: 2 is on different sides
isSameTree(fromArray([1, 2, 1]), fromArray([1, 1, 2]));     // false
```

**Constraints:** each tree has 0 to 300,000 nodes.

## L2 · Deep trees, no recursion

Same function. Each tree can now be a chain **100,000 nodes deep**, so don't recurse. Stop at the first difference. Two 262,143-node perfect trees must be compared in well under 1.5 s.

## L3 · Flip equivalent

```ts
export function flipEquiv(p: TreeNode | null, q: TreeNode | null): boolean
```

- A **flip** swaps the left and right children of one node. `q` is **flip equivalent** to `p` if some set of flips (possibly none) makes `p` the same tree as `q`.
- In L3 every value **within a tree is unique**. Use that to decide quickly how children pair up.
- Two empty trees are equivalent. An empty and a non-empty tree are not.

```
    p:  1             q:  1          flip at 1, 3 and 5 turns p into q → true
      /   \             /   \
     2     3           3     2
    / \   /             \   / \
   4   5 6               6 4   5
      / \                     / \
     7   8                   8   7
```

```ts
flipEquiv(fromArray([1, 2, 3, 4, 5, 6, null, null, null, 7, 8]),
          fromArray([1, 3, 2, null, 6, 4, 5, null, null, null, null, 8, 7]));  // true
flipEquiv(fromArray([1, 2, 3]), fromArray([1, 2, 4]));                          // false
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
