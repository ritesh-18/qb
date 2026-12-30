# 040 · Split Array Largest Sum

**Topic:** binary search on the answer · **Asked at:** Google, Amazon, Meta, Bloomberg. A favourite "hard" for SDE-2 loops

Cut an array into k contiguous pieces so that the heaviest piece is as light as possible. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 040                # your code
npm run test:solution -- 040   # the reference solution
```

---

## L1 · The smallest possible largest sum

Split `nums` into **exactly `k` non-empty contiguous subarrays**. Among all ways to do it, return the smallest possible value of the **largest subarray sum**.

```ts
splitArray([7, 2, 5, 10, 8], 2);   // 18   → [7, 2, 5] [10, 8]
splitArray([1, 2, 3, 4, 5], 2);    // 9    → [1, 2, 3] [4, 5]
splitArray([1, 4, 4], 3);          // 4    → [1] [4] [4]
```

```ts
export function splitArray(nums: number[], k: number): number;
```

- Values are integers from 0 to 10^6 (zeros are allowed). At most 100,000 elements.
- `k` is an integer with `1 <= k <= nums.length`. Otherwise (including an empty `nums`), throw a `RangeError`.

## L2 · O(n log(sum))

- A dynamic-programming solution over (position, pieces) is O(k · n²). With n = 100,000 it won't finish.
- Your solution must be **O(n log(sum))**. The tests use 100,000 elements and several values of k, each in well under 1.5 s.

## L3 · Return the pieces

```ts
export function splitArrayParts(nums: number[], k: number): number[][];

splitArrayParts([7, 2, 5, 10, 8], 2);   // [[7, 2, 5], [10, 8]]
splitArrayParts([1, 2, 3], 3);          // [[1], [2], [3]]
```

- Return **exactly `k`** non-empty arrays that, joined together, give back `nums` in order, and whose largest sum equals `splitArray(nums, k)`.
- When several splits are optimal, any of them is accepted. The tests check these properties, not one particular answer.
- Same `RangeError` rules as L1. Must also be O(n log(sum)).

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
