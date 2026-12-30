# 071 · Kth Largest Element in a Stream: Solution and analysis

## Why interviewers ask this

- **It is the cleanest test of "do you know when to use a heap".** A heap (also called a priority queue) is a tree stored in an array that always gives you its smallest (min-heap) or largest (max-heap) item in O(1), and lets you insert or remove in O(log n). Many candidates reach for sorting. The interviewer wants to see you notice that only k values ever matter.
- **The counter-intuitive part is the direction of the heap.** To track the k *largest* values you use a *min*-heap. People who have memorised the answer say it; people who understand it can explain why. Interviewers probe that.
- **It is a real production pattern.** Leaderboards (top players), monitoring ("p99 latency" style top-k), trending topics, and "show the 10 most expensive queries" in a database dashboard all keep a bounded heap over a stream instead of storing everything.

**At SDE-2 level, they expect you to:** reach the size-k min-heap within a few minutes, write the heap (or explain the language's priority queue) without bugs, state O(log k) per add and O(k) memory, and discuss what changes when values can be removed (L3).

## The key idea

Keep a **min-heap that holds exactly the k largest values seen so far**. The smallest of those k values, the heap's top, is the k-th largest overall.

```text
k = 3, stream so far: 2 4 5 8          min-heap of the top 3:  [4, 5, 8]   top = 4

add(3):  3 < top(4)  → 3 can never be in the top 3. Drop it.     answer 4
add(10): 10 > top(4) → replace the top with 10, sift down:  [5, 8, 10]  answer 5
add(9):  9 > top(5)  → replace:                              [8, 9, 10]  answer 8
```

Why a *min*-heap? Because the question you ask on every add is "is the new value bigger than the weakest member of the top k?". The weakest member is the minimum of the group, so you want the minimum at the top.

Once a value is smaller than the current k-th largest, it can never come back: the k-th largest only goes up as values arrive. That is why you can throw it away, and why memory stays O(k).

## How to recognise this pattern

Clues in the problem statement:

- "k-th largest", "k-th smallest", "top k", "k most frequent", "k closest".
- Data arrives as a **stream**, or the input is too big to sort, or you are asked for an answer after every insert.
- You need only the boundary element (the k-th), not the full order.

The rule of thumb: **for the k largest, keep a min-heap of size k; for the k smallest, keep a max-heap of size k.** The heap's top is the boundary.

Other problems that use this pattern: 073 K Closest Points to Origin, Top K Frequent Elements, 074 Kth Largest Element in an Array, Find K Pairs with Smallest Sums.

## Approaches

| Approach | `add` time | Memory | Notes |
| --- | --- | --- | --- |
| Keep everything, sort on every add | O(n log n) | O(n) | Correct, hopeless on a long stream. |
| Keep everything in a sorted array (binary search + insert) | O(n) | O(n) | Better, still linear because inserting shifts the array. |
| Keep only the top k in a sorted array | O(k) | O(k) | Good when k is tiny. |
| **Min-heap of size k** | **O(log k)** | **O(k)** | Optimal. |

```text
brute force:      all.push(v); all.sort(desc); return all[k-1]
sorted top k:     insert v at its place in top (O(k) shift); if top.length > k drop the smallest
heap:             if heap.size < k: push(v)
                  else if v > heap.peek(): replaceTop(v)
                  return heap.size == k ? heap.peek() : undefined
```

**How to talk through it in an interview:** start with "the simplest correct thing is to sort every time", give its cost, then say "but I only ever need the k biggest values, and of those only the smallest one". That sentence leads straight to a bounded min-heap. Then mention that `replaceTop` (pop and push in one sift-down) saves half the work compared with `pop()` followed by `push()`.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `add` returns the k-th largest so far | Correctness first: duplicates count, `undefined` while fewer than k values. Any approach passes. |
| L2 | k = 50,000, 200,000 adds | Size-k min-heap. Drop values that can't matter. O(log k) per add, O(k) memory. |
| L3 | `remove(val)` | Dropped values can come back, so you must keep **everything**. The reference uses a sorted array with binary search. |

### Why L3 changes the data structure

In L2, a value below the k-th largest is gone forever. With removals that is false: remove one of the top k and the next value below must take its place, so you need to know what it is. You now need an ordered collection of *all* values.

Options, in order of how often you'd say them in an interview:

1. **Sorted array + binary search** (the reference): O(log n) to find, O(n) to insert or delete because of the shift. The shift is a fast memory move, so this is perfectly fine for tens of thousands of values, and it is short and hard to get wrong.
2. **Two heaps with lazy deletion**: a min-heap for the top k and a max-heap for the rest, plus a "to be deleted" counter map. Deleted values stay inside a heap until they reach the top, then get discarded. O(log n) per operation. Question 076 L3 uses exactly this technique for a sliding-window median.
3. **A balanced binary search tree or order-statistic tree** (Java `TreeMap`, C++ `multiset`, or a Fenwick tree over compressed values): O(log n) everything. JavaScript has no built-in sorted container, which is why option 1 is the practical answer here.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export class KthLargest {
  private readonly heap = new MinHeap(); // the k largest values; top = k-th largest

  constructor(private readonly k: number, nums: number[] = []) {
    checkK(k);
    for (const n of nums) this.add(n);   // reads nums, never mutates it
  }

  add(val: number): number | undefined {
    if (this.heap.size < this.k) this.heap.push(val);
    else if (val > this.heap.peek()!) this.heap.replaceTop(val);
    return this.heap.size === this.k ? this.heap.peek() : undefined;
  }
}
```

`replaceTop` is the one heap operation worth knowing by heart. It overwrites the root and sifts it down, moving children up instead of swapping:

```ts
replaceTop(x: number): void {
  const a = this.a, n = a.length;
  let i = 0;
  for (;;) {
    const l = 2 * i + 1;
    if (l >= n) break;
    const r = l + 1;
    const c = r < n && a[r]! < a[l]! ? r : l;   // the smaller child
    if (a[c]! >= x) break;
    a[i] = a[c]!;
    i = c;
  }
  a[i] = x;
}
```

L3 keeps a sorted array; the k-th largest is at index `length - k`:

```ts
kth(): number | undefined {
  const n = this.sorted.length;
  return n < this.k ? undefined : this.sorted[n - this.k];
}
```

## Complexity

| Operation | Time | Space |
| --- | --- | --- |
| `KthLargest` constructor | O(m log k) for m initial values | O(k) |
| `KthLargest.add` | O(log k) | O(1) extra |
| `KthLargestWithRemove.add` / `remove` | O(log n) search + O(n) shift | O(n) total |
| `KthLargestWithRemove.kth` | O(1) | |

## Common mistakes

1. **Using a max-heap of everything.** Then finding the k-th largest means popping k times on every add: O(k log n), and memory grows without limit.
2. **Using a max-heap of size k.** The top would be the largest value, which tells you nothing about whether a new value belongs in the top k.
3. **Returning the top before the heap has k values.** With fewer than k values, the top is not the k-th largest. The README asks for `undefined`.
4. **Treating duplicates as one value.** Using a `Set`, or skipping a value because it equals the current top while the heap is not yet full, gives the wrong answer for streams like `5, 5, 1` with k = 2. Each copy takes its own slot.
5. **Using `sort()` without a comparator.** JavaScript sorts numbers as strings by default, so `[10, 9, 1].sort()` gives `[1, 10, 9]`. This bites brute-force references and quick prototypes.
6. **Mutating the caller's array**, for example by heapifying `nums` in place. Copy it first or push values one by one.
7. **Off-by-one in the heap index maths.** Children of `i` are `2i + 1` and `2i + 2`; the parent is `(i - 1) >> 1`. Test with k = 1 and k = 2.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| worked example | The basic contract from the README. |
| undefined until k values | Mistake 3. |
| k = 1 with negatives | Smallest heap, and no hidden assumption that values are positive. |
| duplicates count separately | Mistake 4: equal values each take a slot. |
| invalid k | Input validation with a specific error class. |
| does not change nums | Mistake 6. |
| random streams vs brute force | A sort-everything reference defined in the test file checks hundreds of answers. |
| very large values | No arithmetic tricks that overflow (for example `a - b` on huge values is still safe here, but sums would not be). |
| k = 50,000, 200,000 adds | O(log k) per add passes in milliseconds. Sorting or a sorted top-k array is far too slow. |
| large initial array | The constructor must also be efficient. |
| L3 removals (example, duplicates, comeback, random) | A removal can promote a value that L2 would have thrown away. The random test compares against a plain array multiset. |

## How to test

```bash
cd practice/dsa
npm test -- 071
npx vitest 071                  # watch mode
npx vitest run 071 -t "L2"      # one level
npm run test:solution -- 071
```

## Follow-up questions to expect

- **"k changes at runtime."** If k grows, you need values you already threw away, so the size-k heap is not enough. Keep all values in an ordered structure (L3), or keep the top k in a min-heap and the rest in a max-heap and move values between them when k changes.
- **"The stream is spread over 50 servers."** Each server keeps its own top k. A coordinator merges the 50 lists (each sorted) and takes the overall top k. This is correct because the global top k must be inside the union of the local top k lists. It is how distributed "top N" queries work in search engines and analytics databases.
- **"Values only matter for the last hour."** That is a sliding window: values expire. You need removals (L3) or a structure keyed by time. An approximate answer is often acceptable: keep per-minute buckets and merge them.
- **"Memory is tiny and the stream is huge, an approximate answer is fine."** Use a quantile sketch such as t-digest or KLL. Prometheus histograms and many monitoring systems answer "p99" this way instead of storing every value.
- **"Why not a balanced BST?"** It gives O(log n) for everything including removals, and is the right answer in Java or C++. With no removals, the heap is simpler, uses an array (cache-friendly), and needs only O(k) memory.
