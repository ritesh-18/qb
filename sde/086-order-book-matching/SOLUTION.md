# 086 · Stock exchange order book: Solution and analysis

## Why interviewers ask this

- **It's a classic LLD question at trading and fintech companies** (Zerodha, Groww, Coinbase, crypto exchanges, banks) because the order book *is* their core product. It also comes up at general product companies as a test of data-structure choice under clear rules.
- **The rules are strict and easy to get subtly wrong.** Trade at the resting price, not the incoming price. Respect time priority within a price. Don't rest market orders. Interviewers check these one by one.
- **It rewards choosing the right structures.** You need "best price" fast, "oldest at this price" fast, and "cancel by id" fast. That combination is the heart of the question.

**At SDE-2 level, they expect you to:** design the book structure and explain why, implement limit and market matching correctly, and handle cancel and modify with the right priority rules. Stop orders are a strong bonus. You should also be able to discuss how real exchanges make this fast and fair.

## The key idea

Each side of the book is **a sorted list of price levels**, and each level is **a FIFO queue** of orders.

```
            ASKS (sellers)                     best ask = 101
   price 103 : [s7 qty 4]
   price 102 : [s3 qty 1] → [s9 qty 6]
   price 101 : [s1 qty 2] → [s5 qty 3]        ← an incoming buy hits s1 first, then s5
   ───────────────────────────── spread
   price 100 : [b2 qty 5]                     best bid = 100
   price  99 : [b1 qty 10] → [b4 qty 1]
            BIDS (buyers)
```

Matching an incoming buy at limit `P`:

```
while qty > 0 and bestAsk exists and bestAsk <= P:
    maker = oldest order at bestAsk
    fill  = min(qty, maker.remaining)
    trade at bestAsk (the maker's price)
    remove maker if empty, remove level if empty
rest whatever is left at P
```

A sell is the mirror image. A market order is the same loop without the `<= P` check, and it never rests.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | limit orders, price-time priority, depth | Per side: `Map<price, level>` plus a sorted array of prices. Each level is a `Map<id, order>`, which keeps insertion order (FIFO) and deletes by id in O(1). |
| L2 | market orders, partial fills | Same matching loop with no price limit. Unfilled market quantity is reported, never rested. |
| L3 | cancel, modify, stops, events | An id index for O(1) cancel. Modify keeps priority only for "same price, smaller qty". Stops wait in a list and are checked after every trade, in a loop for cascades. |

### Why a `Map` per level?

The level must behave like a queue (oldest first) but also allow cancelling any order. An array makes cancel O(n). A linked list needs extra code. JavaScript's `Map` iterates in insertion order and deletes in O(1), so it's an ordered queue with removal for free. In Java you'd use a `LinkedHashMap`.

### Why does modify sometimes lose priority?

Exchanges (NSE, NASDAQ, CME) let you **reduce** quantity without losing your place, because it only makes you less aggressive and nobody behind you is hurt. Increasing quantity or changing price would let you jump the queue with more size, so it's treated as a new order. Getting this rule right is a common follow-up.

### Stop orders and cascades

A stop order is a "trigger": "if the price rises to 100, buy at market". It doesn't sit in the book. After any trade, check the stops. A triggered stop trades, which moves the last price, which may trigger more stops. That chain reaction is real: stop cascades are part of why prices sometimes move very fast in a "flash crash". The loop "find oldest eligible stop, execute, repeat" handles it.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
class BookSide {
  readonly levels = new Map<number, Map<string, RestingOrder>>();   // FIFO per price
  readonly prices: number[] = [];                                   // sorted best-first
  best(): number | null { return this.prices[0] ?? null; }
  // add(): binary-search the price into `prices` when a new level appears
  // remove(): delete from the level, drop the level when it's empty
}

private match(id: string, side: Side, qty: number, limit: number | null, trades: Trade[]): number {
  const opposite = side === 'buy' ? this.asks : this.bids;
  while (qty > 0) {
    const best = opposite.best();
    if (best === null) break;
    if (limit !== null && (side === 'buy' ? best > limit : best < limit)) break;
    const maker = opposite.levels.get(best)!.values().next().value!;  // oldest at best price
    const fill = Math.min(qty, maker.remainingQty);
    qty -= fill;
    maker.remainingQty -= fill;
    if (maker.remainingQty === 0) { opposite.remove(maker); this.resting.delete(maker.id); }
    const trade = { seq: ++this.seq, buyOrderId: side === 'buy' ? id : maker.id,
                    sellOrderId: side === 'sell' ? id : maker.id, price: best, qty: fill };
    this.last = best;
    trades.push(trade);
    this.onTrade?.(trade);
  }
  return qty;
}
```

## Complexity

Let `L` be the number of price levels on a side, and `f` the number of resting orders an incoming order fills against.

| Operation | Time | Notes |
| --- | --- | --- |
| `placeLimit` that rests at an existing level | O(1) + matching | |
| `placeLimit` that creates a new level | O(log L) search + O(L) array insert | A balanced tree or skip list makes this O(log L). |
| Matching | O(f) | Plus O(L) array removal each time a level empties (O(log L) with a tree). |
| `cancel` | O(1) | Plus level removal when it empties. |
| `bestBid`, `bestAsk` | O(1) | |
| `depth` | O(orders on that side) | Real books keep a running total per level to make it O(L). |
| stop checks | O(stops) per trade batch | See follow-ups. |
| Space | O(resting orders + stops) | |

## Common mistakes

1. **Trading at the incoming order's price.** The resting order set the price, so the trade happens there. Buyers who cross get the better price.
2. **Ignoring time priority** by storing a level as a `Set` or sorting by id.
3. **Resting the remainder of a market order.** A market order has no price to rest at.
4. **Scanning all orders to find the best price.** That's O(n) per match, too slow for a real exchange.
5. **Leaving empty price levels behind.** `bestBid()` then returns a price with no orders at it.
6. **Keeping priority on a quantity increase** or price change in `modify`.
7. **Triggering stops only once.** A triggered stop's trades can trigger more stops. Loop until none are eligible.
8. **Mutating the resting order you return from `getOrder`.** Return a copy so callers can't corrupt the book.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| rests orders, best bid/ask, depth | The book structure and ordering of levels. |
| crossing order trades at the resting price | Mistake 1. |
| better price first, then earlier order | Price-time priority (mistake 2). |
| partly filled limit order rests | Remainder handling on the incoming side. |
| validation | `RangeError` and duplicate ids. |
| market order sweeps levels | Walking several levels and removing empty ones. |
| market remainder dropped | Mistake 3. |
| market into empty book | Edge case. |
| sequence numbers across calls | Global trade numbering, duplicate market ids. |
| cancel | Removal and empty-level cleanup (mistake 5). |
| reduce keeps priority, price change loses it | Mistake 6. |
| modify that crosses | Modify can trade. |
| buy stop triggers at market | Trigger condition and stop trades returned with the trigger. |
| sell stops cascade, cancelled stop never fires | Mistake 7. |
| onTrade events | One event per trade, in order. |

## How to test

```bash
cd practice/sde
npm test -- 086
npx vitest 086                  # watch mode
npx vitest run 086 -t "L2"      # one level
npm run test:solution -- 086
```

## Follow-up questions to expect

- **"Make it fast enough for a real exchange."** Prices are on a tick grid (for example ₹0.05), so a side can be an **array indexed by tick** with a pointer to the best level: O(1) for everything. Real engines run single-threaded per instrument (no locks), keep everything in memory, and use object pools to avoid garbage collection pauses. LMAX's Disruptor is the well-known design.
- **"How do you scale to thousands of stocks?"** Each instrument's book is independent, so shard by symbol: one matching thread per symbol (or group of symbols). Orders are routed by symbol.
- **"How do you survive a crash?"** Every incoming order is written to a sequenced, replicated log *before* matching. Matching is deterministic, so replaying the log rebuilds the exact book. A hot standby can replay the same log in real time.
- **"Is it fair?"** Fairness comes from the single sequencer: whoever is first in the log is first. Exchanges also care about network fairness (equal cable lengths in co-location) and some use small random delays or batch auctions to reduce speed races.
- **"Stops are O(number of stops) per trade."** Keep buy stops in a min-heap by stop price and sell stops in a max-heap. After a trade, pop while the top is eligible. Ties by time need a secondary key in the heap.
- **"Other order types?"** IOC (immediate or cancel: match, then drop the rest, like market but with a price limit), FOK (fill or kill: only if the full quantity can fill now; check depth first), iceberg orders (show only part of the quantity, refill from a hidden reserve, and lose priority on each refill).
