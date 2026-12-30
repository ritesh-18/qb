# 131 · Maximum Subarray (Kadane): Solution and analysis

## Why interviewers ask this

- **It's the cleanest test of "can you turn O(n²) into O(n) by keeping one number".** The brute force is obvious. The jump to Kadane's algorithm needs one real insight: a prefix with a negative sum can never help what comes after it.
- **It's a gateway to dynamic programming.** "Best answer that ends exactly at index i" is the most common DP state shape there is. If you can explain it here, you can reuse it for stock profit, longest increasing run, house robber and many others.
- **It shows up in real data work.** "Which stretch of days had the best total profit?", "which window of a signal had the strongest net change?" Trading dashboards, monitoring tools and A/B test analysis all have a version of it.
- **The follow-ups separate levels.** Returning indices with a clear tie-break, handling all-negative input, and the circular version are where most people slip.

**At SDE-2 level, they expect you to:** write L1 in a few minutes without bugs, explain *why* resetting on a negative sum is safe, return the indices for L2, and reason your way to the circular trick for L3 (including the all-negative trap).

## The key idea

Let `cur` be the best sum of a subarray that **ends exactly at index i**. There are only two choices for that subarray:

- start fresh at `i`: sum is `nums[i]`
- extend the best one ending at `i - 1`: sum is `cur + nums[i]`

So `cur = max(nums[i], cur + nums[i])`. That's the same as saying "if `cur` was negative, drop it". The answer is the largest `cur` you ever see.

```text
 nums:   -2   1  -3   4  -1   2   1  -5   4
 cur:    -2   1  -2   4   3   5   6   1   5
                      ^ cur was -2 < 0, so start fresh at 4
 best:   -2   1   1   4   4   5   6   6   6     → answer 6 (indices 3..6)
```

### Why dropping a negative prefix is safe

Suppose the best subarray ending at `i` started at some `s` and included a prefix `nums[s..k]` with a negative sum. Removing that prefix gives a larger sum that still ends at `i`. So the best run ending at `i` never carries a negative-sum prefix. That's the whole proof, and saying it out loud is what interviewers want.

## How to recognise this pattern

- "**Contiguous** subarray" plus "maximum (or minimum) **sum** or **product**".
- The answer for position `i` only depends on the answer for `i - 1` and the current element.
- Negative numbers are allowed (if they weren't, the answer would just be the whole array).

Other problems that use the same "best ending here" idea:

- **Best Time to Buy and Sell Stock** (121 on LeetCode): track the lowest price so far, which is Kadane on the day-to-day differences.
- **Maximum Product Subarray**: keep both the largest and smallest product ending at `i`, because a negative number swaps them.
- **Maximum Sum Rectangle in a 2D matrix**: fix a pair of rows, collapse the columns into one array, and run Kadane on it.

## Approaches

**1. Brute force, O(n³) or O(n²).** Try every start and end. With a running sum per start it's O(n²).

```text
for s in 0..n-1:
  sum = 0
  for e in s..n-1:
    sum += nums[e]; best = max(best, sum)
```

**2. Prefix sums, O(n) after a small change of view.** The sum of `nums[s..e]` is `P[e+1] - P[s]`. For each `e`, you want the smallest `P[s]` seen before it. Track the running minimum prefix. This is O(n) time and O(1) space, and it's the same as the "buy low, sell high" stock problem.

**3. Kadane, O(n) time, O(1) space.** The "best ending here" recurrence above. It's the shortest code and the easiest to extend (indices, circular, 2D).

**Divide and conquer, O(n log n),** is worth one sentence: split in half, the answer is in the left, the right, or crosses the middle. Interviewers sometimes ask for it to see recursion, but it's never the best choice in practice.

**How to talk through it:** "The brute force is every pair, O(n²). Notice that the sum ending at `i` only depends on the sum ending at `i - 1`: either I extend it or I start over. I start over exactly when the previous sum is negative. That gives one pass with two variables."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | The largest sum | Kadane with `cur` and `best`. Start both at `nums[0]`, never at 0, or all-negative input breaks. |
| L2 | Indices, a tie-break rule, O(n) proven by a 200k test | Track `curStart`. Extend when `cur >= 0` (not `> 0`) so the earliest start wins. Replace the answer only on a strictly larger sum. |
| L3 | Circular array | Answer is `max(best normal subarray, total - smallest subarray)`, with a guard for the all-negative case. |

### Getting the tie-break right in L2

Two small choices decide which subarray you report:

- **`>= 0` vs `> 0` when extending.** If the running sum is exactly 0, extending and restarting give the same sum. Extending keeps the earlier start, which is what the rule asks for. For `[0, 0, 3]`, extending gives `start: 0`; restarting would give `start: 2`.
- **`>` vs `>=` when updating the best.** Runs only ever start further right as `i` grows, so the first time you hit the best sum, you already have the smallest start, and the smallest end for that start. Using `>=` would move `end` to the right and break `[2, 0, 0] → (0, 0)`.

Interviewers rarely state a tie-break. Asking "if two subarrays tie, which one do you want?" is a good habit, because it shows you think about the contract, not just the number.

### Why the circular trick works (L3)

A wrapping subarray takes a piece from the end and a piece from the start. What it leaves out is a normal, non-wrapping block in the middle. To make the kept part as large as possible, make the left-out block as **small** as possible:

```text
 [ 5 | -3 | 5 ]      total = 7
       └──┘          smallest block = -3
 wrap answer = 7 - (-3) = 10
```

So run Kadane twice in the same loop: once for the max, once for the min. The answer is `max(bestMax, total - bestMin)`.

**The trap:** if every number is negative, the smallest block is the whole array, and `total - bestMin = 0`, which describes the **empty** subarray. That isn't allowed. When `bestMax < 0`, return `bestMax`.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function maxSubarrayRange(nums: number[]) {
  assertNonEmpty(nums);
  let cur = nums[0]!, curStart = 0;
  let best = cur, bestStart = 0, bestEnd = 0;
  for (let i = 1; i < nums.length; i++) {
    const x = nums[i]!;
    if (cur >= 0) cur += x;            // extending keeps the earlier start
    else { cur = x; curStart = i; }    // a negative prefix never helps
    if (cur > best) { best = cur; bestStart = curStart; bestEnd = i; }
  }
  return { sum: best, start: bestStart, end: bestEnd };
}

export function maxCircularSubarray(nums: number[]): number {
  let total = 0, curMax = 0, bestMax = -Infinity, curMin = 0, bestMin = Infinity;
  for (const x of nums) {
    total += x;
    curMax = Math.max(x, curMax + x); bestMax = Math.max(bestMax, curMax);
    curMin = Math.min(x, curMin + x); bestMin = Math.min(bestMin, curMin);
  }
  if (bestMax < 0) return bestMax;      // all negative: don't return the empty subarray
  return Math.max(bestMax, total - bestMin);
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `maxSubarray` | O(n) | O(1) |
| `maxSubarrayRange` | O(n) | O(1) |
| `maxCircularSubarray` | O(n) | O(1) |
| Brute force (for comparison) | O(n²) | O(1) |

## Common mistakes

1. **Starting `best` at 0.** For `[-3, -1]` that returns 0, which is the empty subarray. Start at `nums[0]` or `-Infinity`.
2. **Resetting `cur` to 0 instead of to `nums[i]`.** `cur = max(0, cur + x)` is a different problem (it allows the empty subarray).
3. **Updating `best` before updating `cur`,** which misses the last element's contribution.
4. **Getting the tie-break backwards** by using `> 0` when extending or `>=` when updating the best (see L2).
5. **Forgetting the all-negative guard in the circular version.** It returns 0 instead of the largest element.
6. **Doubling the array for the circular version** and running Kadane on length `2n`. That allows subarrays longer than `n`, which use some positions twice. `[2, 2, 2]` would give 12 instead of 6.
7. **Not saying what happens on empty input.** Decide (here: `RangeError`) and say it.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | The core behaviour. |
| single element, negative single element | Catches `best = 0` (mistake 1). |
| all negative | Must return the largest element, not 0. |
| zeros and large values | `cur >= 0` handling, and no accidental 32-bit overflow. |
| empty input throws `RangeError` | The contract for invalid input. |
| random arrays vs brute force | A brute-force reference inside the test file catches anything the hand-picked cases miss. |
| tie-break cases `[0,0,3]`, `[3,-3,3]`, `[2,0,0]` | Each one targets one of the two `>=` vs `>` choices. |
| random arrays with values in -3..3 | A narrow range forces many ties, so the tie-break gets checked hundreds of times. |
| 200,000 elements under 1.5 s | O(n²) would need about 2 × 10¹⁰ steps and fail. |
| circular: wrap helps / doesn't help | Both branches of `max(bestMax, total - bestMin)`. |
| circular: all negative | The empty-subarray trap. |
| circular: `[2, 2, 2]` is 6 | Catches the "double the array" bug (mistake 6). |

## How to test

```bash
cd practice/dsa
npm test -- 131
npx vitest 131                  # watch mode
npx vitest run 131 -t "L2"      # one level
npm run test:solution -- 131
```

## Follow-up questions to expect

- **"Return the maximum product instead of the sum."** Keep both the largest and smallest product ending at `i`. A negative number turns the smallest into the largest, so swap them when `x < 0`. Zero resets both.
- **"Find the best sum rectangle in a 2D matrix."** Fix a top row and a bottom row, add up each column between them into one array, and run Kadane on that array. That's O(rows² × cols). Pick the smaller dimension for the outer loops.
- **"The subarray must have at least k elements."** Use prefix sums: for each end `e`, you want the smallest prefix `P[s]` with `s <= e - k + 1`. Keep a running minimum that trails `k` positions behind.
- **"The numbers arrive as a stream and you need the answer so far."** Kadane is already a streaming algorithm: two numbers of state, O(1) per element. You can report `best` after every element.
- **"Can you parallelise it over a huge array?"** Yes. For each chunk, compute four values: total, best prefix, best suffix and best inside. Two chunks combine in O(1): best = max(left.best, right.best, left.suffix + right.prefix). This is the same idea as a segment tree for range maximum subarray queries, which is also how you'd answer "best subarray inside [l, r]" for many queries.
