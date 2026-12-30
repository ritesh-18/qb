# 076 · Find Median from Data Stream: Solution and analysis

## Why interviewers ask this

- **It is the classic "two heaps" problem.** No single standard structure gives you the middle of a changing set cheaply. The trick of splitting the data into a lower half and an upper half, each in its own heap, is a reusable idea, and interviewers want to see whether you can invent or recall it and keep the two halves balanced without bugs.
- **It is a design question in disguise.** The interviewer controls the follow-ups: "what if only the last k values count?" (L3), "what if memory is limited?", "what if values are small integers?". Each one changes the best structure, so it shows how you reason about trade-offs.
- **Real systems need it.** Latency dashboards show the median (p50) and other percentiles; trading systems track rolling medians of prices; anomaly detectors compare a value with the rolling median. At large scale these use sketches (t-digest, HDR histograms), but the exact two-heap version is the base everyone learns first.

**At SDE-2 level, they expect you to:** write the two-heap `MedianFinder` cleanly with a clear balance rule, give O(log n) and O(1), and discuss the sliding-window version (lazy deletion or a sorted structure) even if you don't finish coding it.

## The key idea

Keep the smaller half of the numbers in a **max-heap** (`low`) and the larger half in a **min-heap** (`high`). The two middle values are then sitting at the two tops.

```text
numbers so far: 1 2 3 5 8 9 10

   low (max-heap)          high (min-heap)
   [3, 2, 1, 5]            [8, 9, 10]
    top = 5                 top = 8

low has one more → median = low.top = 5
add 4: 4 <= 5 → low gets it: low has 5, high 3 → move low.top (5) to high
   low [4,3,2,1] top 4     high [5,8,9,10] top 5     even count → (4 + 5) / 2 = 4.5
```

Two rules keep it correct:

1. **Order:** every value in `low` is ≤ every value in `high`. You get this by sending a new value to `low` if it is ≤ `low`'s top, otherwise to `high`.
2. **Balance:** `low` has the same number of values as `high`, or exactly one more. After each add, move one top across if a heap is too big.

## How to recognise this pattern

- "median", "middle", "balance point" of a set that **changes** over time.
- More generally, "keep the k-th smallest available while values are added": a max-heap below and a min-heap above the boundary.
- Signals for the L3 lazy-deletion trick: a sliding window, or "remove a value from a heap" when you only have a binary heap.

Other problems that use two heaps: IPO (maximise capital), Sliding Window Median, Find Right Interval, and any running percentile (put 95% of values in `low` instead of 50%).

## Approaches

| Approach | `addNum` | `findMedian` | Notes |
| --- | --- | --- | --- |
| Keep everything; sort when asked | O(1) | O(n log n) | Fine if you ask once at the end. |
| Sorted array with binary-search insert | O(n) | O(1) | Insertion shifts the array. Decent up to tens of thousands. |
| **Two heaps** | **O(log n)** | **O(1)** | The standard answer. |
| Balanced BST / order-statistic tree | O(log n) | O(log n) | Also handles deletion. Java `TreeMap` with counts, C++ `multiset`. |
| Counting array (values in a small range) | O(1) | O(range) | If values are 0–100, count them and walk the counts. |

```text
addNum(x):
    if low is empty or x <= low.top: low.push(x) else high.push(x)
    if low.size > high.size + 1: high.push(low.pop())
    elif high.size > low.size:   low.push(high.pop())

findMedian():
    if low.size > high.size: return low.top
    return (low.top + high.top) / 2
```

**How to talk through it in an interview:** "Sorting each time is O(n log n) per query. A sorted array makes queries O(1) but inserts O(n). What I really need is the largest of the bottom half and the smallest of the top half, and a heap is the structure that gives me a max or a min cheaply. So two heaps, kept balanced." Then write the two rules above before the code.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Running median, `size`, error when empty | Correctness: even counts average the two middles. |
| L2 | 200,000 adds, median after each | Two heaps; at most one move between them per add. |
| L3 | Median of every window of k | Two heaps with **lazy deletion**: mark leaving values, drop them when they reach a top, and track live sizes separately. |

### Lazy deletion, step by step

A binary heap can only remove its top. When a value leaves the window it is usually somewhere in the middle. Instead of searching for it:

1. Mark it as dead.
2. Decrease the live size of the heap it belongs to.
3. Whenever a dead entry reaches the top of a heap, pop and discard it (`prune`). Always prune after anything that can change a top.
4. Balance using the **live** sizes, never `heap.size`.

The heaps can temporarily hold dead entries, but at most n in total, so every operation stays O(log n).

### Why the heaps hold indexes, not values

If the window contains three copies of `5`, "delete a 5" is ambiguous: which heap is the dead copy in? Getting this wrong makes the live sizes drift and gives wrong medians on inputs with many duplicates. The reference stores **indexes** into `nums` and compares by `(value, index)`. Every entry is then unique, so "is index i in `low`?" has an exact answer: yes exactly when `(nums[i], i)` ≤ `low`'s top.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export class MedianFinder {
  private readonly low = new Heap(maxFirst);   // smaller half
  private readonly high = new Heap(minFirst);  // larger half

  addNum(num: number): void {
    if (this.low.size === 0 || num <= this.low.peek()) this.low.push(num);
    else this.high.push(num);
    if (this.low.size > this.high.size + 1) this.high.push(this.low.pop());
    else if (this.high.size > this.low.size) this.low.push(this.high.pop());
  }

  findMedian(): number {
    if (this.size === 0) throw new RangeError('no numbers added yet');
    if (this.low.size > this.high.size) return this.low.peek();
    return (this.low.peek() + this.high.peek()) / 2;
  }
}
```

The sliding window, using indexes and lazy deletion:

```ts
const less = (i: number, j: number) => nums[i]! < nums[j]! || (nums[i] === nums[j] && i < j);

const prune = (h: Heap) => {
  while (h.size > 0 && dead.has(h.peek())) dead.delete(h.pop());
};

const remove = (i: number) => {
  dead.add(i);
  if (!less(low.peek(), i)) { lowSize--; prune(low); }   // i lives in low
  else { highSize--; prune(high); }
  rebalance();                                           // uses lowSize / highSize
};

for (let i = k; i < nums.length; i++) {
  add(i);
  remove(i - k);
  out.push(median());
}
```

## Complexity

| Operation | Time | Space |
| --- | --- | --- |
| `addNum` | O(log n) | O(n) total |
| `findMedian` | O(1) | |
| `medianSlidingWindow` | O(n log n) | O(n) (dead entries can pile up inside the heaps) |

## Common mistakes

1. **Pushing to `low` and `high` alternately** without checking the value. The halves stop being ordered and the tops are no longer the middle values.
2. **Balancing before placing the value**, or balancing only one way. Both directions must be checked after every add.
3. **Using `heap.size` instead of the live size** in the sliding window. Dead entries make the heaps look unbalanced when they are not.
4. **Forgetting to prune after a move.** Popping from `low` to `high` can expose a dead entry at `low`'s top, which then gets used as the median.
5. **Deleting by value when values repeat** (see "Why the heaps hold indexes"). The random test with values from −4 to 4 catches this.
6. **Integer division for the even case.** In Java or C++, `(a + b) / 2` with ints truncates `4.5` to `4`, and `a + b` can overflow. Use `a / 2.0 + b / 2.0` or a 64-bit type.
7. **Returning `0` or `NaN` for an empty stream.** The README asks for a `RangeError`; in an interview, ask what they want.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| worked example, `size` | The basic contract. |
| empty stream | `RangeError` instead of a made-up number. |
| single and all-equal values | Ties at the boundary. |
| descending input and negatives | Exercises the "move from low to high" direction. |
| even count | The average of the two middles. |
| random streams vs sort | 1,200 answers checked against a brute-force median. |
| values up to 1e9 | Averages of large values stay exact. |
| 200,000 random adds | O(log n) passes in tens of milliseconds; a sorted array or sort-per-query does not. |
| 200,000 sorted adds | Every add goes to the same side; balance must keep working. |
| window example, k = 1, k = n | Boundaries of the window size. |
| even windows with repeats | Mistakes 3 and 5. |
| random windows vs sort | 150 random inputs with heavy duplication. |
| 100,000 numbers, k = 50,000 | Rules out sorting or sorted-array windows (billions of steps). |

## How to test

```bash
cd practice/dsa
npm test -- 076
npx vitest 076                  # watch mode
npx vitest run 076 -t "L2"      # one level
npm run test:solution -- 076
```

## Follow-up questions to expect

- **"99% of values are between 0 and 100."** Keep a counting array for 0–100 plus two counters (or small heaps) for values outside it. Finding the median walks at most 101 buckets. This is the idea behind histogram-based percentiles in monitoring tools.
- **"I need the 95th percentile, not the median."** Same two heaps, different balance: keep about 95% of the values in `low`. The top of `low` is then the p95.
- **"There are a billion values and limited memory."** Exact medians need all the values. Use a quantile sketch: t-digest, KLL or an HDR histogram keeps a small summary with a known error bound and can be merged across servers. Prometheus, Datadog and Elasticsearch percentiles are approximate for this reason.
- **"The values are spread across many servers."** Exact: binary-search on the value, asking each server "how many of your values are ≤ x?". Approximate: merge the servers' sketches.
- **"Sliding window, but by time (last 5 minutes) instead of count."** Same lazy deletion; remove entries whose timestamp has fallen out of the window, which can be several per step. Or use a balanced BST keyed by `(value, id)` so removal is direct.
