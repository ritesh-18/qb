# 005 · Top K Frequent Elements: Solution and analysis

## Why interviewers ask this

- **It has three good answers, and the interviewer wants to hear you compare them.** Sort by count (O(n log n)), a min-heap of size k (O(n log k)), or bucket sort by count (O(n)). Knowing *why* each works, and when you'd pick each, is the point.
- **It is everywhere in real systems.** Trending hashtags, the most-viewed products in the last hour, the noisiest API clients, the most common error messages in logs. Twitter's trends, Google search suggestions and Amazon's best-seller lists are all "top k by frequency" at heart, often on a stream.
- **Ties are a hidden test.** Saying "what should happen when two values have the same count?" before you code is the kind of clarifying question that marks a senior candidate. Here the rule is explicit so the tests are deterministic.

**At SDE-2 level, they expect you to:** count with a hash map, then explain heap vs bucket sort with complexities, code one of them cleanly, and discuss the streaming version (L3) including what changes at scale.

## The key idea

Two steps:

1. **Count** every value with a hash map. O(n).
2. **Select** the k values with the biggest counts. This is where the choices are.

**Bucket sort by frequency.** A count is always between 1 and n. So make an array of buckets indexed by count, drop each value into `bucket[count]`, and read the buckets from the top.

```
nums = [1,1,1,2,2,3,4,4]
counts: 1->3, 2->2, 3->1, 4->2

bucket[3] = [1]
bucket[2] = [2, 4]
bucket[1] = [3]

read from the top, k = 3:  1, then 2, 4   -> [1, 2, 4]
```

To honour the tie rule, sort the values inside a bucket before taking them. Only buckets you actually read get sorted, and their total size is at most the number of distinct values.

## How to recognise this pattern

- "Most frequent", "top k", "k largest/smallest", "trending", "k closest".
- A hint that n is big but k is small: think heap of size k.
- A bounded range for the sort key (counts are 1..n): think bucket or counting sort.

Other problems that use it: **Top K Frequent Words**, **K Closest Points to Origin**, **Kth Largest Element in an Array** (heap or quickselect), **Sort Characters by Frequency**.

## Approaches

**1. Brute force: O(n · d).** For each distinct value, scan the whole array to count it. Then sort.

**2. Count, then sort all distinct values: O(n + d log d).** Simple and often fine.

```
counts = hash map
entries = sort counts by (count desc, value asc)
return first k
```

**3. Count, then a min-heap of size k: O(n + d log k).** Keep the k best seen so far; the heap's top is the weakest of them, so a new candidate only needs to beat that one. Best when k is much smaller than d, and it works on a stream.

```
for (value, count) in counts:
  push into heap; if heap.size > k: pop the weakest
return heap contents sorted best-first
```

**4. Count, then bucket sort: O(n) plus sorting ties.** Optimal in the worst case when there are no tie-breaking rules.

**How to talk through it:** "First I count with a hash map, that's O(n). Sorting all distinct values by count works, O(d log d). If k is small, a min-heap of size k is O(d log k). But counts are bounded by n, so I can bucket by count and read from the highest bucket down, which is linear. JavaScript doesn't have a built-in heap, so I'll go with buckets."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Correct top k with a tie rule | Count in a `Map`, explicit `RangeError` for a bad `k`. |
| L2 | 200k values, 100k distinct | Bucket sort by count; sort only the buckets you read. |
| L3 | Words; a live tracker | One generic `topKByBuckets` with a comparator; `remove` deletes items at count 0. |

### Why the tie rule changes the complexity

Without a tie rule, the bucket approach is strictly O(n). With "smaller value first", values inside one bucket must be sorted. In the worst case (all values distinct, all counts 1) that's one bucket with d values, so O(d log d). This is worth saying out loud: requirements change the bound.

### Designing the live tracker

| Design | `add` / `remove` | `top(k)` | Notes |
| --- | --- | --- | --- |
| Count map, bucket on query (this solution) | O(1) | O(d + used-bucket sorting) | Simplest. Good when queries are rare. |
| Count map + sorted structure (balanced tree of `(count, item)`) | O(log d) | O(k) | Good when queries are frequent. |
| LFU-style "frequency list" (doubly linked list of count buckets) | O(1) | O(k) without tie sorting | Same structure as the LFU cache. |

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
function topKByBuckets<T>(counts: Map<T, number>, k: number, cmp: (a: T, b: T) => number): T[] {
  let maxFreq = 0;
  for (const c of counts.values()) if (c > maxFreq) maxFreq = c;
  const buckets: T[][] = Array.from({ length: maxFreq + 1 }, () => []);
  for (const [x, c] of counts) buckets[c]!.push(x);

  const out: T[] = [];
  for (let f = maxFreq; f >= 1 && out.length < k; f--) {
    const b = buckets[f]!;
    if (b.length === 0) continue;
    b.sort(cmp);                       // only the buckets we actually read
    for (const x of b) {
      out.push(x);
      if (out.length === k) break;
    }
  }
  return out;
}
```

The buckets array has `maxFreq + 1` entries, not `n + 1`. That keeps memory small when counts are low.

## Complexity

n = number of items, d = distinct items.

| Function | Time | Space |
| --- | --- | --- |
| `topKFrequent`, `topKFrequentWords` | O(n + d log d) worst case (ties); O(n) when buckets are small | O(d) |
| `FrequencyTracker.add`, `remove`, `count` | O(1) | O(d) |
| `FrequencyTracker.top` | O(d) plus sorting the buckets it reads | O(d) |

## Common mistakes

1. **Using `nums.sort()` without a comparator.** JavaScript sorts numbers as strings, so `[10, 9]` stays `[10, 9]`. Always pass `(a, b) => a - b`.
2. **Using `localeCompare` for tie-breaking** when the spec says plain comparison. They differ for uppercase letters and accents.
3. **Forgetting the tie rule entirely**, so the output depends on hash map order. The test with `[9, 8, 7]` catches it.
4. **A max-heap of all d items** instead of a min-heap of size k. It's O(d log d), no better than sorting.
5. **Not validating `k`.** `k = 0` should be an error, not an empty array that hides a bug in the caller.
6. **Leaving zero counts in the tracker**, so an item that was removed still shows up in `top`.
7. **Allocating `n + 1` buckets** for every call, even when the maximum count is small.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| highest count first | The core behaviour. |
| ties by smaller value | The ordering contract (mistake 3), including all-equal counts. |
| k larger than distinct, empty input | Boundaries. |
| negative and large values | No assumption that values are small or positive. |
| invalid k | `RangeError`, not a silent wrong answer (mistake 5). |
| random vs brute force | 300 seeded arrays compared against a count-and-sort reference. |
| 200k with 100k distinct | The rescanning brute force is O(n · d), about 20 billion steps. |
| 200k all distinct | The worst case for tie sorting; also catches string sorting (mistake 1). |
| 200k copies of three values | Large counts, close ties. |
| words, code-unit order | `'B' < 'a'` checks plain comparison (mistake 2). |
| tracker add/remove/zero | The live semantics (mistake 6). |
| tracker random sequence | 500 seeded operations checked against a brute-force list. |

## How to test

```bash
cd practice/dsa
npm test -- 005
npx vitest 005                  # watch mode
npx vitest run 005 -t "L2"      # one level
npm run test:solution -- 005
```

## Follow-up questions to expect

- **"The stream is too big to count everything exactly."** Use a **Count-Min Sketch** (a small 2D array of counters with several hash functions, which overestimates but never underestimates) plus a heap of the current top k. Or the **Space-Saving** / **Misra-Gries** algorithm, which keeps only k counters and guarantees to find heavy hitters. Redis has Top-K and Count-Min Sketch in its probabilistic data types.
- **"Top k in the last 5 minutes, not all time."** Keep counts per time bucket (for example, per minute) and add the last 5. Subtract the bucket that falls out of the window. This is how trending systems usually work.
- **"Top k across 100 servers."** Each server's local top k is not enough: a value can be 11th everywhere and 1st overall. Either send full counts (or sketches) to an aggregator, or use a two-round protocol (the TPUT algorithm) that bounds what each server must send.
- **"Why not quickselect?"** Quickselect finds the k-th largest count in O(d) on average, then you take everything above it. It's a good answer when you don't need the k results in sorted order. Its worst case is O(d²) unless you pick pivots randomly.
