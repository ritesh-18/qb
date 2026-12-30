# 038 · Find First and Last Position of Element in Sorted Array

**Topic:** binary search (lower and upper bound) · **Asked at:** Meta, Amazon, Google, LinkedIn, Uber

In a sorted array with duplicates, find where a run of equal values starts and ends. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 038                # your code
npm run test:solution -- 038   # the reference solution
```

---

## L1 · First and last index

```ts
searchRange([5, 7, 7, 8, 8, 10], 8);   // [3, 4]
searchRange([5, 7, 7, 8, 8, 10], 6);   // [-1, -1]
searchRange([], 0);                    // [-1, -1]
searchRange([2, 2, 2], 2);             // [0, 2]
```

```ts
export function searchRange(nums: number[], target: number): [number, number];
```

- `nums` is sorted in ascending order and may contain duplicates. It may be empty.
- Return `[first, last]`, the first and last index holding `target`, or `[-1, -1]` if it isn't there.
- Values are integers in the range ±10^9. At most 200,000 elements. Don't modify `nums`.

## L2 · O(log n), even with long runs

- `searchRange` must be **O(log n)**, including when the target appears 100,000 times.
- A common wrong answer finds any copy with binary search and then walks left and right. That's O(n) when the run is long. The tests call `searchRange` 100,000 times on an array where one value fills half of the 200,000 slots, in under 1.5 s.

## L3 · Count values in a range

```ts
export function countInRange(nums: number[], lo: number, hi: number): number;

countInRange([1, 2, 2, 3, 5, 8, 8, 8], 2, 5);   // 4  (2, 2, 3, 5)
countInRange([1, 2, 2, 3, 5, 8, 8, 8], 6, 7);   // 0
countInRange([1, 2, 2, 3, 5, 8, 8, 8], 8, 8);   // 3  (how many 8s)
```

- Return how many elements `x` satisfy `lo <= x <= hi`. Both ends are inclusive.
- If `lo > hi`, throw a `RangeError`.
- O(log n). The tests run 100,000 range counts on 200,000 elements.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
