# 118 · Maximum Product Subarray

**Topic:** 1-D dynamic programming (Kadane's algorithm variant) · **Asked at:** Amazon, Microsoft, LinkedIn, Google, Adobe

Given a non-empty array of numbers, find the contiguous subarray whose elements multiply to the largest product. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 118                  # your code
npm run test:solution -- 118     # the reference solution
```

---

## L1 · The largest product

```ts
export function maxProduct(nums: number[]): number;
```

```ts
maxProduct([2, 3, -2, 4]);   // 6    ([2, 3])
maxProduct([-2, 3, -4]);     // 24   (the whole array: two negatives cancel)
maxProduct([-2, 0, -1]);     // 0    ([0])
maxProduct([-5]);            // -5   (the subarray must contain at least one element)
```

- **Input:** a non-empty array of finite numbers (negatives, zeros and fractions allowed), up to 200,000 elements.
- **Output:** the maximum, over all non-empty contiguous subarrays, of the product of their elements.
- Return `0`, never `-0` (JavaScript has both, and `Object.is(-0, 0)` is false, which is how the tests compare).
- Throw a `RangeError` for an empty array or a non-finite value.
- Products in the tests are exact in floating point (powers of two, or small integers).

## L2 · Linear time, constant space

- **O(n) time and O(1) extra space**: one pass over the array. Checking every subarray is O(n²), far too slow for 200,000 elements; the tests expect well under 1.5 seconds.

## L3 · Where is it?

```ts
export function maxProductSubarray(nums: number[]): { product: number; start: number; end: number };
```

- Return the best `product` and the **inclusive** indices `start..end` of a subarray that achieves it. If several subarrays tie, any one is accepted, as long as multiplying `nums[start..end]` gives exactly `product`.
- Same input rules and validation as L1. Still O(n).

```ts
maxProductSubarray([2, 3, -2, 4]);  // { product: 6, start: 0, end: 1 }
maxProductSubarray([-2, 3, -4]);    // { product: 24, start: 0, end: 2 }
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
