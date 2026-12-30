# 074 · Ride sharing matcher: Solution and analysis

## Why interviewers ask this

- **"Design Uber" is one of the most common interview prompts**, at both the system-design and LLD level. In an LLD round, the interviewer wants working code for the core: matching, the ride lifecycle, and the rules that make it messy (cancellations, waiting riders, surge).
- **It tests modelling, not algorithms.** The hard part is deciding what state you keep (is a driver "available" a stored flag or derived from their rides?), where transitions are checked, and what happens to the other side when one party cancels.
- **The follow-ups go straight to scale**: "you have a million drivers, how do you find the nearest one?" leads to geospatial indexes (geohash, H3, quadtrees), which every ride and delivery company uses.

**At SDE-2 level, they expect you to:** build a clean model with explicit states and validated transitions, handle the driver-cancel and waiting-queue cases without being told, and explain how nearest-driver search changes at real scale.

## The key idea

### Derive availability, don't store it

A driver is available when they are online **and** have no active rides. If you store `available: boolean` separately, every path that changes rides must remember to update it, and one forgotten path leaves a driver stuck "busy" forever. Here each driver keeps a `Set` of active ride ids, and availability is computed:

```ts
private isFree(d: Driver) { return d.online && d.active.size === 0; }
```

This also makes pooling easy: a driver with two pooled riders is free only when the set is empty.

### One place that frees drivers

```
 complete ─┐
 rider cancel ─┼─► release(driver, rideId) ─► if no active rides: matchWaiting()
 driver cancel ─┘
 addDriver / setOnline(true) ──────────────────────────► matchWaiting()
```

Every way a driver becomes free ends in `matchWaiting()`, which goes through the queue oldest first. Waiting riders are never forgotten, and there's only one code path to get right.

### The state machine

```
 waiting ──match──► matched ──arrive──► arrived ──start──► in_progress ──complete──► completed
    ▲                  │                   │
    └──driver cancel───┴───────────────────┘
 waiting / matched / arrived ──rider cancel──► cancelled
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Nearest driver | Linear scan over drivers with a deterministic tie-break (smaller id). Return copies. |
| L2 | States, cancellations, queue, surge | Explicit transition table via `transition(id, from, to)`. Availability derived from active rides. A FIFO waiting queue that's processed whenever a driver frees up. Surge from a sliding time window and an injected clock. |
| L3 | Ratings, pooling | Rating filter stored on the ride, so a waiting rider keeps it. Pool matching checks seats and pickup/drop-off distance before falling back to a normal match. |

### Driver cancels: the rider shouldn't pay for it

If a driver cancels, simply marking the ride `cancelled` would leave the rider stranded. Real apps re-dispatch. So the ride goes back to `waiting` at the **front** of the queue (it was there before anyone who asked later), and we remember who declined it so the same driver isn't matched again a millisecond later. Without the "declined" set, the cancelled driver is often still the nearest, and the ride bounces straight back to them.

### FIFO over "nearest" for the waiting queue

When a driver frees up, the oldest waiting rider gets them even if a newer rider is closer. That's a fairness choice, and the tests check it. In production, dispatch systems batch requests over a short window (a second or two) and solve a matching problem that balances total pickup distance against waiting time. Mention that you picked FIFO for simplicity and fairness.

### Surge: quote first, then count

`ride.surge` is computed **before** the request is added to demand. The rider sees a price on the screen and that price is what they get; their own request shouldn't push their own price up. Demand is "requests in the last 5 minutes", kept as a list of timestamps that are trimmed on each call, and the clock is injected so tests can move time.

### Pooling as a simple compatibility rule

Real pooling (UberPool, Ola Share) solves a routing problem: does adding this rider keep everyone's detour under a limit? Here the rule is deliberately simple and testable: both pickups within `poolRadius`, both drop-offs within `poolRadius`, the first ride not yet picked up, and a free seat. Say in the interview what the production version would do (insert the new stops into the route and check every rider's added time).

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
requestRide(riderId: string, pickup: Point, dropoff: Point, opts: RideRequestOptions = {}): Ride {
  const surge = this.surgeMultiplier();          // quote before counting this request
  this.requestTimes.push(this.now());
  const ride: Ride = { id: `R${this.nextId++}`, riderId, driverId: null, pickup, dropoff,
                       state: 'waiting', surge, pool: opts.pool ?? false, minRating: opts.minRating ?? 0 };
  this.rides.set(ride.id, ride);
  if (!(ride.pool && this.joinPool(ride)) && !this.assignNearest(ride)) this.waiting.push(ride.id);
  return { ...ride };
}
```

```ts
cancel(rideId: string, by: 'rider' | 'driver'): Ride {
  const ride = this.ride(rideId);
  if (!['waiting', 'matched', 'arrived'].includes(ride.state)) throw new InvalidTransitionError(...);
  if (by === 'driver') {
    if (!ride.driverId) throw new InvalidTransitionError('no driver to cancel');
    this.declined.get(rideId)!.add(ride.driverId);   // (created if missing)
    const d = this.driver(ride.driverId);
    ride.driverId = null; ride.state = 'waiting';
    this.waiting.unshift(rideId);                    // back to the front
    this.release(d, rideId);                         // frees d and re-runs matching
    return { ...ride };
  }
  ride.state = 'cancelled';
  ...
}
```

```ts
surgeMultiplier(): number {
  this.requestTimes = this.requestTimes.filter((at) => at > this.now() - this.surgeWindowMs);
  const supply = [...this.drivers.values()].filter((d) => this.isFree(d)).length;
  if (supply === 0) return this.maxSurge;
  const ratio = this.requestTimes.length / supply;
  return ratio <= 1 ? 1 : Math.min(this.maxSurge, Math.floor(ratio * 10) / 10);
}
```

## Complexity

Let D be drivers, R rides, W waiting rides.

| Operation | Time | Notes |
| --- | --- | --- |
| `requestRide` | O(D) plus O(R) for pooling | Linear scan for the nearest driver. |
| `arrive` / `start` | O(1) | |
| `complete` / `cancel` | O(W × D) | Re-runs matching for the waiting queue. |
| `surgeMultiplier` | O(requests in window + D) | |
| Space | O(D + R) | |

Linear scans are fine for an interview. The follow-ups below cover what changes at city scale.

## Common mistakes

1. **Storing `available` as a flag** and forgetting to reset it on one of the paths (driver cancel, pooled rides). Derive it instead.
2. **Driver cancel marks the ride `cancelled`.** The rider is stranded. It should go back to the queue.
3. **Re-matching to the driver who just cancelled**, because they're still the nearest.
4. **Forgetting the waiting queue** when a driver frees up, so waiting riders wait forever.
5. **Not validating transitions**, e.g. letting `complete` run on a ride that was never started, or cancelling a ride already in progress.
6. **Surge that counts the current request**, or uses the real clock so tests are flaky.
7. **Returning internal objects.** A caller sets `ride.state = 'completed'` on the returned object and corrupts your data.
8. **Freeing a pool driver after the first pooled ride ends**, so they get a new ride while another rider is still in the car.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| nearest driver, then the next nearest | Matching and the busy flag. |
| offline drivers, ties by id | Deterministic tie-break and the online flag. |
| latest location | `updateLocation` is used for matching. |
| waiting when nobody is free | The `waiting` state with `driverId: null`. |
| duplicates and unknown ids | Input validation with specific errors. |
| happy path | All transitions, driver freed at the drop-off point. |
| invalid transitions | Mistake 5. |
| rider cancel frees the driver for the oldest waiting ride | Mistake 4, and FIFO over nearest. |
| driver cancel re-matches to someone else | Mistakes 2 and 3. |
| driver coming online | The queue runs when supply appears. |
| surge | Window, supply 0, rounding down, quoted before counting (mistake 6). |
| rating filter | Waiting rides keep the filter even when a low-rated driver is free. |
| ratings average | Starting rating replaced, rate once, completed only. |
| pooling joins a compatible ride | Seats limit, then a normal match. |
| no pooling for other directions, non-pool riders, or picked-up rides | The compatibility rules. |
| pool driver free after all rides end | Mistake 8. |

## How to test

```bash
cd practice/sde
npm test -- 074
npx vitest 074                  # watch mode
npx vitest run 074 -t "L2"      # one level
npm run test:solution -- 074
```

## Follow-up questions to expect

- **"A million drivers: how do you find the nearest one fast?"** Index drivers by location cell: geohash, Uber's H3 hexagons, Google S2, or a quadtree. Look in the rider's cell and its neighbours, widening rings until you have enough candidates. Redis has `GEOADD`/`GEOSEARCH` built in for this. Then rank the candidates by **road ETA**, not straight-line distance, because a driver across a river is "close" but far away by road.
- **"Drivers send their location every few seconds. How do you handle that write load?"** Location updates are frequent, small and short-lived, so keep them in memory (Redis, or an in-memory service sharded by city or cell), not in your main database. Write a sampled history to a log (Kafka) for analytics. Losing one update is fine because the next one arrives in seconds.
- **"Two riders get matched to the same driver at the same moment."** Matching must be atomic per driver: a compare-and-set on the driver's state ("assign if still free"), a Redis lock with a short TTL, or one matching worker per city cell so there's no race at all. The loser retries with the next candidate.
- **"How would you make surge fairer and more stable?"** Compute it per area (a hex cell), smooth it over time so it doesn't jump on every request, cap it, and show the quote with an expiry. The rider accepts a quote id, so the price they saw is the price they pay even if surge changes a second later.
- **"What happens if a driver accepts and then their phone dies?"** Use heartbeats: if a matched driver hasn't sent a location for, say, 60 seconds, treat it like a driver cancel and re-dispatch. Timeouts on every state (no arrival within N minutes) are how real systems avoid rides stuck forever.
