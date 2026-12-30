# 125 · Target Sum: Solution and analysis

## Why interviewers ask this

- **It rewards one piece of algebra.** The obvious solution is a DP over `(index, running sum)`, which works. The elegant one notices that choosing signs is the same as choosing a subset, and turns the problem into "count subsets with sum P", which is a plain 0/1 knapsack. Interviewers like questions where a short insight halves the code.
- **It sits between recursion and DP.** You can start with a two-way recursion, add memoisation, and then convert to a table. Interviewers watch how smoothly you move between the three.
- **The same reduction appears elsewhere:** partitioning a set into two parts with a given difference, balancing load between two machines, "last stone weight II". All of them are "choose a subset with a particular sum".

**At SDE-2 level, they expect you to:** get a working memoised solution quickly, then either find the subset-sum reduction or explain why the `(index, sum)` DP is O(n · total). Handling zeros, negative targets and parity correctly is part of the bar.

## The key idea

Split the numbers into the ones that get `+` (sum `P`) and the ones that get `-` (sum `N`). With `S` the total:

```text
P - N = target
P + N = S
──────────────
2P = S + target   →   P = (S + target) / 2
```

So every valid sign choice corresponds to exactly one subset with sum `P`, and the other way round. Count subsets with sum `P`:

```text
ways[0] = 1
for each x in nums:
  for s from P down to x:     ← downwards: each number used at most once
    ways[s] += ways[s - x]
```

Two quick exits come for free: if `|target| > S` nothing works, and if `S + target` is odd, `P` isn't an integer, so nothing works.

Zeros need no special case. Processing a 0 does `ways[s] += ways[s]`, which doubles every count. That's exactly right: `+0` and `-0` are two different choices.

## How to recognise this pattern

- Each item gets one of two labels (take/skip, plus/minus, left bin/right bin), and the question is about the **sum** of one group.
- The sums are small integers, so you can index an array by the sum. That's "pseudo-polynomial": fast when the numbers are small even if there are many of them.
- Same pattern: **Partition Equal Subset Sum** (`P = S / 2`), **Last Stone Weight II** (closest `P` to `S / 2`), **Ones and Zeroes** (two capacities), **Coin Change II** (124, but with unlimited items).

## Approaches

**1. Brute force.** Try all `2^n` sign choices. O(2^n · n). Fine for 20 numbers, impossible for 1000.

**2. Memoised recursion on `(i, sum)`.** `count(i, sum) = count(i+1, sum + x) + count(i+1, sum - x)`. The running sum is between `-S` and `S`, so there are at most `n · (2S + 1)` states. O(n · S) time and space. A `Map` keyed by `"i,sum"` works but is slow; an array offset by `S` is better.

**3. Subset-sum reduction (optimal).** Count subsets with sum `P = (S + target) / 2` with a 1-D array. O(n · P) time, O(P) space, and `P <= S`. Roughly twice as fast as approach 2 and half the memory, because only non-negative sums up to `P` are tracked.

**How to talk through it:** "Brute force is 2^n. Each step only cares about my index and running sum, so memoise on that: O(n·S). Can I do better? If P is the plus group, then P minus (S minus P) equals target, so P is fixed. Now it's subset sum, one array, iterate downwards."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Count sign choices | Reduce to subset sum with `P = (S + target)/2`. Early exits for parity and `|target| > S`. Validate input. |
| L2 | `% MOD`, 1000 numbers | `Int32Array` of size `P + 1`, subtract `MOD` instead of `%`. |
| L3 | List every expression, sorted | DFS that tries `+` before `-` (sorted for free) and prunes when `|target - sum| > suffixSum[i]`. |

### Why the L3 DFS output is already sorted

Two expressions share the same characters until the first position whose sign differs. There, one has `+` (code 43) and the other `-` (code 45). DFS tries `+` first, so it produces every expression starting with `+` at that position before any starting with `-`. No sort needed.

### Why the pruning matters

Without pruning, the DFS visits all `2^n` leaves even if only one expression works. With `suffix[i]` = sum of the numbers not yet signed, the remaining numbers can move the running sum by at most `suffix[i]`. If the gap to the target is larger, nothing below this branch can succeed. In the test with `[1000, 1, 1, ...]` and target 1021, the `-1000` branch is cut immediately, and so is every branch that puts a minus on a 1.

You can also prune with the L1/L2 DP itself: only enter a branch if the count for the remaining suffix and remaining target is non-zero. That makes the DFS output-sensitive: it does work proportional to the number of answers.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function subsetTarget(nums: number[], target: number): number {
  const total = nums.reduce((a, b) => a + b, 0);
  if (Math.abs(target) > total || (total + target) % 2 !== 0) return -1;
  return (total + target) / 2;
}

const ways = new Int32Array(p + 1);
ways[0] = 1;
for (const x of nums) {
  for (let s = p; s >= x; s--) {
    const v = ways[s]! + ways[s - x]!;
    ways[s] = v >= MOD ? v - MOD : v;
  }
}

// L3
const go = (i: number, sum: number) => {
  if (Math.abs(target - sum) > suffix[i]!) return;   // can't reach the target any more
  if (i === n) { out.push(parts.join('')); return; }
  parts.push('+' + nums[i]); go(i + 1, sum + nums[i]!); parts.pop();
  parts.push('-' + nums[i]); go(i + 1, sum - nums[i]!); parts.pop();
};
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `findTargetSumWays`, `targetSumWaysMod` | O(n · P), with `P <= S` | O(P) |
| `listExpressions` | O(2^n · n) worst case; much less with pruning | O(n) plus the output |

## Common mistakes

1. **Iterating `s` upwards.** That lets one number be used many times (unbounded knapsack). For `[1, 3]` with target 0 you'd get 1 (by using the 1 twice to make `P = 2`) instead of 0.
2. **Missing the parity check.** `(S + target) / 2` becomes a fraction, and indexing an array with it gives `undefined`.
3. **Missing `|target| > S`.** A negative target below `-S` gives a negative `P`, and a negative array size throws.
4. **Special-casing zeros wrongly**, for example skipping them. Each zero doubles the count.
5. **`(i, sum)` memo with a string key** like `` `${i},${sum}` `` for 1000 numbers: millions of string allocations. It's correct but slow; prefer an offset array.
6. **Sorting the L3 output with a custom comparator** that compares numbers, not strings. The spec says normal string order.
7. **Forgetting the empty list:** one way to make 0, and `['']` (one empty expression) in L3.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example, single number | The reduction works. |
| empty input | Base case (mistake 7). |
| zeros double the count | Mistake 4. |
| negative, unreachable, odd-parity targets | Mistakes 2 and 3. |
| random vs brute force | General correctness of L1. |
| invalid input | `RangeError`. |
| L2 vs L1 on small inputs | The modulus doesn't break small answers. |
| 60 zeros → `2^60 mod p` | The modulus is applied every step. |
| 1000 ones, target 0 → `C(1000, 500) mod p` | An independent big answer computed with Pascal's rule. |
| 1000 numbers, `+100` and `-100` | Performance, and the symmetry `ways(t) = ways(-t)`. |
| L3 classic, zeros, empty, brute-force match | Exact output and order. |
| 22-number single-answer case | Only a pruned search finishes quickly. |

## How to test

```bash
cd practice/dsa
npm test -- 125
npx vitest 125                  # watch mode
npx vitest run 125 -t "L2"      # one level
npm run test:solution -- 125
```

## Follow-up questions to expect

- **"What if `nums` can contain negative numbers?"** The subset reduction still holds algebraically, but `P` can be negative and the array indexing breaks. Flip the sign of negative numbers first: `+(-x)` and `-(-x)` are the same two choices as `-x` and `+x`, so the count doesn't change.
- **"The numbers are large (up to 10^9) but there are only 40 of them."** The sum-indexed DP is too big. Use **meet in the middle**: enumerate the `2^20` sums of each half, sort one side (or put it in a hash map of counts), and for each sum on the other side look up `target - sum`. O(2^(n/2) · n).
- **"Return the expression that uses the fewest minus signs."** Track a second value in the DP (min count of minus signs per sum), or note that it's the subset with sum `N = (S - target)/2` and the fewest elements: a knapsack that minimises count.
- **"Can you make it O(S) memory but still list answers?"** Keep the DP *per suffix* (`n` rows of size `S`) to prune the DFS exactly. That's O(n · S) memory; there's a time/memory trade-off between pruning power and the table you keep.
- **"Why is this called pseudo-polynomial?"** The running time depends on the *value* S, not on the number of bits needed to write the input. Doubling the size of every number doubles the work, even though the input only grows by one bit per number. Subset sum is NP-complete, so a truly polynomial algorithm is not expected.
