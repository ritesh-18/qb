# 037 · Median of Two Sorted Arrays

**Topic:** binary search (partitioning) · **Asked at:** Google, Amazon, Microsoft, Goldman Sachs, Apple. A well-known "hard" question

Find the median of two sorted arrays combined, without merging them. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 037                # your code
npm run test:solution -- 037   # the reference solution
```

---

## L1 · The median of the combined data

```ts
findMedianSortedArrays([1, 3], [2]);         // 2
findMedianSortedArrays([1, 2], [3, 4]);      // 2.5
findMedianSortedArrays([], [7]);             // 7
findMedianSortedArrays([0, 0], [0, 0]);      // 0
```

```ts
export function findMedianSortedArrays(a: number[], b: number[]): number;
```

- `a` and `b` are each sorted in ascending order. They may contain duplicates, and either one may be empty.
- The median of an odd number of values is the middle one. For an even number, it's the average of the two middle values.
- If **both** arrays are empty, throw a `RangeError`.
- Values are integers in the range ±10^6. Each array has at most 1,000,000 elements. Don't modify the inputs.

## L2 · O(log(min(m, n)))

- Merging the two arrays is O(m + n). Your solution must be **O(log(min(m, n)))**.
- The tests build two arrays of 500,000 elements each and call your function 10,000 times in under 1.5 s. Merging (even only up to the middle) would take about 5 × 10^9 steps.
- Tip: binary search on **how many elements to take from the shorter array**.

## L3 · The k-th smallest of two sorted arrays

The median is a special case of a more general question.

```ts
export function kthOfTwoSorted(a: number[], b: number[], k: number): number;

kthOfTwoSorted([2, 3, 6, 7, 9], [1, 4, 8, 10], 5);  // 6  (combined: 1 2 3 4 6 7 8 9 10)
kthOfTwoSorted([1, 2], [3, 4], 1);                 // 1
kthOfTwoSorted([1, 2], [3, 4], 4);                 // 4
```

- `k` is 1-based. If `k` is not an integer from 1 to `a.length + b.length`, throw a `RangeError`.
- It must be O(log(min(m, n))) as well. The tests run 100,000 queries on two arrays of 200,000 elements.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
