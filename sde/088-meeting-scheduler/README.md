# 088 · Meeting room scheduler

**Topic:** LLD, intervals, sweep line · **Asked at:** Google, Microsoft, Amazon, Atlassian, Uber

Build a meeting room booking service: book rooms without double-booking, find times when everyone is free, and handle recurring meetings. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 088                # your code
npm run test:solution -- 088   # the reference solution
```

All times are numbers (the tests use minutes). Every interval is **half-open**, `[start, end)`: a meeting ending at 600 does **not** clash with one starting at 600. An interval with `start >= end` (or a non-finite value) throws `RangeError`.

---

## L1 · Book rooms without overlap

```ts
const s = new MeetingScheduler();
s.addRoom('everest');
s.book({ id: 'a', roomId: 'everest', start: 540, end: 600, attendees: ['ana'] });
s.book({ id: 'b', roomId: 'everest', start: 570, end: 630 });   // throws ConflictError
s.book({ id: 'c', roomId: 'everest', start: 600, end: 660 });   // fine: back to back
s.findRoom(570, 630);                                           // null (only one room, and it's busy)
```

- `addRoom(roomId)`. Adding an existing room throws an `Error` containing `already exists`.
- `book({ id, roomId, start, end, attendees? })` returns the `Booking` (`attendees` defaults to `[]`).
  - Unknown room: `Error` containing `unknown room`. An id that's already used: `Error` containing `duplicate`.
  - Overlap with a booking in the same room: throw `ConflictError` (exported). Its `conflictWith` field is the id of the clashing booking, and its message is `conflicts with booking <id>`.
- `cancel(id)` returns `true` if it removed something.
- `bookings(roomId)` returns copies of the room's bookings, sorted by start time.
- `findRoom(start, end)` returns the first room (in the order rooms were added) that's free for the whole interval, or `null`.

## L2 · Free slots for a group

- Export `mergeIntervals(intervals)`: sort by start and merge intervals that overlap **or touch**. Returns new objects.
- `freeSlots(attendees, window, minDuration)` returns the gaps inside `window` when **none** of the listed attendees is in any meeting (in any room), keeping only gaps of at least `minDuration`.
  - Meetings that stick out of the window are clipped to it.
  - Results are sorted and don't overlap.
  - `minDuration` must be > 0, and `window` must be a valid interval, or `RangeError`.

## L3 · Recurring meetings and minimum rooms

- `bookRecurring({ id, roomId, start, end, everyMs, count, skip? })` books `count` occurrences. Occurrence `i` starts at `start + i * everyMs`, has the id `` `${id}#${i}` ``, and is left out if `i` is in `skip` (an exception, like a holiday).
  - **All or nothing:** if any occurrence clashes, throw `ConflictError` and book nothing.
  - `count` must be an integer ≥ 1, and `everyMs` must be at least the meeting length (or occurrences would overlap each other), otherwise `RangeError`.
  - Returns the booked occurrences in order.
- `cancelOccurrence(seriesId, index)` cancels one occurrence and returns `true`, or `false` if it doesn't exist (unknown series, skipped, or already cancelled).
- `cancel(seriesId)` cancels every remaining occurrence of the series.
- Export `minRooms(intervals)`: the minimum number of rooms needed to hold all the meetings, which is the largest number of meetings happening at the same moment. A room freed at time `t` can be reused by a meeting starting at `t`. Invalid intervals throw `RangeError`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
