# 096 · Interval operations: Solution and analysis

## Why interviewers ask this

- **"Sort, then sweep" is one of the most reused patterns in interviews.** Merge intervals, meeting rooms, minimum arrows to burst balloons, and employee free time are all the same idea. Interviewers want to see you reach for sorting immediately and explain why it makes a single pass enough.
- **Boundary rules are where people slip.** Does `[1, 3]` overlap `[3, 5]`? Does a meeting ending at 10:00 conflict with one starting at 10:00? There's no universal answer. A good candidate asks, picks a rule, and applies it consistently. (Here intervals are closed, so they touch and merge.)
- **It's everywhere in real products.** Google Calendar's "find a time", Zoom and Microsoft Teams scheduling assistants, hotel and cab booking conflict checks, firewall rules over IP ranges, and genome tools that look up which genes overlap a region all use these operations.
- **L3 tests whether you can augment a data structure.** Knowing a balanced BST is SDE-1. Knowing what extra field to store at each node to answer a new kind of query is an SDE-2 skill.

**At SDE-2 level, they expect you to:** write L1 and L2 cleanly in about 20 minutes with the boundaries right, and explain the interval tree's `maxEnd` pruning. Writing a full balanced tree from scratch is a stretch goal. Saying "I'd use a treap or a red-black tree, augmented with `maxEnd`" and implementing the query is often enough.

## The key idea

### Merging: sort by start, then one pass

```
 sorted:   [1,3] [2,6] [8,10] [15,18]
            └─merge─┘
 output:   [1,6]       [8,10] [15,18]
```

After sorting by start, an interval can only overlap the **last** interval in the output. If `start <= last.end`, extend `last.end` to the larger end. Otherwise start a new output interval. Taking the max matters for nested intervals like `[1,10]` then `[2,3]`.

### Gaps: the complement of the merged list

Merge the busy intervals, then walk them with a `cursor` that starts at the window's start. Each busy interval that begins after the cursor leaves a gap `[cursor, start]`. Then move the cursor to `max(cursor, end)`. Whatever is left after the last interval is the final gap.

### The interval tree: a BST plus one extra number

Store intervals in a balanced BST ordered by `start`. At each node also store `maxEnd`: the largest `end` anywhere in that node's subtree.

```
              [10,15] maxEnd=25
             /                 \
     [4,11] maxEnd=11      [20,25] maxEnd=25
     /
 [1,5] maxEnd=5
```

To find intervals overlapping `[qs, qe]`:

- If a subtree's `maxEnd < qs`, nothing in it reaches the query. Skip it entirely.
- If a node's `start > qe`, that node and everything in its right subtree start too late. Skip them.
- Otherwise check the node and recurse.

That pruning gives O(log n + k), where k is the number of results.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `mergeIntervals` | Copy, sort by start, sweep. Closed intervals, so touching ones merge. Validate with `RangeError`. |
| L2 | `insertInterval`, `findGaps` | Insert in three phases (before, overlapping, after) in O(n) with no re-sort. Gaps are the complement of the merged list, clipped to the window. |
| L3 | `IntervalTree` | A **treap** (a BST where each node also has a random priority, kept in heap order) augmented with `maxEnd`. Ordered by `(start, id)` so equal starts are allowed and the output order is defined. |

### Why a treap?

Red-black and AVL trees are balanced too, but their insert and delete cases are long and easy to get wrong under interview pressure. A treap stays balanced with high probability using only two rotations. The solution uses a seeded xorshift generator for priorities, so tests behave the same every run. The important step is updating `maxEnd` after every rotation, bottom node first.

### Why sort the tree by `(start, id)` and not just `start`?

Two bookings can start at the same minute. With `start` alone, delete can't find the right node, and output order is undefined. Adding the id as a tie-breaker makes every key unique.

### Why copy in `mergeIntervals`?

`Array.prototype.sort` sorts in place, and the sweep writes to `last[1]`. Without a copy, a caller's calendar data would change under them. That's the kind of bug that only shows up in production.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function mergeIntervals(intervals) {
  for (const iv of intervals) validate(iv);
  const sorted = intervals.map((iv): Interval => [iv[0], iv[1]]).sort((a, b) => a[0] - b[0]);
  const out: Interval[] = [];
  for (const iv of sorted) {
    const last = out[out.length - 1];
    if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
    else out.push(iv);
  }
  return out;
}
```

```ts
// findGaps: walk the merged list with a cursor
let cursor = ws;
for (const [s, e] of mergeIntervals(busy)) {
  if (e <= ws) continue;          // entirely before the window
  if (s >= we) break;             // entirely after the window
  if (s > cursor) gaps.push([cursor, s]);
  cursor = Math.max(cursor, e);
}
if (cursor < we) gaps.push([cursor, we]);
```

```ts
// IntervalTree query with maxEnd pruning
const walk = (n: TNode | null): void => {
  if (!n || n.maxEnd < qs) return;
  walk(n.left);
  if (n.start > qe) return;
  if (n.end >= qs) out.push({ id: n.id, interval: [n.start, n.end] });
  walk(n.right);
};

private static rotateRight(n: TNode): TNode {
  const l = n.left!;
  n.left = l.right;
  l.right = n;
  IntervalTree.update(n);   // n is now lower, so update it first
  IntervalTree.update(l);
  return l;
}
```

## Complexity

| Operation | Time | Space |
| --- | --- | --- |
| `mergeIntervals` | O(n log n) | O(n) |
| `insertInterval` | O(n) | O(n) for the new array |
| `findGaps` | O(n log n) (it merges first) | O(n) |
| `IntervalTree.insert`, `delete` | O(log n) expected | O(n) total |
| `overlapping`, `stabbing` | O(log n + k) expected, k = results | O(k) |

## Common mistakes

1. **Comparing with the wrong neighbour.** After sorting, compare with the last *output* interval, not the previous *input* interval. With `[1,10] [2,3] [4,5]`, comparing to the previous input misses that `[4,5]` is inside `[1,10]`.
2. **`last.end = current.end` instead of `max(...)`.** Nested intervals shrink the merged range.
3. **Using `<` instead of `<=`** (or the reverse) without deciding whether intervals are open or closed. Ask first, then be consistent.
4. **Sorting the caller's array in place.** Mutating input is a real bug.
5. **`findGaps` not clipping to the window**, so a meeting at 8:00 to 9:30 produces a gap before 9:00 or a negative gap.
6. **Reporting zero-length gaps** between two meetings that touch.
7. **Forgetting to update `maxEnd` after rotations and deletes.** Queries then skip subtrees that do contain matches. The brute-force comparison test catches this.
8. **An unbalanced BST.** Sorted inserts (the common case: bookings arrive in time order) make it a linked list.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| merges in any order | The sort is needed. |
| touching and nested | Closed-interval rule, and mistake 2. |
| empty, one, zero-length, duplicates | Boundaries. |
| does not mutate input | Mistake 4. |
| invalid intervals | `start > end` and `NaN` both throw `RangeError`. |
| insertInterval spanning several | The middle phase of the linear insert. |
| insertInterval at start, middle, end, empty | The before and after phases. |
| findGaps in a working day | The realistic case, with touching meetings leaving no gap. |
| findGaps clipping | Mistake 5. |
| findGaps minLength | Filtering, and validation of the parameter. |
| overlapping sorted by start | Query correctness and output order. |
| stabbing at endpoints | Closed intervals in the tree too. |
| delete with identical intervals | The `(start, id)` key (two ids with the same interval). |
| matches brute force with deletes | Catches `maxEnd` bugs after rotations (mistake 7). |
| 20k sorted inserts | Balance (mistake 8). |

## How to test

```bash
cd practice/sde
npm test -- 096
npx vitest 096                  # watch mode
npx vitest run 096 -t "L2"      # one level
npm run test:solution -- 096
```

## Follow-up questions to expect

- **"How many meeting rooms do we need?"** Sort all start times and all end times separately, then sweep with two pointers: a start before the next end needs a new room. Or use a min-heap of end times. O(n log n). The answer is the maximum number of overlapping intervals at any point.
- **"Find a slot that works for 10 people."** Merge all their busy lists together (k-way merge with a heap if each list is already sorted), then run `findGaps` once with the meeting length as `minLength`. Time zones only matter for display: store everything in UTC.
- **"Two users book the same room at the same time from different servers."** The tree check is not enough on its own. Use the database to enforce it: PostgreSQL has exclusion constraints on range types (`EXCLUDE USING gist (room WITH =, during WITH &&)`), or take a row lock per room inside a transaction before checking and inserting.
- **"Store this in a database instead of memory."** Index `(room, start)`, and query with `start < :qe AND end > :qs`. That uses the index for one side only, which is fine for modest data. For heavy workloads, PostgreSQL's GiST index on a range column handles overlap queries directly.
- **"Intervals are integers and dense, like IP addresses."** A segment tree or a sorted array of non-overlapping ranges with binary search can be simpler and more cache-friendly than a pointer-based tree.
- **"What about recurring events?"** Don't expand "every Monday forever" into intervals. Store the rule (like iCalendar's RRULE) and expand only within the queried window.
