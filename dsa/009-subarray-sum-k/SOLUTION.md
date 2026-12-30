# 009 · Subarray Sum Equals K: Solution and analysis

## Why interviewers ask this

- **It is the best test of the prefix-sum-plus-hash-map pattern.** Many people know prefix sums; fewer can turn "count subarrays with sum k" into "count earlier prefixes equal to `prefix - k`". It's Two Sum (001) applied to prefix sums.
- **Negative numbers are the trap.** With only positive numbers, a sliding window works. Interviewers include negatives precisely to see if you notice that the window logic breaks, and why.
- **It shows up in real analytics.** "How many periods had net revenue of exactly X", "find the longest stretch where deposits and withdrawals cancel out", or "time ranges where the error budget is used up" are prefix-sum questions over a series.

**At SDE-2 level, they expect you to:** say why a sliding window fails with negatives, write the O(n) prefix-sum solution with the `{0: 1}` initial entry, explain that initial entry, and adapt the idea to the longest subarray and to divisibility (with correct negative remainders).

## The key idea

Let `prefix[j]` be the sum of the first j elements (`prefix[0] = 0`). Then:

```
sum(nums[i..j]) = prefix[j+1] - prefix[i]
```

That sum equals k exactly when `prefix[i] = prefix[j+1] - k`. So as you walk the array keeping a running prefix, the number of subarrays **ending here** with sum k is the number of earlier prefixes equal to `prefix - k`. Store counts of prefixes in a hash map.

```
nums = [1, 2, 3], k = 3

seen = {0: 1}                         (the empty prefix, so subarrays starting at index 0 count)
x=1  prefix=1  need 1-3=-2  found 0   seen={0:1, 1:1}
x=2  prefix=3  need 3-3=0   found 1   seen={0:1, 1:1, 3:1}   -> [1,2]
x=3  prefix=6  need 6-3=3   found 1   seen={..., 6:1}        -> [3]
total = 2
```

**Why `{0: 1}`?** Without it, a subarray that starts at index 0 (like `[1, 2]` above) has no earlier prefix to match. The empty prefix stands for "start at the beginning".

## How to recognise this pattern

- "Contiguous subarray" plus "sum equals", "sum divisible by", or "equal number of 0s and 1s" (replace 0 with -1, look for sum 0).
- Negative numbers are allowed, so a two-pointer window can't decide when to shrink.
- You need a count, the longest, or the existence of such subarrays.

Other problems that use it: **Two Sum (001)**, **Contiguous Array** (equal 0s and 1s), **Subarray Sums Divisible by K**, **Path Sum III** (the same trick on a tree), **Continuous Subarray Sum**.

## Approaches

**1. Brute force: O(n³), then O(n²).** Try every `(i, j)` and sum it (O(n³)), or extend a running sum from each `i` (O(n²)).

```
for i in 0..n-1:
  s = 0
  for j in i..n-1:
    s += nums[j]; if s == k: count++
```

**2. Sliding window: O(n), but only for non-negative numbers.** Grow the right side; shrink the left while the sum is too big. With negatives, a bigger window can have a *smaller* sum, so "too big, shrink" is wrong.

**3. Prefix sums with a hash map: O(n) time, O(n) space.** Optimal.

```
seen = {0: 1}; prefix = 0; count = 0
for x in nums:
  prefix += x
  count += seen.get(prefix - k, 0)
  seen[prefix] += 1
```

**How to talk through it:** "The double loop with a running sum is O(n²). A sliding window would be O(n), but it relies on sums only growing as the window grows, and negatives break that. Instead, any subarray sum is a difference of two prefix sums. So for each position I need to know how many earlier prefixes equal `prefix - k`. That's a hash map lookup, like Two Sum, giving O(n)."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Count subarrays with sum k | Prefix sums plus a count map seeded with `{0: 1}`. |
| L2 | 100k values; counts above 2^31 | Same algorithm; no 32-bit tricks. |
| L3 | Longest subarray; divisible by k | For longest, store the **first** index of each prefix. For divisibility, store counts of `prefix mod k`, normalised to `0..k-1`. |

### Longest: store the first index, not a count

To make a subarray ending at `j` as long as possible, you want the **earliest** `i` with `prefix[i] = prefix[j+1] - k`. So the map stores the first index where each prefix appears, and never overwrites it. The empty prefix sits at index -1, so a match gives `start = -1 + 1 = 0`.

Tie rule: scanning `j` from left to right, any later subarray of the *same* length has a larger start. So update only on a strictly longer length, and the smallest start wins automatically.

### Divisible: equal remainders

`sum(i..j)` is divisible by k exactly when `prefix[j+1]` and `prefix[i]` have the same remainder mod k. So count remainders instead of prefix values.

JavaScript's `%` keeps the sign of the left side: `-1 % 5 === -1`, not 4. Without fixing it, the prefixes -1 and 4 land in different keys even though their difference (5) is divisible by 5. `((x % k) + k) % k` normalises it. The test `[-1, 2, 9]` with k = 2 catches this.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function subarraySum(nums: number[], k: number): number {
  const seen = new Map<number, number>([[0, 1]]);
  let prefix = 0, count = 0;
  for (const x of nums) {
    prefix += x;
    count += seen.get(prefix - k) ?? 0;          // look up BEFORE adding the current prefix
    seen.set(prefix, (seen.get(prefix) ?? 0) + 1);
  }
  return count;
}

export function longestSubarrayWithSum(nums: number[], k: number): [number, number] | null {
  const firstAt = new Map<number, number>([[0, -1]]);
  let prefix = 0;
  let best: [number, number] | null = null;
  for (let j = 0; j < nums.length; j++) {
    prefix += nums[j]!;
    const i = firstAt.get(prefix - k);
    if (i !== undefined && (!best || j - (i + 1) > best[1] - best[0])) best = [i + 1, j];
    if (!firstAt.has(prefix)) firstAt.set(prefix, j); // keep the earliest
  }
  return best;
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `subarraySum` | O(n) | O(n) distinct prefixes |
| `longestSubarrayWithSum` | O(n) | O(n) |
| `countSubarraysDivisibleBy` | O(n) | O(min(n, k)) remainders |

## Common mistakes

1. **Using a sliding window** when the array has negatives.
2. **Forgetting the `{0: 1}` seed**, which misses every subarray that starts at index 0.
3. **Adding the current prefix before looking up `prefix - k`.** With `k = 0`, every position would match itself and count an empty subarray.
4. **Storing a boolean or the last index instead of a count**, which undercounts when the same prefix appears several times (for example, with zeros).
5. **Overwriting the first index** in the longest-subarray version, which gives shorter answers.
6. **Negative remainders in JavaScript** (`-1 % 5 === -1`) in the divisibility version.
7. **Using `| 0` or `Int32Array`** for the count, which overflows above 2^31 - 1.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| basic examples | The core behaviour, including a subarray from index 0 (mistake 2). |
| negatives and zeros | Breaks sliding-window solutions (mistake 1). |
| empty, single, no match | Edge cases; `k = 0` on an empty array is 0, not 1 (mistake 3). |
| overlapping equal values, all zeros | Counts must accumulate (mistake 4). |
| random vs brute force | 300 seeded arrays against the O(n²) reference. |
| 100k random values | O(n²) is 5 billion sums. |
| 100k zeros, answer above 2^31 | Large counts (mistake 7) and the worst case for the map. |
| extreme values, large k | Values at the limits. |
| longest: examples and tie rule | Earliest index wins (mistake 5), plus 300 seeded checks. |
| divisible: negatives and invalid k | Remainder normalisation (mistake 6); `RangeError` for `k <= 0`. |
| divisible vs brute force | 300 seeded arrays. |
| both variations on 100k | Linear time for L3. |

## How to test

```bash
cd practice/dsa
npm test -- 009
npx vitest 009                  # watch mode
npx vitest run 009 -t "L3"      # one level
npm run test:solution -- 009
```

## Follow-up questions to expect

- **"All numbers are positive. Can you use O(1) space?"** Yes: a sliding window. Expand the right end, and while the sum exceeds k, shrink from the left. Each index enters and leaves once, so O(n) time, O(1) space.
- **"Do it on a 2D matrix: count submatrices that sum to k."** Fix a pair of rows (top, bottom), collapse the columns between them into a 1D array of column sums, and run this algorithm on it. O(rows² × cols).
- **"The same on a tree: count downward paths that sum to k."** DFS with a prefix-sum map of the current root-to-node path. Add the prefix on the way down and remove it on the way back up (backtracking). That's Path Sum III.
- **"The data is a stream and you can't store it."** You still need the prefix counts, which can be O(n) in the worst case. If values are bounded and small, the number of distinct prefixes may be manageable; otherwise you need approximation or a bounded window.
- **"Return the subarrays, not the count."** The output itself can be O(n²) (all zeros with k = 0), so no algorithm beats that. Store lists of indices per prefix and expand them.
