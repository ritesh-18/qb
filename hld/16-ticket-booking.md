# 16 · Movie ticket booking (BookMyShow)

**Asked at:** BookMyShow, Paytm, Amazon, Flipkart, Uber, PhonePe, Microsoft · **Level:** SDE-2 · **Time:** 45 to 60 minutes

## What the interviewer is looking for

Most of BookMyShow is a normal read-heavy catalogue: cities, cinemas, movies, showtimes. The interesting part is a tiny, fiercely contested resource: **a specific seat in a specific show**. When tickets for a big release open on a Friday morning, or for a cricket match or concert, lakhs of people try to grab the same few thousand seats at the same moment.

The interviewer wants to see that you can:

- Prevent **double booking** under heavy concurrency, and explain the locking choice (pessimistic, optimistic, atomic conditional updates, or Redis locks).
- Design a **temporary seat hold** (say 10 minutes) that expires automatically if payment doesn't finish.
- Coordinate **booking and payment**, which is a distributed transaction across your system and a payment gateway, with clean failure handling.
- Handle **flash-crowd** traffic with a virtual waiting room, caching and rate limiting.
- Integrate with **cinema systems** that own the real seat inventory in many cases.

## 1. Clarify requirements

### Questions to ask

- Movies only, or also events and sports? (Movies first; events and sports have the same core with bigger spikes.)
- Do we own the seat inventory, or do cinema chains own it through their own systems? (Assume we keep our own copy for most cinemas and integrate with chains via APIs.)
- How long can a user hold seats before paying? (10 minutes.)
- Do users pick exact seats from a seat map? (Yes, for movies. For large events, "best available" may be used.)
- Cancellations and refunds? (Yes, with a cut-off before showtime.)
- Food and beverage add-ons, offers? (Out of scope.)

### Functional requirements

1. Browse movies by city; see cinemas and showtimes.
2. View the seat map for a show with live availability.
3. Select seats and hold them for 10 minutes.
4. Pay, and receive a confirmed booking with a ticket (QR code).
5. Seats held but not paid for are released automatically.
6. Cancel a booking (within policy) with a refund.

### Non-functional requirements

| Property | Target |
|---|---|
| Correctness | A seat is never sold twice. This is non-negotiable |
| Consistency | Strong for seat state and bookings; eventual for catalogue, reviews, availability counts on listing pages |
| Availability | 99.99% for browsing; 99.95% for booking |
| Latency | Browse p99 under 200 ms; seat hold p99 under 500 ms |
| Scale | Handle flash crowds of lakhs of concurrent users on popular shows |
| Fairness | During high demand, first come first served as far as practical, and resistant to bots |

### Out of scope

Recommendations, reviews, cinema onboarding, dynamic pricing (mention as a follow-up), ads.

## 2. Back-of-the-envelope estimates

All numbers are **assumptions** for a large Indian ticketing platform, not real company figures.

**Catalogue**

- Cities: 1,000. Screens: 10,000. Shows per screen per day: 5. Shows per day: **50,000**.
- Seats per screen: about 200 on average. Seat-shows per day: 50,000 × 200 = **1 crore (10 million) seat-show records per day**.
- Keep 7 days ahead: 7 crore seat records live. At about 50 bytes each ≈ 3.5 GB. Small.

**Bookings**

- Assume 10 lakh (1 million) bookings per day on average, with 2.5 seats each.
- Average booking rate: 10⁶ / 86,400 ≈ 12 per second. Even at 10x for weekend evenings, about 120 per second. Ordinary.

**Flash crowd**

- The real problem: a blockbuster's first-day-first-show tickets open at 10 AM. Assume 10 lakh users arrive within the first 5 minutes, each loading the movie page, the cinema list, and a few seat maps.
- 10 lakh users × 10 requests / 300 s ≈ **33,000 QPS** for a few minutes, concentrated on a few hundred shows.
- Seat hold attempts: suppose 3 lakh users try to hold seats in the first minute: 5,000 hold attempts per second, mostly fighting over the same seats. Most will fail. The system must fail them **quickly and cleanly**.

**Storage**

- Booking record about 2 KB: 10⁶ × 2 KB = 2 GB per day ≈ 730 GB per year. Fine for a sharded relational database.

Takeaway: **average load is low; correctness and flash-crowd handling are the whole problem.**

## 3. API design

```http
GET /v1/cities/{city_id}/movies?date=2026-12-25
→ 200 { "movies": [ { "id": "m_1", "title": "...", "languages": ["Hindi","Tamil"], "formats": ["2D","IMAX"] } ] }

GET /v1/movies/{movie_id}/shows?city_id=c_blr&date=2026-12-25
→ 200 { "cinemas": [ { "id": "cin_9", "name": "Cineplex Koramangala", "shows": [ { "show_id": "s_77", "start": "10:00", "format": "IMAX", "availability": "FILLING_FAST" } ] } ] }

GET /v1/shows/{show_id}/seats
→ 200
{ "show_id": "s_77", "layout_version": 3,
  "seats": [ { "id": "A1", "category": "PREMIUM", "price": 45000, "status": "AVAILABLE" },
             { "id": "A2", "status": "HELD" }, { "id": "A3", "status": "BOOKED" } ] }
```

```http
POST /v1/shows/{show_id}/holds
Idempotency-Key: hold-5d1
{ "seat_ids": ["F7", "F8"] }
→ 201 { "hold_id": "h_123", "seats": ["F7","F8"], "expires_at": "2026-12-25T10:12:00+05:30", "amount": 90000 }
→ 409 { "error": "SEATS_UNAVAILABLE", "unavailable": ["F8"] }

DELETE /v1/holds/{hold_id}            -- user goes back; release early

POST /v1/bookings
Idempotency-Key: book-8aa
{ "hold_id": "h_123", "payment_method": "UPI" }
→ 201 { "booking_id": "b_555", "status": "PAYMENT_PENDING", "payment": { "redirect_url": "..." } }

GET /v1/bookings/{booking_id}
→ 200 { "booking_id": "b_555", "status": "CONFIRMED", "seats": ["F7","F8"], "qr": "..." }

POST /v1/bookings/{booking_id}/cancel
```

Prices are in paise. Seat status in the seat map is a snapshot and may be a second or two stale; the hold call is the source of truth.

## 4. Data model

**Catalogue (read-heavy, cacheable): relational DB + cache + search index**

```text
cities(city_id, name)
cinemas(cinema_id, city_id, name, address, geo)
screens(screen_id, cinema_id, name, layout_id)
seat_layouts(layout_id, version, seats_json)      -- rows, columns, categories, gaps
movies(movie_id, title, languages, duration, certificate)
shows(show_id, screen_id, movie_id, start_time, format, price_map_json, status)
  index (movie_id, start_time), (screen_id, start_time)
```

**Inventory and bookings (strongly consistent): relational DB, sharded by `show_id`**

```text
show_seats
  show_id, seat_id          PK (show_id, seat_id)
  status                    AVAILABLE | HELD | BOOKED
  hold_id NULL
  hold_expires_at NULL
  booking_id NULL
  version INT

holds
  hold_id PK, show_id, user_id, seat_ids[], amount, expires_at, status (ACTIVE|CONVERTED|EXPIRED|RELEASED)

bookings
  booking_id PK, user_id (index), show_id, hold_id UNIQUE, seat_ids[], amount,
  status (PAYMENT_PENDING|CONFIRMED|FAILED|CANCELLED|REFUNDED), payment_id, created_at

booking_events (append-only audit)
```

Why shard by `show_id`: all seats of one show live in one shard, so holding several seats is a **single-shard transaction**. No distributed transaction is needed for the critical step. `UNIQUE(hold_id)` on bookings prevents two bookings from one hold.

**Why relational:** the core operation is "change these N rows only if all are currently AVAILABLE", which is exactly what a transactional database with row locks or conditional updates does well.

## 5. High-level architecture

```mermaid
flowchart LR
  U[User app / web] --> CDN[CDN<br/>static, posters, cached pages]
  U --> WR[Virtual waiting room<br/>for hot shows]
  WR --> GW[API gateway<br/>auth, rate limit, bot checks]
  CDN --> GW

  GW --> CAT[Catalogue service]
  CAT --> CC[(Redis catalogue cache)]
  CAT --> CDB[(Catalogue DB)]
  CAT --> ES[(Search index)]

  GW --> SEAT[Seat inventory service]
  SEAT --> SDB[(Inventory DB<br/>sharded by show_id)]
  SEAT --> SC[(Redis seat-map cache)]

  GW --> BOOK[Booking service]
  BOOK --> SDB
  BOOK --> PAY[Payment service]
  PAY --> PG[Payment gateway]

  BOOK -->|outbox| K[(Kafka)]
  K --> NOTIF[Notifications<br/>SMS, email, ticket]
  K --> PART[Partner sync<br/>cinema chain APIs]
  K --> AN[Analytics]

  EXP[Hold expiry worker] --> SDB
  SEAT -. push seat changes .-> WS[WebSocket / SSE<br/>live seat map]
  WS --> U
```

### Flow 1: Browse

Movies, cinemas and showtimes come from cached catalogue data (TTL of minutes). Show availability on listing pages ("Filling fast") is a rough, cached count updated every few seconds, not a live query.

### Flow 2: View seat map

The seat inventory service returns the seat map from a Redis cache built from `show_seats`, refreshed whenever seat statuses change (write-through), with a short TTL as a safety net. Open seat maps receive updates over WebSocket or SSE, or the client polls every few seconds.

### Flow 3: Hold seats

1. User selects F7 and F8, calls `POST /holds`.
2. The seat inventory service runs a transaction on the show's shard that changes both seats from AVAILABLE to HELD **only if both are available** (see deep dive 1).
3. On success, it creates a hold with `expires_at = now + 10 minutes` and returns it. On failure, it returns 409 with the conflicting seats, and the app refreshes the seat map.

### Flow 4: Pay and confirm

1. User calls `POST /bookings` with the hold. The booking service checks the hold is active and not expired, creates a booking `PAYMENT_PENDING`, and starts payment.
2. On the payment success callback, in one transaction: move seats HELD → BOOKED (only if still held by this hold), mark the hold CONVERTED, mark the booking CONFIRMED, write an outbox event.
3. Kafka delivers the event to notifications (ticket with QR code), partner sync (tell the cinema's system) and analytics.

### Flow 5: Expiry

A worker releases holds past `expires_at`: HELD → AVAILABLE where `hold_id` matches and the hold is not converted. Freed seats are pushed to open seat maps.

## 6. Deep dives

### Deep dive 1: Preventing double booking

Options, from simplest to most specialised:

**Option A: Pessimistic locking (`SELECT ... FOR UPDATE`)**

```sql
BEGIN;
SELECT seat_id, status FROM show_seats
 WHERE show_id = $show AND seat_id IN ('F7','F8')
 ORDER BY seat_id                -- consistent order avoids deadlocks
 FOR UPDATE;
-- if any status != 'AVAILABLE' → ROLLBACK, return 409
UPDATE show_seats SET status='HELD', hold_id=$h, hold_expires_at=now()+interval '10 min', version=version+1
 WHERE show_id=$show AND seat_id IN ('F7','F8');
INSERT INTO holds (...);
COMMIT;
```

Correct and easy to reason about. Locks are held for milliseconds. Under extreme contention for the same seats, requests queue on row locks, but each transaction is short.

**Option B: Atomic conditional update (optimistic)**

```sql
UPDATE show_seats
   SET status='HELD', hold_id=$h, hold_expires_at=now()+interval '10 min'
 WHERE show_id=$show AND seat_id IN ('F7','F8') AND status='AVAILABLE';
-- check affected rows: if 2 → success (COMMIT); if fewer → ROLLBACK, return 409
```

One statement, no read-then-write gap. If the count of updated rows is less than requested, roll back so we never hold a partial set. This is usually my first choice: simple, fast and correct.

**Option C: Redis atomic hold in front of the DB**

Use a Lua script that checks all seat keys and sets them with `NX` and a TTL atomically:

```text
for each seat: if EXISTS hold:{show}:{seat} → return conflict
for each seat: SET hold:{show}:{seat} {hold_id} PX 600000
```

Very fast and the TTL gives free expiry. But now Redis and the DB can disagree (Redis failover with async replication can lose a hold). You still need the DB as the final authority at booking time. Use it when DB contention is the bottleneck, for example a stadium event with 50,000 seats and lakhs of users.

**Option D: Single-writer per show (actor or queue)**

Route all hold requests for one show to one partition of a queue (or one in-memory actor) that processes them serially. No locks at all; ordering gives fairness. Good for the very hottest events, more complex to operate.

| Option | Correctness | Throughput under contention | Complexity |
|---|---|---|---|
| A. SELECT FOR UPDATE | Strong | Good (short locks) | Low |
| B. Conditional UPDATE | Strong | Good | Lowest |
| C. Redis Lua + DB final check | Strong with DB check | Very high | Medium |
| D. Serial per show | Strong | High, fair | High |

**What I'd choose:** B for regular movie shows (most shows have little contention), plus a waiting room for hot launches. For mega events, add C or D in front.

Also: a **unique constraint** as a last line of defence. For example, a `tickets` table with `UNIQUE(show_id, seat_id)` for confirmed tickets. Even if application logic has a bug, the database refuses a second confirmed ticket for the same seat.

### Deep dive 2: Seat holds and expiry

Why holds? Payment takes 30 seconds to a few minutes (UPI app switching, OTPs). Without holds, two users could both pay for the same seat and one would need a refund.

Expiry mechanisms (use more than one):

1. **Lazy check**: when someone tries to hold a seat that is HELD with `hold_expires_at < now()`, treat it as available in the same conditional update:
   `... WHERE status='AVAILABLE' OR (status='HELD' AND hold_expires_at < now())`.
   This makes expiry correct even if the background worker is late.
2. **Background sweeper**: every few seconds, release expired holds in batches (index on `(status, hold_expires_at)`). This keeps seat maps accurate for viewers.
3. **Delayed message**: when a hold is created, schedule a "check hold h_123 at T+10min" message. Precise timing without scanning.

Edge case: **payment succeeds just after the hold expired**, and another user has already taken the seat. The confirm transaction fails its guard (`WHERE hold_id = $h AND status = 'HELD'`). We then automatically refund the payment and tell the user. To reduce this, extend the hold by a couple of minutes when the user is redirected to payment, and make the payment gateway's session timeout shorter than the hold.

### Deep dive 3: Booking and payment consistency (saga)

Booking spans our DB and an external payment gateway. There's no shared transaction. Use a **saga**: a sequence of local steps with compensations.

```mermaid
sequenceDiagram
  participant U as User
  participant B as Booking service
  participant I as Inventory DB
  participant P as Payment gateway
  U->>B: POST /bookings (hold_id)
  B->>I: create booking PAYMENT_PENDING (hold still active)
  B->>P: create payment (idempotency key = booking_id)
  P-->>U: UPI / card flow
  P-->>B: callback SUCCESS
  B->>I: TX: seats HELD→BOOKED (guarded), booking CONFIRMED, outbox
  alt guard fails (hold expired and seat taken)
    B->>P: refund (compensation)
    B->>I: booking FAILED_REFUNDED
  end
  B-->>U: confirmation + ticket
```

Rules:

- Payment idempotency key = `booking_id`, so a retry never charges twice.
- Callbacks can be duplicated; the confirm step is a guarded update, so the second one is a no-op.
- If the callback never comes, a poller checks payment status before the hold expires, and reconciliation catches anything left.
- Outbox pattern for events, so a confirmed booking always produces a ticket notification.

### Deep dive 4: Flash crowds and the virtual waiting room

When a huge release opens, the problem isn't data size. It's lakhs of people hitting the same few endpoints in the same minute.

- **Virtual waiting room**: for shows marked "hot", users entering the booking flow are placed in a queue (a token with a position, stored in Redis or a dedicated service) and let in at a controlled rate, say 2,000 users per minute per event. Others see "You're in line, about 4 minutes". This protects the inventory DB and gives a fair, first-come order.
- **Cache everything that's the same for everyone**: movie pages, cinema lists, posters on the CDN; seat maps in Redis with updates pushed rather than pulled.
- **Rate limits and bot defence**: per user, per device, per IP; CAPTCHAs or device attestation for suspicious patterns; limit seats per booking (say 10).
- **Fail fast**: a 409 on a taken seat should come back in milliseconds so the user can pick another seat.
- **Pre-warm**: scale up services and caches before the scheduled sale time; you know when it opens.
- **Isolate hot shows**: put them on dedicated shards, or use the serial-per-show approach, so they don't slow everyone else's bookings.

## 7. Scaling and bottlenecks

- **Catalogue**: read replicas + Redis + CDN. Data changes rarely; invalidate on change.
- **Inventory DB**: shard by `show_id` (hash). Shows are independent, so this scales out almost perfectly. Hot shows can be moved to their own shard.
- **Seat map reads**: the most frequent read during a rush. Serve from Redis (a bitmap or hash per show: seat → status). Update on every hold, release and booking. Push deltas over WebSocket to viewers of that show.
- **Bookings by user** ("My bookings"): bookings are sharded by show, so keep a secondary table keyed by `user_id` (or a search index) populated from events.
- **Hold expiry worker**: partitioned by shard, so each worker sweeps its own shards.
- **Kafka** for all downstream work (tickets, partner sync, analytics), so they never slow the booking path.
- **Partner cinema systems**: some chains own the inventory. Then the hold call goes to their API. Wrap each partner with timeouts, circuit breakers and a per-partner rate limit; cache their seat maps briefly. If a partner is down, show its shows as "unavailable to book" rather than risking double sales.

## 8. Reliability and failure handling

| Failure | Handling |
|---|---|
| User double-clicks "Pay" | Idempotency key per booking; one payment per booking |
| Payment success callback lost | Poller queries the gateway by booking ID; reconciliation daily |
| Payment succeeds after hold expired and seat resold | Guarded confirm fails → automatic refund + apology notification |
| Hold expiry worker down | Lazy expiry in the hold query keeps correctness; seat maps slightly stale |
| Inventory shard primary fails | Promote synchronous replica; holds and bookings on that shard pause for seconds |
| Redis seat-map cache lost | Rebuild from DB for active shows; seat map reads fall back to DB replicas with rate limiting |
| Partner cinema API down | Mark those shows "temporarily unavailable"; don't sell from a stale copy |
| Kafka down | Outbox keeps events; tickets delayed but bookings safe; user can see booking in app (read from DB) |
| Bot storm | Waiting room, rate limits, CAPTCHAs; protect the inventory service first |

Degradation priority: keep holds and confirmations correct; then seat-map freshness; then notifications; then browse extras like reviews and trailers.

## 9. Trade-offs and alternatives

| Decision | Chosen | Alternative | Reason |
|---|---|---|---|
| Inventory store | Relational DB sharded by show | Redis as source of truth | Durable and transactional; Redis can lose holds on failover |
| Concurrency control | Conditional UPDATE (optimistic) | SELECT FOR UPDATE | Single statement, no read-write gap; both correct |
| Hot events | Waiting room + Redis/serial front | Just scale DB | Contention on the same rows doesn't scale with more DB nodes |
| Hold expiry | Lazy + sweeper + delayed message | Sweeper only | Correct even if sweeper lags |
| Booking-payment | Saga with refund compensation | 2PC | Payment gateways don't do 2PC |
| Seat map updates | Push via WebSocket/SSE | Poll every 5 s | Fewer requests in a rush; polling as fallback |
| Seat selection | Exact seat pick | Best-available auto-assign | Users expect seat maps for movies; auto-assign reduces contention for big events |

## 10. Follow-up questions

**Q1. Two users click the same seat at the same millisecond. What exactly happens?**
Both send hold requests. Both reach the shard for that show. The database serialises the two conditional updates on the row: the first sets status HELD and updates 1 row; the second finds status not AVAILABLE and updates 0 rows, so it rolls back and returns 409. The second user sees "seat just got taken" and the seat map refreshes.

**Q2. How do you avoid leaving a lone empty seat between bookings?**
A seat-selection rule in the hold API rejects selections that leave a single isolated empty seat in a row (many cinemas require this). It's validated server-side in the hold transaction using the layout.

**Q3. How would you support dynamic pricing?**
Price per seat category per show, computed by a pricing service from demand signals (fill rate, time to show). The price is locked into the hold at hold time, so the user pays what they saw. Store the price on the hold and booking, never recompute at payment.

**Q4. How do you handle group bookings where some seats fail?**
All-or-nothing: the hold transaction either holds all requested seats or none. The app then suggests alternative adjacent seats.

**Q5. How do you scale to a cricket stadium sale with 50,000 seats and 20 lakh users?**
Waiting room to meter entry; "best available" by section to reduce seat-level contention; inventory held in memory by a single-writer service per section, with durable writes to the DB; strict per-user limits; bot defences. Expect most users to be told "sold out" quickly. Being fast and fair at that is the goal.

**Q6. How do cancellations and refunds work?**
Within policy (for example up to 2 hours before showtime), booking → CANCELLED, seats → AVAILABLE in one transaction, then a refund through the payment service with its own idempotency key, minus any fee. Events notify the partner cinema.

**Q7. Why not keep holds only in Redis with TTL?**
It's tempting because TTL gives automatic expiry. But Redis failover with async replication can lose a hold, letting two users hold the same seat; and you'd still need the DB at confirm time. It's a fine accelerator, not the source of truth.

**Q8. What metrics would you watch at a big release?**
Hold success rate, hold latency p99, time in waiting room, payment success rate, holds expired vs converted, refunds due to expired holds, DB lock wait time and CPU on hot shards, 409 rate, and bot-block rate.

## 11. Common mistakes

- Read then write without a lock or condition ("check seat is free, then update"), which allows double booking.
- Holding seats one by one, leaving partial holds when one fails.
- Holding seats for the whole payment with no expiry, or relying only on a cron job for expiry.
- Treating the seat map as the source of truth instead of the hold call.
- Putting booking and payment in one "transaction" without explaining compensation.
- Designing a huge sharded system for the average load and ignoring the flash crowd.
- Sharding inventory by user or by seat, which turns a multi-seat hold into a distributed transaction.
- Forgetting partner cinema systems that own their own inventory.

## 12. How to run the 45 minutes

| Minutes | What to do |
|---|---|
| 0–5 | Clarify scope (movies vs events), seat selection, hold time, partner inventory. |
| 5–9 | Estimates: average is small; the flash crowd is the real load. Say this clearly. |
| 9–14 | APIs: browse, seat map, hold, book, cancel. Idempotency keys. |
| 14–19 | Data model: catalogue vs inventory; `show_seats` sharded by show; why relational. |
| 19–25 | Architecture and flows: browse, seat map, hold, pay, expiry. |
| 25–40 | Deep dives: double-booking prevention options and choice; hold expiry and late payments; saga with refunds; waiting room. |
| 40–45 | Scaling, failures, trade-offs, follow-ups. |

## Practise it

1. Write the conditional `UPDATE` for holding 3 seats, including lazy expiry, and explain how you detect partial success.
2. Implement a seat inventory class in TypeScript with `hold(showId, seats, userId)`, `confirm(holdId)`, and `expire(now)`. Write a test that fires 100 concurrent holds for the same seat and asserts exactly one succeeds (use a mutex or a single-threaded queue to model the DB).
3. Draw the booking saga as a sequence diagram from memory, including the "payment after expiry" path.
4. Explain the virtual waiting room to a friend in 90 seconds, including how it keeps order fair.
5. Variation drill: redesign for an IPL ticket sale with 20 lakh users in the first 10 minutes. What changes from the movie design?
