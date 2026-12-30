# 074 · Kth Largest Element in an Array: Solution and analysis

## Why interviewers ask this

- **It has three good answers, and the interview is about choosing.** Sort (O(n log n), one line), a size-k min-heap (O(n log k), works on streams), and quickselect (O(n) on average, in memory only). Interviewers at Meta and Amazon often accept the heap, then ask "can you do better?" to see whether you know quickselect.
- **Quickselect is a test of careful coding.** Partitioning has many off-by-one traps, and two classic inputs (all equal, already sorted) turn a careless version into O(n²). Writing it correctly under pressure shows real skill.
- **It is everywhere in practice.** Databases compute medians and percentiles; `ORDER BY ... LIMIT k` uses a top-k heap; C++ has `std::nth_element` (a quickselect variant) in its standard library; NumPy has `np.partition`. Knowing these exist and how they work is useful when you need "the p95 latency of this batch" quickly.

**At SDE-2 level, they expect you to:** give the heap solution quickly, then write a quickselect that survives duplicates and sorted input, explain why its average is O(n) and its worst case O(n²), and say how random pivots fix the worst case in practice.

## The key idea

**Quickselect** is quicksort that only recurses into one side.

1. Pick a pivot value.
2. Rearrange the array into three groups (largest first): values **greater** than the pivot, values **equal**, values **less**.
3. You know the size of each group, so you know which group holds position `k - 1`. If it is the equal group, the pivot is the answer. Otherwise, repeat on that one group only.

```text
nums = [3, 2, 1, 5, 6, 4], k = 2 → we want index 1 in largest-first order

pivot 3:   [5, 6, 4 | 3 | 2, 1]       greater = indexes 0..2, equal = 3, less = 4..5
           index 1 is in "greater" → keep only [5, 6, 4]
pivot 5:   [6 | 5 | 4]                equal block is index 1 → answer 5
```

Each step throws away part of the array. With a random pivot, on average it throws away about half, so the total work is about n + n/2 + n/4 + … ≈ 2n: **O(n) on average**.

### Why three groups, and why a random pivot

```text
all equal, two-way partition:   [7 7 7 7 7 7]  pivot 7
   every value goes to one side → only the pivot is removed → n + (n-1) + ... = O(n²)
three-way: everything lands in "equal" → done in one pass

sorted input, pivot = first element:   [1 2 3 4 5 6]
   the pivot is the smallest, so the "greater" side is n-1 long every time → O(n²)
random pivot: bad pivots are rare, expected O(n)
```

## How to recognise this pattern

- "k-th largest / smallest", "median", "top k", "percentile" over **an array you have in full**.
- You need **one** order statistic (or the set of the top k), not the full sorted order.
- If the data is a stream or doesn't fit in memory, use the heap instead (071 and 073).

Other problems that use quickselect or partitioning: 073 K Closest Points, Top K Frequent Elements, Wiggle Sort II, Sort Colors (the Dutch national flag partition on its own).

## Approaches

| Approach | Time | Extra space | Notes |
| --- | --- | --- | --- |
| Find and remove the max k times | O(n·k) | O(n) | Fails at k = n/2. |
| Sort a copy | O(n log n) | O(n) | One line. A fine first answer. |
| Min-heap of size k | O(n log k) | O(k) | Best for streams or k much smaller than n. |
| **Quickselect, random pivot, 3-way partition** | **O(n) average**, O(n²) worst | O(1) beyond the copy | Best for one-off queries on an in-memory array. |
| Median of medians | O(n) worst case | O(1) | Guaranteed linear, but slow constants. Mention, don't write. |

```text
quickselect(a, target):
    lo, hi = 0, n-1
    while lo < hi:
        [gt, lt] = partition3(a, lo, hi)       // > pivot | == pivot | < pivot
        if target < gt:   hi = gt - 1          // answer is in the "greater" block
        elif target > lt: lo = lt + 1          // answer is in the "less" block
        else: return                           // answer is the pivot
```

**How to talk through it in an interview:** "Sorting gives O(n log n). A size-k min-heap gives O(n log k), and I'd use that if the data were streaming. Since the array is in memory and I need just one position, quickselect gives O(n) average. I'll pick the pivot at random so sorted input doesn't hurt, and use a three-way partition so duplicates don't." That last sentence shows you know the traps before the interviewer asks.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | The k-th largest; don't mutate input | Any correct method. Copy the array before partitioning. |
| L2 | 200,000 values: random, all equal, sorted | Iterative quickselect, random pivot, three-way partition. |
| L3 | k-th largest *distinct*; the top k list | Deduplicate with a `Set`, then quickselect. For the top k, quickselect position k − 1, then sort only the first k. |

### Why the loop is iterative

Recursion would work, but a deep recursion on a bad sequence of pivots can overflow the stack in JavaScript. A `while` loop over `lo` and `hi` is just as short and has no depth limit.

### Why `kLargest` is O(n + k log k)

After `quickselect(a, k - 1)`, every value in `a[0..k-1]` is at least as large as every value after it. That is exactly the top k, unordered. Sorting just those k values gives the answer, which is cheaper than sorting all n.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// a[lo..gt-1] > pivot,  a[gt..lt] === pivot,  a[lt+1..hi] < pivot
function partition3(a: number[], lo: number, hi: number): [number, number] {
  const pivot = a[lo + Math.floor(Math.random() * (hi - lo + 1))]!;
  let gt = lo, i = lo, lt = hi;
  while (i <= lt) {
    const v = a[i]!;
    if (v > pivot)      { a[i] = a[gt]!; a[gt] = v; gt++; i++; }
    else if (v < pivot) { a[i] = a[lt]!; a[lt] = v; lt--; }       // don't advance i: the swapped-in value is unchecked
    else                { i++; }
  }
  return [gt, lt];
}

export function findKthLargest(nums: number[], k: number): number {
  checkInt(k, 1, nums.length);
  const a = [...nums];               // never touch the caller's array
  quickselect(a, k - 1);
  return a[k - 1]!;
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `findKthLargest` | O(n) average, O(n²) worst (vanishingly unlikely with random pivots) | O(n) for the copy |
| `kthLargestDistinct` | O(n) average | O(n) for the set |
| `kLargest` | O(n + k log k) average | O(n) |

## Common mistakes

1. **A two-way partition.** All-equal input becomes O(n²). Use three groups, or Hoare's partition, which also splits equal values evenly.
2. **Always using the first or last element as the pivot.** Sorted or reverse-sorted input becomes O(n²). Input crafted to hit quicksort's worst case is a known attack (Doug McIlroy's paper "A Killer Adversary for Quicksort" shows how to build it), which is why library sorts randomise the pivot or fall back to heapsort (introsort).
3. **Advancing `i` after swapping with `lt`.** The value swapped in from the right has not been looked at yet.
4. **Mixing up "k-th largest" and index.** In largest-first order it is index `k - 1`; in smallest-first order it is index `n - k`. Pick one and say it out loud.
5. **Mutating the input.** Quickselect is in place. Interviewers often ask "is it OK that you changed my array?" Copy it, or ask first.
6. **Using `.sort()` without a comparator** in the brute force or in `kLargest`: numbers get compared as strings.
7. **Recursing with deep stacks.** Prefer the loop.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| worked examples, single element, extremes of k | Basic contract and both ends of the range. |
| duplicates and negatives | Each copy counts; no assumption of positive values. |
| k outside 1..n | `RangeError`, including for an empty array. |
| does not change the array | Mistake 5. |
| random arrays vs sort | 300 small arrays with many duplicates, where partition bugs show up. |
| 200,000 random, k = n/2 | Rules out O(n·k). |
| 200,000 equal values | Mistake 1. A two-way partition takes about 2·10¹⁰ steps. |
| 200,000 sorted (asc and desc) | Mistake 2. A fixed pivot takes about 2·10¹⁰ steps. |
| L3 distinct, undefined, top k, random | Variants checked against sort-based references. |

## How to test

```bash
cd practice/dsa
npm test -- 074
npx vitest 074                  # watch mode
npx vitest run 074 -t "L2"      # one level
npm run test:solution -- 074
```

## Follow-up questions to expect

- **"Heap or quickselect, which would you ship?"** For a one-off on an in-memory array, quickselect (or the library's `nth_element`). For a stream, for top k with small k, or when you can't modify the data, the heap. If n is small (thousands), just sort; the difference does not matter and sorting is easiest to read.
- **"Can quickselect be O(n) in the worst case?"** Yes, with the median-of-medians pivot rule: split into groups of 5, take each group's median, recursively find the median of those, use it as the pivot. It guarantees a good split but is several times slower on average. Introselect (used by C++ libraries) starts with quickselect and switches to a guaranteed method if recursion gets too deep.
- **"The array has 10 billion numbers across many machines."** Find the k-th largest by binary search on the value: each machine counts how many of its values are ≥ a guess, the coordinator sums the counts and adjusts the guess. That needs about 64 rounds for 64-bit values. Or, if approximate is fine, have each machine build a quantile sketch (t-digest) and merge them.
- **"Values are small integers (say 0 to 1,000)."** Use counting: an array of 1,001 counters, then walk from the top until you have counted k values. O(n + range), no comparisons.
- **"Find the median."** It is the k-th largest with k = ⌈n/2⌉ (and the average of two positions for even n). For a stream of values, see question 076.
