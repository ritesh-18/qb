# 080 · Meeting Rooms II

**Topic:** intervals (sweep / heap) · **Asked at:** Google, Meta, Amazon, Uber, Microsoft (very common for calendar and booking teams)

Given a day's meetings, find how many meeting rooms you need so that every meeting gets a room. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 080                  # your code
npm run test:solution -- 080     # the reference solution
```

---

## L1 · Can one person attend everything, and how many rooms?

```ts
canAttendMeetings([[0, 30], [5, 10], [15, 20]]); // false
canAttendMeetings([[7, 10], [2, 4]]);            // true

minMeetingRooms([[0, 30], [5, 10], [15, 20]]);   // 2
minMeetingRooms([[1, 5], [5, 10]]);              // 1   the room frees up at 5
```

- `type Interval = [number, number]` (Given in the starter). A meeting `[start, end]` is **half-open**: it uses the room from `start` up to, but not including, `end`. So a meeting ending at 5 and one starting at 5 can share a room.
- `canAttendMeetings(intervals: Interval[]): boolean` returns `true` if no two meetings overlap.
- `minMeetingRooms(intervals: Interval[]): number` returns the minimum number of rooms so that no room has two overlapping meetings.
- Every meeting must have `start < end`, or both functions throw a `RangeError`.
- The input is in any order and may be empty (`true` and `0`). Don't change the caller's array.

## L2 · O(n log n)

- The tests use 200,000 meetings with a 1.5 s limit.
- Aim for **O(n log n)**. Checking every meeting against every other (O(n²)) is far too slow.
- Two classic ways: a min-heap of end times, or sorting all starts and all ends separately and sweeping through them.

## L3 · Assign the rooms

The calendar app has to say *which* room each meeting goes in.

```ts
assignRooms([[0, 30], [5, 10], [15, 20], [10, 12]]);
// [0, 1, 1, 1]
```

- `assignRooms(intervals: Interval[]): number[]` returns, for each meeting in input order, the number of its room. Rooms are numbered `0, 1, 2, …`.
- Process meetings in order of start time; if two start at the same time, the one that comes first in `intervals` goes first.
- Each meeting takes the **lowest-numbered room that is free** at its start time (a room is free if its last meeting ended at or before this start). Open a new room only when none is free.
- The number of different rooms used must equal `minMeetingRooms(intervals)`.
- Same validation as L1.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
