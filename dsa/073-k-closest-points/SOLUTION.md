# 073 · K Closest Points to Origin: Solution and analysis

## Why interviewers ask this

- **It checks that you can pick between sort, heap and quickselect, and explain why.** All three give a correct answer. The interviewer wants to hear the trade-offs: sorting is O(n log n) and simple; a size-k heap is O(n log k) and works on a stream; quickselect is O(n) on average but needs all the data in memory and changes the array.
- **The "which heap?" question trips people up.** To keep the k *closest*, you keep a *max*-heap of size k, so you can cheaply throw out the *farthest* of the current best k. Many candidates start with a min-heap of all n points, which works but costs O(n) memory and O(n + k log n) time.
- **It is a real backend problem.** "Show the 10 nearest drivers", "nearest stores", "nearest neighbours of this embedding vector" are all this question. Real systems add a spatial index (geohash, quadtree, H3 cells in Uber's case) so they only look at points in nearby cells, then run exactly this top-k step on the candidates.

**At SDE-2 level, they expect you to:** write the heap solution cleanly, avoid `Math.sqrt`, handle ties deterministically if asked, discuss quickselect as the O(n) average alternative, and talk about the streaming and the "billions of points" versions.

## The key idea

Keep a **max-heap of the best k points seen so far**, ordered by squared distance. The heap's top is the *worst* of the best: the farthest point you are currently keeping. Every new point only has to beat that one.

```text
k = 2, points: (1,3) d²=10   (-2,2) d²=8   (5,8) d²=89   (0,1) d²=1

push (1,3)       heap: [10]
push (-2,2)      heap: [10, 8]          full
(5,8): 89 > 10   farther than the worst kept point, skip
(0,1): 1 < 10    replace the top        heap: [8, 1]

sort the k kept points: (0,1), (-2,2)
```

Two details make it correct and fast:

- **Compare squared distances.** `√a < √b` exactly when `a < b` for non-negative numbers, so `Math.sqrt` adds cost and rounding error for nothing.
- **Ties need a rule.** The README breaks ties by original index. The heap compares `(distance, index)` pairs, so "worse" means farther, or equally far and later.

## How to recognise this pattern

- The words "k closest", "k nearest", "top k", "k smallest/largest by some score".
- You do not need the whole list sorted, only the best k.
- Bonus clue: "the points arrive as a stream" or "too many to fit in memory". That rules out sorting and quickselect and leaves the heap.

Other problems that use it: 071 Kth Largest Element in a Stream, Top K Frequent Words, Find K Closest Elements (a sorted array variant with binary search), Kth Smallest Element in a Sorted Matrix.

## Approaches

| Approach | Time | Extra space | Works on a stream? |
| --- | --- | --- | --- |
| Pick the nearest k times, scanning all points each time | O(n·k) | O(n) for "used" flags | No |
| Sort everything by distance, take the first k | O(n log n) | O(n) | No |
| Min-heap of all n points, pop k times | O(n + k log n) | O(n) | No |
| **Max-heap of size k** | **O(n log k)** | **O(k)** | **Yes** |
| Quickselect around the k-th distance | O(n) average, O(n²) worst | O(1) if in place | No |

```text
heap = max-heap ordered by (dist, index)
for i, p in points:
    e = (dist(p), i, p)
    if heap.size < k:          push(e)
    else if e beats heap.top:  replaceTop(e)
return heap entries sorted by (dist, index)
```

**How to talk through it in an interview:** start with "sort by distance, take k: O(n log n)". Then: "I only need k of them. If k is much smaller than n, a max-heap of size k gives O(n log k) and O(k) memory, and works if points stream in." Finally: "if all points are in memory and I don't need them sorted, quickselect is O(n) on average." Ask which matters more to them: memory, streaming or raw speed.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | k nearest, nearest first, ties by index | Squared distances. A deterministic tie rule so the answer is unique and testable. |
| L2 | n = 200,000, k up to 50,000 | Max-heap of size k with `replaceTop`. O(n log k). Sort only the k survivors at the end. |
| L3 | Points arrive one by one; custom origin | Same heap, kept between calls. `order` becomes the arrival counter. `closest()` sorts a copy so it has no side effects. |

### Why `closest()` sorts a copy

A heap's array is not sorted. `closest()` copies the k entries and sorts the copy: O(k log k). Sorting the heap's own array nearest-first would put the *best* entry at index 0, but the max-heap needs the *worst* entry there. The next `add` would then compare against the wrong point and keep the wrong set. Copying avoids that bug.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// "a ranks after b": farther away, or the same distance and later.
const after = (a: Entry, b: Entry) =>
  a.dist > b.dist || (a.dist === b.dist && a.order > b.order);

// In the heap (top = the worst entry kept):
offer(e: Entry, k: number): void {
  if (k === 0) return;
  if (this.size < k) this.push(e);
  else if (after(this.peek()!, e)) this.replaceTop(e);   // e beats the worst one
}

export function kClosest(points: Point[], k: number): Point[] {
  checkK(k, points.length);
  const heap = new WorstFirstHeap();
  points.forEach((p, i) =>
    heap.offer({ point: p, dist: p[0] * p[0] + p[1] * p[1], order: i }, k));
  return heap.sortedPoints();          // sorts a copy of the k entries
}
```

The tracker in L3 is the same heap held as a field, with `order` taken from an arrival counter and the distance measured from `origin`.

## Complexity

| Operation | Time | Space |
| --- | --- | --- |
| `kClosest` | O(n log k + k log k) | O(k) |
| `KClosestTracker.add` | O(log k) | O(k) total |
| `KClosestTracker.closest` | O(k log k) | O(k) for the copy |

## Common mistakes

1. **Using a min-heap of size k.** Its top is the nearest point, which tells you nothing about whether a new point belongs in the best k.
2. **Using `Math.sqrt` or `Math.hypot`.** Slower, and floating-point rounding can make equal distances look unequal, which breaks tie rules.
3. **Ignoring ties.** If the interviewer says "any k are fine", say so out loud. If they don't, ask. Without a rule, tests that compare exact output are flaky.
4. **Overflow with large coordinates.** Here |x| ≤ 10⁶ so x² + y² ≤ 2·10¹², well inside JavaScript's exact integer range (about 9·10¹⁵). In Java or C++ with 32-bit `int`, 10⁶ squared overflows. Use `long`.
5. **Mutating the input.** Quickselect partitions in place; if you use it, copy first or say that you are mutating.
6. **Calling `pop()` then `push()`** instead of a single `replaceTop`. Correct, but twice the work.
7. **Sorting the heap's array in place in `closest()`**, which can break the heap for the next `add` (see above).

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| worked example, nearest first | The basic contract and the output order. |
| ties by original position | Mistake 3. Duplicated points and equal distances. |
| k = 0 and k = n | Boundaries of the heap size. |
| k outside 0..n | Validation with `RangeError`. |
| does not change the array | Mistake 5. |
| random inputs with many ties | Small coordinates force lots of equal distances; compared with a stable sort reference. |
| coordinates up to 1e6 | Mistake 4. |
| 200,000 points, k = 100 | O(n log k) on the common "small k" case. |
| 100,000 points, k = 50,000 | The O(n·k) scan-k-times approach takes billions of steps and fails. |
| L3 example, fewer than k, ties, k = 0 | The streaming contract, custom origin, no side effects from `closest()`. |
| random stream vs reference | Checks the answer after every one of 300 adds. |

## How to test

```bash
cd practice/dsa
npm test -- 073
npx vitest 073                  # watch mode
npx vitest run 073 -t "L2"      # one level
npm run test:solution -- 073
```

## Follow-up questions to expect

- **"Can you do better than O(n log k)?"** Quickselect: pick a pivot distance, partition points into closer and farther, recurse only into the side that contains the k-th point. O(n) on average. Use a random pivot to avoid the O(n²) worst case. Question 074 covers it in detail. The k results then come out unsorted; sort them if needed for O(k log k) more.
- **"There are a billion points across many machines."** Each machine computes its own top k, then a coordinator merges them. Correct because the global top k must come from the union of the local top k lists. This is the shape of a scatter-gather search query.
- **"The same query runs thousands of times a second with different origins."** Don't scan every point per query. Index the points spatially: a k-d tree, a quadtree, geohash buckets, or H3 hexagon cells. Look only in the origin's cell and its neighbours, widen if you have fewer than k candidates, then run the heap on the candidates. For high-dimensional vectors (embeddings), use an approximate nearest-neighbour index such as HNSW.
- **"Points move (drivers)."** Keep the spatial index updated as locations come in, and treat each query as a fresh top-k over nearby cells. Caching a top-k list per origin goes stale fast.
- **"What if k is close to n?"** Then the heap holds almost everything and O(n log k) is about O(n log n). Flip it: find the n − k *farthest* points with a min-heap of size n − k and return everything else, or just sort.
