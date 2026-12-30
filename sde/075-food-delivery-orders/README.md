# 075 · Food delivery order lifecycle

**Topic:** LLD, state machines, event logs, refunds · **Asked at:** Swiggy, Zomato, Zepto, DoorDash, Uber Eats

Model an order on a food delivery app: from "placed" to "delivered", with a delivery partner, an ETA the customer can watch, cancellation refunds that depend on how far the order got, and an event log you can rebuild state from. Money is in **paise** (integers). Distances are in km on a plane. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 075                  # your code
npm run test:solution -- 075     # the reference solution
```

---

## L1 · The order state machine

```ts
const s = new OrderService();
s.addRestaurant('rest', { x: 0, y: 0 }, 15);           // 15 min to prepare
s.placeOrder({
  id: 'o1', customerId: 'c1', restaurantId: 'rest',
  items: [{ name: 'Dosa', price: 12000, qty: 2 }],      // ₹120 each
  deliveryLocation: { x: 3, y: 4 },
});                                                      // { state: 'placed', total: 24000, partnerId: null, ... }
s.advance('o1', 'accepted');
s.advance('o1', 'preparing');
```

- `addRestaurant(id, location, prepMinutes = 15)`.
- `placeOrder(input)` returns an `Order`: the input plus `total` (sum of `price × qty`), `state: 'placed'` and `partnerId: null`.
  - Duplicate order id → `Error` with `exists` in the message. Unknown restaurant → `Error` with `restaurant` in the message.
  - No items, a `price` that isn't a non-negative integer, or a `qty` that isn't an integer ≥ 1 → `RangeError`.
- `advance(orderId, to)` allows only these moves, and throws `InvalidTransitionError` (exported) for anything else:

```
 placed ──► accepted ──► preparing ──► ready ──► picked_up ──► delivered
    └──► rejected
```

  `'cancelled'` is never reachable through `advance`. That's what `cancel` (L3) is for.
- `getOrder(id)`. Unknown ids throw an `Error`. Return **copies** (including `items` and `deliveryLocation`).

## L2 · Delivery partner and ETA

- Constructor options: `now?: () => number` (default `Date.now`) and `speedKmPerMin` (default `0.5`).
- `addPartner(id, location)`, `updatePartnerLocation(id, location)`.
- `assignPartner(orderId): string | null`
  - Allowed only when the order is `accepted`, `preparing` or `ready`, else `InvalidTransitionError`.
  - If the order already has a partner, return that id and change nothing.
  - Otherwise pick the free partner **nearest to the restaurant** (ties: smaller id). Return `null` if no partner is free.
  - A partner is busy from assignment until the order is delivered or cancelled. On delivery, the partner's location becomes the delivery location.
- `advance(id, 'picked_up')` throws `InvalidTransitionError` with `partner` in the message if no partner is assigned.
- `eta(orderId)`: minutes until delivery, rounded **up** (`Math.ceil`). `travel(a, b) = distance / speedKmPerMin`.
  - `placed`, `accepted`, `preparing`, `ready`: `max(prepLeft, partnerToRestaurant) + travel(restaurant, customer)`.
    - `prepLeft` is the restaurant's full `prepMinutes` while `placed` or `accepted`; while `preparing`, it's `prepMinutes` minus the minutes since the order entered `preparing` (never below 0); `0` once `ready`.
    - `partnerToRestaurant` is `travel(partner's current location, restaurant)`, or `0` when no partner is assigned.
  - `picked_up`: `travel(restaurant, customer)` minus the minutes since pickup, never below 0.
  - `delivered`: `0`. `rejected` or `cancelled`: throw `InvalidTransitionError`.

## L3 · Cancellations, refunds and the event log

- `cancel(orderId, by: 'customer' | 'restaurant'): { refund }`. The order becomes `'cancelled'` and its partner (if any) is freed. Refund policy, as a percentage of `total`, **rounded down** to whole paise:

| State | Customer cancels | Restaurant cancels |
| --- | --- | --- |
| placed | 100% | 100% |
| accepted | 100% | 100% |
| preparing | 50% | 100% |
| ready | 0% | 100% |
| picked_up, delivered, rejected, cancelled | not allowed | not allowed |

  "Not allowed" throws `InvalidTransitionError`.
- `events(orderId?)`: every change, oldest first, optionally filtered to one order. Each event is `{ seq, orderId, type, at, ... }`:
  - `seq` starts at 1 and counts **all** events across all orders. `at` is `now()`.
  - `'order_placed'` when an order is placed.
  - `'state_changed'` with `from` and `to`, for every successful `advance`.
  - `'partner_assigned'` with `partnerId` (only when a partner is newly assigned).
  - `'order_cancelled'` with `from`, `to: 'cancelled'`, `by` and `refund`.
- `static OrderService.replay(events): Map<orderId, OrderState>` rebuilds each order's current state **from the events alone**. Sort by `seq` first (the input may be shuffled). An event for an order that has no `order_placed` before it throws an `Error` containing `unknown order`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
