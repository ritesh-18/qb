# 035 · Search in Rotated Sorted Array

**Topic:** binary search · **Asked at:** Amazon, Microsoft, Meta, LinkedIn, Adobe, and very often at Indian product companies

A sorted array has been rotated at an unknown point. Find a target in O(log n). Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 035                # your code
npm run test:solution -- 035   # the reference solution
```

---

## L1 · Find the target

The array was sorted in ascending order with **no duplicates**, then rotated by some unknown amount (possibly 0). Return the index of `target`, or `-1`.

```ts
searchRotated([4, 5, 6, 7, 0, 1, 2], 0);  // 4
searchRotated([4, 5, 6, 7, 0, 1, 2], 3);  // -1
searchRotated([1], 0);                    // -1
searchRotated([], 5);                     // -1
```

```ts
export function searchRotated(nums: number[], target: number): number;
```

- At most 200,000 elements. Values are integers in the range ±10^9. Don't modify `nums`.

## L2 · O(log n)

- The tests run 200,000 searches on a rotated array of 200,000 elements in under 1.5 s. A linear scan (`indexOf`) does about 2 × 10^10 comparisons.
- Any O(log n) approach is fine: one pass that decides which half is sorted, or two passes (find the rotation point as in question 034, then binary search the right part). The reference uses one pass.

## L3 · Duplicates allowed

The original sorted array **may contain duplicates**. Now just say whether the target is present.

```ts
export function searchRotatedWithDuplicates(nums: number[], target: number): boolean;

searchRotatedWithDuplicates([2, 5, 6, 0, 0, 1, 2], 0);   // true
searchRotatedWithDuplicates([2, 5, 6, 0, 0, 1, 2], 3);   // false
searchRotatedWithDuplicates([1, 0, 1, 1, 1], 0);         // true
```

- Average O(log n). The worst case (many equal values) is O(n), and that's accepted. Explain why.
- An empty array returns `false`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
