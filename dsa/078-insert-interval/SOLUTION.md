# 078 · Insert Interval: Solution and analysis

## Why interviewers ask this

- **It checks that you use what the input gives you.** The list is already sorted and merged. Candidates who append the new interval and re-run Merge Intervals (077) get a correct O(n log n) answer, but the interviewer is waiting for the O(n) single pass that uses the order you were given. Noticing "the input is sorted" is the skill being tested.
- **The three-phase loop is a clean code test.** Before, overlapping, after. Each phase is a short `while` loop, and the bugs hide in the boundary comparisons (`<` versus `<=`). Interviewers watch whether you reason about the boundaries or guess.
- **L3 is a real system.** Google's "Range Module" question is the data structure behind tracking which byte ranges of a file you have downloaded (BitTorrent, HTTP range requests, video players buffering segments), which time ranges a calendar has booked, or which IP ranges a firewall allows. Adds and removals both need to split and merge ranges correctly.

**At SDE-2 level, they expect you to:** write the O(n) insert without bugs, explain why sorting is unnecessary, and design an ordered range structure with add, remove and query when the interviewer pushes further.

## The key idea

Walk the sorted list once. Every existing interval falls in exactly one of three groups relative to the new interval `[s, e]`:

```text
new interval:                 [4 ─────── 8]
existing:      [1,2]   [3,5]   [6,7]   [8,10]      [12,16]
               before  ├──────── absorbed ───────┤  after
               end < 4      start <= 8               start > 8

result:        [1,2]   [3 ──────────────── 10]      [12,16]
```

1. **Before:** intervals that end before `s` starts. Copy them.
2. **Absorbed:** intervals that start at or before `e`. Grow `[s, e]` to cover them: `s = min(s, start)`, `e = max(e, end)`.
3. **After:** everything left. Copy them.

Because the input is sorted and disjoint, these groups are contiguous, so three `while` loops in a row do it in O(n).

## How to recognise this pattern

- "The intervals are **already sorted** and non-overlapping." That sentence is the hint: you can do better than sorting again.
- Any "insert / remove / query a range" over a set of ranges that you keep merged.
- If the operation repeats many times, think about an ordered structure (sorted array with binary search, or a balanced tree) instead of rebuilding the list.

Other problems that use it: 077 Merge Intervals, Range Module, My Calendar I/II/III, Data Stream as Disjoint Intervals, Summary Ranges.

## Approaches

### L1

| Approach | Time | Notes |
| --- | --- | --- |
| Append, sort, merge (077) | O(n log n) | Correct and short. Ignores that the input is sorted. |
| Binary search for the position, then merge neighbours | O(log n) to find, O(n) to build the output | The output is a new array, so O(n) anyway. Useful when you can edit in place. |
| **Three-phase single pass** | **O(n)** | The expected answer. |

### L2

| Approach | Time | Notes |
| --- | --- | --- |
| Call `insert` once per new interval | O(n·m) | 10¹⁰ steps for the test sizes. |
| Concatenate everything, sort, merge | O((n + m) log(n + m)) | Passes, but re-sorts the part that is already sorted. |
| **Sort only the new ones, then merge two sorted lists** | **O(n + m log m)** | Same idea as the merge step of merge sort. |

```text
extra = sort(newIntervals by start)
i = j = 0; out = []
while either list has items:
    take the one with the smaller start
    if it overlaps or touches out.last: extend out.last
    else: push a copy
```

**How to talk through it in an interview:** "Since the list is sorted, I don't need to sort again. Intervals that end before mine starts come first, then the ones I overlap, which I merge into mine, then the rest." For L2: "inserting one at a time costs O(n) each. Instead I sort the new ones and merge two sorted lists, like merge sort's merge step."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Insert one closed interval | Three-phase single pass, copies of every tuple, `<=` so touching intervals merge. |
| L2 | Insert m unsorted, overlapping intervals | Sort the m new ones only. Two-pointer merge of two sorted lists with "extend the last one" logic. |
| L3 | Range module with add, remove, query | Sorted array of disjoint **half-open** ranges. Binary search to find where a change starts; `splice` to replace the affected block. |

### Why L3 switches to half-open ranges

With half-open `[left, right)`, removing `[14, 16)` from `[10, 20)` leaves exactly `[10, 14)` and `[16, 20)`: no `+1` or `-1` anywhere. With closed ranges you'd need `[10, 13]` and `[17, 20]`, which only makes sense for integers. Half-open ranges are the convention in most range APIs for this reason (Python slices, C++ iterators, HTTP byte ranges are the exception and are closed).

### L3 operations

```text
list = [[1,5), [10,20), [30,40)]     sorted, disjoint, never adjacent

addRange(4, 12):
   first range with end >= 4 → [1,5)
   absorb ranges with start <= 12 → [1,5), [10,20)
   replace them with [min, max) = [1,20)        list = [[1,20), [30,40)]

removeRange(15, 35):
   ranges that overlap [15,35): [1,20), [30,40)
   keep the parts sticking out: [1,15) and [35,40)    list = [[1,15), [35,40)]

queryRange(2, 9):
   the only range that could contain 2 is the first one ending after 2: [1,15)
   1 <= 2 and 9 <= 15 → true
```

`queryRange` only has to check one range, because the list is merged: if `[left, right)` were covered by two ranges, they would be adjacent, and adjacent ranges are always joined.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function insert(intervals: Interval[], newInterval: Interval): Interval[] {
  checkClosed(newInterval);
  const out: Interval[] = [];
  let [s, e] = newInterval;
  let i = 0;
  const n = intervals.length;
  while (i < n && intervals[i]![1] < s) { const [a, b] = intervals[i++]!; out.push([a, b]); }
  while (i < n && intervals[i]![0] <= e) {
    s = Math.min(s, intervals[i]![0]);
    e = Math.max(e, intervals[i]![1]);
    i++;
  }
  out.push([s, e]);
  while (i < n) { const [a, b] = intervals[i++]!; out.push([a, b]); }
  return out;
}

// L3
removeRange(left: number, right: number): void {
  RangeModule.check(left, right);
  let i = this.firstEndingAtOrAfter(left);
  if (i < this.list.length && this.list[i]![1] === left) i++;   // only touches: keep it
  let j = i;
  const keep: Interval[] = [];
  while (j < this.list.length && this.list[j]![0] < right) {
    const [s, e] = this.list[j]!;
    if (s < left) keep.push([s, left]);
    if (e > right) keep.push([right, e]);
    j++;
  }
  this.list.splice(i, j - i, ...keep);
}
```

## Complexity

| Operation | Time | Space |
| --- | --- | --- |
| `insert` | O(n) | O(n) output |
| `insertMany` | O(n + m log m) | O(n + m) |
| `addRange`, `removeRange` | O(log n + k) to find and merge k ranges, plus O(n) for `splice` shifting | O(n) total |
| `queryRange` | O(log n) | |

The `splice` shift is a fast memory move. If removals and additions were very frequent on huge lists, a balanced tree (Java `TreeMap`) makes every operation O(log n + k).

## Common mistakes

1. **`intervals[i][1] <= s` in the "before" loop.** For closed intervals, `[1, 2]` and `[2, 5]` touch and should merge, so "before" must be `end < s`.
2. **`intervals[i][0] < e` in the "absorbed" loop.** Same boundary in the other direction: an interval starting exactly at `e` touches and must be absorbed.
3. **Forgetting `min` for the start.** The first absorbed interval can start before the new one (`[3, 5]` absorbed by `[4, 8]` gives `[3, 10]`).
4. **Pushing the new interval inside the loop** (only when you find an overlap). If nothing overlaps, it never gets added; if the list is empty, the result is empty.
5. **Re-sorting in L1.** Correct, but O(n log n). Say why you don't need it.
6. **In L3, removing a range that only touches.** With half-open ranges, `[5, 10)` and `[10, 12)` share no number. Removing `[10, 12)` must leave `[5, 10)` whole.
7. **In L3, not joining adjacent ranges on add.** `[1, 3)` + `[3, 5)` must become `[1, 5)`, or `queryRange(1, 5)` wrongly returns false.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| worked examples | The README contract. |
| empty list, front, back | Mistake 4 and the boundaries of the three phases. |
| touching and covering | Mistakes 1, 2 and 3. |
| start > end | `RangeError`. |
| no mutation | Output tuples are new arrays. |
| L1 random vs sort-and-merge | 300 random cases with small values to force touching and overlapping. |
| L2 unsorted, overlapping new intervals | New intervals merge with each other, not only with the base list. |
| L2 empty lists, validation, no mutation | Boundaries and input safety. |
| L2 random vs sort-and-merge | 200 random cases. |
| L2 100,000 + 100,000 | One `insert` per new interval would be about 10¹⁰ steps. |
| L3 example, adjacency, touching removal, validation | Mistakes 6 and 7, and the half-open rules. |
| L3 random vs cells | 1,200 random operations against a boolean-per-cell model, checking `ranges()` after every step. |

## How to test

```bash
cd practice/dsa
npm test -- 078
npx vitest 078                  # watch mode
npx vitest run 078 -t "L2"      # one level
npm run test:solution -- 078
```

## Follow-up questions to expect

- **"Do the L1 insert in place on the caller's array."** Binary-search for the first interval ending at or after `s` and the last starting at or before `e`, then one `splice` replaces that block with the merged interval. O(log n) to find, plus the shift.
- **"Millions of add and remove calls per second."** Use a balanced tree keyed by start (Java `TreeMap`, C++ `std::map`), so each operation is O(log n + ranges touched) with no array shifting. A segment tree over the coordinate space works if the coordinates are bounded and known up front.
- **"Count how many times each point is covered" (My Calendar III).** A merged set can't do that. Keep a sorted map of `+1` at each start and `-1` at each end, and sweep it; the running sum is the coverage.
- **"Share this between servers (a booking service)."** Store the ranges in a database and make the insert check-and-write atomic, for example with a Postgres exclusion constraint on a range column (`EXCLUDE USING gist (room WITH =, during WITH &&)`), so two servers can't book overlapping slots at the same time.
- **"Why not a boolean per unit (a bitmap)?"** Fine when the space is small and dense (minutes in a day: 1,440 bits). Hopeless for large or real-valued coordinates such as byte offsets in a 10 GB file or timestamps in milliseconds.
