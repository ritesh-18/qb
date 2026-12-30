# 076 · Hotel room booking

**Topic:** LLD, interval overlap, binary search, pricing and policy · **Asked at:** MakeMyTrip, OYO, Booking.com, Airbnb, Expedia, Agoda

Build the booking core of a hotel: check availability for a date range, book without double-booking, book by room type, then add dynamic pricing, a controlled overbooking policy and cancellation refunds. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 076                  # your code
npm run test:solution -- 076     # the reference solution
```

**Dates** are strings `'YYYY-MM-DD'`. A stay from `checkIn` to `checkOut` covers the **nights** `checkIn, …, checkOut - 1 day`. The guest leaves on the morning of `checkOut`, so another guest can check in that same day.

---

## L1 · Availability and booking by room

```ts
const h = new Hotel();
h.addRoom('101');                                   // type defaults to 'standard'
h.book('101', 'Asha', '2026-01-10', '2026-01-13');  // 3 nights: 10th, 11th, 12th
h.isAvailable('101', '2026-01-12', '2026-01-14');   // false (the 12th is taken)
h.isAvailable('101', '2026-01-13', '2026-01-15');   // true  (back-to-back is fine)
```

- `addRoom(id, type = 'standard')`. A duplicate id throws an `Error` containing `exists`.
- `isAvailable(roomId, checkIn, checkOut): boolean`.
- `availableRooms(checkIn, checkOut, type?)`: ids of rooms free for **every** night, sorted. `type` filters (L2).
- `book(roomId, guest, checkIn, checkOut): Booking` throws `BookingConflictError` (exported) if any night is taken. A failed booking creates nothing and doesn't use up an id.
- `Booking` is `{ id, roomId, type, guest, checkIn, checkOut, price, status }`. Ids are `'B1'`, `'B2'`, …. `status` is `'confirmed'` (or `'cancelled'` in L3). `price` is explained in L3 (it's `0` until a base price is set).
- `getBooking(id)` returns a copy. Unknown room or booking ids throw an `Error` (with `room` in the message for rooms).
- Throw `RangeError` for a malformed date, a date that doesn't exist (`2026-02-30`), or `checkOut <= checkIn`.

## L2 · Room types and fast interval checks

- `bookByType(type, guest, checkIn, checkOut)`: book the free room of that type with the **smallest id** (string order). If none is free for the whole stay, throw `BookingConflictError`. An unknown type (no rooms of that type) throws an `Error` containing `type`.
- `availableCount(type, checkIn, checkOut): number`.
- **Speed:** `isAvailable` and `book` must not scan every booking of the room. Keep each room's stays sorted and use binary search. One room with 40,000 bookings must handle 40,000 bookings plus 40,000 checks well under 1.5 s.

## L3 · Dynamic pricing, overbooking and cancellation

- `setBasePrice(type, pricePerNight)`: a non-negative integer, else `RangeError`.
- `quote(type, checkIn, checkOut)`: the sum over the nights of `Math.round(base × multiplier)`, where the multiplier depends on that night's **occupancy** = confirmed bookings of that type for that night ÷ rooms of that type:
  - below 0.5 → `1`, below 0.8 → `1.25`, otherwise → `1.5`.
- Every new booking's `price` is the quote computed **just before** the booking is added.
- `setOverbooking(type, extra)`: a non-negative integer, else `RangeError`. When `bookByType` finds no single room free for the whole stay, it may still accept the booking **without a room** (`roomId: null`) if, for every night of the stay, the confirmed bookings of that type are fewer than `rooms + extra`. Otherwise `BookingConflictError`. (`book` by room id never overbooks.)
- `unassignedBookings()`: confirmed bookings with `roomId: null`, oldest first.
- `cancel(bookingId, today): { refund }`:
  - `daysBefore` = days from `today` to `checkIn`. ≥ 7 → 100% of `price`; 1 to 6 → 50%; 0 or less → 0%. Round **down**.
  - The booking becomes `'cancelled'`, its nights are freed and stop counting for occupancy.
  - If it had a room, give that room to unassigned bookings of the same type, **oldest first**, for any whose whole stay now fits in a single free room (smallest room id first).
  - Cancelling twice throws an `Error` containing `already`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
