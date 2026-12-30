# 112 · House Robber

**Topic:** 1-D dynamic programming · **Asked at:** Amazon, Google, Microsoft, Flipkart, and as a DP warm-up in most product-company loops

Houses stand in a row, each holding some amount of money. You may take money from any houses you like, but never from two houses that are next to each other (their alarms are linked). Find the largest total you can take. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 112                  # your code
npm run test:solution -- 112     # the reference solution
```

---

## L1 · The best total

```ts
export function rob(nums: number[]): number;
```

```ts
rob([1, 2, 3, 1]);     // 4   (houses 0 and 2: 1 + 3)
rob([2, 7, 9, 3, 1]);  // 12  (houses 0, 2 and 4: 2 + 9 + 1)
rob([]);               // 0
```

- **Input:** `nums[i]` is the money in house `i`. `0 <= nums.length <= 300,000`, and each value is a non-negative number up to `10^9`.
- **Output:** the maximum sum over any set of houses where no two chosen houses have adjacent indices.
- An empty street gives `0`. Robbing nothing is always allowed.
- If any value is negative (or not a finite number), throw a `RangeError`.

## L2 · Linear time, constant extra space

- `rob` must run in **O(n) time** and use **O(1) extra space** (no array of size `n`).
- The tests check a street of 300,000 houses in well under 1.5 seconds. Trying every subset is O(2^n) and won't finish; plain recursion without a cache is just as slow.

## L3 · Which houses?

```ts
export function robWithPlan(nums: number[]): { total: number; houses: number[] };
```

- Return the best `total` **and** the indices of the houses to rob, in **increasing** order.
- The houses must be valid (no two adjacent) and their values must add up to `total`, which must be the maximum.
- If several plans reach the maximum, any of them is accepted. The one exception the tests pin down: for `[2, 7, 9, 3, 1]` return `[0, 2, 4]` (it is the only best plan), and for `[5, 1, 1, 5, 1, 1, 5]` return `[0, 3, 6]` (also unique).
- Same validation as L1. An empty street gives `{ total: 0, houses: [] }`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
