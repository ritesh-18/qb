# 074 · Ride sharing matcher

**Topic:** LLD, state machines, matching, pricing · **Asked at:** Uber, Ola, Rapido, Lyft, Grab, Swiggy (delivery partner matching)

Build the core of a ride-hailing backend: match riders to drivers, move rides through their states, price with surge, and pool riders going the same way. Distances are straight-line (Euclidean) on a plane. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 074                  # your code
npm run test:solution -- 074     # the reference solution
```

---

## L1 · Nearest available driver

```ts
const m = new RideMatcher();
m.addDriver('d1', { x: 1, y: 1 });
m.addDriver('d2', { x: 9, y: 9 });
const ride = m.requestRide('rider-7', { x: 0, y: 0 }, { x: 5, y: 5 });
// { id: 'R1', riderId: 'rider-7', driverId: 'd1', state: 'matched', ... }
m.getDriver('d1').available;   // false: d1 is on a ride
```

- `addDriver(id, location, opts?)` adds an online driver. A duplicate id throws an `Error` whose message contains `exists`. (`opts` is used in L3.)
- `updateLocation(id, location)`, `setOnline(id, online)`.
- `getDriver(id)` returns `{ id, location, online, available, rating, seats }`. `available` means online **and** not assigned to any ride.
- `requestRide(riderId, pickup, dropoff, opts?)` returns a `Ride`: `{ id, riderId, driverId, pickup, dropoff, state, surge, pool, minRating }`.
  - Ride ids are `'R1'`, `'R2'`, … in request order.
  - Pick the available driver **nearest to the pickup**. On a tie, the smaller driver id (string comparison) wins. The ride's state becomes `'matched'`, and the driver is no longer available.
  - If no driver is available, the ride's state is `'waiting'` and `driverId` is `null`.
- `getRide(id)` returns the ride. Unknown driver or ride ids throw `NotFoundError` (exported).
- Return copies, so callers can't change your internal state by editing the returned object.

## L2 · Ride states, cancellations and surge

States: `waiting → matched → arrived → in_progress → completed`, plus `cancelled`.

- `arrive(rideId)`: `matched → arrived`. `start(rideId)`: `arrived → in_progress`. `complete(rideId)`: `in_progress → completed`; the driver's location becomes the drop-off point and they're free again. Each returns the updated ride. Any other transition throws `InvalidTransitionError` (exported).
- `cancel(rideId, by)` is allowed only in `waiting`, `matched` or `arrived`, otherwise `InvalidTransitionError`.
  - `by: 'rider'`: the ride becomes `'cancelled'`, and its driver (if any) is freed.
  - `by: 'driver'`: the rider still needs a ride. The driver is freed, and the ride goes back to `'waiting'` at the **front** of the queue, then is matched again, but **never to a driver who cancelled it**. If the ride has no driver, throw `InvalidTransitionError`.
- **Waiting queue.** Whenever a driver becomes available (added, back online, ride completed or cancelled), go through the waiting rides **oldest first** and match each one to its nearest eligible available driver.
- **Surge.** Constructor options: `now?: () => number` (default `Date.now`), `surgeWindowMs` (default 300,000), `maxSurge` (default 3).
  - `surgeMultiplier()`: let *demand* be the number of ride requests made in the last `surgeWindowMs` (a request at time `t` counts while `t > now - surgeWindowMs`), and *supply* the number of available drivers. If supply is 0, return `maxSurge`. If demand / supply ≤ 1, return 1. Otherwise return demand / supply rounded **down** to one decimal place, capped at `maxSurge`.
  - `requestRide` stores `surgeMultiplier()` in `ride.surge`, computed **before** the new request is counted. That's the price the rider was quoted.

## L3 · Pooling and driver ratings

- `addDriver(id, location, { rating?, seats? })`: starting `rating` (default 5, must be 1–5, else `RangeError`) and `seats` (default 4, integer ≥ 1, else `RangeError`).
- `requestRide(..., { minRating })`: only drivers whose current rating is ≥ `minRating` can take this ride. A waiting ride keeps its filter.
- `rateDriver(rideId, stars)`: `stars` is an integer 1–5 (else `RangeError`). Only completed rides can be rated (`InvalidTransitionError`), and only once (an error whose message contains `already`). Once a driver has any ratings, their rating is the **average of the ratings received** (the starting rating no longer counts).
- **Pooling** with `requestRide(..., { pool: true })`, and constructor option `poolRadius` (default 1):
  - First try to join an existing ride that has `pool: true`, is still in state `'matched'` (nobody picked up yet), whose driver has a free seat (each ride uses one seat) and meets `minRating`, and that is **compatible**: both the pickups and the drop-offs are within `poolRadius` of each other. If several qualify, pick the one with the nearest pickup.
  - The new ride gets the same driver and state `'matched'`. If nothing qualifies, match normally (a free driver), or wait.
  - A driver with pooled riders becomes available only after **all** their rides have completed or been cancelled.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
