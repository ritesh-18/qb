# 068 · Path Sum II

**Topic:** trees (DFS, backtracking, prefix sums) · **Asked at:** Amazon, Meta, Microsoft, Bloomberg, Adobe

List every root-to-leaf path whose values add up to a target. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 068                # your code
npm run test:solution -- 068   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse
```

## L1 · All root-to-leaf paths with sum = target

```ts
export function pathSum(root: TreeNode | null, target: number): number[][]
```

- A path starts at the **root** and ends at a **leaf** (a node with no children). Each path is the list of values from root to leaf.
- Return all matching paths **in left-to-right order** of their leaves (the order a DFS visiting left before right finds them).
- An empty tree returns `[]`, even for `target = 0`.
- Values and the target can be negative or zero; values can repeat.

```ts
const root = fromArray([5, 4, 8, 11, null, 13, 4, 7, 2, null, null, 5, 1]);
//          5
//         / \
//        4   8
//       /   / \
//      11  13  4
//     /  \    / \
//    7    2  5   1
pathSum(root, 22);  // [[5, 4, 11, 2], [5, 8, 4, 5]]
```

## L2 · O(n + output), and no recursion

Same function, two harder constraints:

- **Copy only what you return.** Building a new array at every node, or at every leaf, costs O(n · h). The time must be O(n + total length of the returned paths). The test uses a 200,000-node "comb" with 100,000 leaves at depths 1 to 100,000, where only one path matches.
- **Deep trees.** A path can be 100,000 nodes long, so use an explicit stack, not recursion.

## L3 · Count downward paths that start and end anywhere

The classic follow-up (Path Sum III):

```ts
export function countPathSums(root: TreeNode | null, target: number): number
```

Count the paths that go **downward** (each step from a parent to a child) whose values add up to `target`. A path can start at **any** node and end at **any** node below it (or at the same node). It does not have to start at the root or end at a leaf.

- Must be O(n): a 100,000-deep chain of zeros with `target = 0` has 5,000,050,000 matching paths, and the answer must come back in well under 1.5 s. Enumerating paths one by one is far too slow.
- No recursion (deep trees again).

```ts
countPathSums(fromArray([10, 5, -3, 3, 2, null, 11, 3, -2, null, 1]), 8);  // 3
// 5 → 3, 5 → 2 → 1, -3 → 11
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
