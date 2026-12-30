# 040 · Split Array Largest Sum: Solution and analysis

## Why interviewers ask this

- **It's the hardest common "binary search on the answer" question.** It's rated hard because the binary search is hidden: the problem reads like dynamic programming ("split into k parts, minimise the max"). Candidates who've seen 033 and 039 recognise it. Interviewers want to see that you can map a new problem onto a known pattern.
- **It has two good solutions, and comparing them is the interview.** A DP that works for small inputs, and a binary search with a greedy check that's much faster. Explaining both, and why the second works, is strong SDE-2 material.
- **It's load balancing.** Splitting an ordered workload across k workers so the busiest one finishes as early as possible appears in many places: assigning contiguous ranges of shards to servers, splitting a long video into k encoding chunks, dividing a book among k copiers, or partitioning a sorted key range across k database nodes so no node is a hotspot.

**At SDE-2 level, they expect you to:** describe the DP, then switch to binary search on the answer with a greedy check, justify monotonicity, and code it cleanly. Reconstructing the parts (L3) is a common follow-up.

## The key idea

Flip the question. Instead of "what's the best split?", ask "**given a cap, can I split into at most k parts with every part `<= cap`?**" That's easy: walk left to right, and start a new part whenever adding the next number would exceed the cap. Greedy gives the fewest parts for that cap.

A bigger cap never needs more parts, so the answers look like no, no, no, yes, yes. Binary search for the first yes.

```
 nums = [7, 2, 5, 10, 8], k = 2         bounds: lo = max = 10, hi = sum = 32

 cap 21: [7 2 5] [10 8]        → 2 parts  yes → hi = 21
 cap 15: [7 2 5] [10] [8]      → 3 parts  no  → lo = 16
 cap 18: [7 2 5] [10 8]        → 2 parts  yes → hi = 18
 cap 17: [7 2 5] [10] [8]      → 3 parts  no  → lo = 18
 lo == hi == 18
```

### Why "at most k" is enough

The problem says **exactly** k parts. If greedy needs fewer, you can always split some part further, because `n >= k`. Splitting a part never increases the largest sum. So "at most k" and "exactly k" give the same answer.

## How to recognise this pattern

- "Minimise the maximum" or "maximise the minimum" over a partition.
- Contiguous pieces (subarrays, ranges, consecutive days).
- A fixed number of groups k, and a check that's greedy for a fixed limit.

Other problems that use it: 039 (ship packages within D days is the same problem with "at most D days"), 033 (Koko), "Painter's Partition", "Allocate Minimum Number of Pages", and "Divide Chocolate" (the maximise-the-minimum version).

## Approaches

**1. Try every split: exponential.** There are C(n − 1, k − 1) ways to place the cuts.

**2. Dynamic programming: O(k · n²) time, O(k · n) space.** `dp[j][i]` = the best largest sum for the first `i` elements in `j` parts:

```
dp[j][i] = min over p < i of max(dp[j-1][p], sum(nums[p..i-1]))
```

With prefix sums, each transition is O(1). Correct and general, but 100,000² is far too slow. The tests use this DP as the brute-force reference.

**3. Binary search on the answer with a greedy check: O(n · log(sum)).** About 37 passes for sums up to 10^11.

In an interview: "The DP is k times n squared. But notice: if I fix the maximum allowed sum, a greedy pass tells me the fewest parts I need, and a larger maximum never needs more parts. So I can binary search the maximum between the largest element and the total."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | The best largest sum | Binary search over `[max, sum]`, greedy `partsNeeded(cap) <= k`. |
| L2 | n = 100,000 | Same algorithm. The DP fails here. |
| L3 | The actual parts | Greedy pass at the optimal cap, **but force cuts** when the remaining elements are only just enough to fill the remaining parts. |

### Building exactly k parts in L3

A plain greedy pass at the optimal cap can produce **fewer** than k parts. For `[1, 1, 1, 1, 10]` with k = 4, the cap is 10 and greedy gives `[1 1 1 1] [10]`, only 2 parts. So the pass also cuts when it must:

```
close the current part if   x doesn't fit under the cap
                        or  elements left (from i to the end) <= parts still needed after this one
```

Once the second condition kicks in, every remaining element becomes its own part, so the total is exactly k. Every part stays `<= cap` because each single element is `<= max <= cap`. And the largest part equals the cap, because otherwise a smaller cap would also have worked.

For `[1, 1, 1, 1, 10]`, k = 4: `[1 1] [1] [1] [10]`.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
function partsNeeded(nums: number[], cap: number): number {
  let parts = 1, sum = 0;
  for (const x of nums) {
    if (sum + x > cap) { parts++; sum = 0; }
    sum += x;
  }
  return parts;
}

export function splitArray(nums: number[], k: number): number {
  validate(nums, k);
  let lo = 0, hi = 0;
  for (const x of nums) { if (x > lo) lo = x; hi += x; }
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (partsNeeded(nums, mid) <= k) hi = mid; else lo = mid + 1;
  }
  return lo;
}

export function splitArrayParts(nums: number[], k: number): number[][] {
  const cap = splitArray(nums, k);
  const parts: number[][] = [];
  let current: number[] = [], sum = 0;
  for (let i = 0; i < nums.length; i++) {
    const x = nums[i]!;
    const stillNeeded = k - parts.length - 1;
    if (current.length > 0 && (sum + x > cap || nums.length - i <= stillNeeded)) {
      parts.push(current); current = []; sum = 0;
    }
    current.push(x); sum += x;
  }
  parts.push(current);
  return parts;
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `splitArray` | O(n · log(sum − max)) | O(1) |
| `splitArrayParts` | O(n · log(sum − max)) + O(n) | O(n) for the result |
| DP (for comparison) | O(k · n²) | O(k · n) |

## Common mistakes

1. **Low bound of 0 or 1 instead of `max(nums)`.** Then the greedy check has to handle a single element bigger than the cap, which it usually doesn't.
2. **Checking `partsNeeded === k`.** Many caps need fewer than k parts and are still valid. Use `<= k`, and remember you can always split further.
3. **In L3, returning the plain greedy split.** It can have fewer than k parts. The tests check `parts.length === k`.
4. **In L3, forcing cuts too early or too late.** The condition is "elements remaining, counting the current one, are no more than the parts still needed after the current part". Off by one here produces k + 1 or k − 1 parts. Test with `[1, 2, 3]` and k = 3.
5. **Zeros.** With `[0, 0, 0]` the answer is 0, so `lo = hi = 0` from the start. Code that assumes positive values (for example, `lo = 1`) fails.
6. **Overflow of the sum** in 32-bit languages: 10^5 × 10^6.
7. **Using the DP for large n** without discussing its cost. It's a fine first answer only if you then improve it.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | Baseline correctness. |
| k = 1 and k = n | The two ends of the search range. |
| zeros and all-equal values | `lo = 0`, and splits where many choices tie. |
| invalid k | `RangeError` for 0, more than n, non-integers, and empty input. |
| 400 random cases vs DP | Compares with the exact DP. |
| exact boundary on 100,000 elements | Performance, and `best` works while `best − 1` doesn't. |
| sums up to 10^11 | No precision loss. |
| one heavy element | The lower bound must be the largest element. |
| medium random cases vs DP | Larger values and lengths than the small random test. |
| L3 examples | Valid optimal parts. |
| exactly k parts when fewer would fit | The forced-cut rule, including zeros. |
| invalid k for L3 | Same validation. |
| random optimal parts vs DP | Exactly k, non-empty, in order, optimal. |
| 100,000 elements into 1,000 parts | Performance of the full reconstruction. |

## How to test

```bash
cd practice/dsa
npm test -- 040
npx vitest 040                  # watch mode
npx vitest run 040 -t "L2"      # one level
npm run test:solution -- 040
```

## Follow-up questions to expect

- **"Maximise the minimum part sum instead."** Same pattern, reversed: binary search the largest `x` such that greedy can make at least k parts each `>= x`. That's "Divide Chocolate".
- **"What if the values can be negative?"** The greedy check breaks: with negatives, extending a part can bring its sum back under the cap, so cutting as late as possible no longer gives the fewest parts, and the check can be wrong. You'd fall back to DP.
- **"Can the DP be made faster?"** Yes. The best cut position moves monotonically, which allows divide-and-conquer or Knuth-style optimisations to around O(k · n log n) or O(k · n). Mention it, but the binary search is simpler and faster here.
- **"How does this apply to sharding?"** Given key ranges with known traffic, in key order, split them into k contiguous shards so the hottest shard is as cool as possible. That's exactly this problem, and it's how range-partitioned databases (HBase, Bigtable, CockroachDB) think about splitting ranges, though they do it incrementally as load changes.
- **"What if the workers have different speeds?"** Then part i takes `sum / speed[i]` time. The check becomes "assign parts in order to workers, giving each as much as it can finish within time T", which is still greedy and monotonic in T, so the same binary search works.
