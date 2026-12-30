# 124 · Coin Change II: Solution and analysis

## Why interviewers ask this

- **It checks that you understand *what* a DP counts.** Swapping the two loops turns "combinations" into "ordered sequences" and gives a different answer. A candidate who memorised a solution usually can't say why. A candidate who understands it can explain it in one sentence. That sentence is what this question is really about.
- **It's the counting version of the knapsack problem.** Knapsack variants (0/1, unbounded, bounded) appear constantly in interviews: subset sum, partition equal subset, target sum (125), "number of ways to make change". Recognising which variant you're in decides the loop order.
- **It's real.** Payment systems split amounts into denominations, ad systems pack budgets, schedulers pack fixed-size jobs into time slots. And modular counting (L2) is standard whenever the count is astronomically large.

**At SDE-2 level, they expect you to:** write the 1-D DP quickly, explain why coins go in the outer loop, handle `amount = 0`, take the modulus correctly, and adapt to bounded coins or ordered counting when asked.

## The key idea

`ways[x]` = number of ways to make `x` using the coin types processed so far.

```text
ways[0] = 1
for each coin c:              ← outer loop over coins
  for x from c to amount:
    ways[x] += ways[x - c]    ← "add at least one more c to a way of making x - c"
```

Processing coins one at a time means every combination is built in a fixed coin order: all the 1s first, then all the 2s, then all the 5s. So each multiset is counted once.

For `amount = 5`, coins `[1, 2, 5]`:

```text
x:          0  1  2  3  4  5
start       1  0  0  0  0  0
after 1     1  1  1  1  1  1
after 2     1  1  2  2  3  3
after 5     1  1  2  2  3  4   ← answer 4
```

**Swap the loops** (amount outer, coins inner) and `ways[x] = Σ ways[x - c]` asks "what was the *last* coin?". Any coin can be last, so `1+2` and `2+1` are both counted. That's `countOrdered` (L3).

## How to recognise this pattern

- "How many ways to reach exactly a total" using items you may reuse → **unbounded knapsack, counting**.
- Each item used at most once → iterate `x` **downwards** (0/1 knapsack). Limited copies → bounded knapsack (L3).
- "Order matters" or "sequences" or "number of ways to climb stairs with steps {..}" → amount outer, items inner.
- Same pattern: **Coin Change** (min coins), **Combination Sum IV** (ordered), **Partition Equal Subset Sum**, **Target Sum** (125), **Perfect Squares**, **Integer partitions**.

## Approaches

**1. Brute force.** For each coin type, try every count `0, 1, 2, ...` that fits, recurse on the rest. Exponential in the number of coins and the amount. The tests use it as a reference on small inputs.

**2. 2-D DP.** `dp[i][x]` = ways using the first `i` coin types. `dp[i][x] = dp[i-1][x] + dp[i][x - coin_i]` (don't use coin `i` at all, or use one more). O(amount · k) time and space.

**3. 1-D DP (optimal).** Row `i` only reads row `i-1` at the same `x` and row `i` at a smaller `x`, so one array updated left-to-right does both. O(amount · k) time, O(amount) space.

**How to talk through it:** "I'll define `ways[i][x]` as the ways to make `x` with the first `i` coin types. Either I don't use coin `i`, or I use it at least once, which leaves `x - c` still with coin `i` available. That's the recurrence. The row only depends on itself and the row above, so I can collapse it into one array, iterating x upward because coin `i` may be reused."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Combinations | 1-D DP, coins outer. Deduplicate coin values. Validate input. |
| L2 | `% MOD`, amount up to 100,000 | `Int32Array` of size `amount + 1`. Add, then subtract `MOD` once if needed (cheaper than `%`). |
| L3 | Bounded coins; ordered sequences | Bounded: sliding-window sum per coin, O(amount) per coin. Ordered: swap the loops. |

### Bounded coins in O(amount) per coin

With at most `k` coins of value `c`:

```text
new[x] = old[x] + old[x - c] + old[x - 2c] + ... + old[x - k·c]
```

Computing that sum directly is O(k) per cell. But it's a sliding window over the cells with the same remainder mod `c`, so:

```text
new[x] = new[x - c] + old[x] - old[x - (k+1)·c]
```

Each cell is now O(1). Mind the subtraction under a modulus: the result can be negative, so add `MOD` back. A common alternative is **binary splitting**: split `k` copies into bundles of 1, 2, 4, ... and treat each bundle as a 0/1 item. That's O(amount · log k) per coin and is easier to get right if you forget the window trick.

### Why deduplicate in L1 but reject duplicates in L3

In L1 and L2 the coin list is a set of *types* with unlimited supply, so `[2, 2]` means the same thing as `[2]`. Counting it twice would double-count every combination that uses a 2. In `changeBounded` each entry has its own limit, so a repeated value is ambiguous (two piles of 2s? one?). Rejecting it is clearer than guessing.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// L2
const ways = new Int32Array(amount + 1);
ways[0] = 1;
for (const coin of types) {
  for (let x = coin; x <= amount; x++) {
    const v = ways[x]! + ways[x - coin]!;
    ways[x] = v >= MOD ? v - MOD : v;
  }
}

// L3, bounded: sliding window per coin
for (let x = 0; x <= amount; x++) {
  let v = prev[x]!;
  if (x >= coin) v += next[x - coin]!;
  if (x >= span) v -= prev[x - span]!;   // span = (limit + 1) * coin
  v %= MOD;
  if (v < 0) v += MOD;
  next[x] = v;
}

// L3, ordered: amount outer, coins inner
for (let x = 1; x <= amount; x++) {
  let v = 0;
  for (const coin of types) if (coin <= x) v = (v + ways[x - coin]!) % MOD;
  ways[x] = v;
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `change`, `changeMod` | O(amount · k) | O(amount) |
| `changeBounded` | O(amount · k), independent of the limits | O(amount), two rows |
| `countOrdered` | O(amount · k) | O(amount) |

`k` is the number of coin types.

## Common mistakes

1. **Loops in the wrong order.** Amount outer counts permutations: `change(5, [1, 2, 5])` would return 9 instead of 4.
2. **`ways[0] = 0`.** Then nothing is ever counted. There is exactly one way to make 0.
3. **Iterating `x` downwards** for unlimited coins. That's the 0/1 knapsack: each coin used at most once.
4. **Not deduplicating coins**, which double-counts combinations.
5. **Forgetting the modulus on intermediate values.** Counts overflow `2^53` long before amount 100,000.
6. **Negative values after subtracting under a modulus** in the bounded version.
7. **Mixing this up with Coin Change I** (minimum number of coins). That uses `min` and `Infinity`, not `+` and 0.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | The recurrence works. |
| amount 0, empty coin list | Base case (mistake 2). |
| shuffled coins and duplicates | Coin order is irrelevant; duplicates count once (mistake 4). |
| random vs brute force | General correctness of L1. |
| invalid input | `RangeError` for negative, zero, or fractional values. |
| `[1, 2]` up to 100,000 | A closed form (`floor(n/2) + 1`) that checks big amounts. |
| partitions of 200 | `p(200) = 3,972,999,029,388` is far above `MOD`, so this checks the reduction. |
| 100,000 with 100 coins | Performance; also that reversing the coin list doesn't change the answer. |
| bounded vs brute force, huge limits = unlimited | The window formula is right at its edges. |
| ordered vs brute force, Fibonacci | Swapping the loops gives sequences, and the modulus is applied there too. |

## How to test

```bash
cd practice/dsa
npm test -- 124
npx vitest 124                  # watch mode
npx vitest run 124 -t "L2"      # one level
npm run test:solution -- 124
```

## Follow-up questions to expect

- **"What's the fewest coins to make the amount?"** Coin Change I: `best[x] = min(best[x], best[x - c] + 1)`, with `best[0] = 0` and everything else `Infinity`. Loop order doesn't matter there, because `min` doesn't care how many orders reach the same count.
- **"List all the combinations."** Backtracking with a non-decreasing coin index (so each multiset appears once). Use the DP table to prune: skip branches where `ways[left] == 0`. Warn that the output can be exponential.
- **"The amount is 10^12 but there are only 3 coins."** DP over the amount is impossible. For a few coins you can loop over counts of the largest coins and use a formula for the last two (counting lattice points), or use generating functions. Few interviewers go this far; naming the problem is usually enough.
- **"Why `Int32Array` and not a normal array?"** Values stay below `MOD < 2^31`, so they fit. Typed arrays are compact, start at 0, and avoid the slow paths JavaScript engines use for arrays with holes or mixed types.
- **"Greedy works for real currencies, doesn't it?"** For *minimum coins*, greedy works for "canonical" systems like 1, 2, 5, 10, but not in general (coins `[1, 3, 4]`, amount 6: greedy takes 4+1+1, the best is 3+3). For *counting ways*, greedy doesn't apply at all.
