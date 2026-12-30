# 079 · Non-overlapping Intervals: Solution and analysis

## Why interviewers ask this

- **It is the textbook greedy problem with a proof.** "Keep the interval that ends earliest" is the classic activity-selection rule. Interviewers ask it to see whether you pick the right greedy (end time, not start time or length) and whether you can say *why* it is right. A greedy answer you can't justify looks like a lucky guess.
- **Choosing the sort key is the whole problem.** Sort by start and you need extra logic; sort by length and it is wrong. Seeing that the end time is what matters is the insight being tested.
- **It is real scheduling.** Fitting the most talks into one room, the most jobs onto one machine, the most ad slots into a break, the most non-conflicting reservations: all are "maximise the number of non-overlapping intervals". Minimum arrows (L3) is the dual: the fewest points that touch every interval, which is how you'd choose the fewest check times that catch every running job.

**At SDE-2 level, they expect you to:** reach "sort by end, keep greedily" quickly, explain the exchange argument in two or three sentences, get the touching rule right, and adapt the same greedy to the balloons variant.

## The key idea

Removing the fewest intervals is the same as **keeping the most**. To keep the most, always keep the interval that **ends first**, among those that don't clash with what you already kept.

```text
sorted by end:   [1,2]  [2,3]  [1,3]  [3,4]
                  keep   keep   skip   keep
lastEnd:          2      3      (1 < 3: overlaps)   4

kept 3, removed 4 - 3 = 1
```

**Why ending first is safe (the exchange argument).** Take any best answer. Look at its first interval. The greedy's first interval ends no later than it, so you can swap it in: nothing that came after it in the best answer starts before the greedy's choice ends. The answer is still valid and still the same size. Repeat for the second interval, the third, and so on. So the greedy keeps as many as the best answer.

**Why not shortest first?** `[1, 5]`, `[4, 7]`, `[6, 10]`: the shortest is `[4, 7]`, which blocks both others. Keeping `[1, 5]` and `[6, 10]` is better.

**Why not earliest start?** `[0, 100]`, `[1, 2]`, `[3, 4]`: earliest start keeps `[0, 100]` and loses the other two.

## How to recognise this pattern

- "Maximum number of non-overlapping …", "minimum removals so nothing overlaps", "how many meetings can one person attend".
- "Minimum number of points / arrows / checks that hit every interval".
- One resource (one room, one machine, one person). With many resources, it becomes 080 Meeting Rooms II.

Other problems with the same greedy: Maximum Length of Pair Chain, Minimum Number of Arrows to Burst Balloons, Activity Selection, Video Stitching (a close cousin, greedy on the farthest reach).

## Approaches

| Approach | Time | Notes |
| --- | --- | --- |
| Try every subset | O(2ⁿ · n²) | The test file uses this for small inputs. |
| DP: sort by start, `best[i] = 1 + max best[j]` for compatible j < i | O(n²) | Like longest increasing subsequence. Correct, too slow for 200,000. |
| DP with binary search (weighted interval scheduling) | O(n log n) | Needed only if intervals have weights. |
| **Greedy by earliest end** | **O(n log n)** | Sort, then one pass. |

```text
sort by end
lastEnd = -infinity; kept = 0
for [s, e] in intervals:
    if s >= lastEnd:          // half-open: touching is fine
        kept++; lastEnd = e
return n - kept
```

**How to talk through it in an interview:** "Removing the fewest is keeping the most. If I want to keep as many as possible, the first interval I keep should leave the most room afterwards, which is the one that ends first." Then give the swap argument in a sentence, and show the two counter-examples for "shortest first" and "earliest start". That covers the "why" before the interviewer asks.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Fewest removals, half-open, validation | Count what you keep and subtract. `s >= lastEnd` so touching intervals both stay. |
| L2 | 200,000 intervals | Greedy by end. O(n log n) for the sort, O(n) pass. |
| L3 | Return the kept indexes; balloons | Sort **indexes** by end so you can report which intervals you kept. Balloons use closed intervals: `s > arrowAt` opens a new arrow. |

### Balloons: the same greedy, closed intervals

Shoot the first arrow at the end of the balloon that ends first. That is as far right as you can shoot while still bursting it, so it bursts every other balloon that has started by then. Skip those, and repeat.

```text
sorted by end:  [1,6]   [2,8]   [7,12]   [10,16]
arrow at 6:      ✓       ✓ (2 <= 6)
                                 7 > 6 → new arrow at 12
                                          ✓ (10 <= 12)
arrows = 2
```

The only difference from L1 is the comparison: balloons that touch share an arrow (`s > arrowAt` starts a new one), while L1 intervals that touch don't overlap (`s >= lastEnd` keeps both).

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function greedyKeep(intervals: Interval[]): number[] {
  const order = intervals.map((_, i) => i).sort((a, b) => intervals[a]![1] - intervals[b]![1]);
  const kept: number[] = [];
  let lastEnd = -Infinity;
  for (const i of order) {
    const [s, e] = intervals[i]!;
    if (s >= lastEnd) { kept.push(i); lastEnd = e; }
  }
  return kept;
}

export function eraseOverlapIntervals(intervals: Interval[]): number {
  checkHalfOpen(intervals);
  return intervals.length - greedyKeep(intervals).length;
}

export function findMinArrowShots(points: Interval[]): number {
  // ...validation...
  const sorted = [...points].sort((a, b) => a[1] - b[1]);
  let arrows = 0, arrowAt = -Infinity;
  for (const [s, e] of sorted) {
    if (s > arrowAt) { arrows++; arrowAt = e; }
  }
  return arrows;
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `eraseOverlapIntervals` | O(n log n) | O(n) for the index array |
| `maxNonOverlappingSet` | O(n log n) | O(n) |
| `findMinArrowShots` | O(n log n) | O(n) for the sorted copy |

## Common mistakes

1. **Sorting by start and keeping the first one.** `[0, 100]` swallows everything. If you sort by start you must, on a clash, keep whichever of the two ends earlier, which is the same greedy written in a harder way.
2. **Sorting by length.** Counter-example above.
3. **Getting the touching rule backwards.** In L1, `[1, 2]` and `[2, 3]` both stay (`>=`). For balloons, touching balloons share an arrow (`>`). Mixing these up is the most common wrong answer.
4. **Starting `lastEnd` at `0`.** Negative coordinates then get wrongly rejected. Use `-Infinity`.
5. **Using `a[1] - b[1]` with values near the 32-bit limit** in Java or C++. The subtraction overflows and the sort order breaks. Use `Integer.compare`. (Safe in JavaScript for these ranges.)
6. **Sorting the caller's array in place.**
7. **Returning kept indexes in greedy order** when the README asks for ascending order.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| worked examples | Including touching (0 removals) and identical intervals. |
| empty and single | Boundaries. |
| one long interval vs many short | Mistake 1. |
| unsorted with negatives | Mistake 4 and that the input order doesn't matter. |
| start >= end | `RangeError`. |
| no mutation | Mistake 6. |
| random vs every subset | 200 random cases proving the greedy is optimal, not just plausible. |
| 1,000 identical intervals | Keep exactly one. |
| 200,000 random and 200,000 nested | O(n log n). The O(n²) DP needs about 2·10¹⁰ steps. |
| kept set example and random | Valid (no overlaps), indexes unique and ascending, and as large as the brute-force best. |
| balloons examples, points, invalid | Mistake 3 and single-point balloons. |
| balloons random vs every arrow set | 200 random cases. |

## How to test

```bash
cd practice/dsa
npm test -- 079
npx vitest 079                  # watch mode
npx vitest run 079 -t "L2"      # one level
npm run test:solution -- 079
```

## Follow-up questions to expect

- **"Each interval has a value (a price); maximise the total value."** The greedy no longer works: one valuable long interval can beat many cheap short ones. Use weighted interval scheduling: sort by end, `best[i] = max(best[i-1], value[i] + best[p(i)])` where `p(i)` is the last interval ending at or before `i` starts, found by binary search. O(n log n).
- **"There are k rooms, not one."** Maximising the number kept with k rooms: sort by end, and give each interval to the room whose last kept interval ends latest while still ending at or before this interval's start; if no room fits, drop the interval. Keep the rooms' end times in a sorted structure (a multiset) so that lookup is O(log k). If you need to keep **all** intervals, the question becomes "how many rooms?", which is 080.
- **"Intervals arrive online and you must accept or reject immediately."** No algorithm can always match the offline best. A practical rule is to accept if it fits, and in some settings to replace a kept interval with the new one if the new one ends earlier (which keeps more future room).
- **"Prove the greedy."** The exchange argument above. A second way: the greedy "stays ahead": after choosing i intervals, the greedy's i-th interval ends no later than the i-th interval of any valid answer, by induction. So the greedy can never fall behind.
- **"Why is minimum arrows equal to the maximum number of pairwise disjoint balloons?"** Each disjoint balloon needs its own arrow, so arrows ≥ disjoint count. The greedy shoots one arrow per balloon it treats as disjoint, so it meets that bound. That kind of matching lower bound is the usual way to prove a greedy optimal.
