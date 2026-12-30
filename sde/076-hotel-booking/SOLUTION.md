# 076 · Hotel room booking: Solution and analysis

## Why interviewers ask this

- **Double-booking is the bug every booking system fears.** Hotels, cinemas, meeting rooms, doctor appointments and rental cars all ask the same question: "is this resource free for this time range?" The interviewer wants a correct overlap check (including the check-out day) and then a fast one.
- **Dates are a trap.** Is check-out a night? What about time zones and February 30th? Careful candidates pin down the convention first and convert dates to whole day numbers.
- **The business rules are real.** Hotels and airlines do overbook on purpose, because a share of guests never show up. Prices do rise as a night fills up. Refund rules do depend on how early you cancel. Modelling these cleanly shows you can turn a policy into code.

**At SDE-2 level, they expect you to:** get the half-open interval overlap right without hints, explain and implement a sub-linear availability check, keep pricing and refund rules separate and readable, and talk about concurrency (two people booking the last room) in the follow-ups.

## The key idea

### Half-open intervals

A stay is the interval `[checkIn, checkOut)`: it includes the check-in night and excludes the check-out day. Two stays `[a, b)` and `[c, d)` overlap exactly when:

```
 a < d  &&  c < b

 [10 ─────── 13)                 Asha: nights 10, 11, 12
               [13 ──── 15)      Ben: nights 13, 14  → 10 < 15 && 13 < 13? No → no overlap
       [12 ── 14)                Cy: 10 < 14 && 12 < 13 → overlap
```

Using `<` (not `<=`) is what makes back-to-back stays legal.

### Binary search instead of a scan

Keep each room's stays sorted by start. Because they never overlap, their ends are sorted too. To check `[s, e)`:

1. Binary-search for the first stay that starts at or after `e`. Nothing from there on can overlap.
2. Look at the stay just **before** it: the last one that starts before `e`. If it ends after `s`, it overlaps. If it doesn't, no earlier stay can either, because earlier stays end even earlier.

```
 stays:  [1,3) [5,8) [9,12) [15,16)      check [8, 9)
 first start >= 9 → [9,12) at index 2
 the one before it: [5,8), ends at 8 <= 8 → free
```

That's O(log n) per check, instead of O(n).

### Dates as day numbers

`Date.UTC(y, m - 1, d) / 86_400_000` turns a date into a whole number of days. UTC avoids daylight-saving shifts, which can make a "day" 23 or 25 hours long in local time. Converting back and comparing catches impossible dates such as February 30th, which `Date.UTC` would otherwise quietly roll over into March.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Book a room, check availability | Half-open intervals on whole day numbers. Validate everything before creating anything. |
| L2 | Room types, speed | Sorted intervals per room plus binary search. `bookByType` picks the smallest free id, so results are predictable. |
| L3 | Pricing, overbooking, refunds | A per-type, per-night booking counter that drives both occupancy pricing and the overbooking limit. Refund policy by days before check-in. |

### One counter, two uses

`nightly[type][day]` counts confirmed bookings for each night, including overbooked ones without a room. Pricing uses it for occupancy, and overbooking uses it for the limit. Updating it in exactly two places (create and cancel) keeps both features consistent.

### Overbooking, carefully

Overbooking accepts more bookings than rooms because some guests don't show up. Here the extra bookings get `roomId: null`, which makes the risk visible: you can list who has no room yet (`unassignedBookings`) and assign them when someone cancels. A real hotel would also handle the bad case, "walking" a guest to a partner hotel at its own cost.

Note a subtle case: every night of a stay can have a free room, but **not the same room** every night. This solution doesn't move guests between rooms. Such a guest gets an unassigned booking if overbooking allows it, and a `BookingConflictError` otherwise. Mention that real systems can offer a room change.

### Price is fixed at booking time

`quote` runs **before** the new booking is counted, and the result is stored on the booking. Later price changes don't affect existing bookings, and the refund is calculated from what the guest actually paid.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
private lowerBound(list: Interval[], day: number): number {
  let lo = 0, hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid]!.start < day) lo = mid + 1; else hi = mid;
  }
  return lo;
}

private free(room: Room, s: number, e: number): boolean {
  const prev = room.intervals[this.lowerBound(room.intervals, e) - 1];
  return !prev || prev.end <= s;
}
```

```ts
bookByType(type, guest, checkIn, checkOut): Booking {
  const roomId = this.availableRooms(checkIn, checkOut, type)[0];
  if (roomId) return this.create(type, this.rooms.get(roomId)!, ...);
  const limit = this.roomCount(type) + (this.overbook.get(type) ?? 0);
  for (let d = s; d < e; d++) {
    if ((counts.get(d) ?? 0) >= limit) throw new BookingConflictError(...);
  }
  return this.create(type, null, ...);          // overbooked: no room yet
}
```

```ts
const occupancy = (counts.get(d) ?? 0) / rooms;
const multiplier = occupancy < 0.5 ? 1 : occupancy < 0.8 ? 1.25 : 1.5;
total += Math.round(base * multiplier);
```

## Complexity

Let n be the stays in one room, R the rooms, N the nights in a stay.

| Operation | Time | Notes |
| --- | --- | --- |
| `isAvailable` | O(log n) | Binary search. |
| `book` | O(log n + n) | The insert into a sorted array shifts elements. A balanced tree makes it O(log n). |
| `availableRooms`, `bookByType` | O(R log n) | Checks each room once. |
| `quote` | O(N + R) | |
| `cancel` | O(N + n) plus reassigning waiting guests | |
| Space | O(total stays + nights booked per type) | |

## Common mistakes

1. **Using `<=` in the overlap check**, which forbids back-to-back stays (or `<` the wrong way round, which allows real overlaps).
2. **Checking only whether the start or end day is booked.** A short stay inside a long one, or a long stay around a short one, slips through.
3. **Local-time dates.** A daylight-saving change makes a "day" 23 hours and breaks day arithmetic. Use UTC.
4. **Accepting impossible dates** like `2026-02-30`, which JavaScript silently turns into March 2nd.
5. **Binary searching but then checking the wrong neighbour.** The stay to check is the last one that starts **before** `e`, not the first that starts after `s`.
6. **Counting the new booking in its own price**, so the first guest on an empty night pays a surge price.
7. **Forgetting to update occupancy on cancel**, so prices stay high and overbooking room never comes back.
8. **Floating-point refunds.** Round down to whole units, on purpose.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| books and blocks nights | The basic contract and sorted results. |
| back-to-back stays | Half-open intervals (mistake 1). |
| overlaps of every shape | Start, end, inside, around (mistake 2). Failed bookings use no id. |
| validates dates and rooms | Zero nights, reversed, Feb 30, wrong format (mistake 4). |
| `getBooking` returns a copy | Internal state can't be changed from outside. |
| `bookByType` picks the smallest free id | Deterministic room choice, and reuse after check-out. |
| no room for the whole stay | Conflict by type, unknown type. |
| counts and lists by type | `availableCount` and the type filter. |
| matches brute force on random data | The binary search agrees with the simple check (mistake 5). |
| 40k bookings quickly | The check isn't a linear scan. |
| prices by occupancy | Multipliers per night and price fixed before counting (mistake 6). |
| overbooking | Unassigned bookings, the limit, and occupancy above 100%. |
| cancellation reassigns | Oldest unassigned guest that fits gets the freed room. |
| refunds by days before | The 7-day and same-day edges, and cancelling twice. |
| cancel frees nights and price | Mistake 7. |

## How to test

```bash
cd practice/sde
npm test -- 076
npx vitest 076                  # watch mode
npx vitest run 076 -t "L2"      # one level
npm run test:solution -- 076
```

## Follow-up questions to expect

- **"Two users book the last room at the same moment."** The check and the insert must be atomic. In SQL, use a row lock (`SELECT … FOR UPDATE` on the room), or store one row per room-night with a unique constraint on `(room_id, night)` so the database rejects the second insert. PostgreSQL also has exclusion constraints on date ranges (`EXCLUDE USING gist (room_id WITH =, stay WITH &&)`), which enforce "no overlap" directly.
- **"Users hold a room while they pay."** Create a booking in a `held` state with an expiry (say 10 minutes). Held nights count as taken. A background job, or a lazy check on read, releases expired holds. Inventory reservation (question 077) uses the same pattern.
- **"Search availability across 10,000 hotels for a city."** Don't check room by room. Keep a per-hotel, per-type, per-night count of free rooms (an inventory table) and query it, often from a search index or a cache. Large travel sites precompute availability like this and update it on every booking, because checking every room at search time would be far too slow.
- **"How would you make pricing more realistic?"** Add weekday and season factors, length-of-stay discounts, and demand forecasts. Keep the pricing function pure (inputs → price) so it's testable and can be replaced. Always store the price the guest saw, and give quotes an expiry.
- **"Why not a segment tree or interval tree?"** For one room, a sorted array with binary search is enough, because the stays never overlap. An interval tree helps when intervals can overlap (for example, finding all bookings that touch a date across the whole hotel), and a balanced tree makes inserts O(log n) instead of O(n).
