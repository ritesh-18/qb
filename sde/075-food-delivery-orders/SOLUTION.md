# 075 · Food delivery order lifecycle: Solution and analysis

## Why interviewers ask this

- **Every commerce backend is a state machine.** Orders, shipments, payments, tickets: they all move through states, and most production bugs in these systems are "it got into a state it shouldn't be in". Interviewers want to see you make the allowed transitions explicit instead of scattering `if (status === ...)` checks across the code.
- **The rules depend on the state.** "What does the customer get back if they cancel?" has a different answer before cooking starts, during cooking, and after pickup. Swiggy and Zomato show exactly this kind of policy in their apps. Putting it in a table, not in nested `if`s, is the design skill being tested.
- **It leads into event-driven design.** The event log at L3 is the foundation of audit trails, customer notifications ("your order is being prepared"), analytics, and event sourcing (see question 046).

**At SDE-2 level, they expect you to:** write a transition table, validate before mutating, treat money as integers, explain the refund rounding, and discuss how the event log would work across services (outbox, Kafka).

## The key idea

### Transitions and policy as data

```ts
const TRANSITIONS: Record<OrderState, OrderState[]> = {
  placed: ['accepted', 'rejected'],
  accepted: ['preparing'],
  preparing: ['ready'],
  ready: ['picked_up'],
  picked_up: ['delivered'],
  delivered: [], rejected: [], cancelled: [],
};

const REFUND_POLICY = {
  customer:   { placed: 100, accepted: 100, preparing: 50,  ready: 0 },
  restaurant: { placed: 100, accepted: 100, preparing: 100, ready: 100 },
};
```

`advance` becomes one lookup: is `to` in `TRANSITIONS[from]`? `cancel` becomes one lookup: is there a percentage for `(by, state)`? A product manager can read these tables, and changing the policy is a one-line change, not a code hunt.

### ETA: two things must happen before the last leg

```
            ┌── food is cooked ──────────┐
  now ──────┤                            ├──► leave restaurant ──► customer
            └── rider reaches restaurant ┘
              take the longer of the two      + travel(restaurant, customer)
```

The rider can't leave before both the food and the rider are at the restaurant, so the wait is the **maximum** of the two, not the sum. After pickup, only the last leg is left, and it counts down with the clock.

### The event log

Every change appends an event with a global `seq`. The current state is then just a fold over the events:

```
 seq 1  order_placed     a          → a: placed
 seq 2  order_placed     b          → b: placed
 seq 3  state_changed    a → accepted
 seq 4  state_changed    b → rejected
 seq 5  state_changed    a → preparing
                                      replay → { a: preparing, b: rejected }
```

`replay` sorts by `seq` because events often arrive out of order when they travel through queues.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Orders and transitions | A transition table. Validate, then mutate. Money in paise. Return copies. |
| L2 | Partner, ETA | Partner busy state stored as "which order they're on". Record when the order entered each state (`enteredAt`) so ETA can use elapsed time. Injected clock. |
| L3 | Cancel, refund, events | A policy table by `(who, state)`. One `emit()` used by every change. A static `replay` that needs nothing but the log. |

### Why `assignPartner` is idempotent

In a real system, the "assign a partner" job can run twice: a retry after a timeout, or two workers picking up the same message. If the second call assigned a *second* partner, one partner would ride to the restaurant for nothing. Returning the existing assignment makes retries safe. This is the same idea as idempotency keys in payments (question 079).

### Why refunds round down

50% of 333 paise is 166.5. You can't refund half a paisa, so you must round. Rounding down means the company never pays out more than the policy says. Whatever you choose, choose it **on purpose** and use the same rule everywhere, because finance teams reconcile these numbers to the paisa.

### Why `cancelled` isn't reachable through `advance`

Cancelling has side effects that ordinary transitions don't have: a refund, freeing the partner, recording who cancelled. Giving it its own method keeps those side effects in one place, and stops a caller from "cancelling" with `advance` and skipping the refund.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
advance(orderId: string, to: OrderState): Order {
  const r = this.rec(orderId);
  const from = r.order.state;
  if (!TRANSITIONS[from].includes(to)) throw new InvalidTransitionError(`cannot go from ${from} to ${to}`);
  if (to === 'picked_up' && !r.order.partnerId) throw new InvalidTransitionError('no delivery partner assigned');
  r.order.state = to;
  r.enteredAt[to] = this.now();
  this.emit({ orderId, type: 'state_changed', from, to });
  if (to === 'delivered') { /* free the partner at the customer's location */ }
  return this.copy(r.order);
}
```

```ts
// ETA before pickup
let prep = restaurant.prepMinutes;
if (order.state === 'preparing') prep = Math.max(0, prep - minutesSince(enteredAt.preparing!));
if (order.state === 'ready') prep = 0;
const toRestaurant = partner ? travel(partner.location, restaurant.location) : 0;
return Math.ceil(Math.max(prep, toRestaurant) + lastLeg);
```

```ts
cancel(orderId: string, by: CancelledBy): { refund: number } {
  const r = this.rec(orderId);
  const pct = REFUND_POLICY[by][r.order.state];
  if (pct === undefined) throw new InvalidTransitionError(`${by} cannot cancel a ${r.order.state} order`);
  const refund = Math.floor((r.order.total * pct) / 100);
  ...
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `placeOrder` | O(items) | |
| `advance`, `cancel`, `eta`, `getOrder` | O(1) | Plus O(items) to copy the order. |
| `assignPartner` | O(P) | P = partners. A geo index makes this sub-linear (see follow-ups). |
| `events(orderId)` | O(E) | E = all events. An index by order id makes it O(events for that order). |
| `replay` | O(E log E) | The sort. |
| Space | O(orders + partners + events) | |

## Common mistakes

1. **Checking transitions with scattered `if`s** instead of one table. Sooner or later one path allows `ready → placed`.
2. **Changing state before validating** (for example, setting `state` and then throwing because there's no partner).
3. **Using floating-point rupees.** `0.1 + 0.2 !== 0.3`. Store paise as integers.
4. **Adding prep time and partner travel** instead of taking the maximum.
5. **Assigning a second partner on a retry** (no idempotency).
6. **Letting `advance(..., 'cancelled')` work**, which skips the refund and leaves the partner busy.
7. **Forgetting to free the partner** on cancel or delivery. They never get another order.
8. **Replaying events in arrival order** instead of `seq` order.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| total in paise | Integer money. |
| valid path and rejection | The full happy path and the alternate end. |
| skipped, backwards, terminal moves | The transition table (mistakes 1 and 6). State unchanged after a failure. |
| validates new orders | Duplicate, unknown restaurant, empty items, bad price and quantity. |
| returns copies | Callers can't corrupt internal state. |
| nearest partner, idempotent, none free | Assignment rules (mistake 5). |
| no pickup without partner; freed on delivery | The guard and the partner lifecycle. |
| ETA before pickup | Prep, partner travel, elapsed time and the max rule (mistake 4). |
| ETA after pickup | Counts down, rounds up, never negative. |
| refunds by state and by who | The policy table and rounding down. |
| no refund once ready; no cancel after pickup | The edges of the policy. |
| cancel frees the partner | Mistake 7. |
| event log | Types, fields, timestamps and a global `seq`. |
| replay | Rebuilds state from shuffled events (mistake 8). |

## How to test

```bash
cd practice/sde
npm test -- 075
npx vitest 075                  # watch mode
npx vitest run 075 -t "L2"      # one level
npm run test:solution -- 075
```

## Follow-up questions to expect

- **"Two requests try to change the same order at once."** For example, the restaurant marks it ready while the customer cancels. Use optimistic locking: store a `version` on the order and update with `WHERE id = ? AND version = ?`. The loser re-reads and re-checks the transition. In SQL you can also put the transition check in the update itself: `UPDATE orders SET state='cancelled' WHERE id=? AND state IN ('placed','accepted',...)`.
- **"How do the notification and analytics services learn about state changes?"** Publish the events. To avoid "saved to the DB but the event was lost", use the **outbox pattern** (question 044): write the event to an outbox table in the same transaction as the state change, and a relay publishes it to Kafka. Consumers must handle duplicates, so they track the last `seq` they processed.
- **"How would you make ETA accurate?"** Replace straight-line distance with road distance from a routing engine, use the partner's live location, learn each restaurant's real prep time from history (it varies by time of day and order size), and keep updating the ETA as events arrive. Companies like Swiggy and DoorDash train models for this.
- **"What if no partner is free?"** Keep the order in an assignment queue and retry when a partner frees up, or widen the search radius over time. If the wait gets too long, alert operations and offer the customer a choice. Don't let `ready` food sit forever without anyone noticing: add a timeout on every state.
- **"Should the refund policy be in code?"** Probably not for long. Move it to configuration so it can differ by city, restaurant or promotion without a deploy, and version it so you know which policy applied to an old order. The refund itself should go through the payment system with an idempotency key, so a retried cancel never refunds twice.
