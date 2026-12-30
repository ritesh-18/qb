# 138 · Single Number

**Topic:** bit manipulation · **Asked at:** Amazon, Google, Microsoft, Apple, Paytm

Every number in an array appears a fixed number of times, except one (or two) that appear only once. Find the odd one out using bit tricks, without a hash map. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 138                  # your code
npm run test:solution -- 138     # the reference solution
```

**Input:** `nums`, an array of **32-bit signed integers** (from `-2^31` to `2^31 - 1`). Negative numbers are common in the tests.
**Output:** the unique number (L1, L2) or the pair of unique numbers (L3).
**Constraints:** `0 <= nums.length <= 300,000`. You may assume the input follows the stated pattern (you don't need to detect inputs that break it), except for the length checks below.

---

## L1 · Everything else appears twice

```ts
export function singleNumber(nums: number[]): number;
```

- Every number appears exactly twice except one, which appears once. Return that one.
- Empty input throws a `RangeError`.
- Aim for O(n) time and **O(1) extra space**: no `Map`, no `Set`, no sorting a copy.

```ts
singleNumber([2, 2, 1]);       // 1
singleNumber([4, 1, 2, 1, 2]); // 4
singleNumber([-7]);            // -7
```

## L2 · Everything else appears three times

```ts
export function singleNumberII(nums: number[]): number;
```

- Every number appears exactly **three** times except one, which appears once. Return it.
- XOR alone doesn't work any more (`x ^ x ^ x === x`).
- Must run in **O(n) time and O(1) extra space**. The tests use 300,000 numbers, including negative ones and the 32-bit extremes. Return a normal signed number, so `-5` comes back as `-5`, not as `4294967291`.
- Empty input throws a `RangeError`.

```ts
singleNumberII([2, 2, 3, 2]);              // 3
singleNumberII([0, 1, 0, 1, 0, 1, 99]);    // 99
singleNumberII([-2, -2, 1, 1, -3, 1, -2]); // -3
```

## L3 · Two numbers appear once

```ts
export function singleNumberIII(nums: number[]): [number, number];
```

- Every number appears exactly twice except **two different** numbers, which appear once each. Return both, **smallest first**.
- If `nums.length < 2`, throw a `RangeError`.
- Must run in O(n) time and O(1) extra space.

```ts
singleNumberIII([1, 2, 1, 3, 2, 5]); // [3, 5]
singleNumberIII([-1, 0]);            // [-1, 0]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
