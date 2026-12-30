# 130 · Burst Balloons: Solution and analysis

## Why interviewers ask this

- **It tests whether you can find the right subproblem.** The natural idea, "which balloon do I burst *first*?", leads nowhere: after the first burst, the two sides are no longer independent, because their neighbours have changed. The trick is to ask "which balloon do I burst *last*?" That reversal is the whole problem, and interviewers use it to see if you can step back when a recurrence won't split cleanly.
- **It's the standard example of interval DP.** Matrix chain multiplication, optimal binary search trees, polygon triangulation, "minimum cost to cut a stick" and "strange printer" all use `dp[l][r]` = best answer for an interval, with a split point `k`. If you can do this one, you can do the family.
- **It's hard, and it's meant to be.** At SDE-2, it appears in harder DP rounds or as a stretch question. The interviewer usually cares more about how you get to the recurrence than about finishing quickly.

**At SDE-2 level, they expect you to:** explain why "first burst" fails, arrive at "last burst in an open interval", pad the array with 1s, fill the table by increasing interval length, and state O(n³). Reconstructing the order is a good extra.

## The key idea

Pad the array with a 1 at each end: `v = [1, ...nums, 1]`. Define

```text
best(l, r) = max coins from bursting every balloon strictly between l and r,
             while l and r are still standing.
```

Now pick `k`, the balloon in `(l, r)` that is burst **last**. When it goes, everything else between `l` and `r` is already gone, so its neighbours are exactly `l` and `r`:

```text
best(l, r) = max over l < k < r of   best(l, k) + best(k, r) + v[l] · v[k] · v[r]
best(l, r) = 0 if r - l < 2          (nothing in between)
answer     = best(0, n + 1)
```

And the two sides really are independent: while `k` is standing, nothing on its left can ever be a neighbour of anything on its right. That's the separation "first burst" could not give you.

For `[3, 1, 5, 8]`, padded `[1, 3, 1, 5, 8, 1]`: one optimal plan bursts 8 last (earning `1·8·1 = 8`), and inside `(0, 4)` to burst 3 last (earning `1·3·8 = 24`), and so on. The final total is 167.

## How to recognise this pattern

- You remove or merge elements one at a time, and the cost of each step depends on its **current** neighbours.
- "First" choices make the rest of the problem depend on the order of removals, but "last" choices split it into two independent intervals.
- Same pattern: **Matrix Chain Multiplication**, **Minimum Cost to Cut a Stick**, **Minimum Score Triangulation of Polygon**, **Strange Printer**, **Remove Boxes** (harder: needs an extra dimension), **Optimal BST**.

## Approaches

**1. Brute force over orders.** Try all `n!` orders. Fine for 8 balloons, impossible for 20.

**2. Memoise on the set of remaining balloons.** `2^n` states, `n` choices each: O(2^n · n²). Correct (the tests use it for up to 12 balloons) but exponential.

**3. "First burst" interval DP (doesn't work).** After bursting `k` first, `k-1` and `k+1` become neighbours, so the left part's answer depends on the right part. There's no clean recurrence. Saying this out loud is part of a good answer.

**4. "Last burst" interval DP (optimal).** O(n²) intervals × O(n) choices = O(n³) time, O(n²) space. For 400 balloons that's about `400³ / 6 ≈ 10` million steps.

**How to talk through it:** "Brute force is `n!`. Memo on subsets is `2^n`, still too much. I'd like intervals, but if I pick the first balloon to burst the halves interact. If I pick the last one instead, its neighbours are fixed at the interval's ends, and the halves are independent. So `dp[l][r]` over open intervals, filled by length."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Max coins | Pad with 1s, `best(l, r)` over open intervals, "last burst" `k`. Validate input. |
| L2 | 400 balloons | Fill by increasing gap so subintervals are always ready. Flat `Float64Array` of size `N²`. Hoist `v[l] · v[r]` out of the inner loop. |
| L3 | The order | Store `last[l][r] = k` while filling. Then output: the order for `(l, k)`, then for `(k, r)`, then `k`. Done with an explicit stack instead of recursion. |

### Why the output order is "left, right, then k"

`k` is the last balloon burst in `(l, r)`, so it must come after everything else in that interval. The left part `(l, k)` and the right part `(k, r)` don't affect each other's coins (because `k` is still standing between them), so you can do them in either order; the solution does the left part first. Each part is itself expanded the same way.

### Why an explicit stack

Recursion depth is at most `n`, so recursion would be fine for 400. The explicit stack is a habit worth showing: interval reconstructions can go deep, and the post-order trick (push "emit k" before the two halves) is a common pattern for turning a recursive tree walk into a loop.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
const v = [1, ...nums, 1];
const N = v.length;
const best = new Float64Array(N * N);
const last = new Int32Array(N * N).fill(-1);
for (let gap = 2; gap < N; gap++) {
  for (let l = 0; l + gap < N; l++) {
    const r = l + gap;
    const edge = v[l]! * v[r]!;
    let top = -1, arg = -1;
    for (let k = l + 1; k < r; k++) {
      const total = best[l * N + k]! + best[k * N + r]! + edge * v[k]!;
      if (total > top) { top = total; arg = k; }
    }
    best[l * N + r] = top;
    last[l * N + r] = arg;
  }
}
// answer: best[0 * N + (N - 1)]
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `maxCoins` | O(n³) | O(n²) |
| `burstOrder` | O(n³) to fill, O(n) to walk | O(n²) |

## Common mistakes

1. **Choosing the first balloon to burst.** The two sides are not independent, and the recurrence is wrong.
2. **Closed intervals instead of open ones.** With `best(l, r)` including `l` and `r`, you lose track of who the neighbours are. Open intervals with fixed, still-standing ends are what makes the product `v[l]·v[k]·v[r]` correct.
3. **Forgetting the padding.** Without the virtual 1s at both ends, the edge balloons have no neighbours to multiply by.
4. **Filling the table in the wrong order** (for example by `l` ascending), so `best(k, r)` is read before it's computed. Fill by increasing gap, or by `l` descending and `r` ascending.
5. **Greedy: always burst the smallest balloon first.** On `[3, 1, 5, 8]` it bursts 1, 3, 5, 8 and earns `15 + 15 + 40 + 8 = 78` instead of 167.
6. **Returning padded indices** from the reconstruction instead of original ones (off by one).
7. **Initialising the best value to 0 and the choice to −1,** then never setting the choice when every option is 0 (all-zero input). Start below every possible total, or use `>=`.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | The recurrence. |
| empty, one balloon, zero values | Padding and base cases (mistake 3). |
| invalid values | `RangeError`. |
| random vs subset-memo brute force | General correctness against an exhaustive search (mistakes 1, 2, 5). |
| all ones, all 100s | Closed forms at full size: `n` and `(n-2)·c³ + c² + c`. |
| 400 random balloons | O(n³) is fast; `2^n` or `n!` approaches can't run at all. |
| order for the classic example and random inputs | The order is a permutation of original indices and earns the maximum (mistakes 6 and 7). |
| order for 400 balloons | Reconstruction scales. |

## How to test

```bash
cd practice/dsa
npm test -- 130
npx vitest 130                  # watch mode
npx vitest run 130 -t "L2"      # one level
npm run test:solution -- 130
```

## Follow-up questions to expect

- **"Minimise the coins instead."** Same recurrence with `min`. The "last burst" argument doesn't depend on whether you maximise or minimise.
- **"Balloons in a circle."** There are no fixed ends. A common approach: choose which balloon is burst last overall, then the others form a line whose two ends are both that balloon, which you solve with the same DP. Done naively that's O(n⁴); with care you can share work.
- **"Is there anything faster than O(n³)?"** For matrix chain multiplication there's Hu–Shing (O(n log n)), and Knuth's optimisation cuts some interval DPs to O(n²) when the best split point moves monotonically. Burst Balloons doesn't satisfy the usual conditions, so O(n³) is the expected answer.
- **"How do you know it's interval DP and not knapsack?"** The cost of a step depends on *neighbours*, which are positions, not amounts. When neighbours matter, think intervals; when totals matter, think knapsack.
- **"Why `Float64Array` and not `Int32Array`?"** The maximum here (about `4 · 10^8`) fits in 32 bits, but only just under the stated limits. Doubles are exact up to `2^53`, so they stay correct if the value range grows, at little cost.
