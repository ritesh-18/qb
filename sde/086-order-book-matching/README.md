# 086 · Stock exchange order book

**Topic:** LLD, sorted structures, matching engines · **Asked at:** Zerodha, Groww, Coinbase, CoinDCX, Goldman Sachs, Jane Street

Build the matching engine at the heart of a stock exchange: buy and sell orders meet in an order book and turn into trades. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 086                # your code
npm run test:solution -- 086   # the reference solution
```

Words used below:

- **Bid** = a buy order waiting in the book. **Ask** = a sell order waiting in the book.
- **Resting** order = one that is sitting in the book. **Incoming** order = the one being placed now.
- A **trade** happens when an incoming order **crosses** the best price on the other side (a buy at or above the best ask, or a sell at or below the best bid).

---

## L1 · Limit orders with price-time priority

```ts
const book = new OrderBook();
book.placeLimit({ id: 's1', side: 'sell', price: 101, qty: 5 });   // [] (rests)
book.placeLimit({ id: 'b1', side: 'buy', price: 105, qty: 3 });
// [{ seq: 1, buyOrderId: 'b1', sellOrderId: 's1', price: 101, qty: 3 }]
book.bestAsk();        // 101 (s1 has 2 left)
book.depth('sell');    // [{ price: 101, qty: 2 }]
```

- `placeLimit({ id, side, price, qty })` matches the order against the other side and returns the trades it caused, in order. Whatever isn't filled **rests** in the book at its limit price.
- **Price-time priority:** the best price fills first (lowest ask for a buyer, highest bid for a seller). At the same price, the order that arrived first fills first.
- A trade's `price` is always the **resting** order's price. `seq` numbers trades 1, 2, 3, … across the whole book.
- `bestBid()` and `bestAsk()` return a price or `null`.
- `depth(side)` returns `{ price, qty }` per price level (total remaining quantity at that price), best price first.
- `getOrder(id)` returns a copy of a resting order `{ id, side, price, remainingQty }`, or `undefined` if it isn't resting (fully filled, cancelled, never placed).
- Validation: `qty` must be a positive integer and `price` must be > 0, or throw `RangeError`. Order ids must be unique across **every** order ever placed (limit, market or stop), or throw an `Error` whose message contains `duplicate`.

## L2 · Market orders and partial fills

- `placeMarket({ id, side, qty })` takes whatever is available at any price, best first, across as many levels as needed. It returns `{ trades, unfilledQty }`.
- A market order **never rests**. Any quantity left when the other side is empty is dropped and reported as `unfilledQty`.
- A partly filled resting order stays in its place in the queue with a smaller `remainingQty`.

## L3 · Cancel, modify, stop orders, trade events

- `cancel(id)` removes a resting order (or a waiting stop order) and returns `true`, or returns `false` if there's nothing to cancel.
- `modify(id, { price?, qty? })` changes a resting order and returns any trades caused.
  - Same price and a **smaller or equal** quantity: update in place and **keep** time priority.
  - A price change or a quantity increase: treat it as cancel and re-place. It goes to the back of the queue at its price, and may trade immediately if it now crosses.
  - Unknown id: throw an `Error` whose message contains `unknown order`. Invalid qty or price: `RangeError`.
- `lastPrice` is the price of the most recent trade, or `null`.
- `placeStop({ id, side, stopPrice, qty })` stores a stop order. It **triggers** when `lastPrice` reaches the stop price: a buy stop when `lastPrice >= stopPrice`, a sell stop when `lastPrice <= stopPrice`. It then executes as a market order (any unfilled part is dropped).
  - Check stops after every call that can trade (and when a stop is placed). Trigger the oldest eligible stop first, and repeat until none are eligible, because triggered stops create new trades that can trigger more stops (a cascade).
  - Trades from triggered stops are included in the array returned by the call that caused them.
- `new OrderBook({ onTrade })`: `onTrade(trade)` is called once for every trade, in order.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
