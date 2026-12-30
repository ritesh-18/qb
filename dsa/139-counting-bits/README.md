# 139 · Counting Bits

**Topic:** bit manipulation, dynamic programming · **Asked at:** Amazon, Microsoft, Adobe, Apple, Nvidia

For every number from `0` to `n`, count how many `1` bits it has in binary (its **popcount**). Then go further: count the total without listing them, and use per-bit counting to compare many numbers at once. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 139                  # your code
npm run test:solution -- 139     # the reference solution
```

---

## L1 · Popcount of 0..n

```ts
export function countBits(n: number): number[];
```

- Return an array `ans` of length `n + 1` where `ans[i]` is the number of `1` bits in `i`.
- `n` must be a non-negative integer, at most `10^7`. Otherwise throw a `RangeError`.
- Aim for O(n) total time: reuse answers you've already computed instead of looping over the bits of each number.

```ts
countBits(2); // [0, 1, 1]
countBits(5); // [0, 1, 1, 2, 1, 2]
countBits(0); // [0]
```

## L2 · The total, for huge n

```ts
export function totalSetBits(n: number): number;
```

- Return the total number of `1` bits across all numbers from `0` to `n`, inclusive. That's `sum(countBits(n))`, but `n` can be as large as `2^40` (about 1.1 trillion), so you can't build the array or loop to `n`.
- `n` must be an integer with `0 <= n <= 2^40`. Otherwise throw a `RangeError`.
- Must run in **O(log n)** time. The tests call it 20,000 times with large values.
- Note: numbers above `2^31` don't fit in JavaScript's 32-bit bitwise operators. Use arithmetic (`Math.floor`, `%`, powers of two) for this part.

```ts
totalSetBits(5);       // 7      (0+1+1+2+1+2)
totalSetBits(7);       // 12
totalSetBits(2 ** 40); // 40 * 2^39 + 1 = 21990232555521
```

## L3 · Total Hamming distance

```ts
export function totalHammingDistance(nums: number[]): number;
```

- The **Hamming distance** between two numbers is the number of bit positions where they differ (the popcount of `a ^ b`).
- Return the sum of Hamming distances over **all pairs** `i < j`.
- Each `nums[i]` is an integer with `0 <= nums[i] <= 10^9`. Return `0` for fewer than two numbers.
- Must run in **O(32 · n)** time. The tests use 100,000 numbers, which is about 5 × 10⁹ pairs, so comparing every pair will time out.

```ts
totalHammingDistance([4, 14, 2]); // 6   (4↔14: 2, 4↔2: 2, 14↔2: 2)
totalHammingDistance([4, 14, 4]); // 4
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
