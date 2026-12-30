# 147 · Count of Smaller Numbers After Self: Solution and analysis

## Why interviewers ask this

- **It's the standard "inversion counting" problem in disguise.** The sum of the answers is the number of inversions in the array, a classic measure of how unsorted it is.
- **It tests whether you can turn a counting question into a data-structure question:** "for each element, how many earlier/later ones are smaller" becomes "insert values one by one and ask prefix counts".
- **Coordinate compression is a must-know trick**, and this problem forces it, since values go up to 10^9.
- **Real-world grounding:** ranking and leaderboards ("how many players scored less than me?"), Kendall's tau distance between two rankings (used to compare search result orderings and recommendation lists), and counting how far out of order events arrived in a log stream.

**At SDE-2 level, they expect you to:** give the O(n²) answer, explain why it's too slow, and code one O(n log n) method (Fenwick tree or merge sort) correctly, including duplicates. Knowing both and comparing them is a strong signal.

## How to recognise this pattern

- "For each element, count elements to the left / right that are smaller / larger."
- "Count pairs i < j with some inequality between nums[i] and nums[j]."
- Values too large to index an array directly, but only n of them matter (compression).
- n around 10^5, which rules out O(n²).

Other problems that use it: **Reverse Pairs** (L3), **Count of Range Sum**, **Global and Local Inversions**, **Create Sorted Array through Instructions**, **Number of Pairs Satisfying Inequality**.

## The key idea

Process from right to left, keeping a frequency table of values seen so far. For each element, the answer is the count of seen values smaller than it: a **prefix sum** over the table. A Fenwick tree gives prefix sums and point updates in O(log n).

```
nums = [5, 2, 6, 1]    distinct sorted: [1, 2, 5, 6] → ranks 1, 2, 3, 4

i=3  value 1 (rank 1): seen ranks < 1 → 0      add rank 1   counts: [1, 0, 0, 0]
i=2  value 6 (rank 4): seen ranks < 4 → 1      add rank 4   counts: [1, 0, 0, 1]
i=1  value 2 (rank 2): seen ranks < 2 → 1      add rank 2   counts: [1, 1, 0, 1]
i=0  value 5 (rank 3): seen ranks < 3 → 2      add rank 3

answer: [2, 1, 1, 0]
```

### How a Fenwick tree works, briefly

`tree[i]` stores the sum of a block of positions ending at `i`, whose length is the lowest set bit of `i` (`i & -i`). To get a prefix sum, add `tree[i]` and jump to `i - (i & -i)`; to add at `i`, update `tree[i]` and jump to `i + (i & -i)`. Each walk takes at most log₂ n steps. It's a segment tree (question 146) squeezed into one array of size n + 1, which only works for prefix queries of invertible operations like sums.

## Approaches

**1. Brute force: double loop.** O(n²) time, O(1) extra space. 5 · 10^9 steps for n = 10^5.

**2. Better: insert into a sorted array.** Walk right to left, binary-search each value's position in a sorted list (that index is the answer), then insert. Binary search is O(log n) but `splice` is O(n), so worst case O(n²). In practice it's much faster than the double loop because `splice` is a memory move, and it's a good thing to mention.

**3. Optimal (a): Fenwick tree with coordinate compression.** O(n log n) time, O(n) space.

**4. Optimal (b): merge sort.** Sort `(value, originalIndex)` pairs by merge sort. While merging, when an element from the left half is placed, every right-half element already placed before it is smaller and was to its right. Add that count to the element's answer. O(n log n), no compression needed.

**How to talk through it in an interview:** "The double loop asks, for each i, a counting question about the suffix. If I go right to left, the suffix becomes a growing set, and the question becomes 'how many values in the set are less than x', which is a prefix count. A Fenwick tree does that in log time, after compressing values to ranks 1..n."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Correct counts, duplicates | Strictly smaller means the query is `prefix(rank − 1)`, so equal values don't count. |
| L2 | O(n log n) with large values | Compress: sort distinct values, map value → rank with a `Map`. Fenwick tree in an `Int32Array`. |
| L3 | Reverse pairs, `nums[i] > 2 · nums[j]` | Walk left to right. The query value `2v` isn't in the array, so find "how many distinct values are ≤ 2v" by binary search, then `seen − prefix(thatCount)` counts earlier values greater than 2v. |

### Why does the L3 query use binary search instead of the rank map?

The rank map only knows values that are in the array. `2 · nums[j]` usually isn't. Binary search on the sorted distinct values gives the number of distinct values ≤ 2v, which is exactly the Fenwick position to sum up to. This works for any threshold function, which is why the same code handles "> 3 · nums[j]" or "> nums[j] + k".

### Overflow

In Java or C++, `2 * nums[j]` overflows 32-bit integers, a famous bug in this problem. In JavaScript numbers are exact up to 2^53, so doubling a 32-bit value is safe. The L2 edge-case test uses `Number.MAX_SAFE_INTEGER` to make sure you don't do arithmetic on the values themselves in L1.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
class Fenwick {
  private readonly tree: Int32Array;
  constructor(private readonly n: number) { this.tree = new Int32Array(n + 1); }
  add(i: number, delta: number): void { for (; i <= this.n; i += i & -i) this.tree[i]! += delta; }
  prefix(i: number): number { let s = 0; for (; i > 0; i -= i & -i) s += this.tree[i]!; return s; }
}

export function countSmaller(nums: number[]): number[] {
  const values = sortedUnique(nums);
  const rank = new Map<number, number>();
  values.forEach((v, i) => rank.set(v, i + 1));
  const bit = new Fenwick(values.length);
  const out = new Array<number>(nums.length).fill(0);
  for (let i = nums.length - 1; i >= 0; i--) {
    const r = rank.get(nums[i]!)!;
    out[i] = bit.prefix(r - 1);   // strictly smaller
    bit.add(r, 1);
  }
  return out;
}

export function reversePairs(nums: number[]): number {
  const values = sortedUnique(nums);
  const bit = new Fenwick(values.length);
  let count = 0, seen = 0;
  for (const v of nums) {
    count += seen - bit.prefix(countAtMost(values, 2 * v)); // earlier values > 2v
    bit.add(countLess(values, v) + 1, 1);
    seen++;
  }
  return count;
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `countSmaller` | O(n log n): sort, then n Fenwick operations | O(n) |
| `reversePairs` | O(n log n): sort, then n binary searches and Fenwick operations | O(n) |
| Double loop (reference) | O(n²) | O(1) |

## Common mistakes

1. **Counting equal values as smaller.** Query `prefix(rank − 1)`, not `prefix(rank)`.
2. **Indexing the Fenwick tree from 0.** `i & -i` is 0 when `i = 0`, so the loop never ends. Ranks must start at 1.
3. **Indexing by raw value** (`tree[nums[i] + 10^9]`) without compression: a 2 · 10^9-element array.
4. **Default `sort()` on numbers.** JavaScript sorts as strings by default, so `[10, 9]` stays `[10, 9]`. Always pass `(a, b) => a - b`.
5. **Merge sort that loses the original indexes**, so counts end up on the wrong positions. Sort index arrays, not values.
6. **Reverse pairs: using `>=`**, or looking up `2v` in the rank map where it doesn't exist.
7. **Sorting the input in place** while computing ranks; the caller's array changes.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example | Basic correctness. |
| empty, single, all equal | Edge cases (mistake 1). |
| duplicates and negatives | Strictly smaller with negative values. |
| sorted and reverse-sorted | Best and worst cases for counts. |
| random vs brute force | 100 random arrays, half with a tiny range for many duplicates. |
| n = 100,000, values ±10^9 | O(n log n) and compression (mistake 3), with spot checks. |
| strictly decreasing 100,000 | The maximum total count, n(n−1)/2. |
| extreme values | Values near 2^53 work because only comparisons are used. |
| does not modify input | Mistake 7. |
| reverse pairs classic | L3 basics. |
| strict comparison, negatives | `2 > 2` is false; negative doubling goes the other way (mistake 6). |
| reverse pairs edge cases | Empty, single, equal values. |
| reverse pairs random vs brute force | The binary-search threshold is right. |
| reverse pairs n = 100,000 | O(n log n), with a 2,000-element brute-force cross-check. |

## How to test

```bash
cd practice/dsa
npm test -- 147
npx vitest 147                  # watch mode
npx vitest run 147 -t "L2"      # one level
npm run test:solution -- 147
```

## Follow-up questions to expect

- **"Do it with merge sort instead."** Sort an array of indexes by value. In the merge step, keep a counter of how many right-half items have been placed. Each time you place a left-half item, add that counter to its answer. Use `<=` when choosing from the left on ties, so equal values aren't counted.
- **"Values arrive as a stream, and you must answer for each new element: how many earlier ones were larger?"** You can't compress in advance. Use an order-statistics tree (a balanced BST storing subtree sizes), or a Fenwick tree over a known value range, or a dynamic segment tree that creates nodes on demand.
- **"Count smaller elements only within the next k positions."** Keep the Fenwick tree as a sliding window. Going right to left, before answering for i, remove element i + k + 1 with `add(rank, −1)` so the tree holds exactly positions i + 1 to i + k. Each step is still O(log n).
- **"How far is this ranking from that one?"** Map one ranking's items to their positions in the other ranking, then count inversions. That's Kendall's tau distance, used to compare search result orders and recommendation lists, in O(n log n).
- **"Fenwick tree vs segment tree?"** Fenwick is shorter, faster in practice, and uses n + 1 slots, but only handles prefix queries of invertible operations (sum, XOR). A segment tree handles min, max and range updates, at about twice the code.
