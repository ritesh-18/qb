# 077 · Inventory reservation: Solution and analysis

## Why interviewers ask this

- **Overselling costs real money and trust.** During flash sales (Big Billion Days, Prime Day, a sneaker drop, IPL tickets), thousands of people try to buy the last few units. If two of them "buy" the same unit, one order has to be cancelled after payment. Every e-commerce and ticketing company has had to solve this.
- **It tests consistency thinking.** The core trick is separating *on hand* from *available*, and making a multi-item hold all-or-nothing. Interviewers then push on what happens when a customer abandons checkout (expiry), retries a payment callback (idempotency), or orders from several warehouses (allocation).
- **The allocation question is open-ended**, which lets the interviewer see how you reason about trade-offs: fewer shipments vs. nearer warehouses, greedy vs. optimal.

**At SDE-2 level, they expect you to:** design the reserve / release / confirm / expire lifecycle cleanly, make multi-line holds atomic, explain lazy expiry, and discuss how this works with a real database under concurrency.

## The key idea

### Two numbers per SKU

```
 on hand    = what is physically on the shelf
 reserved   = sum of active holds
 available  = on hand − reserved        ← what new customers can take

                 reserve      release / expire      confirm
 on hand           same            same              − qty
 reserved         + qty           − qty              − qty
 available        − qty           + qty               same
```

Notice that `confirm` doesn't change *available*: the units were already unavailable while held. It only turns a hold into a real sale.

### Plan first, then apply

`reserveMany` works in two phases. First it **plans** where every line comes from, without changing anything. If any line is short, `take()` throws, and nothing has been changed. Only when the whole plan succeeds does `hold()` apply it. That's what makes it all-or-nothing, without any rollback code.

### Lazy expiry

There's no timer per reservation. At the start of every operation, `expire()` finds active holds past their `expiresAt` and returns their stock. An expired hold can never block a customer, because every read checks first. The clock is injected, so tests can move time without waiting.

### Allocation: one box if possible

```
 Order: 1 TV + 1 remote, customer at x = 1

   MUM (-10)        BLR (0)         HYD (5)
   tv 5, remote 5   tv 1            tv 5, remote 5

 Rule 1: nearest warehouse with everything → HYD (BLR is nearer but has no remote)
```

Shipping from one warehouse means one box, one courier and one delivery, which usually costs less than two shipments from nearer places. If no single warehouse can do it, fall back to greedy splitting: each line takes from the nearest warehouses first.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Reserve, release | Track `reserved` separately from `onHand`. Throw before changing anything. |
| L2 | Expiry, confirm, multi-line | Lazy expiry with an injected clock. `confirm` idempotent. Plan-then-apply for all-or-nothing. |
| L3 | Warehouses, allocation | Reservation lines carry a `warehouseId`. Prefer a single shipment, then greedy by distance. |

### Why `confirm` is idempotent

The payment provider's "payment succeeded" webhook can arrive twice. If the second `confirm` subtracted stock again, on-hand would be wrong forever. Making repeated confirms a no-op is safer than throwing, because the caller is usually a retry loop that would otherwise keep failing. Confirming a **released** or **expired** hold is different: the stock may already belong to someone else, so that must be an error the business handles (refund, or try to re-reserve).

### Greedy splitting isn't optimal, and that's fine to say

Choosing the fewest warehouses to cover an order is the set cover problem, which is NP-hard. Greedy-by-distance is fast, predictable and good enough for most orders. In the interview, say what you'd optimise for (cost, delivery time, number of shipments) and that real systems score candidate plans with a cost function.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
reserveMany(lines: Line[]): string {
  this.expire();
  const merged = merge(lines);                        // duplicate SKUs combined
  const order = [...this.warehouses.values()];
  const plan: ReservationLine[] = [];
  for (const { sku, qty } of merged) plan.push(...this.take(order, sku, qty));  // throws if short
  return this.hold(plan);                             // only now do we change state
}
```

```ts
confirm(id: string): void {
  this.expire();
  const r = this.get(id);
  if (r.status === 'confirmed') return;               // idempotent
  if (r.status === 'expired') throw new ReservationExpiredError(...);
  if (r.status === 'released') throw new Error(`reservation ${id} was released`);
  for (const l of r.lines) { /* onHand -= qty */ }
  this.unhold(r);
  r.status = 'confirmed';
}
```

```ts
allocate(lines: Line[], destination: Point): Allocation {
  const byDistance = [...this.warehouses.values()].sort((a, b) => dist(a.location, destination) - dist(b.location, destination));
  const single = byDistance.find((w) => merged.every((l) => this.free(w, l.sku) >= l.qty));
  const plan = single
    ? merged.map((l) => ({ ...l, warehouseId: single.id }))
    : merged.flatMap(({ sku, qty }) => this.take(byDistance, sku, qty));
  ...
}
```

## Complexity

Let W be warehouses, L order lines, A active reservations.

| Operation | Time | Notes |
| --- | --- | --- |
| `addStock`, `onHand` | O(1) per warehouse | |
| `reserve`, `reserveMany` | O(A + L × W) | `expire()` scans active holds. A min-heap by `expiresAt` makes it O(expired × log A). |
| `release`, `confirm` | O(A + lines in the reservation) | |
| `allocate` | O(A + W log W + L × W) | Sort warehouses, then plan. |
| Space | O(W × SKUs + reservations) | |

## Common mistakes

1. **Subtracting from on-hand at reserve time.** Then release has to add back, expiry has to add back, and one missed path loses stock forever. Keep holds separate.
2. **Reserving lines one by one and failing halfway**, leaving the first lines held for an order that will never complete.
3. **Expiring with `setTimeout`.** Thousands of timers, lost on restart, and hard to test. Check lazily, or have a sweeper job.
4. **Not idempotent `confirm`.** A duplicate payment webhook sells the stock twice.
5. **Confirming an expired hold** as if nothing happened, when the stock may already be someone else's.
6. **Allowing a hold beyond stock because of a check-then-act race** (in a real database: reading available, then writing, without a lock or conditional update).
7. **Splitting across warehouses even when one could fill the order**, which means more boxes and more shipping cost.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| reserve lowers availability, release restores | The basic lifecycle, and releasing twice. |
| refuses to oversell | `InsufficientStockError`, unknown SKUs. |
| 7 units, 10 buyers | Exactly 7 succeed. |
| validates quantities and ids | `RangeError`, `NotFoundError`. |
| expiry | Boundary `now >= expiresAt`, stock returns, status, release/confirm after expiry (mistakes 3 and 5). |
| confirm removes stock, idempotent | On-hand vs available, and retries (mistakes 1 and 4). |
| cannot confirm a released hold | The released error. |
| reserveMany all-or-nothing, merges duplicates | Mistake 2, and that merged duplicates are checked together. |
| `getReservation` returns a copy | Internal state is protected. |
| nearest warehouse with the whole order | Rule 1 beats a nearer partial warehouse (mistake 7). |
| splits nearest first | Rule 2 and shipment ordering. |
| short overall | Nothing held. |
| allocation can be released or confirmed | It's a normal reservation with per-warehouse lines. |
| ties and plain `reserve` order | Determinism. |

## How to test

```bash
cd practice/sde
npm test -- 077
npx vitest 077                  # watch mode
npx vitest run 077 -t "L2"      # one level
npm run test:solution -- 077
```

## Follow-up questions to expect

- **"Do this in a real database with many app servers."** Make the check and the update one atomic statement: `UPDATE stock SET reserved = reserved + :q WHERE sku = :s AND on_hand - reserved >= :q`, and check that one row was updated. That avoids the read-then-write race without long locks. For multi-line orders, run all the updates in one transaction, ordered by SKU to avoid deadlocks.
- **"A flash sale: 100 units, 1 million users in one minute."** A single hot row becomes the bottleneck. Options: keep the counter in Redis and use an atomic `DECRBY` (or a Lua script that checks and decrements), split the stock into several buckets that are decremented independently, or put requests in a queue and process them in order. Let most users fail fast with "sold out" instead of waiting.
- **"How do you expire holds at scale?"** Store `expires_at` with an index and run a sweeper every few seconds (`UPDATE … WHERE status = 'active' AND expires_at <= now()`), plus the lazy check on read. Or use Redis keys with a TTL. Make expiry and confirm race-safe: `confirm` should only succeed `WHERE status = 'active'`.
- **"The payment succeeded but the hold expired a second earlier."** Try to re-reserve. If the stock is still there, confirm it. If not, refund automatically and tell the customer. Choosing a TTL longer than your payment timeout makes this rare.
- **"How would you allocate better?"** Score each candidate plan by shipping cost, promised delivery date and number of boxes, and also by inventory balance (don't empty a warehouse that serves a big city). Large retailers solve this as an optimisation problem per order or in small batches.
