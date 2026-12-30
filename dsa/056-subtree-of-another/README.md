# 056 · Subtree of Another Tree

**Topic:** trees, serialisation, string matching · **Asked at:** Amazon, Meta, Microsoft, Google

Decide whether one binary tree appears, whole, inside another. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 056                # your code
npm run test:solution -- 056   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse, trailing nulls removed
```

## L1 · Is `sub` a subtree of `root`?

```ts
export function isSubtree(root: TreeNode | null, sub: TreeNode | null): boolean
```

- A **subtree** of `root` is a node of `root` together with **all** of its descendants. `root` itself counts.
- Return `true` if some subtree of `root` is the same tree as `sub`: same shape and same value at every position.
- The empty tree is a subtree of every tree, so `isSubtree(anything, null)` is `true`. `isSubtree(null, nonEmpty)` is `false`.
- Values are any integers, including negatives and duplicates.

```
  root:      3          sub:   4         → true
            / \               / \
           4   5             1   2
          / \
         1   2

  root:      3          sub:   4         → false: in root, 4's subtree also contains 0
            / \               / \
           4   5             1   2
          / \
         1   2
            /
           0
```

```ts
isSubtree(fromArray([3, 4, 5, 1, 2]), fromArray([4, 1, 2]));                             // true
isSubtree(fromArray([3, 4, 5, 1, 2, null, null, null, null, 0]), fromArray([4, 1, 2]));  // false
isSubtree(fromArray([12]), fromArray([2]));                                              // false
```

**Constraints:** `root` has 0 to 300,000 nodes, `sub` 0 to 100,000.

## L2 · O(n + m), deep trees

Same function. Checking "is it the same tree?" at every node of `root` is O(n · m) in the worst case. For example, a chain of 100,000 nodes all equal to `1`, and `sub` a chain of 50,000 `1`s ending in a `2`, would need over a billion comparisons. Get it down to **O(n + m)**, without recursion (both trees can be very deep chains). Each test allows 1.5 s.

Hint: turn each tree into a sequence so that "is a subtree" becomes "is a contiguous piece of the sequence", then use a linear-time pattern search.

## L3 · Find duplicate subtrees

```ts
export function findDuplicateSubtrees(root: TreeNode | null): TreeNode[]
```

- Two subtrees are **duplicates** if they are the same tree (shape and values).
- Return **one** node (any one) for every distinct subtree that occurs **two or more** times. Order doesn't matter.
- Empty tree or no duplicates: `[]`. Aim for O(n).

```ts
findDuplicateSubtrees(fromArray([1, 2, 3, 4, null, 2, 4, null, null, 4]));
// two nodes: the root of one [2, 4] subtree, and one of the [4] leaves
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
