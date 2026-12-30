# 088 · Meeting room scheduler: Solution and analysis

## Why interviewers ask this

- **Interval problems are among the most common in interviews**, and this question packs three of them: overlap checks, merging intervals, and the "minimum meeting rooms" sweep (LeetCode 252, 56 and 253).
- **It's a real product.** Google Calendar, Outlook's room finder and office booking tools (Microsoft Places, Robin, Envoy) do exactly this: check conflicts, suggest times when everyone is free, handle recurring meetings with exceptions.
- **The LLD part tests judgement.** Where do bookings live (per room)? How do you make a recurring booking atomic? How do you represent exceptions? Clean answers to these matter more than clever code.

**At SDE-2 level, they expect you to:** get half-open intervals right without being reminded, write the merge-and-scan for free slots, explain the sweep line for minimum rooms, and design recurring meetings sensibly, including how real calendars store them.

## The key idea

**Two intervals overlap if each starts before the other ends.**

```
 overlaps(a, b) = a.start < b.end && b.start < a.end

 a: [540 ─────── 600)
 b:              [600 ─── 660)     600 < 600 is false → no overlap (back to back is fine)
 c:        [570 ─────── 630)       overlaps a
```

**Free slots = gaps between merged busy intervals.**

```
 window          [540 ───────────────────────────────── 780)
 ana, ben        [540 ── 600)
 ben                          [630 ─── 690)
 cy                                 [660 ─── 720)
 merged busy     [540 ── 600)  [630 ──────── 720)
 free (≥30)                600─630               720 ─── 780
```

**Minimum rooms = peak overlap, found with a sweep line.**

```
 events sorted by time (ends before starts at the same time):
   0:+1  5:+1  10:-1  15:+1  20:-1  30:-1
 running count: 1  2  1  2  1  0     → peak 2 → 2 rooms
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | rooms, bookings, conflicts | Bookings stored per room, sorted by start. Half-open intervals. A typed `ConflictError` that names the clashing booking. |
| L2 | free slots for a group | Collect the attendees' meetings from all rooms, clip to the window, merge, then scan the gaps. |
| L3 | recurring meetings, minimum rooms | Expand occurrences, check them all, then insert them all (atomic). A series map links the parent id to its occurrences. Sweep line for `minRooms`. |

### Why half-open intervals?

With closed intervals `[540, 600]`, a 9:00–10:00 and a 10:00–11:00 meeting would clash at exactly 10:00, which no user expects. Half-open intervals also make durations simple (`end - start`) and let adjacent intervals tile a day with no gaps or overlaps. Most calendar and time-series systems use them.

### Why ends before starts in the sweep?

If a meeting ends at 10 and another starts at 10, they can share a room. Sorting `-1` events before `+1` events at the same time makes the count drop before it rises, so the peak is correct.

### Recurring meetings: expand or store a rule?

This solution **expands** the series into individual bookings. That makes conflict checks trivial, and an exception is just a missing occurrence. Real calendars store a **rule** instead (iCalendar `RRULE`, for example "every weekday, 50 times", with `EXDATE` for exceptions), because "every Monday forever" can't be expanded. They expand occurrences on the fly for a date range. Mention this trade-off.

### Atomic multi-booking

If occurrence 4 of 5 clashes, booking 3 of them and then failing would leave a half-booked series. So: plan every occurrence, check all of them, and only then insert. In a database you'd do the same inside one transaction.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end;

freeSlots(attendees: string[], window: Interval, minDuration: number): Interval[] {
  const who = new Set(attendees);
  const busy = mergeIntervals([...this.byId.values()]
    .filter((b) => b.attendees.some((a) => who.has(a)) && overlaps(b, window))
    .map((b) => ({ start: Math.max(b.start, window.start), end: Math.min(b.end, window.end) })));
  const free: Interval[] = [];
  let cursor = window.start;
  for (const b of busy) {
    if (b.start - cursor >= minDuration) free.push({ start: cursor, end: b.start });
    cursor = Math.max(cursor, b.end);
  }
  if (window.end - cursor >= minDuration) free.push({ start: cursor, end: window.end });
  return free;
}

export function minRooms(intervals: Interval[]): number {
  const events = intervals.flatMap((i) => [[i.start, 1], [i.end, -1]] as Array<[number, number]>);
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);       // ends (-1) first on ties
  let open = 0, peak = 0;
  for (const [, d] of events) peak = Math.max(peak, (open += d));
  return peak;
}
```

## Complexity

Let `k` be the bookings in one room, `n` the total bookings, and `c` the occurrences in a series.

| Operation | Time | Notes |
| --- | --- | --- |
| `book` | O(k) | Linear conflict scan and sorted insert. With a balanced tree or binary search on sorted, non-overlapping bookings, it's O(log k) to check. |
| `findRoom` | O(n) | Checks every room. |
| `freeSlots` | O(n log n) | Filter, then sort and merge. An index by attendee makes it O(m log m) for that attendee's `m` meetings. |
| `bookRecurring` | O(c · k) | Check every occurrence, then insert. |
| `minRooms` | O(n log n) | Sorting the events. |
| Space | O(n) | |

## Common mistakes

1. **Closed intervals,** so back-to-back meetings are reported as conflicts.
2. **Overlap check that only handles one case,** for example only "b starts inside a". A meeting that fully contains another is missed. Use the two-condition formula.
3. **Not clipping to the window** in `freeSlots`, so a meeting that started before the window hides the gap after it, or a gap is reported outside the window.
4. **Forgetting `cursor = max(cursor, b.end)`.** Without `max`, a short meeting nested inside a longer one moves the cursor backwards.
5. **Partially booking a recurring series** when one occurrence clashes.
6. **Starts before ends in the sweep,** which over-counts rooms when meetings are back to back.
7. **Returning internal objects** from `bookings()`, letting callers change times without a conflict check.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| books and lists sorted | Storage order and the returned shape. |
| overlap vs back to back | Mistakes 1 and 2 (containment, partial overlap, touching on both sides). |
| validation | `RangeError`, unknown room, duplicate room, duplicate id. |
| cancel frees the slot | Removal really frees the time. |
| findRoom | First free room by insertion order, and `null`. |
| mergeIntervals | Overlapping and touching intervals, unsorted input, empty input. |
| free slots across rooms | Only invited people count, meetings in any room count. |
| short gaps and clipping | Mistakes 3 and 4, and the minimum duration. |
| no meetings, invalid input | The whole window is free, and input validation. |
| recurring with skips | Occurrence ids, timing and exceptions. |
| all-or-nothing | Mistake 5, plus self-overlapping series. |
| cancel occurrence or series | Both cancellation paths. |
| minRooms peak | The sweep line. |
| minRooms reuse at the same time | Mistake 6. |

## How to test

```bash
cd practice/sde
npm test -- 088
npx vitest 088                  # watch mode
npx vitest run 088 -t "L2"      # one level
npm run test:solution -- 088
```

## Follow-up questions to expect

- **"Two people book the same room at the same moment."** Make the conflict check and insert atomic. In Postgres, an exclusion constraint on `(room_id, tsrange(start, end))` with `&&` (overlaps) rejects the second insert at the database level. Otherwise lock the room row (`SELECT ... FOR UPDATE`) inside a transaction.
- **"Time zones and daylight saving."** Store instants in UTC. Store recurring rules in the organiser's time zone ("every day at 10:00 Asia/Kolkata"), because "10:00 every day" in New York is a different UTC time in summer and winter. Expand occurrences using a time zone library.
- **"Find the best room, not the first."** Rank free rooms by capacity closest to the attendee count, equipment, and distance from attendees' desks. That's a scoring function over the free rooms.
- **"Suggest meeting times for 20 people across time zones."** Merge everyone's busy times (as here), intersect with each person's working hours, and rank the free slots, for example preferring earlier days and times that are inside working hours for the most people.
- **"Infinite recurring meetings?"** Store the rule, not the occurrences. To check a new booking, expand only the occurrences of each rule that fall in the new booking's time range. Store exceptions and modified occurrences separately, keyed by the original occurrence time.
- **"Speed up conflict checks."** Keep each room's bookings in a balanced BST (or an interval tree) keyed by start. Since bookings in one room never overlap, checking the neighbours just before and after the new start is enough: O(log k).
