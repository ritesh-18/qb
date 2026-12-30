# 146 · Range Sum Query with Updates: Solution and analysis

## Why interviewers ask this

- **It tests whether you can trade off read cost against write cost.** Prefix sums are perfect for read-only data; this problem adds writes and asks you to find the structure that balances both.
- **The segment tree is the general tool** for "range query + update": sums, minimums, maximums, GCDs, counts. Once you've written one, you can adapt it in an interview in minutes.
- **L3 (lazy propagation) separates people who've memorised the basic tree from people who understand it.** It's the standard hard follow-up.
- **Real-world grounding:** time-series dashboards ("total requests between 10:00 and 10:15, with late data still arriving"), order books (volume at price ranges), leaderboards and rank queries, and game engines (range updates on terrain or damage). Databases solve the same problem with aggregate indexes and materialised views.

**At SDE-2 level, they expect you to:** explain why neither prefix sums nor a plain array is enough, build a segment tree (recursive or iterative) without index bugs, and know when a Fenwick tree is the simpler choice. Lazy propagation is expected to be at least explainable, and codeable at strong SDE-2 level.

## How to recognise this pattern

- "Range query" plus "update" in the same problem, with many of each.
- The query is an associative operation (sum, min, max, GCD, XOR): you can combine two halves' answers into one.
- Constraints around 10^5 operations, which rule out O(n) per operation.
- "Add to a range" plus "query a range": lazy segment tree, or two Fenwick trees.

Other problems that use it: **Count of Smaller Numbers After Self** (147), **Range Minimum Query**, **My Calendar III**, **Falling Squares**, **Count of Range Sum**.

## The key idea

Split the array into halves, then halves of halves, and store the sum of each piece. Any range can be covered by O(log n) of these pieces, and changing one element only touches the O(log n) pieces that contain it.

```
nums:        [1, 3, 5, 7, 9, 11]

                    [0..5] = 36
                 /              \
          [0..2] = 9          [3..5] = 27
          /      \             /       \
     [0..1]=4   [2]=5     [3..4]=16   [5]=11
     /    \               /     \
  [0]=1  [1]=3         [3]=7   [4]=9

sumRange(1, 4) = [1] + [2] + [3..4] = 3 + 5 + 16 = 24     (3 nodes, not 4 elements)
update(3, 0):  change [3], then [3..4], [3..5], [0..5]   (one path to the root)
```

### The iterative version (used for L1 and L2)

Store leaves at positions `n .. 2n−1` and each parent at `i` with children `2i` and `2i+1`. To sum `[l, r)`, move both ends up one level at a time. If `l` is a right child, its parent covers too much on the left, so add `l` itself and step right. If `r` is a right child (half-open), add `r − 1` and step left. It's about ten lines and works for any n, not just powers of two.

### Lazy propagation (L3)

Adding to a range one element at a time is O(n). Instead, when a node's whole range is inside the update, change its sum by `delta × size` and write `delta` in a **lazy** tag on that node: "every element below me still owes this much". Only when a later operation needs to go **below** that node do you **push** the tag down to its two children. Each operation visits O(log n) nodes.

```
addRange(0, 3, +10) on 8 elements:
       [0..7]
      /      \
  [0..3]*     [4..7]          * sum += 10 × 4, lazy = 10. Children untouched for now.
```

## Approaches

**1. Brute force: a plain array.** `update` is O(1), `sumRange` loops: O(n). With 10^5 queries of size 10^5: 10^10 steps.

**2. Prefix sums.** `sumRange` is O(1) as `pre[r+1] − pre[l]`, but `update` must fix every prefix after the index: O(n). Great when updates are rare.

**3. Square-root decomposition.** Split into blocks of size √n and keep each block's sum. Both operations become O(√n), about 316 steps for n = 10^5. Easy to write and a good stepping stone to mention.

**4. Optimal: segment tree or Fenwick tree.** O(log n) for both, about 17 steps for n = 10^5. A Fenwick tree is shorter for sums but handles only invertible operations (sum, XOR) easily, not min or max, and range add + range sum needs two of them. The segment tree handles everything.

**How to talk through it in an interview:** "Prefix sums make reads O(1) and writes O(n); a plain array is the opposite. I want both logarithmic. A segment tree stores sums of halves recursively, so any range is O(log n) pieces and an update touches one root-to-leaf path. If the interviewer adds range updates, I'll add lazy tags so a fully-covered node absorbs the update without visiting its children."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Point update, range sum, validation | Iterative tree in a `Float64Array` of size 2n. One `checkRange` helper for every method. |
| L2 | O(log n) proven by a performance test | Same code: the iterative tree is already O(log n), with low constant factors (no recursion, typed array). |
| L3 | Range add | Recursive tree of size 4n with `sum` and `lazy` arrays. `apply` updates a node and its tag; `push` moves a tag to the children before descending. |

### Why a `Float64Array`?

It's a single contiguous block of numbers, so it's faster and lighter than a JavaScript array of boxed values, and every slot starts at 0. Integers up to 2^53 are exact in it, which covers 10^5 × 10^9 = 10^14.

### Why 4n nodes for the recursive tree?

For n that isn't a power of two, the recursive tree's indexes can exceed 2n. 4n is a safe upper bound. (The exact bound is 2 · next power of two.)

### Why `push` before recursing, and recompute `sum` after?

If you descend into children while the parent still holds an unpushed tag, the children's sums are stale, and recomputing the parent from them would lose the pending add. Push first, recurse, then set `sum[node] = sum[left] + sum[right]`.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
update(index: number, val: number): void {
  checkRange(this.n, index, index);
  let i = index + this.n;
  this.tree[i] = val;
  for (i >>= 1; i >= 1; i >>= 1) this.tree[i] = this.tree[2 * i]! + this.tree[2 * i + 1]!;
}

sumRange(left: number, right: number): number {
  checkRange(this.n, left, right);
  let sum = 0;
  for (let l = left + this.n, r = right + this.n + 1; l < r; l >>= 1, r >>= 1) {
    if (l & 1) sum += this.tree[l++]!;
    if (r & 1) sum += this.tree[--r]!;
  }
  return sum;
}
```

Lazy propagation in L3:

```ts
private apply(node: number, lo: number, hi: number, delta: number): void {
  this.sum[node] += delta * (hi - lo + 1);
  this.lazy[node] += delta;
}

private add(node: number, lo: number, hi: number, l: number, r: number, delta: number): void {
  if (r < lo || hi < l) return;                                     // no overlap
  if (l <= lo && hi <= r) { this.apply(node, lo, hi, delta); return; } // full cover: stop here
  this.push(node, lo, hi);                                          // partial: hand the tag down first
  const mid = (lo + hi) >> 1;
  this.add(2 * node, lo, mid, l, r, delta);
  this.add(2 * node + 1, mid + 1, hi, l, r, delta);
  this.sum[node] = this.sum[2 * node] + this.sum[2 * node + 1];
}
```

## Complexity

| Operation | Time | Space |
| --- | --- | --- |
| Build | O(n) | O(n) (2n for iterative, 4n for recursive) |
| `update`, `sumRange` (L1/L2) | O(log n) | O(1) extra |
| `addRange`, `sumRange`, `get` (L3) | O(log n) | O(log n) recursion |

## Common mistakes

1. **Using prefix sums and rebuilding on update**, which is O(n) per update.
2. **Off-by-one between inclusive and half-open ranges.** The iterative loop uses `[l, r)`, so pass `right + 1`.
3. **Allocating 2n for the recursive tree.** It needs up to 4n; index overflow gives `undefined` and `NaN` sums.
4. **Forgetting to update ancestors after a point update**, so higher nodes keep the old sum.
5. **Applying a lazy tag without multiplying by the segment size.** A node's sum changes by `delta × (hi − lo + 1)`, not `delta`.
6. **Descending without pushing**, or forgetting to clear the tag after pushing, which applies the add twice.
7. **No validation**: `sumRange(2, 1)` silently returning 0 hides bugs in the caller.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example | Basic behaviour. |
| single ranges, negatives, zeros | Correct sums with mixed signs. |
| single element, length 7 | Non-power-of-two sizes (mistake 3). |
| `RangeError` cases | Validation, including an empty array (mistake 7). |
| random operations vs brute force | 20 random arrays with 200 mixed operations each (mistake 4). |
| 100k updates + 100k wide sums | O(log n) vs O(n) per query (mistake 1). |
| large values | Sums up to 10^14 stay exact. |
| every prefix and suffix | Exercises every boundary of the iterative loop (mistake 2). |
| constructor copies input | The tree doesn't alias the caller's array. |
| range add basics | L3 behaviour. |
| overlapping adds | Tags from several adds combine (mistakes 5 and 6). |
| L3 `RangeError` cases | Same validation rules. |
| random adds vs brute force | Lazy propagation against a simple array. |
| 100k wide adds + 100k wide sums | O(log n) range adds; the expected total is rebuilt with a difference array. |

## How to test

```bash
cd practice/dsa
npm test -- 146
npx vitest 146                  # watch mode
npx vitest run 146 -t "L2"      # one level
npm run test:solution -- 146
```

## Follow-up questions to expect

- **"Range minimum instead of sum?"** Replace `+` with `Math.min` and the identity 0 with `Infinity`. With range add, a node's min changes by `delta` (not `delta × size`). A Fenwick tree can't do range min with arbitrary updates, which is a good reason to know the segment tree.
- **"Range *assign* (set every element in a range to x) instead of add?"** The lazy tag becomes "set to x", and pushing a set overrides any pending add below. If you support both, define the order: a set clears earlier adds.
- **"The index range is 10^9 but only 10^5 positions are ever used."** Either compress coordinates first (sort the used positions and map them to 0..k−1), or build a **dynamic segment tree** that creates nodes only when touched.
- **"How would a database do this?"** For a time series, keep pre-aggregated rollups per minute, hour and day (like a three-level segment tree), and answer a range by combining a few rollups plus raw data at the edges. Tools like Prometheus recording rules and TimescaleDB continuous aggregates follow this idea.
- **"Can you answer queries on old versions of the array?"** A **persistent segment tree** copies only the O(log n) nodes on the update path, sharing the rest, so every version stays queryable with O(log n) extra memory per update.
