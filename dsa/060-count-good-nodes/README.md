# 060 · Count Good Nodes in Binary Tree

**Topic:** trees (DFS with state passed down) · **Asked at:** Microsoft, Amazon, Google, Meta

Count the nodes that aren't smaller than anything above them. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 060                # your code
npm run test:solution -- 060   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse, trailing nulls removed
```

## L1 · Count good nodes

```ts
export function goodNodes(root: TreeNode | null): number
```

- A node is **good** if no node on the path from the root down to it (its ancestors) has a **greater** value. Equal values are fine.
- The root is always good. An empty tree has `0` good nodes.
- Values are any integers, including negatives.

```
        3*               * = good
       / \
      1   4*             1 is smaller than 3: not good
     /   / \
    3*  1   5*           the left 3 equals the max above it (3): good
```

```ts
goodNodes(fromArray([3, 1, 4, 3, null, 1, 5]));  // 4
goodNodes(fromArray([3, 3, null, 4, 2]));        // 3
goodNodes(null);                                 // 0
```

**Constraints:** 0 to 300,000 nodes.

## L2 · O(n), no recursion

Same function. Scanning the whole path at each node is O(n · h), which is O(n²) on a chain. Pass what you need **down** the tree so each node is checked in O(1). Trees can be 100,000-node chains, so don't recurse. A 262,143-node perfect tree and 100,000-node chains must each finish in well under 1.5 s.

## L3 · Allow up to k greater ancestors

```ts
export function goodNodesWithK(root: TreeNode | null, k: number): number
```

- Count the nodes that have **at most `k`** ancestors with a **strictly greater** value. With `k = 0` this is exactly `goodNodes`.
- `k` must be a non-negative integer; otherwise throw a `RangeError`.
- Empty tree: `0`.
- Aim for **O(n log n)**. A test uses a decreasing 100,000-node chain with `k = 50,000`, where scanning the path at each node is far too slow. Don't recurse.

```ts
goodNodesWithK(fromArray([3, 1, 4, 3, null, 1, 5]), 1);  // 5: only the 1 under 4 has two greater ancestors (3, 4)
goodNodesWithK(fromArray([9, 8, 7, 6, 5, 4, 3]), 100);   // 7
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
