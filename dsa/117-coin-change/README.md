# 117 · Coin Change

**Topic:** 1-D dynamic programming (unbounded knapsack) · **Asked at:** Amazon, Google, Microsoft, Goldman Sachs, PayPal, Razorpay

You have coins of some denominations, with an unlimited supply of each. Find the fewest coins that add up to an exact amount. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 117                  # your code
npm run test:solution -- 117     # the reference solution
```

---

## L1 · Fewest coins

```ts
export function coinChange(coins: number[], amount: number): number;
```

```ts
coinChange([1, 2, 5], 11);  // 3    (5 + 5 + 1)
coinChange([1, 3, 4], 6);   // 2    (3 + 3; taking the 4 first gives 4 + 1 + 1)
coinChange([2], 3);         // -1   (impossible)
coinChange([1], 0);         // 0
```

- **Input:** `coins` is a list of positive integers (it may be empty and may contain duplicates, which you should ignore). `amount` is a non-negative integer.
- **Output:** the minimum number of coins whose values sum to exactly `amount`, or `-1` if no combination works. `amount = 0` needs `0` coins.
- Throw a `RangeError` if any coin is not a positive integer, or `amount` is negative or not an integer.

## L2 · O(amount × coins)

- Trying every combination is exponential. Your solution must run in **O(amount × k)** time, where `k` is the number of distinct coins, and O(amount) space.
- The tests use `amount = 100,000` with 50 coin types and expect it to finish well under 1.5 seconds.

## L3 · Which coins, and how many combinations

```ts
export function coinChangePlan(coins: number[], amount: number): number[] | null;
export function countCombinations(coins: number[], amount: number): number;
```

- `coinChangePlan` returns the coins of **one optimal plan**, sorted **largest first**, or `null` if the amount can't be made. `amount = 0` returns `[]`. If there are several optimal plans, any one is accepted (the README examples have only one).
- `countCombinations` returns the number of different **combinations** that make `amount`, where order does **not** matter (`1 + 2` and `2 + 1` are the same combination). `amount = 0` gives `1` (use no coins). Duplicate coin values are ignored. Tests keep the answer within the safe-integer range.
- Both validate their input like L1.

```ts
coinChangePlan([1, 2, 5], 11);      // [5, 5, 1]
countCombinations([1, 2, 5], 5);    // 4   (5 · 2+2+1 · 2+1+1+1 · 1+1+1+1+1)
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
