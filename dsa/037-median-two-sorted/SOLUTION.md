# 037 · Median of Two Sorted Arrays: Solution and analysis

## Why interviewers ask this

- **It's the classic "hard" binary search.** The trick isn't searching for a value. It's searching for a **split point**: how many elements to take from each array so that the left side holds exactly the smallest half. Candidates who understand that can solve a whole family of problems.
- **It separates "I memorised it" from "I understand it".** Interviewers usually ask you to explain why the conditions are correct, handle empty arrays and duplicates, and then generalise to the k-th element (L3). Memorised code falls apart at that point.
- **The real-world version is distributed.** Finding the median or a percentile across data split over machines (sorted shards, sorted log files) uses the same idea of choosing cut points. Database query engines and analytics systems compute percentiles like p50 and p99 this way, or with approximations.

**At SDE-2 level, they expect you to:** give the O(m + n) merge answer immediately, then reach the O(log(min(m, n))) partition idea with at most a hint, and code it handling empty arrays. Some interviewers accept O(log(m + n)) via the k-th element method (L3).

## The key idea

Cut each array in two. Put `i` elements of `a` and `j` elements of `b` on the left, with `i + j = half` (half the total, rounded up). The cut is correct when everything on the left is `<=` everything on the right. Because each array is already sorted internally, you only need to check the two "crossing" pairs:

```
            left side          |        right side
 a:   ... a[i-1]               |   a[i] ...
 b:   ... b[j-1]               |   b[j] ...

 valid when  a[i-1] <= b[j]   and   b[j-1] <= a[i]
```

- If `a[i-1] > b[j]`, you took too many from `a`: move `i` left.
- If `b[j-1] > a[i]`, you took too few from `a`: move `i` right.

Since choosing `i` fixes `j`, you binary search over `i` in `0..m`. Once the cut is valid, the median is the largest value on the left (odd total), or the average of the largest left and smallest right (even total).

```
 a = [1, 3, 8, 9, 15]       b = [7, 11, 18, 19, 21, 25]       total 11, half = 6

 try i = 2, j = 4:  left = 1 3 | 7 11 18 19     a[1]=3  <= b[4]=21 ok
                                                 b[3]=19 <= a[2]=8 ?  no → take more from a
 try i = 4, j = 2:  left = 1 3 8 9 | 7 11       a[3]=9  <= b[2]=18 ok
                                                 b[1]=11 <= a[4]=15 ok → valid
 median = max(9, 11) = 11
```

Missing neighbours (when `i` is 0 or `m`, or `j` is 0 or `n`) are treated as `-Infinity` or `+Infinity`, which removes all the special cases.

## How to recognise this pattern

- Two (or more) sorted collections, and a question about order statistics: median, k-th smallest, percentile.
- A target complexity below O(m + n), which rules out merging.
- "Choose how many to take from each side" with a monotonic condition.

Other problems that use it: "Kth Smallest Element in Two Sorted Arrays" (L3), question 032's `kthSmallest` (binary search on value with a count), and "Find K-th Smallest Pair Distance".

## Approaches

**1. Merge and pick the middle: O(m + n) time, O(m + n) space.** Concatenate and sort is O((m + n) log(m + n)), which is worse.

**2. Merge only up to the middle, with two pointers: O(m + n) time, O(1) space.** Walk both arrays like the merge step of merge sort, stopping at the middle. A good first answer.

**3. k-th element by discarding k/2 at a time: O(log(m + n)).** Compare `a[k/2 - 1]` with `b[k/2 - 1]`. The smaller side's first k/2 elements can't contain the k-th, so drop them and look for the `(k - k/2)`-th in what's left.

**4. Partition binary search: O(log(min(m, n))).** The approach above. Searching over the shorter array gives the best bound and guarantees `j` stays within `0..n`.

In an interview: "Merging to the middle is O(m + n). To do better, I don't need the merged order, only the cut point. If I take i from a, I must take half − i from b, and I can check a cut with two comparisons. The check tells me which way to move, so I can binary search i over the shorter array."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | The median | Any correct method. Validate that both arrays aren't empty. |
| L2 | O(log(min(m, n))) | Partition binary search over the shorter array, with ±Infinity sentinels. |
| L3 | The k-th smallest | Same partition, but the left side has size `k`, and `i` is limited to `max(0, k − n) .. min(k, m)`. |

### Why search the shorter array

`j = half − i`. If `a` were the longer array, some values of `i` would make `j` negative or bigger than `n`. Searching the shorter array keeps `j` in range automatically, and makes the bound log(min(m, n)). The first line swaps the arguments when needed.

### Why `half = (m + n + 1) / 2`, rounded down

With an odd total, this puts the extra element on the left, so the median is simply the largest left value. With an even total it's exactly half. One formula handles both.

### Why the L3 bounds differ

For the k-th smallest, the left side has `k` elements. You can't take more than `m` from `a` or more than `k`, and you must take at least `k − n` from `a` because `b` can only supply `n`. Those limits replace the "search the shorter array" guarantee.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function findMedianSortedArrays(a: number[], b: number[]): number {
  if (a.length > b.length) return findMedianSortedArrays(b, a);
  const m = a.length, n = b.length;
  if (m + n === 0) throw new RangeError('both arrays are empty');
  const half = Math.floor((m + n + 1) / 2);
  let lo = 0, hi = m;
  while (lo <= hi) {
    const i = lo + ((hi - lo) >> 1), j = half - i;
    const aLeft  = i > 0 ? a[i - 1]! : -Infinity, aRight = i < m ? a[i]! : Infinity;
    const bLeft  = j > 0 ? b[j - 1]! : -Infinity, bRight = j < n ? b[j]! : Infinity;
    if (aLeft <= bRight && bLeft <= aRight) {
      const leftMax = Math.max(aLeft, bLeft);
      return (m + n) % 2 ? leftMax : (leftMax + Math.min(aRight, bRight)) / 2;
    }
    if (aLeft > bRight) hi = i - 1; else lo = i + 1;
  }
  throw new Error('unreachable: inputs must be sorted');
}
```

`kthOfTwoSorted` is the same loop with `j = k − i`, `lo = max(0, k − n)`, `hi = min(k, m)`, and it returns `max(aLeft, bLeft)`.

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `findMedianSortedArrays` | O(log(min(m, n))) | O(1) |
| `kthOfTwoSorted` | O(log(min(m, n))) | O(1) |

## Common mistakes

1. **Searching the longer array.** `j` goes out of range and you read `undefined`, which compares as false and silently gives wrong answers.
2. **Forgetting the sentinels.** Without `-Infinity` and `+Infinity` you need special cases for every edge, and one is usually missed (often `i = m`).
3. **Using `<` instead of `<=` in the cut check.** With duplicates such as `[1, 1]` and `[1, 1]`, strict comparisons find no valid cut and the loop exits without an answer.
4. **Integer division for the even case** in Java or C++: `(3 + 4) / 2` is 3, not 3.5. Divide by `2.0`.
5. **Mixing up which direction to move.** `a[i-1] > b[j]` means too many from `a`, so `hi = i − 1`. Write the two conditions next to the diagram before coding.
6. **Concatenating and sorting** as the "optimal" answer. That's O((m + n) log(m + n)).
7. **Not handling both arrays empty.** There's no median, so fail loudly with a `RangeError`.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | Odd and even totals. |
| one empty array | Sentinels must handle `m = 0` with the right `j`. |
| duplicates, all equal, negatives | Catches strict `<` comparisons. |
| arrays that don't overlap | The cut lands at the very end or start of one array. |
| both empty | `RangeError`. |
| 1,000 random pairs vs brute force | Many shapes compared with a full sort. |
| 10,000 queries on 500,000-element arrays | Merging would take about 5 × 10^9 steps. |
| tiny vs huge array | The search must be over the shorter one. |
| long duplicate runs across both arrays | The cut check with many equal values. |
| random pairs of very different sizes | Both argument orders. |
| L3 examples, empty array, duplicates | The generalised bounds. |
| invalid k | 0, too big, not an integer, and both arrays empty. |
| every k on random pairs | Exhaustive comparison with brute force. |
| 100,000 k-th queries | Proves L3 is logarithmic too. |

## How to test

```bash
cd practice/dsa
npm test -- 037
npx vitest 037                  # watch mode
npx vitest run 037 -t "L2"      # one level
npm run test:solution -- 037
```

## Follow-up questions to expect

- **"What about the median of k sorted arrays?"** Binary search on the **value**: for a candidate x, count elements `<= x` in each array with a binary search (O(k log n)), and find the smallest x whose count reaches the middle position. Or use a min-heap to pop elements in order until the middle, O(N/2 · log k).
- **"What about a stream of numbers, with the median asked at any time?"** Use two heaps: a max-heap for the lower half and a min-heap for the upper half, kept within one element of each other. Insert is O(log n) and median is O(1). That's "Find Median from Data Stream".
- **"The data is spread across 100 machines. How do you get the median?"** Exact: binary search on the value, asking each machine "how many of yours are `<= x`?" each round, about 30 to 60 rounds of one small message per machine. Approximate: each machine sends a sketch (t-digest or a quantile sketch, as used by Elasticsearch and many metrics systems), and you merge the sketches.
- **"Why is your solution O(log(min(m, n))) and not O(log(m + n))?"** The search space is the number of elements taken from the shorter array, which is `0..min(m, n)`. The k/2 discarding approach is O(log(m + n)), slightly worse but sometimes easier to explain.
- **"What if the arrays contain floating-point values?"** The algorithm only compares values, so it works the same. The only care point is averaging two very large values, which can overflow in some languages; compute `left + (right − left) / 2` instead.
