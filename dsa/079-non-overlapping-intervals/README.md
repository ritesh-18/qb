# 079 · Non-overlapping Intervals

**Topic:** intervals (greedy) · **Asked at:** Amazon, Google, Meta, Bloomberg (scheduling the most jobs, booking the most talks)

Given a list of intervals, remove as few as possible so that none of the remaining intervals overlap. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 079                  # your code
npm run test:solution -- 079     # the reference solution
```

---

## L1 · Fewest removals

```ts
eraseOverlapIntervals([[1, 2], [2, 3], [3, 4], [1, 3]]); // 1   remove [1, 3]
eraseOverlapIntervals([[1, 2], [1, 2], [1, 2]]);         // 2
eraseOverlapIntervals([[1, 2], [2, 3]]);                 // 0   touching is fine
```

- `type Interval = [number, number]` (Given in the starter).
- `eraseOverlapIntervals(intervals: Interval[]): number` returns the minimum number of intervals to remove.
- In this question intervals are **half-open**: `[1, 2]` and `[2, 3]` only touch, and do **not** overlap. Two intervals overlap when each one starts before the other ends.
- Every interval must have `start < end`, or the function throws a `RangeError`.
- The input is in any order. An empty list returns `0`. Don't change the caller's array.

## L2 · O(n log n)

- The tests use 200,000 intervals with a 1.5 s limit.
- Aim for **O(n log n)**. Trying subsets is exponential, and a dynamic programming answer that compares every pair is O(n²), which is too slow here.
- Hint: think about which interval you should keep first if you want to fit in as many as possible.

## L3 · Show your answer, and burst the balloons

- `maxNonOverlappingSet(intervals: Interval[]): number[]` returns the **indexes** (into `intervals`) of a largest possible set of non-overlapping intervals, sorted ascending. Any largest set is accepted. Same validation as L1. Its length is `intervals.length - eraseOverlapIntervals(intervals)`.
- `findMinArrowShots(points: Interval[]): number`: each `[xStart, xEnd]` is a balloon stretched along the x-axis. An arrow shot straight up at position `x` bursts every balloon with `xStart <= x <= xEnd` (here the ends **count**, so balloons that only touch can share one arrow). Return the minimum number of arrows that burst every balloon. Balloons may have `xStart === xEnd`; `xStart > xEnd` throws a `RangeError`.

```ts
maxNonOverlappingSet([[1, 2], [2, 3], [3, 4], [1, 3]]); // [0, 1, 2]
findMinArrowShots([[10, 16], [2, 8], [1, 6], [7, 12]]);  // 2   (arrows at x = 6 and x = 12)
findMinArrowShots([[1, 2], [2, 3], [3, 4], [4, 5]]);     // 2   (x = 2 and x = 4)
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
