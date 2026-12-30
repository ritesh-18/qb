# 096 · Interval operations

**Topic:** sorting, sweep line, augmented trees · **Asked at:** Google, Microsoft, Amazon, Atlassian, Uber (calendars, booking systems, ad scheduling)

Calendars, meeting-room booking, on-call rotas and IP ranges are all built on intervals. Build the core interval operations: merge, insert, find free slots, and finally a tree that answers "what overlaps this range?" quickly. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 096                  # your code
npm run test:solution -- 096     # the reference solution
```

All intervals in this question are **closed**: `[start, end]` includes both ends, and `start <= end`. So `[1, 3]` and `[3, 5]` overlap at the point 3. Any interval with `start > end`, or a non-finite number (`NaN`, `Infinity`), is invalid and throws a `RangeError`.

---

## L1 · Merge overlapping intervals

```ts
mergeIntervals([[8, 10], [1, 3], [2, 6], [15, 18]]);
// [[1, 6], [8, 10], [15, 18]]

mergeIntervals([[1, 3], [3, 5]]);   // [[1, 5]]  touching intervals merge
```

- `mergeIntervals(intervals): Interval[]` returns a new list of non-overlapping intervals, sorted by start, that covers exactly the same points.
- The input can be in any order. **Don't mutate it**: callers often reuse their arrays.
- Empty input returns `[]`. Zero-length intervals like `[4, 4]` are valid.

## L2 · Insert, and find gaps in a schedule

- `insertInterval(merged, add): Interval[]`
  - `merged` is already sorted and non-overlapping (the output of `mergeIntervals`).
  - Return a new sorted, non-overlapping list with `add` merged in. Do it in **one linear pass**, without sorting again.
- `findGaps(busy, window, minLength = 0): Interval[]`
  - `busy` is a list of busy intervals in any order, possibly overlapping.
  - `window` is the range you care about, for example a working day.
  - Return the free intervals inside `window`, sorted. Busy intervals that stick out of the window are clipped to it.
  - Leave out zero-length gaps (two meetings that touch leave no gap), and gaps shorter than `minLength`.
  - A negative `minLength` throws a `RangeError`.

```ts
findGaps([[570, 600], [600, 660], [780, 840]], [540, 1020]);
// [[540, 570], [660, 780], [840, 1020]]
```

## L3 · Interval tree

Merging works for one person's calendar. A booking service with thousands of reservations needs to ask "which bookings overlap this new one?" without scanning everything.

- `new IntervalTree()`
- `insert(id: string, interval)` stores an interval under an id. A repeated id throws an `Error` whose message contains `duplicate`. An invalid interval throws `RangeError`. Different ids may have identical intervals.
- `delete(id): boolean` removes it and returns whether it existed.
- `overlapping(query): StoredInterval[]` returns every stored interval sharing at least one point with `query`, as `{ id, interval }` objects, sorted by start, then by id.
- `stabbing(point): StoredInterval[]` is the same as `overlapping([point, point])`.
- `size` (a getter) is the number of stored intervals.
- **It must stay balanced.** Inserting 20,000 intervals in sorted order and running 2,000 queries must finish well under 1.5 s. A plain binary search tree turns into a linked list on sorted input.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
