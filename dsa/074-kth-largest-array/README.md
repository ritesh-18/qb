# 074 · Kth Largest Element in an Array

**Topic:** heap / quickselect · **Asked at:** Meta, Amazon, Microsoft, LinkedIn (one of the most frequently asked array questions)

Given an unsorted array of numbers, return the k-th largest value. Duplicates count: in `[3, 3, 1]` the 2nd largest is `3`. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 074                  # your code
npm run test:solution -- 074     # the reference solution
```

---

## L1 · The k-th largest value

```ts
findKthLargest([3, 2, 1, 5, 6, 4], 2);          // 5
findKthLargest([3, 2, 3, 1, 2, 4, 5, 5, 6], 4); // 4
```

- `findKthLargest(nums: number[], k: number): number`.
- `k` must be an integer with `1 <= k <= nums.length`, or the function throws a `RangeError` (so an empty array always throws).
- Values can be negative and can repeat. Each copy counts as a separate element.
- **Don't change the caller's array.** If your algorithm works in place, work on a copy.

| nums | k | result |
| --- | --- | --- |
| `[3, 2, 1, 5, 6, 4]` | `2` | `5` |
| `[7]` | `1` | `7` |
| `[-1, -1, -2]` | `3` | `-2` |

## L2 · Average O(n), with no bad inputs

- Aim for **O(n) average time** using quickselect (partition around a pivot, then continue on one side only). An O(n log k) heap is also fine.
- The tests use 200,000 numbers with a 1.5 s limit, on three kinds of input that each break a common shortcut:
  - random values with `k = n / 2` (a scan-k-times approach is O(n·k));
  - **all values equal** (a two-way partition puts everything on one side and becomes O(n²));
  - **already sorted** input (always picking the first or last element as the pivot becomes O(n²)).
- Hint: choose the pivot at random, and partition into three groups: greater than, equal to, and less than the pivot.

## L3 · Variants interviewers ask next

- `kthLargestDistinct(nums: number[], k: number): number | undefined` returns the k-th largest **distinct** value (`[3, 3, 1]` with k = 2 gives `1`). Return `undefined` if there are fewer than `k` distinct values. `k` must be an integer `>= 1`, or throw a `RangeError`.
- `kLargest(nums: number[], k: number): number[]` returns the `k` largest values (duplicates count), **largest first**. `k` must be an integer from `0` to `nums.length`, or throw a `RangeError`.

```ts
kthLargestDistinct([5, 5, 4, 4, 3], 2); // 4
kLargest([1, 9, 3, 9, 4], 3);           // [9, 9, 4]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
