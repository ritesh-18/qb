# 087 · Online auction: Solution and analysis

## Why interviewers ask this

- **It's business logic with sharp edges.** The algorithm is small, but every rule (minimum increment, ties, hidden max bids, reserve, closing time) changes who wins and how much they pay. Interviewers want to see you turn fuzzy product rules into precise, testable code.
- **It mirrors real products.** eBay's "automatic bidding" is exactly L2. Car and real-estate auction platforms (Cars24, Spinny, government e-auctions) use reserves and "soft close" extensions to stop last-second sniping.
- **Time is part of the state.** Bids can arrive in the last millisecond. Handling time with an injected clock, and getting boundaries right (`<` vs `<=`), is an SDE-2 skill.

**At SDE-2 level, they expect you to:** model the state with as few fields as possible, get proxy bidding correct including ties, add reserve and anti-sniping cleanly, and talk about concurrency (two bids at the same moment) and fairness.

## The key idea

You don't need a list of every bid to know the outcome. Three fields describe the auction:

```
 leader     who is winning now
 leaderMax  the most the leader is willing to pay (hidden from everyone else)
 price      the visible current price
```

Proxy bidding is a second-price idea: **the winner pays just enough to beat the runner-up**.

```
 increment 5, start 100

 ana proxy 200   → leader ana, max 200, price 100   (nobody to beat)
 ben bids 120    → ana defends: price = min(200, 120 + 5) = 125
 cy  proxy 300   → 300 > 200, so cy leads: price = min(300, 200 + 5) = 205
 dan proxy 300   → tie with cy's max: earlier bidder (cy) keeps it at price 300
```

Every rule comes from two formulas:

- **New max wins:** `price = min(newMax, oldLeaderMax + increment)`.
- **Leader defends:** `price = min(leaderMax, challengerAmount + increment)`.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | exact bids, minimum next bid, closing | Store leader and price. `minNextBid()` is the only place the increment rule lives. The clock is injected. |
| L2 | proxy bids | Add a hidden `leaderMax`. An exact bid is a proxy bid whose max equals its amount, so both paths share the same comparisons. |
| L3 | reserve, anti-sniping | One `accepted()` hook runs after every successful bid: lift price to reserve if covered, then extend the end time if inside the window. |

### Why a hidden max?

If the max were visible, everyone would bid one increment above it, and the proxy idea would collapse. Keeping it hidden means bidders can safely bid what the item is worth to them: they pay at most one increment more than the second-highest bidder's limit. This is close to a Vickrey (second-price) auction, which is designed so that honest bidding is the best strategy.

### Ties

Two people with the same max: the earlier one wins. In code: the challenger only takes the lead with a **strictly** greater max (`>`, not `>=`). Then the price is `min(leaderMax, challengerMax + increment)`, which equals their shared max.

### Anti-sniping ("soft close")

Sniping means bidding in the last second so nobody can respond. With a soft close, any accepted bid near the end pushes the end time out, so the auction only ends after a quiet period. Two details matter:

- Only **accepted** bids extend. Otherwise someone could keep an auction open forever with invalid bids.
- Use `max(endsAt, now + extension)` so an extension never shortens the auction.

### Reserve

The reserve is the seller's hidden minimum. If the leader's max covers it, showing a lower price would mislead everyone, so the price jumps to the reserve. If the auction ends below the reserve, nobody wins, but the highest bid is still reported so the seller can make an offer.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
proxyBid(bidder: string, maxAmount: number): AuctionState {
  if (bidder === this.leaderId) { /* only raise leaderMax; price doesn't move */ }
  this.checkBid(maxAmount);                        // INVALID, CLOSED, TOO_LOW
  if (this.leaderId === null) {
    this.leaderId = bidder; this.leaderMax = maxAmount; this.current = this.startingPrice;
  } else if (maxAmount > this.leaderMax) {          // strictly greater: ties go to the earlier bidder
    this.current = Math.min(maxAmount, this.leaderMax + this.increment);
    this.leaderId = bidder; this.leaderMax = maxAmount;
  } else {
    this.current = Math.min(this.leaderMax, maxAmount + this.increment);   // leader defends
  }
  return this.accepted();
}

private accepted(): AuctionState {
  if (this.reservePrice !== undefined && this.current! < this.reservePrice && this.leaderMax >= this.reservePrice) {
    this.current = this.reservePrice;
  }
  const t = this.now();
  if (this.snipeWindow > 0 && this.end - t <= this.snipeWindow) this.end = Math.max(this.end, t + this.extensionMs);
  return this.state();
}
```

## Complexity

| Operation | Time | Space |
| --- | --- | --- |
| `bid`, `proxyBid`, `state`, `minNextBid`, `result` | O(1) | O(1) per auction |

A real system also stores every bid for audit and display, which is O(bids) space, but the decision itself never needs the full history.

## Common mistakes

1. **Charging the winner their max.** Proxy bidding charges one increment above the runner-up's max (capped at the winner's max).
2. **Letting the challenger win a tie.** Use `>` so the earlier bidder keeps the lead.
3. **Letting the price go above the leader's max** when they defend (forgetting the `min`).
4. **Using the real clock.** Tests become slow and flaky. Inject `now`.
5. **Off-by-one at the end.** Decide whether `now === endsAt` is open or closed and test it. Here it's closed.
6. **Extending the auction on rejected bids**, which allows an auction to be kept open forever.
7. **Moving the price when the leader raises their own max.** Nobody challenged them, so the price stays.
8. **Exposing the hidden max** in `state()`, which breaks the whole proxy mechanism.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| first bid reaches the starting price | The initial `minNextBid`. |
| each bid beats the price by the increment | The increment rule. |
| invalid amounts, leader outbidding themselves | `INVALID` and `ALREADY_LEADING`. |
| closes at endsAt | The boundary (mistake 5), `CLOSED`, `result()` while open. |
| no bids | The empty outcome. |
| lone proxy pays the starting price | A proxy doesn't spend more than needed. |
| proxy defends | The "leader defends" formula against exact and proxy challengers. |
| higher max takes the lead | The "new max wins" formula (mistake 1). |
| max cap and ties | Mistakes 2 and 3. |
| leader raises max | Mistake 7, and lowering is rejected. |
| exact bid above every max | Exact bids set the price exactly. |
| reserve not met | The unsold outcome with the highest bid. |
| proxy covers the reserve | The price jumps to the reserve. |
| bid in the last window extends | Soft close, repeated extensions. |
| rejected bids don't extend | Mistake 6. |
| off by default | The default configuration. |

## How to test

```bash
cd practice/sde
npm test -- 087
npx vitest 087                  # watch mode
npx vitest run 087 -t "L2"      # one level
npm run test:solution -- 087
```

## Follow-up questions to expect

- **"Two bids arrive at the same moment on different servers."** Process bids for one auction **serially**: route all bids for an auction to one partition (Kafka partition by auction id, or a single actor), or use an optimistic update in the database (`UPDATE ... WHERE version = ?`, retry on conflict). Whoever is ordered first wins the tie.
- **"How do bidders see the price live?"** Push updates over WebSockets or server-sent events from the service that owns the auction. Fan-out through a pub/sub layer (Redis pub/sub, a managed WebSocket gateway) for popular auctions.
- **"How does the auction actually close?"** Don't rely on a timer in one process. Store `endsAt` in the database, have a scheduler (or delayed queue) wake up at `endsAt`, re-check it (it may have been extended), and close with a conditional update so it closes exactly once.
- **"What should you store?"** An append-only log of every bid attempt (accepted or not) with server timestamps. It's needed for disputes, fraud checks and audits, and you can rebuild the state by replaying it.
- **"Shill bidding (sellers bidding on their own item)?"** Block bids from the seller's account, then look for patterns: new accounts that only bid on one seller's items, bids that stop just below the winning max. This is fraud detection, usually offline.
- **"What about Dutch auctions or sealed bids?"** A Dutch auction starts high and lowers the price until someone accepts. A sealed-bid auction hides all bids until the end and picks the highest (first-price) or charges the second-highest (second-price). The state model changes, so keep the bidding rules behind an interface if the product needs several types.
