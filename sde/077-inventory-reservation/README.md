# 077 · Inventory reservation

**Topic:** LLD, consistency, expiry, allocation · **Asked at:** Flipkart, Amazon, Myntra, Meesho, Zepto, Blinkit, BookMyShow

Stop overselling. When a customer starts checkout, hold the stock; release it if they give up, take it off the shelf when they pay, and let the hold expire if they wander off. Then allocate orders across several warehouses. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 077                  # your code
npm run test:solution -- 077     # the reference solution
```

Two numbers matter for every SKU: **on hand** (physically in the warehouse) and **available** (on hand minus everything currently held by active reservations).

---

## L1 · Reserve and release

```ts
const inv = new Inventory();
inv.addStock('tshirt-m', 5);          // goes to warehouse 'main'
const id = inv.reserve('tshirt-m', 3); // 'RES1'
inv.available('tshirt-m');            // 2
inv.release(id);                      // true
inv.available('tshirt-m');            // 5
```

- `addStock(sku, qty, warehouseId = 'main')` adds to on-hand stock. A warehouse that doesn't exist yet is created.
- `available(sku, warehouseId?)`: across all warehouses, or one. An unknown SKU has `0`. An unknown warehouse throws `NotFoundError`.
- `reserve(sku, qty): string` holds stock and returns an id: `'RES1'`, `'RES2'`, …. If there isn't enough available, throw `InsufficientStockError` and hold nothing.
- `release(id): boolean`: `true` if an active reservation was released, `false` if it was already released, confirmed or expired. An unknown id throws `NotFoundError`.
- Every `qty` must be an integer ≥ 1, else `RangeError`.

## L2 · Expiry, confirmation, all-or-nothing

- Constructor options: `now?: () => number` (default `Date.now`) and `ttlMs` (default 15 minutes).
- A reservation made at time `t` has `expiresAt = t + ttlMs`. Once `now() >= expiresAt`, it's **expired**: its stock is available again, and its status is `'expired'`. You don't need timers; checking lazily at the start of each operation is enough.
- `confirm(id)`: the customer paid. On-hand stock goes down by the reserved quantities and the hold ends (available stays the same). Status becomes `'confirmed'`.
  - Confirming an already confirmed reservation does nothing (it's **idempotent**).
  - Expired → `ReservationExpiredError`. Released → an `Error` containing `released`.
- `onHand(sku, warehouseId?)`.
- `reserveMany(lines: { sku, qty }[]): string` holds **all** lines in one reservation, or throws `InsufficientStockError` and holds **nothing**. Lines with the same SKU are merged first (keep first-seen order). An empty list throws `RangeError`. `reserve(sku, qty)` is the same as `reserveMany([{ sku, qty }])`.
- `getReservation(id)` returns a copy: `{ id, lines, status, expiresAt }`, where each line is `{ sku, qty, warehouseId }`.
- Without a destination (`reserve`, `reserveMany`), stock is taken from warehouses **in the order they were created**, filling from the first before moving to the next.

## L3 · Multi-warehouse allocation

- `addWarehouse(id, location: { x, y })` creates a warehouse or sets its location. Warehouses created by `addStock` start at `{ x: 0, y: 0 }`.
- `allocate(lines, destination): { reservationId, shipments }` reserves the order, choosing warehouses by straight-line distance to `destination`:
  1. If **one** warehouse can supply every line, use the nearest such warehouse: one shipment.
  2. Otherwise, for each line in order, take stock from the nearest warehouse first, then the next nearest, and so on.
  - Distance ties are broken by the order warehouses were created.
  - `shipments` is a list of `{ warehouseId, lines: { sku, qty }[] }`, one per warehouse used, **sorted by distance** (nearest first). Lines within a shipment follow the order's line order.
  - If total stock is short for any line, throw `InsufficientStockError` and hold nothing.
  - The result is an ordinary reservation: it expires, and it can be released or confirmed.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
