# 077 · Merge Intervals

**Topic:** intervals · **Asked at:** Google, Meta, Amazon, Microsoft, Atlassian (calendar free/busy, log time ranges, IP ranges)

Given a list of intervals, merge every group of overlapping intervals into one and return the result in order. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 077                  # your code
npm run test:solution -- 077     # the reference solution
```

---

## L1 · Merge overlapping intervals

```ts
merge([[1, 3], [8, 10], [2, 6], [15, 18]]); // [[1, 6], [8, 10], [15, 18]]
merge([[1, 4], [4, 5]]);                    // [[1, 5]]   touching intervals merge
```

- `type Interval = [number, number]` (Given in the starter). `[start, end]` is closed: it includes both ends.
- `merge(intervals: Interval[]): Interval[]`.
- The input is in **any order**. The output is sorted by start, and no two output intervals overlap or touch.
- Two intervals overlap when one starts at or before the other ends. `[1, 4]` and `[4, 5]` touch, so they merge into `[1, 5]`.
- A single-point interval like `[2, 2]` is valid. An interval with `start > end` is invalid: throw a `RangeError`.
- An empty list returns `[]`.
- Don't change the caller's array or the intervals inside it. Return new arrays.

| intervals | result |
| --- | --- |
| `[[1, 3], [8, 10], [2, 6], [15, 18]]` | `[[1, 6], [8, 10], [15, 18]]` |
| `[[1, 10], [2, 3], [4, 5]]` | `[[1, 10]]` (contained intervals) |
| `[[5, 5]]` | `[[5, 5]]` |

## L2 · O(n log n)

- The tests merge 200,000 intervals with a 1.5 s limit.
- Aim for **O(n log n)**: sort once by start, then one pass. Repeatedly scanning for any pair that overlaps (O(n²) or worse) is far too slow.

## L3 · Interval list intersections

A common follow-up: two people's free-time lists, each already sorted and merged. When are they both free?

```ts
intervalIntersection(
  [[0, 2], [5, 10], [13, 23], [24, 25]],
  [[1, 5], [8, 12], [15, 24], [25, 26]],
);
// [[1, 2], [5, 5], [8, 10], [15, 23], [24, 24], [25, 25]]
```

- `intervalIntersection(a: Interval[], b: Interval[]): Interval[]`.
- Each input list is sorted by start and its intervals don't overlap or touch each other. Either list may be empty.
- Return every non-empty intersection, sorted by start. Intervals that share just one point produce a single-point interval such as `[5, 5]`.
- Aim for **O(a.length + b.length)** with two pointers.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
