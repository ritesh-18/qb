# 08 · Ride hailing (Uber, Ola)

**Asked at:** Uber, Ola, Rapido, Swiggy, Zomato, Amazon, Microsoft, Grab · **Level:** SDE-2 · **Time:** 45 to 60 minutes

---

## What the interviewer is looking for

Ride hailing has two hard problems that most other designs don't:

1. **Real-time location at high write volume.** Lakhs of drivers send GPS updates every few seconds. You must store them and answer "which drivers are near this point?" in milliseconds.
2. **Matching with concurrency.** When a rider requests a ride, you find nearby drivers, offer the trip, and make sure one driver gets one trip and one trip gets one driver, even when two riders want the same driver at the same moment.

Interviewers also look for:

- Knowledge of **geospatial indexing** (geohash, quadtree, H3 hexagons).
- A clear **trip state machine**.
- Thoughtful handling of **unreliable mobile networks** (drivers in tunnels, phones dying).
- Awareness of **surge pricing** and **ETA** as supporting services.

A story to anchor it: it's 6:30 pm on a rainy Monday in Bengaluru. Demand near Koramangala jumps several times over. Drivers are stuck in traffic, phones lose signal under flyovers, and riders tap "Book" repeatedly. A naive design double-assigns one driver to two riders, shows cars that left 2 minutes ago, and charges people for duplicate bookings. A good design handles all three: stale locations, double assignment and duplicate requests.

---

## 1. Clarify requirements

### Questions to ask

1. Which features: request a ride, match driver, live tracking, fare estimate, payment, ratings?
2. Ride types: single rider only, or shared/pool rides? Bikes and autos too?
3. Scale: how many cities, daily trips, active drivers at peak?
4. How often do drivers send location?
5. Matching rule: nearest driver, or best ETA? Can a driver reject?
6. Do we need surge pricing in this design?
7. What happens if no driver accepts within some time?

### Functional requirements (agreed)

- Rider sees nearby cars on the map and a fare estimate.
- Rider requests a ride from pickup to drop-off.
- System finds a nearby available driver and sends an offer; driver accepts or declines (with a timeout).
- Both sides see live location during pickup and the trip.
- Trip lifecycle: requested → driver assigned → driver arrived → in progress → completed (or cancelled).
- Fare calculated at the end; payment handled by a payment service.
- Dynamic (surge) pricing when demand exceeds supply.

### Non-functional requirements

- **Scale**: 10 lakh (1 million) drivers online at peak, 1 crore (10 million) trips per day (assumption, across many cities).
- **Latency**: nearby drivers query under 100 ms; match found within a few seconds; location updates visible to the rider within 2 to 3 seconds.
- **Consistency**: strong for assignment (no double booking); eventual for location and map display.
- **Availability**: 99.99% for booking. Location display can degrade.
- **Durability**: trip records and fares must not be lost (they're financial records).

### Out of scope

- Payment internals (see file 15), driver onboarding, ratings, customer support, routing engine internals (we use a maps/routing service).

---

## 2. Back-of-the-envelope estimates

Assumptions:

- 10 lakh online drivers at peak, each sending a GPS update every 4 seconds.
- 1 crore trips per day.
- Each rider app opening polls nearby drivers every 5 seconds while on the home screen.
- Assume 3 crore app sessions a day showing the map for about 1 minute each before booking or leaving.

**Location writes**

- 10,00,000 ÷ 4 = **2.5 lakh (250,000) location updates per second** at peak.
- Each update: driver ID (8 bytes), lat and lng (16), timestamp (8), speed and heading (8), status (1) ≈ 50 bytes, plus protocol overhead. Say 100 bytes on the wire.
- Bandwidth in: 2.5 lakh × 100 bytes = 25 MB/s. Easy.

**Nearby-driver reads**

- 3 crore sessions × 12 polls (1 minute ÷ 5 s) = 36 crore (360 million) per day ≈ 4,200 per second average, peak maybe 4x → **about 17,000 per second**.

**Trip requests**

- 1 crore ÷ 86,400 ≈ **115 trips per second** average, peak (office hours, rain, festivals) about 5x → **600 per second**. Each request triggers a match that may offer to several drivers.

**Live tracking during trips**

- Concurrent trips at peak: if average trip (including pickup) takes 30 minutes and peak is 600 trips started per second for a while, concurrent trips ≈ 600 × 1,800 s ≈ 10.8 lakh. That roughly matches the number of online drivers, which is a good sanity check. Each rider receives the driver's location every 4 seconds → about 2.7 lakh pushes per second.

**Storage**

- Current location: 10 lakh drivers × 100 bytes = 100 MB. Fits in memory easily.
- Location history (for trip routes, fare disputes, safety): 2.5 lakh updates/s × 86,400 × 50 bytes ≈ 1.08 TB per day. Keep 30 to 90 days hot, archive after.
- Trips: 1 crore × 2 KB = 20 GB per day ≈ 7.3 TB per year.

**What the numbers tell us**

- 2.5 lakh writes per second of tiny, constantly overwritten data → in-memory store, not a disk-based database for current location.
- Current location state is only about 100 MB → can be sharded by city or region easily.
- Trip writes are low → a relational DB with transactions works well.
- Location history is append-only and large → a time series or wide-column store.

---

## 3. API design

### Driver location updates (driver app → server)

Over a persistent connection (WebSocket or gRPC stream), or HTTP batch if the connection drops:

```json
{ "type": "loc", "driver_id": "d_77", "lat": 12.9352, "lng": 77.6245, "heading": 90, "speed_kmph": 18, "ts": 1766471458123, "status": "available" }
```

### Fare estimate

```
POST /v1/estimates
{ "pickup": { "lat": 12.9352, "lng": 77.6245 }, "drop": { "lat": 12.9716, "lng": 77.5946 }, "product": "mini" }

200 OK
{
  "estimate_id": "est_31",
  "fare_range": { "min": 240, "max": 290, "currency": "INR" },
  "surge_multiplier": 1.4,
  "pickup_eta_sec": 360,
  "expires_at": "2026-12-23T13:05:00Z"
}
```

The estimate ID locks the quoted price for a few minutes, so the rider isn't surprised by a changed surge at booking.

### Nearby drivers (for the map)

```
GET /v1/drivers/nearby?lat=12.9352&lng=77.6245&product=mini
{ "drivers": [ { "lat": 12.9361, "lng": 77.6230, "heading": 45 }, ... ] }
```

No driver IDs or personal data are returned on the map, only approximate positions.

### Request a ride

```
POST /v1/trips
Idempotency-Key: 4b8f-...
{ "estimate_id": "est_31", "pickup": {...}, "drop": {...}, "payment_method_id": "pm_upi_1" }

202 Accepted
{ "trip_id": "t_01JFH...", "status": "searching" }
```

The idempotency key matters here: on a flaky network, the rider taps "Book" twice or the app retries. We must create one trip, not two.

### Driver responds to an offer

```
POST /v1/offers/{offer_id}/accept
200 OK  { "trip_id": "t_01JFH...", "status": "driver_assigned" }
409 Conflict  { "error": "offer_expired" }
```

### Trip updates (server → both apps, over WebSocket or push)

```json
{ "type": "trip_update", "trip_id": "t_01JFH...", "status": "driver_assigned",
  "driver": { "name": "Ravi", "vehicle": "KA 01 AB 1234", "rating": 4.8 },
  "driver_location": { "lat": 12.9361, "lng": 77.6230 }, "eta_sec": 300 }
```

### Trip lifecycle actions

```
POST /v1/trips/{id}/arrived      (driver)
POST /v1/trips/{id}/start        (driver, with rider's OTP)
POST /v1/trips/{id}/complete     (driver)
POST /v1/trips/{id}/cancel       (either, with reason)
GET  /v1/trips/{id}
```

---

## 4. Data model

### Current driver location (in-memory geo index: Redis or a custom service)

```
driver:{driver_id} → { lat, lng, ts, status, product, cell_id }   TTL 30 s
cell:{h3_cell_id}:{product}:available → set of driver_ids
```

If a driver stops sending updates, the TTL expires and they disappear from search. That's how we handle phones that die or lose signal.

### Trips (Postgres or MySQL, sharded by city or `trip_id`)

| Column | Notes |
|---|---|
| `trip_id` | PK |
| `rider_id`, `driver_id` | Indexed |
| `city_id` | Useful shard key; most queries are within a city |
| `status` | searching, driver_assigned, arrived, in_progress, completed, cancelled, no_driver |
| `pickup`, `drop` | Lat/lng and address |
| `estimate_id`, `surge_multiplier`, `fare_final` | |
| `version` | For optimistic locking on status changes |
| `requested_at`, `assigned_at`, `started_at`, `completed_at` | |

### Driver state (Postgres, plus cached)

`drivers(driver_id PK, status [offline|available|offered|on_trip], current_trip_id, version)`

This is the **source of truth** for "is this driver free?". The geo index is a fast but approximate copy.

### Offers

`offers(offer_id PK, trip_id, driver_id, status [pending|accepted|declined|expired], expires_at)`

### Location history (Cassandra or a time-series DB)

`driver_locations(driver_id, day, ts, lat, lng, speed)` partitioned by `(driver_id, day)`. Also `trip_route(trip_id, ts, lat, lng)` for fare calculation and disputes.

### Why

- Trips and driver assignment need transactions and strong consistency → SQL.
- Current location is hot, tiny and ephemeral → in-memory.
- Location history is append-only and huge → wide-column / time-series.

---

## 5. High-level architecture

```mermaid
flowchart LR
    DA[Driver app] <-- WebSocket --> GW[Connection gateways]
    RA[Rider app] <-- WebSocket / HTTP --> GW
    GW --> LOC[Location service]
    LOC --> GEO[(Geo index<br/>Redis, sharded by city/cell)]
    LOC --> KL[[Kafka: driver_locations]]
    KL --> HIST[(Location history<br/>Cassandra)]
    KL --> SURGE[Surge pricing service]
    KL --> TRK[Trip tracking fan-out]
    TRK --> GW
    RA --> API[API gateway]
    API --> EST[Estimate service]
    EST --> SURGE
    EST --> ETA[ETA / routing service]
    API --> TRIP[Trip service]
    TRIP --> TDB[(Trips + driver state<br/>Postgres)]
    TRIP --> MATCH[Matching service]
    MATCH --> GEO
    MATCH --> ETA
    MATCH --> OFF[Offer manager]
    OFF --> GW
    TRIP --> PAY[Payment service]
    TRIP --> NOTIF[Notifications]
```

### Flow 1: driver location update

1. Driver app sends a location every 4 seconds over its WebSocket.
2. Gateway forwards to the location service (routed by city).
3. Location service updates `driver:{id}` and, if the driver moved into a new H3 cell, moves the ID between cell sets.
4. It publishes the update to Kafka for history, surge calculation, and trip tracking.
5. If the driver is on a trip, the tracking service forwards the location to the rider's app.

### Flow 2: rider requests a ride

1. Rider gets an estimate (surge multiplier, ETA, fare range).
2. Rider calls `POST /v1/trips` with an idempotency key. Trip service creates the trip with status `searching`.
3. Matching service finds candidate drivers: look up the pickup's H3 cell and its neighbouring rings, collect available drivers, filter by product type and freshness.
4. Rank candidates by ETA from the routing service (not straight-line distance; a driver across a river or a one-way flyover can be close but 15 minutes away).
5. Offer to the best driver: atomically move the driver from `available` to `offered` (see deep dive 2). Send the offer over the driver's connection with a 15-second timeout.
6. Driver accepts → trip becomes `driver_assigned`, driver becomes `on_trip`. Rider is notified.
7. Driver declines or times out → driver goes back to `available`; offer to the next candidate. After N attempts or 2 minutes, the trip becomes `no_driver` and the rider is told.

### Flow 3: trip in progress and completion

1. Driver taps "Arrived", then "Start" after the rider shares a 4-digit OTP (prevents starting the wrong trip).
2. Locations during the trip are stored as the route.
3. On "Complete", the fare is calculated from distance and time (from the route) with the locked surge multiplier. The payment service charges the rider (UPI, card, wallet, or cash recorded).
4. Driver becomes `available` again.

---

## 6. Deep dives

### Deep dive 1: geospatial indexing for "drivers near me"

A plain SQL query like `WHERE lat BETWEEN ... AND lng BETWEEN ...` on a constantly changing table with 2.5 lakh updates per second doesn't scale. Options:

| Approach | How it works | Pros | Cons |
|---|---|---|---|
| Geohash | Encode lat/lng into a string; nearby points share prefixes. A 6-character geohash is a cell roughly 1.2 km × 0.6 km | Simple; works in Redis (GEOADD / GEOSEARCH use geohash internally) | Cells are rectangles that vary with latitude; edge cases at cell boundaries (must search neighbours) |
| Quadtree | Recursively split the map into 4 squares until each has at most N drivers | Adapts to density (more cells in a dense city centre) | Rebalancing as drivers move constantly is expensive; better for static points like restaurants |
| H3 (hexagonal grid) | The world is divided into hexagons at multiple resolutions; Uber open-sourced it | All neighbours are the same distance away; easy "k-ring" (cells within k steps) | Library dependency; slightly more to explain |
| S2 (Google) | Sphere divided into cells along a space-filling curve | Precise coverings of any shape | More complex |

**Choice:** H3 at a resolution where cells are a few hundred metres wide (resolution 8 cells are roughly 0.7 km² in area). Each available driver is in exactly one cell set. To find drivers near a pickup:

1. Compute the pickup's cell.
2. Get the k-ring (the cell and its neighbours, k = 1 or 2).
3. Union the driver sets for those cells (say 7 to 19 cells).
4. If fewer than N drivers, expand k.
5. Filter out stale entries (timestamp older than 15 seconds) and drivers not in `available` status.

Redis GEO with GEOSEARCH is a perfectly acceptable simpler answer. Say so, and explain that it's geohash-based.

**Sharding the geo index**: shard by city (or by region of cells). Bengaluru's drivers live on a few Redis shards; Pune's on others. A query never crosses cities. Very dense cities can be split further by cell ranges.

### Deep dive 2: matching without double assignment

The race: two riders' matching processes both see driver D as available and both send offers. If D accepts both, we have a disaster.

The fix is to make "reserve this driver" an **atomic compare-and-set** on the source of truth:

```sql
UPDATE drivers
SET status = 'offered', current_trip_id = :trip_id, version = version + 1
WHERE driver_id = :driver_id AND status = 'available' AND version = :expected_version;
-- 1 row updated → we own the driver for this offer
-- 0 rows → someone else got them; try the next candidate
```

Alternatives: a Redis `SET driver_lock:{id} {trip_id} NX PX 20000` (fast, but you must make sure the lock and the DB state stay consistent), or route all matching for a city cell to a single matcher process (serialises decisions; simpler logic, needs partition failover).

Then:

- Driver accepts → a transaction sets the trip to `driver_assigned` (only if still `searching`) and the driver to `on_trip`. Both conditional.
- Offer timeout (15 s) → a timer (delayed message or a scheduler) sets the driver back to `available` only if they're still `offered` for this trip.
- Rider cancels while an offer is pending → trip goes to `cancelled`; driver's acceptance gets `409`, driver released.

**Batch matching**: instead of greedily matching each request as it arrives, a matcher can collect requests for 2 seconds in a zone and solve an assignment problem (minimise total ETA across all riders). This gives better global results in dense areas. It's an advanced point worth mentioning.

**Dispatch order**: offer to one driver at a time (fair, but slow if many decline), or to a few at once and take the first acceptance (fast, but annoys drivers who lose). Most systems offer to one at a time with a short timeout.

### Deep dive 3: the trip state machine and idempotency

```mermaid
stateDiagram-v2
    [*] --> searching
    searching --> driver_assigned: driver accepts
    searching --> no_driver: timeout / no candidates
    searching --> cancelled: rider cancels
    driver_assigned --> arrived: driver at pickup
    driver_assigned --> cancelled: rider or driver cancels
    arrived --> in_progress: OTP verified
    arrived --> cancelled: no-show
    in_progress --> completed: driver ends trip
    completed --> [*]
    cancelled --> [*]
    no_driver --> [*]
```

Rules:

- Every transition is a conditional update: `UPDATE trips SET status = 'arrived' WHERE trip_id = ? AND status = 'driver_assigned'`. Invalid transitions fail cleanly.
- Every client action carries an idempotency key or is naturally idempotent (sending "arrived" twice is harmless because the second update affects 0 rows and we return the current state).
- Each transition emits an event (`trip_status_changed`) to Kafka for notifications, analytics, payments and support tools. Use the **transactional outbox pattern**: write the event to an `outbox` table in the same DB transaction as the state change, and a relay publishes it to Kafka. This avoids "DB updated but event lost".

### Deep dive 4: surge pricing and ETA

**Surge pricing**:

- Divide the city into zones (H3 cells at a coarser resolution).
- Every 30 to 60 seconds, a stream job computes per zone: open requests (demand) and available drivers (supply) over the last few minutes.
- Map the demand/supply ratio to a multiplier using a configured curve, with caps (regulators in some Indian states have placed caps on surge multipliers for cab aggregators, so caps are configurable per city).
- Smooth changes over time so the price doesn't jump every few seconds.
- The multiplier is locked into the estimate for a few minutes.

**ETA**:

- The routing service computes road-network travel time using a graph of roads with live traffic speeds (built from driver GPS traces).
- Matching needs ETAs for many candidate drivers to one pickup. Calling a full route calculation 20 times per request is costly, so use precomputed approximations (for example, contraction hierarchies or cached cell-to-cell travel times) and only refine for the top few.

---

## 7. Scaling and bottlenecks

| Component | Bottleneck | Fix |
|---|---|---|
| Location ingestion | 2.5 lakh writes/s | Shard location service and Redis by city; only update cell sets when the cell changes; batch writes per gateway |
| Geo queries | Dense areas (airports, stations) with hundreds of drivers in one cell | Finer resolution cells in dense zones; cap candidates returned |
| Hot zones | Airport queues, stadium after a match | Special queue-based dispatch for airports (first in, first out) |
| Trips DB | Writes at 600/s are fine; reads from support tools and apps | Shard by city; read replicas for history |
| Matching | Peak requests per city | Partition matchers by city/zone; stateless workers with the DB as source of truth |
| Tracking fan-out | 2.7 lakh pushes/s | Push only to riders with an active trip; downsample to every 4 seconds |
| Kafka location topic | High throughput | Partition by `driver_id`; compression; short retention for raw topic |
| Mobile bandwidth | Riders on slow networks | Send only deltas; smaller payloads; smooth movement on client by interpolation |

**Reducing writes**: drivers don't need to send every 4 seconds when stationary or offline. Adaptive frequency (more often when moving fast or on a trip, less when parked) saves battery and server load.

---

## 8. Reliability and failure handling

| Failure | Effect | Handling |
|---|---|---|
| Driver loses signal | Location stale; may miss an offer | TTL removes stale drivers from search; offers time out and move on; app buffers locations and uploads when back online |
| Rider app retries booking | Duplicate trips | Idempotency key on `POST /trips`; one active trip per rider enforced by a unique constraint |
| Redis geo shard down | No nearby drivers in that city | Replica failover; rebuild from the next round of location updates (they arrive every 4 s, so the index self-heals within seconds) |
| Matching service crash mid-offer | Driver stuck in `offered` | Offer expiry timer resets driver; a sweeper job checks for stuck states |
| Trips DB primary down | Can't create or update trips | Automatic failover to a synchronous replica; short write outage; apps retry with idempotency keys |
| Kafka lag | Surge and history delayed | Surge falls back to last value; history catches up |
| Routing service down | No ETAs | Fall back to straight-line distance × city-specific factor |
| Payment fails after trip | Fare not collected | Trip completes anyway; payment retried asynchronously; rider asked to pay before the next ride |
| Region outage | City offline | Active-passive per city across regions; in-progress trips continue on the apps and sync later |

Safety-related flows (SOS button, trip sharing) must work even when other features are degraded; keep them on a separate, simple path.

---

## 9. Trade-offs and alternatives

| Decision | Choice | Alternative | Trade-off |
|---|---|---|---|
| Geo index | H3 cells in Redis | Redis GEO (geohash), quadtree, PostGIS | Uniform neighbours, easy rings; Redis GEO simpler |
| Current location store | In-memory with TTL | SQL table | Handles write rate; data is ephemeral, so durability isn't needed |
| Assignment | Conditional update on driver status in SQL | Redis locks, single-threaded matcher per zone | Strong correctness; slightly slower |
| Matching strategy | Greedy per request, batch in dense zones | Pure greedy | Better global ETA; adds a 1 to 2 s wait |
| Offers | One driver at a time with timeout | Broadcast to several | Fair for drivers; slower when many decline |
| Events | Transactional outbox to Kafka | Dual write | No lost events |
| Sharding | By city | By driver ID | Queries stay local; big cities need sub-sharding |

---

## 10. Follow-up questions

**Q1. How would you support shared rides (pool)?**
Matching becomes a routing problem: can a new rider be added to an existing trip without delaying current riders beyond a threshold? Evaluate candidate trips nearby, compute detour cost, and pick the best. Much more compute per request; often done with batch matching.

**Q2. How do you detect GPS spoofing by drivers?**
Check for impossible speeds between updates, mismatch with cell tower or Wi-Fi location, mock-location flags on Android, and compare the route against the road network.

**Q3. How do you calculate the fare fairly if GPS is noisy?**
Snap GPS points to roads (map matching), drop outliers, and compute distance on the snapped route. If too many points are missing, use the routing service's distance between known points.

**Q4. How do you show the car moving smoothly on the rider's map when updates come every 4 seconds?**
Client-side interpolation along the road between the last two points, using speed and heading. The server doesn't need to send more updates.

**Q5. How would you add scheduled rides ("book for 5 am tomorrow")?**
Store the booking; a scheduler starts matching 10 to 15 minutes before pickup, possibly with a higher priority or incentives for drivers who accept in advance.

**Q6. How do you scale to a new city?**
Cities are independent shards for geo index and matching. Adding a city means adding config (zones, pricing, products) and capacity in the right shard group. This is why sharding by city is attractive.

**Q7. Why not use the trips database for nearby searches?**
2.5 lakh updates per second of locations would overwhelm a disk-based DB with indexes, and we don't need to keep each location durable. In-memory with TTL fits exactly.

**Q8. What does the driver app do with no network for 2 minutes during a trip?**
Keep recording GPS locally, continue the trip state offline, and sync the route when back online. The server accepts late, timestamped updates and uses them for fare calculation.

---

## 11. Common mistakes

1. Storing live locations in a SQL table with a lat/lng index.
2. Searching only the single cell containing the rider, and missing drivers just across the cell boundary.
3. Ranking by straight-line distance instead of road ETA.
4. No atomic reservation, so one driver gets two trips.
5. No idempotency on trip creation.
6. No state machine; status changes from anywhere to anywhere.
7. Forgetting stale locations from drivers who lost signal.
8. Making the whole system global instead of sharding by city.

---

## 12. How to run the 45 minutes

| Minute | What to do |
|---|---|
| 0 to 5 | Clarify features, scale, update frequency, matching rules |
| 5 to 10 | Estimates: location writes/s, nearby reads/s, trips/s, memory for current locations |
| 10 to 14 | API: location stream, estimate, create trip (idempotent), accept offer, trip updates |
| 14 to 18 | Data model: in-memory geo index vs trips DB vs history |
| 18 to 25 | Architecture; flows for location update and ride request |
| 25 to 32 | Deep dive: geospatial index (geohash vs quadtree vs H3) |
| 32 to 38 | Deep dive: atomic matching and offers; state machine |
| 38 to 41 | Surge and ETA, briefly |
| 41 to 45 | Failures (lost signal, retries), trade-offs, summary |

---

## Practise it

1. Compute location writes per second for 3 lakh, 10 lakh and 25 lakh online drivers at 3-second and 5-second intervals.
2. Draw the trip state machine from memory and say which transitions each actor can trigger.
3. Write the conditional SQL update for reserving a driver and explain what happens when it returns 0 rows.
4. Explain geohash, quadtree and H3 in 1 minute each, with one weakness each.
5. Variation drill: design the food delivery partner assignment in Swiggy (file 09). What's the same, and what's different? (Hint: the order is ready at a restaurant at a predicted time, and one rider can carry 2 orders.)
