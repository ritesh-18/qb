# 031 · Binary Search: Solution and analysis

## Why interviewers ask this

- **Everyone knows the idea, few write it bug-free.** Jon Bentley wrote in *Programming Pearls* that most professional programmers he asked couldn't write a correct binary search, and a bug in the JDK's own binary search (an integer overflow in `(lo + hi) / 2`) went unnoticed for years. Interviewers use it to see whether you can control loop boundaries precisely.
- **It's a building block.** Questions 032 to 040 are all binary search in disguise. So are database index lookups (B-trees search sorted keys inside each page), `git bisect`, finding a version in a sorted changelog, and lookups in sorted SSTable files in Cassandra and RocksDB.
- **The follow-ups test real understanding.** "Return the insert position" checks that you understand the invariant, and "unknown size" checks that you can build the search space yourself.

**At SDE-2 level, they expect you to:** write L1 correctly in about 5 minutes, explain your loop invariant out loud, get the lower bound (L2) right with duplicates, and solve L3 without hints.

## The key idea

Keep a range `[lo, hi]` that must contain the answer if it exists. Look at the middle. Because the array is sorted, one comparison tells you which half can't contain the target, so you throw that half away.

```
target = 9
 index:  0   1   2   3   4   5   6
 nums : -4  -1   0   3   5   9  12
        lo          mid          hi     nums[3]=3 < 9, so drop the left half
                         lo mid  hi     nums[5]=9, found
```

Each step halves the range, so n elements need about log2(n) steps: 20 steps for a million, 30 for a billion.

## How to recognise this pattern

- The input is **sorted**, or **monotonic** in some way: once a condition becomes true it stays true (for example "can we finish with speed s?" in question 033).
- The question asks for O(log n), or n is huge (10^9) so you can't touch every value.
- The words "first", "last", "minimum value such that" or "insert position".

Other problems that use it: 038 (first and last position), 033 (Koko eating bananas, binary search on the answer), 034 (minimum in a rotated array).

## Approaches

**1. Linear scan: O(n) time, O(1) space.**

```
for i in 0..n-1: if nums[i] == target return i
return -1
```

Correct, and fine for 20 elements. Say it first in an interview, then point out that it ignores the fact that the array is sorted.

**2. Recursive binary search: O(log n) time, O(log n) stack.** Search one half by calling yourself. Clean, but uses stack space for no benefit.

**3. Iterative binary search: O(log n) time, O(1) space.** The standard answer. In the interview: "The array is sorted, so comparing with the middle element lets me discard half. I'll keep an inclusive range `[lo, hi]` and loop while `lo <= hi`."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Find the index or -1 | Inclusive range `[lo, hi]`, loop while `lo <= hi`, move `lo = mid + 1` or `hi = mid - 1`. |
| L2 | O(log n) proven by a performance test, plus `searchInsert` | **Half-open** range `[lo, hi)` and an invariant: everything before `lo` is `< target`, everything from `hi` on is `>= target`. When they meet, `lo` is the answer. |
| L3 | Unknown length | **Galloping** (also called exponential search): double `hi` until `get(hi) >= target`, then do a normal binary search in the last window. |

### Two templates, and when to use each

- **"Find exactly this value"** (L1): inclusive `[lo, hi]`, `while (lo <= hi)`, return as soon as you find it.
- **"Find the first index where a condition becomes true"** (L2, and nearly every hard binary search): half-open `[lo, hi)`, `while (lo < hi)`, never return early, `hi = mid` when the condition holds, `lo = mid + 1` when it doesn't. When the loop ends, `lo === hi` is the answer.

The second template handles duplicates naturally, which is why `searchInsert([2, 2, 2, 4], 2)` returns 0, not whichever 2 happened to be in the middle. Learn it well: questions 033, 034, 038, 039 and 040 all use it.

### Why galloping works for L3

If the target is at position k, doubling reaches an `hi >= k` after about log2(k) reads. The final window `[hi/2, hi]` has about k elements, so the binary search costs another log2(k) reads. In total about 2·log2(k), which is about 40 reads for a million elements. Reading out-of-bounds returns a huge value, so the gallop also stops at the end of the array. Java's `TimSort` uses the same galloping idea when merging runs.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function binarySearch(nums: number[], target: number): number {
  let lo = 0, hi = nums.length - 1;
  while (lo <= hi) {
    const mid = lo + ((hi - lo) >> 1);
    const v = nums[mid]!;
    if (v === target) return mid;
    if (v < target) lo = mid + 1; else hi = mid - 1;
  }
  return -1;
}

export function searchInsert(nums: number[], target: number): number {
  let lo = 0, hi = nums.length;          // [lo, hi)
  while (lo < hi) {
    const mid = lo + ((hi - lo) >> 1);
    if (nums[mid]! < target) lo = mid + 1; else hi = mid;
  }
  return lo;
}

export function searchUnknownSize(reader: ArrayReader, target: number): number {
  let lo = 0, hi = 1;
  while (reader.get(hi) < target) { lo = hi + 1; hi *= 2; }   // gallop
  // ...then the same loop as binarySearch, reading through reader.get(mid)
}
```

`lo + ((hi - lo) >> 1)` instead of `(lo + hi) / 2`: in JavaScript numbers don't overflow at 2^31, but in Java, C++ and Go `lo + hi` can, which was exactly the JDK bug. Writing it this way shows you know. (`>> 1` is only safe for values below 2^31, so L3 uses `Math.floor` because `hi` can grow larger in principle.)

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `binarySearch` | O(log n) | O(1) |
| `searchInsert` | O(log n) | O(1) |
| `searchUnknownSize` | O(log k) reads, k = target position or array length | O(1) |

## Common mistakes

1. **Mixing the templates.** `while (lo < hi)` with `hi = mid - 1`, or `while (lo <= hi)` with `hi = mid`. The second one loops forever when `lo === hi`. Pick one template and keep all its parts together.
2. **`lo = mid` instead of `lo = mid + 1`.** When `hi = lo + 1`, `mid` equals `lo`, so the range never shrinks and the loop never ends.
3. **Returning early in a lower-bound search.** With duplicates, finding *a* copy isn't finding the *first* copy.
4. **Getting `searchInsert` wrong at the ends.** If every element is smaller, the answer is `nums.length`, not `nums.length - 1`. Starting with `hi = nums.length` (half-open) makes this automatic.
5. **Overflow in `(lo + hi) / 2`** in fixed-width-integer languages. Mention it even in JavaScript.
6. **Using `Math.floor(lo + hi / 2)`** (missing brackets). It computes `lo + hi/2`.
7. **In L3, reading the length first** by scanning, which costs O(n) reads, or starting the gallop at index 0 and doubling (0 × 2 is still 0).

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| middle, start, end | The boundaries are where off-by-one bugs live. |
| missing values, outside the range | The loop must terminate and return -1 when the target is below the first or above the last element. |
| empty and single element | `hi = -1` at the start, and a one-element range. |
| large and negative values | No assumption that values are small or positive. |
| matches `indexOf` on 500 random arrays | Compares against a brute-force reference on many shapes. |
| 200,000 searches on 200,000 elements | A linear scan would do about 2 × 10^10 steps. |
| `searchInsert` positions and duplicates | Catches early returns and the `nums.length` case. |
| `searchInsert` vs a linear lower bound | Random arrays with many duplicates. |
| `searchInsert` performance | Proves the lower bound is O(log n) too. |
| unknown size: at most 60 reads | Proves galloping. A scan of a million elements would fail immediately. |
| unknown size: empty and single element | The gallop must stop when the first reads are out of bounds. |

## How to test

```bash
cd practice/dsa
npm test -- 031
npx vitest 031                  # watch mode
npx vitest run 031 -t "L2"      # one level
npm run test:solution -- 031
```

## Follow-up questions to expect

- **"Return the last position of the target instead of the first."** Use the same template with the condition `nums[mid] > target` (the upper bound), then subtract 1. Question 038 is this exact follow-up.
- **"What if the array is on disk, or too big for memory?"** Reads are now the expensive part. That's why databases use B-trees: each node holds hundreds of sorted keys, so finding a row among a billion takes 3 or 4 disk reads instead of 30.
- **"Is binary search always faster than a hash map?"** No. A hash lookup is O(1) on average. Binary search wins when the data is already sorted, when you need range queries ("everything between 10 and 20") or the nearest value, or when you can't afford a hash table's extra memory.
- **"Why not ternary search, splitting into three?"** It does fewer iterations (log3 n) but two comparisons each, so it does more comparisons in total. Ternary search is useful for something else: finding the peak of a function that rises then falls.
- **"Could you make it faster for uniformly distributed values?"** Interpolation search guesses the position from the value (like opening a dictionary near the end for "W"), averaging O(log log n) on uniform data, but it degrades to O(n) on skewed data.
