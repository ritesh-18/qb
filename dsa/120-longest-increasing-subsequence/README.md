# 120 · Longest Increasing Subsequence

**Topic:** dynamic programming + binary search · **Asked at:** Google, Amazon, Microsoft, Meta, Goldman Sachs

Given an array of numbers, find the length of the longest subsequence whose values are **strictly increasing**. A subsequence keeps the original order but may skip elements. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 120                  # your code
npm run test:solution -- 120     # the reference solution
```

---

## L1 · The length

```ts
export function lengthOfLIS(nums: number[]): number;
```

```ts
lengthOfLIS([10, 9, 2, 5, 3, 7, 101, 18]);  // 4   (for example 2, 3, 7, 18)
lengthOfLIS([0, 1, 0, 3, 2, 3]);            // 4   (0, 1, 2, 3)
lengthOfLIS([7, 7, 7, 7]);                  // 1   (equal values don't count as increasing)
lengthOfLIS([]);                            // 0
```

- **Input:** an array of finite numbers (negatives allowed), up to 200,000 elements.
- **Output:** the length of the longest subsequence `nums[i1] < nums[i2] < … < nums[ik]` with `i1 < i2 < … < ik`.
- Strict: equal values can't both be in the subsequence.

## L2 · O(n log n)

- The classic DP is O(n²): for each element, look back at every earlier one. With 200,000 elements that's 2 × 10^10 steps.
- Reach **O(n log n)**. The tests run 200,000 elements and expect well under 1.5 seconds.

## L3 · The subsequence itself, and how many there are

```ts
export function longestIncreasingSubsequence(nums: number[]): number[];
export function countLIS(nums: number[]): number;
```

- `longestIncreasingSubsequence` returns the **values** of one longest strictly increasing subsequence, in order. Any longest one is accepted. Must stay **O(n log n)**: the tests use 100,000 elements. Empty input returns `[]`.
- `countLIS` returns how many longest increasing subsequences there are, counted by **index positions** (two subsequences with the same values at different positions count separately). Empty input returns `0`. O(n²) is fine here: inputs go up to 2,000 elements, and the tests keep the count within the safe-integer range.

```ts
longestIncreasingSubsequence([3, 1, 2]);  // [1, 2]
countLIS([1, 3, 5, 4, 7]);                // 2   (1,3,4,7 and 1,3,5,7)
countLIS([2, 2, 2, 2, 2]);                // 5   (each single element)
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
