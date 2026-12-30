# 087 · Online auction

**Topic:** LLD, state machines, business rules, time · **Asked at:** eBay, Amazon, Flipkart, Cars24, Spinny, OLX

Build the bidding engine for one online auction: plain bids, eBay-style automatic (proxy) bidding, a reserve price and protection against last-second "sniping". Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 087                # your code
npm run test:solution -- 087   # the reference solution
```

```ts
new Auction({
  startingPrice: 100,       // > 0, else RangeError
  endsAt: 1000,             // ms timestamp
  now: () => clock,         // injected clock, default Date.now
  increment: 5,             // L2, default 1, must be > 0 (RangeError)
  reservePrice: 500,        // L3, optional
  antiSnipeWindowMs: 100,   // L3, default 0 (off)
  extensionMs: 100,         // L3, default = antiSnipeWindowMs
});
```

Rejected bids throw `BidError` (exported) with a `code`:

| Code | When |
| --- | --- |
| `INVALID` | The amount isn't a finite number > 0. Checked first. |
| `CLOSED` | The auction has ended (`now() >= endsAt`). |
| `TOO_LOW` | The amount is below `minNextBid()`. |
| `ALREADY_LEADING` | The current leader places a plain `bid`. |

---

## L1 · Bids, highest wins

```ts
const a = new Auction({ startingPrice: 100, endsAt: 1000, now });
a.bid('ana', 100);   // { leader: 'ana', price: 100, endsAt: 1000 }
a.minNextBid();      // 101
a.bid('ben', 130);   // { leader: 'ben', price: 130, endsAt: 1000 }
// ...after time 1000
a.result();          // { status: 'sold', winner: 'ben', price: 130 }
```

- `state()` returns `{ leader, price, endsAt }`. Before any bid, `leader` and `price` are `null`.
- `minNextBid()` is `startingPrice` before the first bid, then `price + increment`.
- `bid(bidder, amount)` is an **exact** bid. If accepted, it returns `state()`. If it takes the lead, the price becomes exactly `amount`.
- `isOpen()` is `now() < endsAt`. `endsAt` is a getter.
- `result()` throws an `Error` containing `still open` while open. Afterwards it returns `{ status: 'no_bids' }` or `{ status: 'sold', winner, price }`.

## L2 · Proxy bidding (automatic bids up to a max)

- `proxyBid(bidder, maxAmount)` says "bid for me, as little as needed, up to `maxAmount`". The max stays hidden: only `leader` and `price` are visible.
  - `maxAmount` must be at least `minNextBid()` (unless the bidder already leads, see below).
  - No leader yet: the bidder leads at `startingPrice`.
  - `maxAmount` greater than the leader's max: the bidder takes the lead at `min(maxAmount, leaderMax + increment)`.
  - Otherwise the current leader keeps the lead and the price becomes `min(leaderMax, maxAmount + increment)`. A **tie** goes to the earlier bidder (the current leader).
  - The current leader can call `proxyBid` again to **raise** their max. The price doesn't change. A max that isn't higher than their current max throws `TOO_LOW`.
- A plain `bid(amount)` against a proxy leader: if `amount` is above the leader's max, the bidder leads at exactly `amount` (their max is `amount`). Otherwise the leader defends and the price becomes `min(leaderMax, amount + increment)`.
- A plain bid's max is its amount, so a later proxy can beat it by one increment.

## L3 · Reserve price and anti-sniping

- `reservePrice`: the lowest price the seller accepts.
  - If the leader's (hidden) max is at least the reserve but the visible price is below it, the price jumps up to the reserve (eBay does this).
  - `isReserveMet()` returns `true` when there is no reserve, or the price has reached it.
  - `result()` returns `{ status: 'reserve_not_met', highestBid }` when bidding ended below the reserve.
- **Anti-sniping:** when a bid or proxy bid is accepted and `endsAt - now() <= antiSnipeWindowMs`, the auction is extended: `endsAt = max(endsAt, now() + extensionMs)`. This can happen repeatedly. Rejected bids never extend the auction. A window of 0 turns this off.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
