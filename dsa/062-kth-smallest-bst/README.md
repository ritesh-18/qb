# 062 · Kth Smallest Element in a BST

**Topic:** trees (BST, in-order traversal) · **Asked at:** Amazon, Google, Meta, Uber, Microsoft; the L3 follow-up is a favourite at Google

Find the k-th smallest value in a binary search tree without sorting anything. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 062                # your code
npm run test:solution -- 062   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse
```

## L1 · Kth smallest

```ts
export function kthSmallest(root: TreeNode | null, k: number): number
```

- `root` is a valid BST with **distinct** values (any safe integers, negatives included).
- `k` is **1-indexed**: `k = 1` is the minimum.
- Throw a `RangeError` if `k` is not an integer, is less than 1, or is larger than the number of nodes (including `root === null`).

```ts
const root = fromArray([3, 1, 4, null, 2]);
//      3
//     / \
//    1   4
//     \
//      2
kthSmallest(root, 1);  // 1
kthSmallest(root, 3);  // 3
kthSmallest(root, 5);  // throws RangeError
```

## L2 · O(h + k), and no recursion

Same function, with two harder constraints:

- **Stop early.** Don't visit the whole tree when `k` is small. The cost must be O(h + k), where h is the height. The test runs 20,000 queries with `k ≤ 50` on a 200,000-node tree in under 1.5 s; building the full sorted list on each call is far too slow.
- **Deep trees.** The tree can be a chain 100,000 nodes deep. Recursion overflows the call stack at that depth, so walk with an explicit stack.

## L3 · The tree changes often

The classic follow-up: "The BST is modified all the time (inserts and deletes) and you need the k-th smallest often. How do you make each query fast?"

```ts
export class OrderStatisticTree {
  constructor(values?: Iterable<number>)   // inserts each value in order
  get size(): number
  insert(val: number): boolean      // false (and no change) if val is already present
  delete(val: number): boolean      // false if val was not present
  kthSmallest(k: number): number    // RangeError if k is not an integer in [1, size]
}
```

Every operation must run in O(h), where h is the height, not O(n). The tests insert values in random order, so the height stays around O(log n) without balancing.

```ts
const t = new OrderStatisticTree([50, 30, 70]);
t.insert(60);       // true
t.kthSmallest(3);   // 60
t.delete(50);       // true
t.kthSmallest(2);   // 60
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
