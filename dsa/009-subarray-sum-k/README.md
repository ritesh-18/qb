# 009 · Subarray Sum Equals K

**Pattern:** arrays & hashing (prefix sums) · **Asked at:** Meta, Google, Amazon, Microsoft, Razorpay, Goldman Sachs

Count the contiguous subarrays whose elements add up to exactly `k`. The array can contain negative numbers, which is what makes this problem interesting. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 009                  # your code
npm run test:solution -- 009     # the reference solution
```

---

## L1 · Count the subarrays

```ts
subarraySum([1, 1, 1], 2);        // 2   [1,1] at 0..1 and at 1..2
subarraySum([1, 2, 3], 3);        // 2   [1,2] and [3]
subarraySum([1, -1, 0], 0);       // 3   [1,-1], [0] and [1,-1,0]
subarraySum([], 0);               // 0   (subarrays must be non-empty)
```

```ts
export function subarraySum(nums: number[], k: number): number;
```

- A subarray is a non-empty run of **consecutive** elements `nums[i..j]`.
- Count every `(i, j)` pair whose sum is `k`. Different positions with the same values count separately.
- Values are integers in `[-10^4, 10^4]`, `k` is an integer in `[-10^9, 10^9]`, and `n` is at most `200,000`.
- Because of negative numbers, a sliding window does **not** work here. SOLUTION.md explains why.

## L2 · O(n)

- It must handle `n = 100,000` in well under 1.5 seconds. Checking every `(i, j)` pair is O(n²), about 5 billion sums, and will time out.
- The count can be larger than 2^31. For 100,000 zeros and `k = 0`, the answer is 5,000,050,000. JavaScript numbers hold it exactly; just don't use 32-bit tricks like `| 0`.

## L3 · Two classic variations

**Longest subarray with sum k.** Return the inclusive indices `[start, end]` of the **longest** subarray whose sum is `k`. If several have the same length, return the one with the smallest `start`. Return `null` if there is none.

```ts
export function longestSubarrayWithSum(nums: number[], k: number): [number, number] | null;

longestSubarrayWithSum([1, -1, 5, -2, 3], 3);   // [0, 3]   1 - 1 + 5 - 2 = 3
longestSubarrayWithSum([-2, -1, 2, 1], 1);      // [1, 2]   -1 + 2 = 1
longestSubarrayWithSum([1, 2], 10);             // null
```

**Count subarrays whose sum is divisible by k.** `k` is a positive integer; otherwise throw a `RangeError`. Zero is divisible by every `k`.

```ts
export function countSubarraysDivisibleBy(nums: number[], k: number): number;

countSubarraysDivisibleBy([4, 5, 0, -2, -3, 1], 5);   // 7
countSubarraysDivisibleBy([5], 9);                    // 0
```

Both must be O(n) and handle `n = 100,000` in well under 1.5 seconds.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
