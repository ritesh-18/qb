# 123 · Best Time to Buy and Sell Stock with Cooldown: Solution and analysis

## Why interviewers ask this

- **It's the cleanest example of "DP as a state machine".** Most DP questions have an obvious table. Here the trick is to notice that on each day you are in one of a few *states* (holding a share, just sold, resting), and that each day's states depend only on yesterday's. Once you see that, the whole stock family (one trade, unlimited trades, k trades, fee, cooldown) becomes the same five lines with different arrows.
- **It punishes greedy thinking.** "Buy every dip, sell every rise" solves the no-cooldown version but fails here, because a sale blocks the next day. Interviewers want to see you notice that and switch to DP.
- **It's close to real systems.** Many scheduling problems have "after doing X you must wait k steps" rules: rate-limited retries, machine maintenance windows, CPU task scheduling with cooldowns (LeetCode's "Task Scheduler" is a cousin).

**At SDE-2 level, they expect you to:** draw the states and transitions, write an O(n) time, O(1) space solution, explain the initial values (`held = -Infinity`), and extend it to a fee or a longer cooldown without starting over. Reconstructing the trades (L3) shows you understand what the DP values *mean*.

## The key idea

At the end of each day you're in one of three states:

```text
             buy (pay p)
   ┌──────┐ ─────────────► ┌──────┐
   │ rest │                │ held │ ◄─┐ wait
   └──────┘ ◄─┐            └──────┘ ──┘
     ▲  │     │ cooldown       │
wait └──┘   ┌─┴────┐  sell     │
            │ sold │ ◄─────────┘ (gain p)
            └──────┘
```

For each state keep the best profit so far:

```text
sold'  = held + p                 (sell today)
held'  = max(held, rest - p)      (keep holding, or buy today from rest)
rest'  = max(rest, sold)          (keep resting, or come out of yesterday's sale)
```

You can never buy straight out of `sold`. That missing arrow *is* the cooldown. Answer: `max(sold, rest)` at the end (never end holding a share).

Worked example, `[1, 2, 3, 0, 2]`:

```text
day  price   held   sold   rest
 0     1      -1    -inf     0
 1     2      -1      1      0
 2     3      -1      2      1
 3     0       1     -1      2
 4     2       1      3      2      → answer max(3, 2) = 3
```

## How to recognise this pattern

- A sequence of days or steps, and at each step your options depend on **a small amount of history** ("am I holding?", "did I just sell?", "how many transactions are left?").
- Greedy almost works but some rule (cooldown, fee, limit) breaks it.
- Same pattern: **Stock with Transaction Fee**, **Stock III / IV** (k transactions: states `buy_j`, `sell_j`), **House Robber** (rob / skip), **Paint House** (state = last colour), **Domino Tiling** (state = shape of the frontier).

## Approaches

**1. Brute force.** On each day try every legal action and recurse. O(2^n). The tests use this on up to 12 days as a reference.

**2. DP over "last sell day".** `best[i]` = best profit using days up to `i`; for each sell day `j`, try every buy day `i < j` and add `best[i - 2]`. O(n²) time. Correct but too slow for 200,000 days.

**3. State machine (optimal).** Three numbers updated once per day. O(n) time, O(1) space.

**4. General cooldown k (L2).** The "rest" state now has to remember profits from `k + 1` days ago. Keep a `free[]` array (or a ring buffer of size `k + 1`): `hold[i] = max(hold[i-1], free[i-k-1] - p)`. Still O(n) time.

**How to talk through it:** "Greedy fails because a sale blocks tomorrow. Let me define what I know at the end of each day: either I hold a share or I don't. Holding today means I held yesterday, or I bought today, which needs my last sale to be two days ago. Not holding means I didn't hold yesterday, or I sold today." Then write the recurrences and compress.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Cooldown of one day | Three rolling states, O(1) memory. `held` starts at `-Infinity` because you can't own a share before day 0. |
| L2 | Any cooldown, fee | Two states per day: `hold[i]`, `free[i]`. A buy on day `i` reads `free[i - cooldown - 1]` (or 0 before the start). Subtract the fee on the sell. Validate options. |
| L3 | The trades themselves | Keep the `hold` and `free` arrays, then walk **backwards**: at each day ask which branch of the `max` produced the value, and follow it. |

### Why two states are enough for a general cooldown

In L1, "sold" and "rest" are separate so that the buy only reads "rest". With a longer cooldown, you'd need one "sold k days ago" state per day of cooldown. It's simpler to notice that "free on day `i - k - 1`" already says "I held nothing at the end of that day, so any sale happened on or before it, so I'm allowed to buy today". That's why the solution stores `free[]` and reads one old entry.

### Why charge the fee on the sell

It doesn't matter for the answer (one fee per completed trade either way), but charging on sell means an unfinished buy never pays a fee, and the final answer `free[n-1]` already includes every fee. Charging on buy also works; just be consistent.

### How the reconstruction works

`free[i] = max(free[i-1], hold[i-1] + p - fee)`. Walking back from `free[n-1]`:

- If `free[i] == free[i-1]`, nothing happened today; step back.
- Otherwise we **sold** on day `i`; now we're holding at the end of day `i - 1`.
- While holding: if `hold[i] == hold[i-1]` we already held yesterday; otherwise we **bought** on day `i`, and we jump to `free[i - cooldown - 1]`.

Each step moves at least one day back, so the walk is O(n). Prices are integers in the tests, so the `===` comparisons on floats are exact. With real money, use integer cents.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// L1: O(1) space
let held = -Infinity, sold = 0, rest = 0;
for (const p of prices) {
  const prevSold = sold;
  sold = held + p;
  held = Math.max(held, rest - p);
  rest = Math.max(rest, prevSold);
}
return Math.max(sold, rest);

// L2: general cooldown and fee
for (let i = 0; i < n; i++) {
  const p = prices[i]!;
  const before = i - cooldown - 1 >= 0 ? free[i - cooldown - 1]! : 0;
  hold[i] = i === 0 ? -p : Math.max(hold[i - 1]!, before - p);
  free[i] = i === 0 ? 0 : Math.max(free[i - 1]!, hold[i - 1]! + p - fee);
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `maxProfitCooldown` | O(n) | O(1) |
| `maxProfitGeneral` | O(n) | O(n) (O(cooldown) with a ring buffer) |
| `bestTrades` | O(n) | O(n) |

## Common mistakes

1. **Using greedy "sum every rise".** Correct without a cooldown, wrong with one: `[1, 2, 0, 4]` gives 5 greedily, but the answer is 4.
2. **Initialising `held` to 0.** That means "I own a share I got for free". It must be `-Infinity` (or `-prices[0]`).
3. **Updating states in place in the wrong order.** `sold` must use *yesterday's* `held`, and `rest` must use *yesterday's* `sold`. Save old values first.
4. **Off-by-one in the cooldown.** With `cooldown: 1`, a sale on day 3 allows a buy on day 5, not day 4. The buy reads `free[i - cooldown - 1]`.
5. **Reading `free[negative index]`** as `undefined` and producing `NaN`. Before day 0 the free profit is 0.
6. **Charging the fee twice** (on both buy and sell).
7. **Returning `max(held, sold, rest)`.** Ending while holding a share is never better than not having bought it.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example | Checks the cooldown is applied. |
| empty, one day, flat, falling | Answer 0, never negative (mistake 7). |
| rising market | One long trade beats many small ones. |
| "cooldown makes you skip a trade" | Catches greedy (mistake 1) and the off-by-one (mistake 4). |
| random vs brute force (L1 and L2) | Every combination of fee and cooldown up to 3 against an exhaustive search. |
| `[1,5,1,5,1,5]` with cooldown 0, 1, 2, 3, 10 | Shows exactly where a longer cooldown removes a trade. |
| invalid options | `RangeError` for bad input. |
| 200,000 days, cooldown 5,000 | Linear time; an O(n²) "try every buy day" solution can't finish. |
| L3 legality + profit checks | Trades are in order, respect the cooldown, and sum to the optimum. |

## How to test

```bash
cd practice/dsa
npm test -- 123
npx vitest 123                  # watch mode
npx vitest run 123 -t "L2"      # one level
npm run test:solution -- 123
```

## Follow-up questions to expect

- **"At most k transactions."** States become `buy[j]` and `sell[j]` for `j = 1..k`: `buy[j] = max(buy[j], sell[j-1] - p)`, `sell[j] = max(sell[j], buy[j] + p)`. O(n·k). If `k >= n/2` the limit doesn't bind and you can fall back to the unlimited version.
- **"You can hold up to two shares."** Add states for 0, 1 and 2 shares held. The state machine grows, the idea doesn't change.
- **"Prices arrive as a stream."** L1 already works online: three numbers updated per price, and you can report the best profit so far after each update. Reconstruction (L3) needs the history, or at least the last decision points.
- **"How would you test this in production code?"** A brute-force reference on small random inputs, exactly like the tests here, plus property checks: adding a fee never increases profit; a longer cooldown never increases profit.
- **"Why not just store the answer per day in one array?"** One number per day can't tell you whether you're holding a share, and that decides what you're allowed to do tomorrow. The state has to include it.
