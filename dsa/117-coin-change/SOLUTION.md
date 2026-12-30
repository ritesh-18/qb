# 117 · Coin Change: Solution and analysis

## Why interviewers ask this

- **It's the clearest example of greedy failing.** Most people's instinct is "take the biggest coin that fits". That works for real-world coin systems like the rupee or the US dollar, but not for arbitrary ones: with `[1, 3, 4]` and amount 6, greedy gives `4 + 1 + 1` (3 coins) while `3 + 3` uses 2. Spotting that and switching to DP is the main signal.
- **It's the unbounded knapsack.** Knapsack means choosing items under a capacity limit. "Unbounded" means each item can be used any number of times. The same DP appears in cutting rods, buying packs, and resource allocation.
- **The two follow-ups differ in one important detail.** "Fewest coins" vs "number of combinations" vs "number of ordered sequences" (Climbing Stairs, 111) differ only in loop order and the combining operation. Interviewers love asking you to explain why swapping the loops changes the answer.
- **Real use:** cash dispensers and vending machines solve this for their stock of notes and coins. Payment systems that split a charge across fixed-value vouchers or gift cards solve a variant.

**At SDE-2 level, they expect you to:** reject greedy with a counter-example, write the bottom-up DP cleanly, handle the impossible case, and explain the combinations variant and its loop order.

## The key idea

Let `min[a]` be the fewest coins that make amount `a`. The last coin used is some coin `c`, leaving `a - c` to be made as cheaply as possible:

```
min[0] = 0
min[a] = 1 + min over coins c <= a of min[a - c]      (Infinity if no coin works)
```

Worked example, coins `[1, 3, 4]`:

```
 a      : 0  1  2  3  4  5  6
 min[a] : 0  1  2  1  1  2  2
                          │  └ min(min[5], min[3], min[2]) + 1 = min(2, 1, 2) + 1 = 2   (3 + 3)
                          └ min(min[4], min[2], min[1]) + 1 = 2                        (4 + 1)
```

Greedy at 6 jumps to `min[2]` via the 4; the DP checks every last coin and finds `min[3]` is cheaper.

## How to recognise this pattern

- Items (coins, pieces, packs) that can be reused, a target total, and "fewest", "cheapest" or "how many ways".
- Greedy almost works, but you can find a small counter-example.

Related problems: **Coin Change II** (L3, combinations), **Perfect Squares** (coins are 1, 4, 9, …), **Minimum Cost For Tickets**, **Combination Sum IV** (ordered sequences, like 111's L3), **Rod Cutting**.

## Approaches

**1. Plain recursion: exponential.** For each coin, recurse on `amount - c`. Repeats the same sub-amounts many times.

**2. Memoised recursion (top-down): O(amount × k).** Cache by amount. Recursion depth can reach `amount` (all 1-coins), which overflows the stack for 100,000.

**3. Bottom-up table: O(amount × k) time, O(amount) space.** Fill `min[0..amount]`. The L1/L2 answer.

**4. BFS over amounts.** Each level of a breadth-first search adds one coin; the first level that reaches `amount` is the answer. Same worst-case complexity, sometimes faster when the answer is small. Worth mentioning.

How to talk through it: "Greedy fails on `[1, 3, 4]`, so I need to try every last coin. The best for amount `a` is one coin plus the best for what's left. Each sub-amount is shared by many paths, so I'll fill a table from 0 up. `Infinity` marks impossible amounts, and I convert it to `-1` at the end."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Fewest coins, `-1` if impossible | Bottom-up table with `Infinity` for impossible. Deduplicate coins. |
| L2 | `amount = 100,000`, 50 coins | Same DP; a `Float64Array` table (it can hold `Infinity`) avoids the overhead of a generic array. |
| L3 | The actual coins; count combinations | Walk back through the table to rebuild a plan. For combinations, put the **coins in the outer loop** so each combination is counted once. |

### Rebuilding the plan

From `a = amount`, pick any coin `c` with `min[a - c] === min[a] - 1`. That coin is the last coin of some optimal plan. Subtract and repeat. Sort the result largest-first to match the README. It's the same "retrace the winning choice" method as House Robber (112).

### Loop order: combinations vs sequences

```
combinations (order doesn't matter)        sequences (order matters)
for coin in coins:                         for a in 1..amount:
  for a in coin..amount:                     for coin in coins:
    ways[a] += ways[a - coin]                  ways[a] += ways[a - coin]
```

With coins outside, every combination is built in one fixed order of coin types (all 1s, then all 2s, …), so it's counted once. With amounts outside, `1 + 2` and `2 + 1` are built separately. For `[1, 2]` and amount 3: combinations = 2 (`1+1+1`, `1+2`), sequences = 3. Being able to explain this is often the real point of the follow-up.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
function minTable(coins: number[], amount: number): Float64Array {
  const min = new Float64Array(amount + 1).fill(Infinity);
  min[0] = 0;
  for (let a = 1; a <= amount; a++)
    for (const c of coins)
      if (c <= a && min[a - c] + 1 < min[a]) min[a] = min[a - c] + 1;
  return min;
}

export function coinChange(coins: number[], amount: number): number {
  const best = minTable([...new Set(coins)], amount)[amount];
  return best === Infinity ? -1 : best;
}

export function countCombinations(coins: number[], amount: number): number {
  const ways = new Float64Array(amount + 1);
  ways[0] = 1;
  for (const c of new Set(coins))
    for (let a = c; a <= amount; a++) ways[a] += ways[a - c];
  return ways[amount];
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `coinChange` | O(amount × k) | O(amount) |
| `coinChangePlan` | O(amount × k) | O(amount) |
| `countCombinations` | O(amount × k) | O(amount) |

`k` is the number of distinct coins. Note this is "pseudo-polynomial": it depends on the *value* of `amount`, not the size of the input. With `amount = 10^12`, the table doesn't fit in memory. (The general problem is NP-hard, so no algorithm is known that's polynomial in the number of digits.)

## Common mistakes

1. **Greedy.** Fails on `[1, 3, 4]` → 6 and `[9, 6, 5, 1]` → 11.
2. **Using `-1` inside the table** for impossible. Then `min(-1 + 1, ...)` picks the impossible path. Use `Infinity` (or `amount + 1`) inside and convert at the end.
3. **Returning `-1` for `amount = 0`.** Zero coins make zero.
4. **Counting combinations with amounts on the outer loop.** That counts ordered sequences: `[1, 2, 5]` → 5 gives 9 instead of 4.
5. **Not deduplicating coins** in the counting version: `[1, 1, 2]` counts every combination with 1s twice.
6. **Recursion on large amounts.** A memoised recursion with all 1-coins goes 100,000 calls deep.
7. **Using `Array(n).fill(Infinity)` and then `Math.min(...array)`** or other spread tricks on huge arrays: spreading 100,000 values into a function call can exceed engine argument limits.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| `[1, 2, 5]` → 11, `[2]` → 3, amount 0 | Standard results, `-1`, and the zero case (mistake 3). |
| `[1, 3, 4]` → 6, `[9, 6, 5, 1]` → 11 | Greedy fails (mistake 1). |
| empty coins, duplicates, unreachable | Edge cases. |
| invalid input | `RangeError` for bad coins and amounts. |
| random inputs vs brute force | Seeded comparison with plain recursion. |
| 100,000 with 50 coins | Only the O(amount × k) table passes. |
| known large answers, large unreachable | Correctness at scale; an odd amount with even coins. |
| plan examples and random plans | Plans are optimal, valid, sorted largest first, `null` when impossible. |
| combination examples, random, duplicates | Loop order (mistake 4) and deduplication (mistake 5). |
| 293 ways to change a dollar | A well-known value with real coin denominations. |

## How to test

```bash
cd practice/dsa
npm test -- 117
npx vitest 117                  # watch mode
npx vitest run 117 -t "L2"      # one level
npm run test:solution -- 117
```

## Follow-up questions to expect

- **"When is greedy correct?"** For "canonical" coin systems, which most national currencies are designed to be. Whether a given coin system is canonical can be checked in polynomial time (David Pearson published such an algorithm in 2005). In an interview it's enough to say: greedy works for standard currency, not in general, and give a counter-example.
- **"Each coin can be used at most once."** That's the 0/1 knapsack. Loop amounts **downwards** for each coin (`for a = amount down to c`), so a coin can't be reused in the same pass.
- **"You have a limited count of each coin."** Bounded knapsack. Either treat each copy as a separate 0/1 item, or split counts into powers of two (1, 2, 4, …) to cut the number of items to O(log count) per coin type.
- **"Amount is 10^9."** The table is too big. If coins are few and small, you can work modulo the largest coin, or use BFS with pruning. For "number of ways" with a fixed small set of coins, the count follows a linear recurrence in `amount`, so matrix power (as in question 111's L2) works. Saying the table is pseudo-polynomial is the key point.
- **"An ATM has limited notes and must dispense an amount."** Bounded version, plus a policy: prefer plans that keep a healthy mix of notes for future customers. That's a real design discussion: DP gives feasibility, and a scoring rule picks among feasible plans.
