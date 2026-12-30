# 130 · Burst Balloons

**Topic:** interval dynamic programming · **Asked at:** Google, Amazon, Microsoft, and hard DP rounds in general

A row of balloons each carries a number. When you burst a balloon, you earn `left × it × right`, where `left` and `right` are its **current** neighbours (balloons already burst are gone, and a missing neighbour at either end counts as 1). Burst all of them in the best order. Then make it fast, then print the order. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 130                # your code
npm run test:solution -- 130   # the reference solution
```

---

## L1 · Maximum coins

```ts
export function maxCoins(nums: number[]): number;
```

- `nums[i]` is a non-negative integer (0 to 100). Burst every balloon, one at a time, in any order you choose. Return the most coins you can collect.
- Bursting balloon `i` earns `L × nums[i] × R`, where `L` is the value of the nearest balloon still present on its left (or 1 if none) and `R` likewise on its right.
- An empty array returns 0. A single balloon `x` returns `x`.
- Throw a `RangeError` if a value is negative or not an integer.

```ts
maxCoins([3, 1, 5, 8]); // 167
// burst 1: 3*1*5 = 15   → [3, 5, 8]
// burst 5: 3*5*8 = 120  → [3, 8]
// burst 3: 1*3*8 = 24   → [8]
// burst 8: 1*8*1 = 8    → total 167
```

## L2 · Up to 400 balloons

Same function, harder limits:

- Up to **400 balloons**, well under 1.5 s. Trying every order (`n!`) is impossible, and even memoising on "which balloons are left" (`2^n` states) is far too big.
- Aim for O(n³) time and O(n²) memory. The answer fits easily in a `number` (at most `400 × 100³`).

## L3 · The order to burst them

```ts
export function burstOrder(nums: number[]): number[];
```

- Return the indices of `nums` (0-based, positions in the **original** array) in the order you would burst them. It must be a permutation of `0 .. n-1`, and bursting in that order must earn exactly `maxCoins(nums)`.
- If several orders are optimal, any is accepted. An empty array returns `[]`.
- Must handle 400 balloons quickly.

```ts
burstOrder([3, 1, 5, 8]); // e.g. [1, 2, 0, 3]  (the order in the L1 example)
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
