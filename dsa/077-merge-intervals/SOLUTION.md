# 077 · Merge Intervals: Solution and analysis

## Why interviewers ask this

- **It is the entry point to every interval problem.** Insert Interval (078), Non-overlapping Intervals (079), Meeting Rooms (080), calendar free/busy, and range modules all start from the same move: sort by start, then sweep left to right. Interviewers use it to check that you know that move and can code it without edge-case bugs.
- **Edge cases are the real test.** Touching intervals (`[1, 4]` and `[4, 5]`), one interval inside another (`[1, 10]` and `[2, 3]`), single points, unsorted input. Most wrong answers fail one of these, usually the "contained" case.
- **It is common in production code.** Merging busy slots in a calendar (Google Calendar's free/busy view), merging IP ranges in a firewall rule set, compacting time ranges of logs or video segments you already downloaded, and merging the ranges a database query must scan.

**At SDE-2 level, they expect you to:** write the sort-and-sweep in 10 minutes, handle the contained case with `max`, state O(n log n), and do the two-pointer intersection (L3) without needing a hint.

## The key idea

After sorting by start, any interval that overlaps the current merged block must come **right after it** in the sorted order. So one left-to-right pass is enough: either extend the last block or start a new one.

```text
input (sorted by start):  [1,3] [2,6] [8,10] [9,9] [15,18]

[1,3]           → start a block          blocks: [1,3]
[2,6]   2 <= 3  → extend to max(3,6)     blocks: [1,6]
[8,10]  8 > 6   → new block              blocks: [1,6] [8,10]
[9,9]   9 <= 10 → extend to max(10,9)    blocks: [1,6] [8,10]     ← contained: keep 10, not 9
[15,18] 15 > 10 → new block              blocks: [1,6] [8,10] [15,18]
```

Why is one pass enough? Once an interval starts after the current block ends, every later interval starts even later (they are sorted), so none of them can reach back to the current block. The block is finished.

## How to recognise this pattern

- The input is a list of `[start, end]` pairs: meetings, bookings, ranges, segments.
- The question talks about overlap: merge, intersect, find gaps, count conflicts, total covered length.
- The first step is almost always **sort by start** (or by end, for the greedy "keep as many as possible" problems in 079).

Other problems that use it: 078 Insert Interval, Employee Free Time (merge everyone's busy times, then read off the gaps), Summary Ranges, and 080 Meeting Rooms II.

## Approaches

| Approach | Time | Notes |
| --- | --- | --- |
| Repeatedly find any overlapping pair and merge it | O(n³) worst case | What the test file uses as a reference. |
| Mark every covered point in an array | O(n + range) | Only works for small integer ranges, and loses the difference between `[1,2],[3,4]` and `[1,4]`. |
| **Sort by start, then sweep** | **O(n log n)** | The standard answer. |
| Sweep over sorted endpoints (+1 at start, −1 after end) | O(n log n) | Same cost; generalises to "how many overlap at once" (080). |

```text
sort intervals by start
out = []
for [s, e] in intervals:
    if out not empty and s <= out.last.end:
        out.last.end = max(out.last.end, e)
    else:
        out.push([s, e])
```

**How to talk through it in an interview:** "If I sort by start, anything that overlaps the current group comes next, so a single pass works. For each interval I either extend the last group or start a new one. Extending uses `max`, because a later interval can be completely inside the group." Then ask: "should touching intervals merge?" Interviewers like that question; it shows you think about closed versus half-open intervals.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Merge, any order, validation, no mutation | Sort a **copy**. Push **new** tuples so the caller's intervals never change. `<=` so touching intervals merge. |
| L2 | 200,000 intervals | Sort once (O(n log n)), sweep once (O(n)). |
| L3 | Intersect two sorted, merged lists | Two pointers. Advance whichever interval ends first. O(a + b). |

### Why L3 advances the interval that ends first

Say `a[i]` ends before `b[j]`. Every later interval in `b` starts after `b[j]` ends (the list is disjoint), so it starts after `a[i]` ends too. `a[i]` can't meet anything else: move past it. If they end at the same point, moving either pointer is safe.

```text
a: [0,2]   [5,10]        [13,23]  [24,25]
b:   [1,5]    [8,12]        [15,24]  [25,26]

[0,2]∩[1,5] = [1,2]       a ends first → i++
[5,10]∩[1,5] = [5,5]      b ends first → j++
[5,10]∩[8,12] = [8,10]    a ends first → i++
...
```

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function merge(intervals: Interval[]): Interval[] {
  for (const [s, e] of intervals) {
    if (s > e) throw new RangeError(`invalid interval [${s}, ${e}]`);
  }
  const sorted = [...intervals].sort((x, y) => x[0] - y[0]);
  const out: Interval[] = [];
  for (const [s, e] of sorted) {
    const last = out[out.length - 1];
    if (last && s <= last[1]) {
      if (e > last[1]) last[1] = e;     // only `out`'s own tuples are ever changed
    } else {
      out.push([s, e]);
    }
  }
  return out;
}

export function intervalIntersection(a: Interval[], b: Interval[]): Interval[] {
  const out: Interval[] = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    const lo = Math.max(a[i]![0], b[j]![0]);
    const hi = Math.min(a[i]![1], b[j]![1]);
    if (lo <= hi) out.push([lo, hi]);
    if (a[i]![1] < b[j]![1]) i++; else j++;
  }
  return out;
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `merge` | O(n log n) for the sort, O(n) for the sweep | O(n) for the sorted copy and output |
| `intervalIntersection` | O(a + b) | O(a + b) for the output |

## Common mistakes

1. **`last[1] = e` instead of `max(last[1], e)`.** `[1, 10], [2, 3]` then gives `[1, 3]`. This is the most common bug.
2. **Using `<` instead of `<=`** when the problem says touching intervals merge (or the other way round). Ask, then write a test for it.
3. **Forgetting to sort**, or sorting by end. The sweep only works when sorted by start.
4. **Sorting the caller's array in place.** `intervals.sort(...)` reorders the caller's data. Interviewers notice; in production it causes confusing bugs elsewhere.
5. **Pushing the caller's tuple into the output and then changing it.** `out.push(interval)` followed by `last[1] = e` silently edits the caller's interval. Push a copy.
6. **Sorting numbers without a comparator.** `[[10, 11], [9, 12]].sort()` compares as strings.
7. **In L3, advancing both pointers** after an intersection. The longer interval may still meet the next one on the other side (`[5,10]` meets both `[1,5]` and `[8,12]` above).

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| worked example | The README contract. |
| touching and contained | Mistakes 1 and 2. |
| empty, single, single points, duplicates | Boundaries. |
| unsorted input with negatives | Mistakes 3 and 6. |
| start > end | `RangeError`. |
| does not change the input | Mistakes 4 and 5: the test even edits the output to check it shares no tuples with the input. |
| random inputs vs pairwise merge | 200 random cases against a brute-force reference that merges any overlapping pair until none is left. |
| chain of 1,000 touching intervals, reversed | Sorting plus many extensions in a row. |
| 200,000 random intervals | O(n log n). The output is checked independently: sorted, gaps between blocks, and every input inside some block. |
| 200,000 disjoint intervals | Nothing merges; output size equals input size. |
| L3 example, empty, no overlap, long vs short, identical | Two-pointer edge cases, including mistake 7. |
| L3 random vs all pairs | 200 random list pairs against an O(a·b) reference. |

## How to test

```bash
cd practice/dsa
npm test -- 077
npx vitest 077                  # watch mode
npx vitest run 077 -t "L2"      # one level
npm run test:solution -- 077
```

## Follow-up questions to expect

- **"The intervals arrive one at a time and I need the merged list after each."** Keep the merged list sorted and insert each new interval with binary search, merging neighbours (question 078). For many updates, use a balanced tree keyed by start (Java `TreeMap`), so each insert costs O(log n) plus the intervals it swallows.
- **"There are 10 billion intervals on disk."** External sort by start (sort chunks that fit in memory, then k-way merge them with a heap), then run the same single-pass sweep while streaming. The sweep needs only the current block in memory.
- **"Find the free time common to all employees."** Merge everyone's busy intervals into one list (or k-way merge the already-sorted lists with a heap), then the gaps between merged blocks are the shared free time.
- **"Half-open intervals `[start, end)`."** Then `[1, 4)` and `[4, 5)` do not overlap but are adjacent. Decide whether "adjacent" should merge; for time ranges it usually should, for booking rooms it usually shouldn't. Write it down as one comparison and keep it consistent.
- **"Return the total covered length."** Sum `end - start` (or `end - start + 1` for closed integer intervals) over the merged blocks.
