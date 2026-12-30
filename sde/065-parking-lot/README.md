# 065 · Parking Lot (LLD)

**Topic:** low-level design, OOP, strategy pattern · **Asked at:** LLD rounds at Amazon, Flipkart, Swiggy, Uber, PhonePe, Walmart Global Tech

Design a parking lot that assigns vehicles to spots, issues tickets and charges on exit. It starts with one floor and grows into a multi-floor lot with pluggable spot-picking and pricing. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 065                # your code
npm run test:solution -- 065   # the reference solution
```

---

## L1 · Park and unpark by size

```ts
const lot = new ParkingLot({ floors: [{ small: 1, medium: 1, large: 1 }] });
const t = lot.park({ plate: 'KA01AB1234', type: 'car' }); // { id: 'T1', spotId: 'F0-M1', ... }
lot.available();                                          // { small: 1, medium: 0, large: 1 }
lot.unpark(t.id);                                         // { fee: 0, durationMs: ..., ... }
```

- Vehicle types: `'motorcycle'` fits small, medium or large spots. `'car'` fits medium or large. `'bus'` fits large only.
- `floors` is a list of `{ small?, medium?, large? }` counts (missing means 0). An empty list, or a count that isn't a non-negative integer, throws a `RangeError`.
- Spot ids are `F<floor>-<S|M|L><n>`, where `n` starts at 1 for each size on each floor: `F0-S1`, `F0-M1`, `F0-M2`, `F1-L1`.
- `park(vehicle)` picks the **smallest free spot that fits**, lowest number first, and returns a `Ticket` `{ id, plate, type, spotId, floor, entryTime }`. Ticket ids are `T1`, `T2`, ... `entryTime` comes from the injected `now` (default `Date.now`).
- No spot available: throw `ParkingFullError`. A plate that's already parked: throw an `Error` containing `already parked`.
- `unpark(ticketId)` frees the spot and returns a `Receipt` `{ ticketId, plate, spotId, entryTime, exitTime, durationMs, fee }`. Without a pricing strategy, `fee` is 0. An unknown or already used ticket throws an `Error` containing `unknown ticket`.
- `available()` returns the free spot counts by size across the whole lot.

## L2 · Floors and spot strategies

- A `SpotStrategy` is a function `(candidates, vehicle) => SpotInfo | undefined`. The lot passes only **free spots that fit** the vehicle, as `{ id, floor, size, number }`. If the strategy returns `undefined`, or a spot that wasn't a candidate, `park` throws `ParkingFullError`.
- Export two strategies:
  - `nearestStrategy` (the default): lowest floor, then smallest size, then lowest number.
  - `bestFitStrategy`: smallest size, then lowest floor, then lowest number.
- Pass one with `new ParkingLot({ floors, strategy })`.
- `findVehicle(plate)` returns the current ticket for a parked plate, or `undefined`.

## L3 · Pricing and the availability display

- A `PricingStrategy` has `fee(type, durationMs): number`. Pass one with `new ParkingLot({ ..., pricing })`. `unpark` uses it for `fee`.
- `new HourlyPricing(ratesPerHour)`: charge every **started** hour, with a minimum of one hour. `fee = max(1, ceil(durationMs / 1h)) × rate[type]`.
- `new FlatPricing(rates)`: `rate[type]`, whatever the duration.
- `revenue()` returns the total of all fees charged so far.
- `availabilityByFloor()` returns `{ floor, small, medium, large }` free counts for **every** floor (including floors with no spots), sorted by floor. This is what the screen at the entrance shows.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
