# 120 · Longest Increasing Subsequence: Solution and analysis

## Why interviewers ask this

- **It has two very different solutions, and the gap between them is the interview.** The O(n²) DP is what most people know. The O(n log n) "patience sorting" solution needs one non-obvious insight. Interviewers at Google and similar companies often ask "can you do better?" right after you finish the O(n²) version.
- **It tests whether you understand an invariant.** The fast solution keeps an array `tails` whose meaning is subtle: it is **not** an increasing subsequence of the input, just a summary of the best endings. Explaining why it still gives the right length is the real test.
- **Reconstruction and counting are separate skills.** Returning the subsequence needs parent pointers; counting needs a second DP array. Both are standard follow-ups.
- **Real use:** `diff` tools and version control find the longest common subsequence of lines, and the patience diff algorithm (used by Git's `--patience` option) relies on LIS. It also appears in scheduling problems like stacking boxes or nesting envelopes, and in sequence analysis.

**At SDE-2 level, they expect you to:** write the O(n²) DP quickly, then the O(n log n) version with a correct binary search, explain the `tails` invariant, and know how to reconstruct the sequence.

## The key idea

Keep `tails[k]` = the **smallest possible last value** of any increasing subsequence of length `k + 1` seen so far. `tails` is always strictly increasing. For each new value `x`:

- find the first position `k` where `tails[k] >= x` (binary search);
- set `tails[k] = x`. If `k` is past the end, the LIS just got longer.

```
nums = [10, 9, 2, 5, 3, 7, 101, 18]

 x      tails after              why
 10     [10]                     start
 9      [9]                      9 is a better (smaller) end for length 1
 2      [2]
 5      [2, 5]                   extends length 1 → length 2
 3      [2, 3]                   better end for length 2
 7      [2, 3, 7]
 101    [2, 3, 7, 101]
 18     [2, 3, 7, 18]            better end for length 4
                                 answer = tails.length = 4
```

Why it works: a smaller ending value is always at least as useful, because more future values can extend it. Replacing `tails[k]` with a smaller `x` keeps every option open and loses nothing. Using `>=` (lower bound) rather than `>` is what makes the subsequence *strictly* increasing: an equal value replaces, it doesn't extend.

## How to recognise this pattern

- "Longest chain" where each next item must be bigger (or fit inside, or come after) the previous one.
- 2-D versions where sorting by one coordinate reduces the problem to LIS on the other.

Related problems: **Russian Doll Envelopes** (sort by width ascending, height descending, then LIS on heights), **Number of Longest Increasing Subsequence** (L3 here), **Longest Common Subsequence** (a different DP, but LIS solves it when one sequence has distinct elements), **Minimum Number of Removals to Make a Mountain Array**, **Box Stacking**.

## Approaches

**1. All subsets: O(2^n · n).** Only for tests.

**2. DP: O(n²) time, O(n) space.**

```
len[i] = 1 + max(len[j] for j < i with nums[j] < nums[i])   (or 1)
answer = max(len)
```

Easy to explain and easy to extend (counting, reconstruction).

**3. Patience sorting with binary search: O(n log n) time, O(n) space.** The L2 answer. The name comes from the card game: deal cards onto piles, always on the leftmost pile whose top card is at least as large; the number of piles is the LIS length.

**4. Segment tree or Fenwick tree over values: O(n log n).** Compress the values to ranks, then for each `x` query the best length among values `< x`. A Fenwick tree (binary indexed tree) answers prefix-maximum queries in O(log n). Worth mentioning because it also handles counting in O(n log n).

How to talk through it: "The O(n²) DP looks back at every earlier element. To speed it up, I notice that for each length I only care about the smallest ending value, because that's easiest to extend. Those smallest endings are sorted, so I can binary search where each new value goes. That's n binary searches: O(n log n)."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | The length | Either DP works; the reference already uses the fast one. |
| L2 | 200,000 elements | `tails` plus a hand-written lower-bound binary search, stored in a typed array. |
| L3 | The subsequence; the count | For the subsequence, store **indices** in `tails` and a `parent[i]` = the index that was at `tails[k - 1]` when `i` was placed. Walk parents back from the last tail. For counting, use the O(n²) DP with a second array `cnt[i]`. |

### Reconstruction in O(n log n)

When `nums[i]` lands at position `k`, the element currently at `tails[k - 1]` is the end of a length-`k` subsequence that `nums[i]` extends, so it is `i`'s parent. At the end, the element at `tails[len - 1]` ends a longest subsequence; follow `parent` links back to get it in reverse. Note that `tails` itself is **not** the answer: in the example above `tails` ends as `[2, 3, 7, 18]`, which happens to be valid, but for `[3, 4, 1]` it ends as `[1, 4]`, which isn't a subsequence at all.

### Counting

```
len[i] = LIS length ending at i,  cnt[i] = how many such subsequences
for j < i with nums[j] < nums[i]:
  if len[j] + 1 > len[i]:  len[i] = len[j] + 1; cnt[i] = cnt[j]
  elif len[j] + 1 == len[i]: cnt[i] += cnt[j]
answer = sum of cnt[i] where len[i] is the maximum
```

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function lengthOfLIS(nums: number[]): number {
  const tails = new Float64Array(nums.length);
  let len = 0;
  for (const x of nums) {
    let lo = 0, hi = len;
    while (lo < hi) {                       // first tails[k] >= x
      const mid = (lo + hi) >>> 1;
      if (tails[mid] < x) lo = mid + 1; else hi = mid;
    }
    tails[lo] = x;
    if (lo === len) len++;
  }
  return len;
}

// L3 reconstruction
const k = lowerBound(tailVal, len, x);
if (k > 0) parent[i] = tailIdx[k - 1];
tailIdx[k] = i; tailVal[k] = x;
if (k === len) len++;
// ...then follow parent[] back from tailIdx[len - 1]
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `lengthOfLIS` | O(n log n) | O(n) |
| `longestIncreasingSubsequence` | O(n log n) | O(n) |
| `countLIS` | O(n²) (O(n log n) with a Fenwick tree) | O(n) |

## Common mistakes

1. **Upper bound instead of lower bound.** Searching for the first `tails[k] > x` lets equal values extend, which computes the longest *non-decreasing* subsequence: `[7, 7, 7]` gives 3 instead of 1.
2. **Returning `tails` as the subsequence.** It has the right length but usually isn't a valid subsequence (`[3, 4, 1]`).
3. **Off-by-one in the binary search,** e.g. `hi = len - 1` with `while (lo <= hi)` and then forgetting the "append" case.
4. **Using `Array.prototype.findIndex` or `indexOf`** instead of a binary search: that's O(n) per element and O(n²) overall.
5. **Counting: adding counts from shorter chains,** or summing `cnt` over all `i` instead of only those with the maximum length.
6. **Counting by values instead of positions.** `[2, 2, 2]` has 3 longest subsequences (by position), not 1.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| standard examples, all equal | Strictness (mistake 1). |
| empty, single | Base cases. |
| sorted, reversed, negatives | Extreme orders and negative values. |
| `[1, 2, 2, 3]`, `[4, 10, 4, 3, 8, 9]` | Equal values never extend. |
| random arrays vs O(n²) DP | Seeded comparison with many duplicates. |
| 200,000 random values | O(n log n) only; the length is near 2√n for random data. |
| 200,000 increasing / decreasing | Extremes of the `tails` array (append every time, or always position 0). |
| staircase of blocks | A large input with a known answer. |
| reconstruction examples and random arrays | The result is increasing, a real subsequence, and of maximum length (mistake 2). |
| 100,000-value reconstruction | Reconstruction is O(n log n) too. |
| count examples, random vs brute force | Counting by position (mistakes 5, 6). |
| `2^40` from 40 pairs, 2,000 decreasing | Large exact counts, and O(n²) is fast enough for n = 2,000. |

## How to test

```bash
cd practice/dsa
npm test -- 120
npx vitest 120                  # watch mode
npx vitest run 120 -t "L2"      # one level
npm run test:solution -- 120
```

## Follow-up questions to expect

- **"Non-decreasing instead of strictly increasing?"** Switch to upper bound (first `tails[k] > x`). One character in the comparison; be ready to explain which bound gives which.
- **"Russian Doll Envelopes: (w, h) pairs, each must fit strictly inside the next."** Sort by width ascending and, for equal widths, height **descending**, then run LIS on heights. The descending tie-break stops two envelopes of the same width from chaining.
- **"Minimum number of elements to delete to make the array sorted."** `n - LIS` (non-decreasing LIS if equal neighbours are allowed).
- **"Stream: values arrive one at a time; report the LIS length so far."** The `tails` algorithm is already online: O(log n) per value, O(current LIS) memory.
- **"Count in O(n log n)."** Compress values to ranks and use a Fenwick tree where each node stores a pair (best length, count) for a range of values. Querying ranks `< x` gives the best length and its count to extend.
- **"How does this relate to Git's patience diff?"** Patience diff takes lines that appear exactly once in both files, and finds the longest set of them that appear in the same order in both, which is an LIS on their positions. Those lines anchor the diff, and the gaps between them are diffed recursively. It tends to give more readable diffs for code that has been moved around.
