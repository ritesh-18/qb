# 064 · Binary Tree Maximum Path Sum

**Topic:** trees (post-order DFS, "return one thing, record another") · **Asked at:** Google, Meta, Amazon, Microsoft, DoorDash; one of the most common "hard" tree questions

Find the path through a binary tree whose values add up to the most. A path can start and end anywhere. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 064                # your code
npm run test:solution -- 064   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse
```

## L1 · Maximum path sum

```ts
export function maxPathSum(root: TreeNode | null): number
```

A **path** is a sequence of nodes where each pair of neighbours is a parent and child, and no node appears twice. It has **at least one node**, and it does not have to pass through the root. A path can go up and then down, so it bends at most once; it can never fork.

- Return the largest sum of the values on any path.
- Values can be negative, zero or positive (up to about ±1e9; sums stay well inside safe integers).
- Throw a `RangeError` if the tree is empty.

```ts
maxPathSum(fromArray([1, 2, 3]));                        // 6   (2 → 1 → 3)
maxPathSum(fromArray([-10, 9, 20, null, null, 15, 7]));  // 42  (15 → 20 → 7)
maxPathSum(fromArray([-2, -1, -3]));                     // -1  (just the node -1)
```

## L2 · O(n), and no recursion

Same function. Visit each node a constant number of times (O(n)); a random 200,000-node tree must finish well under 1.5 s. The tree can also be a chain **100,000 nodes deep**, which overflows the call stack if you recurse, so process the nodes iteratively (for example, build a post-order list with an explicit stack first).

## L3 · Return the path

```ts
export function maxPathNodes(root: TreeNode | null): TreeNode[]
```

Return the nodes of **one** path with the maximum sum, in order from one end to the other (either direction is accepted). The tests check that consecutive nodes are parent and child, that no node repeats, and that the sum equals the maximum. Same rules as L2: O(n), deep trees, `RangeError` when empty.

```ts
const root = fromArray([-10, 9, 20, null, null, 15, 7]);
maxPathNodes(root).map((n) => n.val);  // [15, 20, 7]  (or [7, 20, 15])
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
