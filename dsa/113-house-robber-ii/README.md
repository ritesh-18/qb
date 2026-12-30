# 113 · House Robber II

**Topic:** 1-D dynamic programming (circular arrays), tree DP · **Asked at:** Amazon, Google, Microsoft, Uber; usually as the follow-up to House Robber

The same rule as question 112 (never take from two neighbouring houses), but now the houses stand in a **circle**, so the first and last house are neighbours. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 113                  # your code
npm run test:solution -- 113     # the reference solution
```

---

## L1 · Houses in a circle

```ts
export function robCircle(nums: number[]): number;
```

```ts
robCircle([2, 3, 2]);      // 3   (houses 0 and 2 are neighbours, so take house 1)
robCircle([1, 2, 3, 1]);   // 4   (houses 0 and 2)
robCircle([5, 1, 1, 5]);   // 6   (5 + 5 is not allowed: houses 0 and 3 touch)
```

- **Input:** `nums[i]` is the money in house `i`; house `i` is next to `i - 1` and `i + 1`, and house `0` is next to house `n - 1`. `0 <= nums.length <= 300,000`, values are non-negative numbers up to `10^9`.
- **Output:** the largest sum over a set of houses with no two neighbours.
- Edge cases: `[]` gives `0`. One house `[x]` gives `x` (a house isn't its own neighbour). Two houses are neighbours of each other, so `[a, b]` gives `max(a, b)`.
- Throw a `RangeError` if any value is negative or not a finite number.

## L2 · Linear time, constant extra space

- `robCircle` runs in **O(n) time** and **O(1) extra space**. Don't copy the array with `slice` twice: index into the original.
- The tests run 300,000 houses and expect it to finish well under 1.5 seconds.

## L3 · Houses in a binary tree

```ts
// Given (finished code in src/index.ts):
export class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
export function fromArray(values: (number | null)[]): TreeNode | null; // LeetCode level order
export function toArray(root: TreeNode | null): (number | null)[];

// You write:
export function robTree(root: TreeNode | null): number;
```

- Now the houses are the nodes of a binary tree. A parent and its direct child are neighbours. Find the largest total with no parent–child pair both robbed.
- `robTree(null)` is `0`.
- Trees can have up to 100,000 nodes and can be a chain up to 5,000 deep. Your solution must run in O(n).
- Throw a `RangeError` if a node value is negative.

```ts
robTree(fromArray([3, 2, 3, null, 3, null, 1])); // 7  (3 + 3 + 1: the root and both grandchildren)
robTree(fromArray([3, 4, 5, 1, 3, null, 1]));    // 9  (4 + 5)
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
