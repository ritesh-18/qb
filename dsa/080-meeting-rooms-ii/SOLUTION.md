# 080 · Meeting Rooms II: Solution and analysis

## Why interviewers ask this

- **It is one of the most asked interval questions at large tech companies.** It combines sorting, a heap and a sweep line in a small problem, so it shows quickly whether you can pick between them.
- **It has two equally good solutions, and knowing both stands out.** The min-heap of end times simulates rooms; the "sort starts and ends separately" sweep counts how many meetings are running. Interviewers often ask for the second after you write the first.
- **It is a real resource-allocation problem.** "How many rooms, servers, database connections, ambulances, or parking spots do we need at peak?" is this question. Calendar systems (Google Calendar, Outlook room booking) and cloud autoscalers both compute peak concurrency from start and end times. L3, actually assigning rooms, is what a booking service has to do next.

**At SDE-2 level, they expect you to:** write the heap or the sweep solution bug-free in about 15 minutes, get the "ends at 5, starts at 5" rule right, explain why the answer equals the maximum number of meetings running at once, and extend it to real room assignment.

## The key idea

The number of rooms you need is the **largest number of meetings running at the same moment**. You can't do with fewer (those meetings all need separate rooms), and a simple greedy never needs more.

So sweep through time and keep a counter:

```text
meetings: [0,30) [5,10) [15,20)

events in time order (ends before starts at the same time):
 t=0  start  → running 1
 t=5  start  → running 2   ← peak
 t=10 end    → running 1
 t=15 start  → running 2
 t=20 end    → running 1
 t=30 end    → running 0
answer = 2
```

**Ends before starts at the same time** is the half-open rule: a meeting ending at 10 frees its room for a meeting starting at 10.

You don't need to build a combined event list. Sort the starts, sort the ends, and walk the starts. For each start, first release every end that is at or before it, then take a room.

## How to recognise this pattern

- "Minimum number of rooms / platforms / servers / cars", "maximum overlap", "peak concurrent users".
- Many resources in parallel. (One resource, "can one person attend all?", is just "sort and check neighbours", and "keep the most meetings with one room" is 079.)
- The intervals don't need to be merged or kept, only counted at their busiest moment.

Other problems that use it: Minimum Number of Platforms (trains), Car Pooling, My Calendar III, Maximum Population Year, and the "busiest servers" style questions with a heap of end times.

## Approaches

| Approach | Time | Space | Notes |
| --- | --- | --- | --- |
| For each meeting's start, count meetings running then | O(n²) | O(1) | The test file's reference. |
| Mark every time unit in an array | O(n + T) | O(T) | Only for small, integer time ranges (minutes in a day). |
| **Min-heap of end times** | **O(n log n)** | O(n) | Sort by start. Pop the earliest end if it is ≤ this start (reuse the room), then push this end. The heap size at the end (or its max) is the answer. |
| **Sorted starts and sorted ends, two pointers** | **O(n log n)** | O(n) | The sweep shown above. Very short. |

```text
heap version:
  sort meetings by start
  heap = min-heap of end times
  for [s, e]:
      if heap not empty and heap.min <= s: heap.pop()     // reuse that room
      heap.push(e)
  return heap.size

sweep version:
  starts = sorted starts; ends = sorted ends; j = 0; running = 0; best = 0
  for s in starts:
      while ends[j] <= s: j++; running--
      running++; best = max(best, running)
  return best
```

The heap version only pops one room per meeting; its heap never shrinks, which is fine because it records the peak. The sweep version tracks the exact number of running meetings at every start.

**How to talk through it in an interview:** "The answer is the peak number of overlapping meetings. I'll sort by start and keep a min-heap of end times for rooms in use: if the earliest-ending room is free by the time this meeting starts, I reuse it." Write it, then: "There's an even simpler version: sort starts and ends separately and sweep. I don't need to know which end belongs to which meeting, only how many have ended."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `canAttendMeetings`, `minMeetingRooms`, half-open, validation | Sort copies; `start < previous end` means a clash. |
| L2 | 200,000 meetings | The two-pointer sweep over sorted starts and ends, using `Float64Array` for fast numeric sorts. |
| L3 | Say which room each meeting gets | Two heaps: busy rooms by end time, free room numbers by number. Process meetings by `(start, index)`. |

### L3: why two heaps

The sweep only counts; it doesn't know which room is which. To assign real rooms:

```text
busy:  min-heap of {end, room}    → which rooms free up next
free:  min-heap of room numbers   → the lowest-numbered free room

for each meeting in order of (start, index):
    move every busy room with end <= start into free
    room = free.pop() if free is not empty, else open a new room
    busy.push({end, room})
```

The second heap is what makes "lowest-numbered free room" cheap. Without it you'd scan every room each time (the test file's O(n · rooms) reference). This "free list + busy heap" pair appears in many allocation problems, such as Meeting Rooms III and server task assignment.

The number of rooms opened equals `minMeetingRooms`: a new room opens only when every existing room is busy, so at that moment `rooms` meetings are running, which can't exceed the peak.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function minMeetingRooms(intervals: Interval[]): number {
  check(intervals);
  const starts = Float64Array.from(intervals, (x) => x[0]).sort();   // typed arrays sort numerically
  const ends = Float64Array.from(intervals, (x) => x[1]).sort();
  let inUse = 0, maxInUse = 0, j = 0;
  for (let i = 0; i < starts.length; i++) {
    while (ends[j]! <= starts[i]!) { j++; inUse--; }  // ends at or before this start free a room
    inUse++;
    if (inUse > maxInUse) maxInUse = inUse;
  }
  return maxInUse;
}

export function assignRooms(intervals: Interval[]): number[] {
  check(intervals);
  const order = intervals.map((_, i) => i)
    .sort((a, b) => intervals[a]![0] - intervals[b]![0] || a - b);
  const busy = new Heap<{ end: number; room: number }>((x, y) => x.end < y.end);
  const free = new Heap<number>((x, y) => x < y);
  const room = new Array<number>(intervals.length);
  let opened = 0;
  for (const i of order) {
    const [s, e] = intervals[i]!;
    while (busy.size > 0 && busy.peek()!.end <= s) free.push(busy.pop().room);
    const r = free.size > 0 ? free.pop() : opened++;
    room[i] = r;
    busy.push({ end: e, room: r });
  }
  return room;
}
```

The `while` loop in `minMeetingRooms` can't run past the end of `ends`: any meeting that has ended by `starts[i]` also started before it, so at most `i` ends are released.

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `canAttendMeetings` | O(n log n) | O(n) for the sorted copy |
| `minMeetingRooms` | O(n log n) | O(n) |
| `assignRooms` | O(n log n) | O(n) |

## Common mistakes

1. **`ends[j] < starts[i]` instead of `<=`.** Then a meeting ending at 5 and one starting at 5 need two rooms. Ask about the boundary; for meetings, half-open is the normal choice.
2. **Sorting by end in the heap version**, or not sorting at all. The heap version needs meetings in start order.
3. **Returning the number of pushes** instead of the heap size or the peak.
4. **Sorting a plain number array with `.sort()`** and no comparator: `[10, 9, 100].sort()` is `[10, 100, 9]`. A `Float64Array` sorts numerically, or pass `(a, b) => a - b`.
5. **In L3, taking any free room instead of the lowest-numbered one**, for example by keeping free rooms in a stack. The count is still right, but the README's assignment rule isn't met.
6. **In L3, releasing only one busy room per meeting.** Several rooms can free up before a meeting starts, and they all must go to the free heap, or the "lowest number" choice is wrong.
7. **Mutating the input** by sorting it in place.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| worked examples for both L1 functions | The contract, including back-to-back meetings (mistake 1). |
| empty, single, identical | Boundaries; identical meetings each need a room. |
| unsorted, nested, negative times | Mistakes 2 and 4. |
| start >= end | `RangeError`. |
| no mutation | Mistake 7. |
| random vs check-every-start | 300 random cases for both functions. |
| chain of 1,000 and stack of 1,000 | The two extremes: 1 room and n rooms. |
| 200,000 random and 200,000 known | O(n log n); the O(n²) reference would need about 4·10¹⁰ steps. |
| L3 example, lowest-room reuse, ties | Mistakes 5 and 6 and the tie rule. |
| L3 random vs simulation | Exact assignments on 200 random cases, and the number of rooms equals the minimum. |
| L3 200,000 meetings | Speed, no clashes inside any room, and room count equals `minMeetingRooms`. |

## How to test

```bash
cd practice/dsa
npm test -- 080
npx vitest 080                  # watch mode
npx vitest run 080 -t "L2"      # one level
npm run test:solution -- 080
```

## Follow-up questions to expect

- **"There are only k rooms; meetings that don't fit wait for the next free room and keep their length" (Meeting Rooms III).** Use the same two heaps. If no room is free, pop the room that frees earliest and delay the meeting to start then. Count meetings per room to answer "which room hosted the most".
- **"Meetings are booked and cancelled live, and you must answer 'how many rooms right now?'"** Keep a sorted map from time to `+1`/`-1` changes (a difference map). The peak over a range needs a segment tree with range add and range max, giving O(log T) per booking.
- **"Rooms have different sizes and meetings have attendee counts."** It becomes a matching problem. A practical greedy: process by start, and give each meeting the smallest free room that fits (a sorted structure of free rooms by size). Not always optimal, but simple and close in practice.
- **"Do it for a whole company across time zones and recurring meetings."** Expand recurring meetings into instances only for the window you care about, store everything in UTC, and compute per building. Calendar systems also keep a per-room busy index so a single booking check is O(log n), not a full sweep.
- **"Why does the heap version give the right count even though it only pops one room per meeting?"** It never pops a room that is still busy, so it never undercounts. It may keep some free rooms in the heap, but a new room is pushed only when the earliest-ending room is still busy, which means every room in the heap is busy at that moment. So the heap size never exceeds the true peak.
