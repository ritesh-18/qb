# 123 · Best Time to Buy and Sell Stock with Cooldown

**Topic:** state-machine dynamic programming · **Asked at:** Amazon, Google, Meta, Bloomberg, and trading firms that like the whole "stock" family

You get the price of one stock for each day. You may make as many buy-then-sell trades as you like, but you can hold **at most one share at a time**, and after you sell you must rest before you buy again. Find the best total profit, then generalise the rules, then print the actual trades. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 123                # your code
npm run test:solution -- 123   # the reference solution
```

---

## L1 · One-day cooldown

```ts
export function maxProfitCooldown(prices: number[]): number;
```

- `prices[i]` is the price on day `i`. Each day you may buy (if you hold nothing), sell (if you hold a share) or do nothing.
- After selling on day `i`, you **cannot buy on day `i + 1`**. The earliest next buy is day `i + 2`.
- You may sell and never buy again. You don't have to trade at all, so the answer is never negative.
- An empty array or a single day gives 0.

```ts
maxProfitCooldown([1, 2, 3, 0, 2]); // 3: buy 1, sell 2, rest, buy 0, sell 2
maxProfitCooldown([9, 7, 4, 1]);    // 0
```

## L2 · Any cooldown, a fee per trade, linear time

```ts
export interface TradeOptions {
  fee?: number;      // default 0, charged once per completed trade (on the sell)
  cooldown?: number; // default 1
}
export function maxProfitGeneral(prices: number[], opts?: TradeOptions): number;
```

- After selling on day `i`, the earliest next buy is day `i + cooldown + 1`. So `cooldown: 0` means you may buy the very next day, and `cooldown: 1` is L1.
- Each completed trade (a buy followed by its sell) costs `fee`.
- Throw a `RangeError` if `fee` is negative or not finite, or if `cooldown` is not a non-negative integer.
- Up to **200,000 days** with a cooldown of thousands of days must run in O(n) time, well under 1.5 s. A solution that loops over the whole cooldown window for each day is too slow in spirit; aim for constant work per day.

```ts
maxProfitGeneral([1, 3, 2, 8, 4, 9], { fee: 2, cooldown: 0 }); // 8: (1→8) + (4→9) - 2 fees
```

## L3 · Show the trades

```ts
export type Trade = [buyDay: number, sellDay: number];
export function bestTrades(prices: number[], opts?: TradeOptions): Trade[];
```

- Return a list of trades, in time order, that obeys the same rules as L2 (`buy < sell`, and each buy is at least `cooldown + 1` days after the previous sell).
- The total profit (`sum of prices[sell] - prices[buy] - fee`) must equal `maxProfitGeneral(prices, opts)`. If several trade lists achieve it, any is accepted.
- Return `[]` when no trade helps. Must handle 100,000 days quickly.

```ts
bestTrades([1, 2, 3, 0, 2]); // [[0, 1], [3, 4]]  (buy day 0, sell day 1, rest on day 2, buy day 3, sell day 4)
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
