# 078 · Insert Interval

**Topic:** intervals · **Asked at:** Google, Meta, LinkedIn, Microsoft (calendars, booking systems, range tracking)

You have a sorted list of non-overlapping intervals. Insert a new interval so that the list stays sorted and non-overlapping, merging where needed. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 078                  # your code
npm run test:solution -- 078     # the reference solution
```

---

## L1 · Insert one interval

```ts
insert([[1, 3], [6, 9]], [2, 5]);                         // [[1, 5], [6, 9]]
insert([[1, 2], [3, 5], [6, 7], [8, 10], [12, 16]], [4, 8]); // [[1, 2], [3, 10], [12, 16]]
```

- `type Interval = [number, number]` (Given in the starter). Intervals are closed: `[start, end]` includes both ends.
- `insert(intervals: Interval[], newInterval: Interval): Interval[]`.
- `intervals` is sorted by start, and no two of its intervals overlap or touch. It may be empty.
- Return a new sorted list in the same form. Intervals that overlap **or touch** the new one merge with it (`[1, 2]` plus `[2, 4]` gives `[1, 4]`).
- If `newInterval` has `start > end`, throw a `RangeError`.
- Don't change the caller's array or its intervals.
- Aim for **O(n)**: one pass, no sorting.

| intervals | newInterval | result |
| --- | --- | --- |
| `[]` | `[5, 7]` | `[[5, 7]]` |
| `[[1, 5]]` | `[6, 8]` | `[[1, 5], [6, 8]]` |
| `[[3, 5], [8, 9]]` | `[1, 10]` | `[[1, 10]]` |

## L2 · Insert many intervals at once

- `insertMany(intervals: Interval[], newIntervals: Interval[]): Interval[]` inserts every interval in `newIntervals` into `intervals` and returns the merged result in the same form as L1.
- `intervals` follows the L1 rules (sorted, disjoint, not touching). `newIntervals` is in **any order** and its intervals may overlap each other. Any interval with `start > end` throws a `RangeError`.
- The tests insert 100,000 new intervals into a list of 100,000, with a 1.5 s limit. Calling `insert` once per new interval is O(n·m), about 10¹⁰ steps. Aim for **O(n + m log m)**: sort only the new intervals, then merge the two sorted lists in one pass.
- Don't change either input array.

## L3 · A range module

Track a set of numbers as ranges, with adds **and** removals (Google asks this one as "Range Module"). L3 uses **half-open** ranges: `[left, right)` includes `left` but not `right`, so `[1, 3)` and `[3, 5)` are adjacent and together make `[1, 5)`.

```ts
const rm = new RangeModule();
rm.addRange(10, 20);
rm.removeRange(14, 16);
rm.queryRange(10, 14); // true
rm.queryRange(13, 15); // false  (14 and 15 were removed)
rm.queryRange(16, 17); // true
rm.ranges();           // [[10, 14], [16, 20]]
```

- `addRange(left: number, right: number): void` starts tracking every number in `[left, right)`.
- `removeRange(left: number, right: number): void` stops tracking every number in `[left, right)`.
- `queryRange(left: number, right: number): boolean` returns `true` only if **every** number in `[left, right)` is tracked.
- `ranges(): Interval[]` returns the tracked ranges as sorted `[left, right]` pairs (meaning `[left, right)`), merged so none overlap or are adjacent.
- All three range methods require `left < right`, or they throw a `RangeError`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
