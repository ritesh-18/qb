# 069 · Movie Ticket Booking with Seat Locks

**Topic:** low-level design, concurrency, reservations with expiry · **Asked at:** BookMyShow, Paytm Insider, PVR INOX tech, Swiggy, Amazon (as "design a booking system")

Build the booking core of a movie ticketing app: a seat map per show, atomic bookings, temporary seat holds that expire while the user pays, protection against double-booking, and finally pricing and cancellation refunds. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 069                # your code
npm run test:solution -- 069   # the reference solution
```

---

## L1 · Seat map and bookings

```ts
const svc = new BookingService({ now: () => Date.now() });
svc.addShow({ id: 'jawan-1830', rows: 10, seatsPerRow: 12, startsAt: Date.UTC(2026, 0, 10, 18, 30), basePrice: 200 });
svc.book('jawan-1830', 'asha', ['B2', 'B3']);
// { id: 'B1', showId: 'jawan-1830', userId: 'asha', seats: ['B2', 'B3'], amount: 400, status: 'confirmed' }
```

- `addShow(spec)`: rows are lettered `A`, `B`, ... and seats numbered from 1, so seat ids look like `C7`. `rows` must be an integer in `1..26` and `seatsPerRow` at least 1, otherwise throw a `RangeError`. A duplicate show id throws an `Error` containing `exists`.
- `availableSeats(showId)` lists free seats in order: `A1, A2, ..., B1, ...`. `seatStatus(showId, seat)` returns `'free' | 'held' | 'booked'`.
- `book(showId, userId, seats)` books **all or nothing**. Check in this order: unknown show (`unknown show`), empty list (`RangeError`), a seat listed twice (`duplicate`), a seat that doesn't exist (`invalid seat`). Then, if any seat isn't free, throw `SeatUnavailableError` whose `seats` property lists the unavailable seats, and change nothing.
- `amount` is the sum of the seat prices. In L1, every seat costs `basePrice` (L3 refines this).
- Booking ids are `B1`, `B2`, ... `getBooking(id)` returns a copy, or `undefined`.

## L2 · Holds that expire, and safe checkout

- `hold(showId, userId, seats)` checks seats exactly like `book`, then marks them `'held'` and returns `{ id: 'H1', showId, userId, seats, expiresAt }`, with `expiresAt = now + holdTtlMs` (default 5 minutes).
- A hold expires when `now >= expiresAt`. Expired holds are released **lazily**: whenever you look at or change seats, release expired holds first.
- `confirm(holdId)` turns a live hold into a booking. An expired hold throws `HoldExpiredError` (and frees its seats). This must work **even if the expired hold was already released** by lazy expiry and the seat was resold. A hold that was confirmed or released, or never existed, throws an `Error` containing `unknown hold`.
- `releaseHold(holdId)` frees the seats now. An unknown hold throws `unknown hold`.
- `checkout(showId, userId, seats, pay)` is async: hold the seats, then `await pay(amount)` (amount from `quote`), then confirm. If `pay` resolves `false`, release the hold and reject with an `Error` containing `payment failed`. If `pay` throws, release the hold and rethrow. If the hold expired while paying, reject with `HoldExpiredError`.
- Two overlapping `checkout` calls started together must never both succeed: the second must reject with `SeatUnavailableError`.

## L3 · Pricing and cancellations

- Seat price = `basePrice + rowSurcharge[row]` (0 if the row isn't listed). If the show starts before 12:00 **UTC** (a matinee), multiply by 0.8 and round to the nearest rupee. `book` and `checkout` use this price.
- `quote(showId, seats)` returns the total price without booking.
- `cancel(bookingId)` frees the seats, marks the booking `'cancelled'`, and returns `{ refund }`, where `refund = floor(amount × share)`:
  - at least 24 hours before the show: share 1
  - at least 2 hours before: share 0.5
  - less than 2 hours before: share 0
- Cancelling once the show has started (`now >= startsAt`) throws an `Error` containing `started`. Cancelling twice throws `already cancelled`. An unknown booking throws `unknown booking`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
