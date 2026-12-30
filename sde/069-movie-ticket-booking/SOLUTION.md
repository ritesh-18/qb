# 069 · Movie Ticket Booking with Seat Locks: Solution and analysis

## Why interviewers ask this

- **It's the cleanest example of "two people want the same thing at the same time".** When a blockbuster opens on BookMyShow, thousands of people tap the same middle-row seats within seconds. The system must never sell one seat twice, and it must not lock seats forever when someone abandons payment.
- **It tests the gap between check and commit.** A naive flow is "check seat is free → call the payment gateway → mark booked". The payment call takes seconds, and in between, someone else passes the same check. Interviewers want to hear about holds (temporary locks with a timeout) and atomic state changes.
- **It covers business rules too.** Dynamic pricing and refund windows are where real booking systems spend much of their code.

**At SDE-2 level, they expect you to:** explain the double-booking race clearly, solve it with holds that expire, make bookings all-or-nothing, and describe how the same idea works with a database or Redis when there are many servers.

## The key idea

**Claim the seats before the slow step, not after.**

```
 naive:   check free ──► await pay() (2–30 s) ──► mark booked      ✗ two users pass the check
 holds:   check free + mark HELD (one step) ──► await pay() ──► HELD → BOOKED
                                                   │
                                         timeout ──┴──► HELD → FREE
```

In Node, the code between two `await`s runs without interruption. So `hold()` (check and mark, with no `await` in between) is atomic within one process. The second checkout finds the seat `'held'` and fails immediately. With many servers, you get the same atomicity from the database or Redis (see the follow-ups).

**Seat state machine:**

```
 free ──hold──► held ──confirm──► booked ──cancel──► free
  ▲               │
  └── expire / release / payment failed
 free ─────────────book (direct)───────► booked
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Seat map, atomic booking | Validate everything and collect *all* unavailable seats first (`claim`), then change state. The error lists exactly which seats are taken, so the UI can highlight them. |
| L2 | Holds with expiry, checkout | Holds have `expiresAt` from an injected clock. Lazy expiry on every access. Remember expired hold ids so `confirm` reports "expired" instead of "unknown". `checkout` holds synchronously before its first `await`. |
| L3 | Pricing, cancellation refunds | One `seatPrice` function used everywhere (quote, book, checkout). Refund share by time before the show, rounded down. |

### Lazy expiry vs a timer per hold

A `setTimeout` per hold works in one process, but timers are lost on restart, and tests would need fake timers. Lazy expiry ("treat it as free if its time is up, whenever anyone looks") needs no background work and is always correct. Redis key TTLs behave the same way from the caller's point of view. In production you'd add a periodic sweep so the seat map shown to other users is accurate even if nobody touches that show.

### Why remember expired hold ids?

Without it, this sequence gives a confusing error: Asha's hold expires, Ravi books the seat (lazy expiry deletes Asha's hold), then Asha's payment succeeds and `confirm` says "unknown hold". The right answer is "your hold expired", so the app can refund her and explain. The test `confirming an expired hold fails, even after the seat was resold` checks this.

### Refund rounding

`floor(amount × share)` never refunds more than the rule allows, and keeps amounts in whole rupees. For paise-level money, keep integers in paise (question 070).

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// Validate the request and check every seat is free. Changes nothing.
private claim(show: Show, seats: string[]): void {
  if (seats.length === 0) throw new RangeError('choose at least one seat');
  if (new Set(seats).size !== seats.length) throw new Error('duplicate seat in request');
  this.expireHolds();
  const taken: string[] = [];
  for (const seat of seats) {
    const s = show.seats.get(seat);
    if (!s) throw new Error(`invalid seat ${seat}`);
    if (s.status !== 'free') taken.push(seat);
  }
  if (taken.length > 0) throw new SeatUnavailableError(taken);
}

async checkout(showId, userId, seats, pay): Promise<Booking> {
  const hold = this.hold(showId, userId, seats);       // synchronous: no await before this
  let paid: boolean;
  try { paid = await pay(this.quote(showId, seats)); }
  catch (err) { if (this.holds.has(hold.id)) this.releaseHold(hold.id); throw err; }
  if (!paid) { if (this.holds.has(hold.id)) this.releaseHold(hold.id); throw new Error('payment failed'); }
  return this.confirm(hold.id);                         // throws HoldExpiredError if too slow
}

private seatPrice(spec: ShowSpec, seat: string): number {
  const price = spec.basePrice + (spec.rowSurcharge?.[seat[0]!] ?? 0);
  return new Date(spec.startsAt).getUTCHours() < 12 ? Math.round(price * 0.8) : price;
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `book`, `hold` | O(k + H) | k = seats requested, H = live holds (lazy expiry scan). A min-heap by `expiresAt` makes expiry O(log H) per expired hold. |
| `confirm`, `releaseHold`, `cancel` | O(k) | |
| `availableSeats` | O(S + H) | S = seats in the show. |
| `quote` | O(k) | |
| Space | O(S + holds + bookings) | |

## Common mistakes

1. **Check, then await payment, then book.** The classic race. Claim first.
2. **Booking seats one by one** and failing halfway, leaving some seats booked. Check all, then change all.
3. **Holds without expiry.** Abandoned carts lock seats until the show starts.
4. **Using `Date.now()` directly**, so expiry can't be tested without waiting five minutes.
5. **Not releasing the hold when payment fails or throws.** The seat stays blocked until the hold expires.
6. **Charging and then failing to confirm without a plan.** If payment succeeds after the hold expired, you must refund (or re-hold if the seat is still free). Say this explicitly.
7. **Computing the price in two places** (quote and booking), so they drift apart.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| lists seats row by row | Seat naming and ordering. |
| books and charges base price | The booking shape. |
| all-or-nothing, lists the taken seat | Mistake 2, and a useful error. |
| validates shows and seats | Input checks in a fixed order. |
| a hold blocks others until it expires | Expiry with a fake clock (mistakes 3 and 4). |
| confirm once | Holds become bookings exactly once. |
| expired hold, even after resale | The "remember expired ids" detail. |
| two concurrent checkouts | The core race (mistake 1). Uses a real 1 ms timer so both are in flight together. |
| failed payment releases the hold | Mistake 5. |
| payment outlives the hold | Mistake 6. |
| surcharge and matinee pricing | One pricing function (mistake 7). |
| refund tiers, exactly at the 24 h and 2 h boundaries | Precise rule boundaries. |
| cancel frees seats; can't cancel after start | The rest of the lifecycle. |

## How to test

```bash
cd practice/sde
npm test -- 069
npx vitest 069                  # watch mode
npx vitest run 069 -t "L2"      # one level
npm run test:solution -- 069
```

## Follow-up questions to expect

- **"There are 50 app servers. How do holds work now?"** Store the seat state somewhere shared and make the claim atomic there. With Redis: `SET seat:{show}:{seat} {holdId} NX PX 300000` for each seat (wrap several seats in a Lua script so it's all-or-nothing). With Postgres: `UPDATE seats SET status = 'held', hold_id = $1, held_until = now() + interval '5 min' WHERE show_id = $2 AND seat = ANY($3) AND (status = 'free' OR held_until < now())` and check that the row count equals the number of seats, inside a transaction.
- **"Optimistic or pessimistic locking?"** Pessimistic (`SELECT ... FOR UPDATE`) holds database locks while you work, which is bad if you hold them across a payment call. Optimistic (a `version` column and `UPDATE ... WHERE version = $v`) never blocks, and conflicts fail fast. For seat holds, the conditional update above is optimistic and short. The long-lived "lock" is the hold row, not a database lock.
- **"Payment succeeded, but our server crashed before confirming."** The payment gateway calls a webhook (or you poll it). Use the hold id as the idempotency key: if the hold is still live, confirm; if it expired and the seats are taken, refund automatically. Record payment and booking state in one place so a reconciliation job can fix mismatches.
- **"A blockbuster opens and the booking service is overwhelmed."** Put users in a virtual waiting room (a queue that admits a fixed rate), cache the seat map for a second or two, and shard by show id so one hot show doesn't slow down others. Rate-limit per user (questions 005, 006).
- **"Don't leave single empty seats between groups."** That's a seat-selection rule: reject a booking (or warn) if it leaves an isolated free seat in a row. It's a validation step inside `claim`, which is why keeping validation in one function helps.
