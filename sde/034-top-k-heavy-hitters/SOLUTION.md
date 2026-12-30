# 034 · Top-K heavy hitters in a stream: Solution and analysis

## Why interviewers ask this

- **"Top K" is a classic heap question with a system design tail.** "Trending hashtags", "most viewed products in the last hour", "top talkers on the network" and "hottest cache keys" are all the same problem. The coding part checks the heap; the follow-ups check whether you know what to do when the data doesn't fit in memory.
- **It tests knowledge of probabilistic structures.** Count-min sketch, HyperLogLog and Bloom filters come up in SDE-2 system design rounds. You should be able to explain *why* a sketch only overestimates.
- **Sliding windows are where real systems get tricky.** Expiry has to be incremental, and "exactly one window old" has to be decided one way or the other.

**At SDE-2 level, they expect you to:** write a correct size-k min-heap from scratch (or explain it well if allowed a library), state the complexity as O(n log k), explain count-min sketch error bounds in plain words, and design window expiry with a queue.

## The key idea

**Exact top-k:** count with a hash map, then scan the counts while keeping a heap of the k best. The heap's root is the *worst* of those k. A new item only gets in if it beats the root.

```
k = 3, heap holds the 3 best so far, root = weakest of them

counts: a:9  b:4  c:7  d:2  e:8
after a, b, c:        root = b(4)    [b, a, c]
d(2) < root  → skip
e(8) > root  → replace root with e, sift down → root = c(7)
answer: a, e, c
```

**Count-min sketch:** `depth` rows of `width` counters, one hash function per row.

```
add("x"):   row0[h0(x)]++   row1[h1(x)]++   row2[h2(x)]++
estimate:   min(row0[h0(x)], row1[h1(x)], row2[h2(x)])
```

Other items may share a counter with `x` (a collision) and push it up, but nothing ever pushes it down. So every counter is ≥ the true count, and the minimum is the least polluted one. With `width = e/ε` and `depth = ln(1/δ)`, the estimate is within `ε × total` of the truth with probability at least `1 − δ`.

**Sliding window:** keep events in a queue in time order. Before answering, pop events older than the window from the front and subtract their counts.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Exact counts, `topK` | `Map` plus a size-k heap. Deterministic tie break by name so tests and pagination are stable. |
| L2 | Count-min sketch | `Uint32Array` rows, seeded FNV-1a hash per row, estimate = min. `merge` = add tables cell by cell. |
| L3 | Sliding window | Event queue with a head index; counts map updated on add and on expiry; zero counts deleted. |

### Why a heap of size k instead of sorting?

Sorting all n distinct items is O(n log n). The heap is O(n log k), and k is usually tiny (10, 100). It also works on a stream: you never need all items in memory at once if the counts come from somewhere else.

### Why seeded hashes?

The rows must use *different* hash functions, or every row has the same collisions and depth adds nothing. Mixing the row number into FNV-1a's starting value gives independent-enough hashes for an interview. Production code uses MurmurHash3 or xxHash with different seeds.

### Why the sketch can merge

Each cell is a plain sum. Two sketches built on different servers with the same dimensions and hashes can be added cell by cell, and the result is the sketch of the combined stream. That's why sketches are popular in distributed analytics (Apache DataSketches, Redis Bloom's `CMS.MERGE`).

### Queue with a head index

`Array.shift()` is O(n) in the worst case. The solution keeps a `head` index and only compacts the array when the dead prefix is large. That keeps each operation O(1) amortised.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function topKFromCounts(counts: Map<string, number>, k: number): ItemCount[] {
  const heap = new WorstFirstHeap();
  for (const [item, count] of counts) {
    const x = { item, count };
    if (heap.size < k) heap.push(x);
    else if (better(x, heap.peek()!)) heap.replaceTop(x);
  }
  return heap.items.sort((a, b) => (better(a, b) ? -1 : 1));
}

estimate(item: string): number {
  let min = Infinity;
  for (let r = 0; r < this.depth; r++) min = Math.min(min, this.rows[r]![hash(item, r) % this.width]!);
  return min;
}

private expire(): void {
  const cutoff = this.now() - this.windowMs;
  while (this.head < this.events.length && this.events[this.head]!.t <= cutoff) {
    const e = this.events[this.head++]!;
    const left = this.counts.get(e.item)! - e.count;
    if (left === 0) this.counts.delete(e.item); else this.counts.set(e.item, left);
  }
}
```

## Complexity

| Operation | Time | Space |
| --- | --- | --- |
| `HeavyHitters.add` | O(1) | O(distinct items) |
| `topK(k)` | O(n log k) for n distinct items | O(k) |
| Sketch `add`, `estimate` | O(depth) | O(width × depth), independent of the stream |
| Sketch `merge` | O(width × depth) | |
| Sliding `add` | O(1) amortised | O(live events) |
| Sliding `topK` | O(expired) + O(n log k) | |

## Common mistakes

1. **A max-heap of all items**, then popping k times. It works, but it's O(n + k log n) with O(n) memory and misses the point of the size-k heap.
2. **Comparing the wrong way in the min-heap.** The root must be the *weakest* of the k best. Reversing the comparison keeps the k worst items.
3. **No tie breaker.** Results change between runs and tests become flaky.
4. **Using the same hash for every sketch row**, so depth gives no benefit.
5. **Taking the average instead of the minimum** of the sketch rows. The average includes all the collision noise.
6. **Claiming a count-min sketch can find the top k on its own.** It answers "how many times did I see X?" To get the top k you still need a candidate set: keep a small heap of items whose estimate is high as they arrive.
7. **Off-by-one at the window edge**, or rescanning all events on every query.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| counts and top-k | Basic behaviour. |
| ties by name | Deterministic output (mistake 3). |
| add with count, large k, k = 0 | Edge cases. |
| invalid counts and k | `RangeError`, not silent garbage. |
| matches a full sort | Checks the heap logic on a skewed stream (mistake 2). |
| sketch exact with a wide table | Sanity check of hashing and `totalCount`. |
| never underestimates | The fundamental property, on a tiny table with many collisions. |
| error bound | `fromError` gives the promised accuracy for a heavy item. |
| `fromError` dimensions | The formula `ceil(e/ε)` and `ceil(ln(1/δ))`. |
| merge | Cell-wise addition and the dimension check. |
| window expiry at the boundary | "Exactly `windowMs` old" is expired. |
| per-event expiry, size | Counts are reduced per event, and empty items disappear. |
| ranking changes over time | A realistic "trending" scenario. |
| 100k events | Expiry is incremental (mistake 7). |

## How to test

```bash
cd practice/sde
npm test -- 034
npx vitest 034                  # watch mode
npx vitest run 034 -t "L2"      # one level
npm run test:solution -- 034
```

## Follow-up questions to expect

- **"Trending hashtags for the whole of Twitter."** Count locally on each ingest server for a short interval, send partial counts (or sketches) to aggregators partitioned by hashtag, and have each aggregator keep its own top k. A final node merges the partial top-k lists. This is the classic "top K" system design answer, often built on Kafka plus Flink or Spark Streaming.
- **"Is merging local top-k lists exact?"** No. An item that is 11th everywhere can be 1st overall. Fix it by sending more than k from each node, or by sending sketches, or by a second pass that asks every node for the exact counts of the candidates.
- **"Memory is fixed, no matter how many distinct items."** Use **Misra-Gries** or **Space-Saving**: keep exactly k counters, and when a new item arrives with no free counter, decrement all (Misra-Gries) or replace the smallest (Space-Saving). Both guarantee that any item above n/k is kept.
- **"Sliding window, but at millions of events per second."** Don't store every event. Bucket by time (for example one sketch or one count map per second), and keep a ring of 60 buckets for a one-minute window. Adding and expiring are then per bucket, not per event. The window becomes slightly coarse, which is usually fine.
- **"How do you choose epsilon and delta?"** Epsilon is the error as a fraction of the total stream. If the stream has 1 billion events and you care about items with at least 1 million, epsilon around 0.0001 gives ±100k error. Delta is how often you allow being outside that bound; 0.01 is typical.
