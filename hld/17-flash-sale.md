# 17 · E-commerce flash sale (Flipkart Big Billion Days)

**Asked at:** Flipkart, Amazon, Myntra, Meesho, Nykaa, Walmart Global Tech · **Level:** SDE-2 · **Time:** 45 to 60 minutes

## What the interviewer is looking for

A flash sale is a normal shop with one hard twist: a very large number of people try to buy a very small number of items at the same second. At 12:00 noon, 5 lakh people press "Buy" on 10,000 phones priced at ₹9,999. Everything that works fine on a normal day (a SQL `UPDATE stock = stock - 1`, a synchronous checkout, a single cache key) breaks at that moment.

The interviewer wants to see that you can:

- **Protect the inventory count.** You must never sell more units than you have (no overselling), and ideally not leave units unsold because of bugs (underselling).
- **Absorb a traffic spike** that may be 50 to 100 times normal, without the rest of the site going down.
- **Be fair.** Bots and scripts should not get every unit. Users should get a clear answer quickly, either "you got it, pay in 10 minutes" or "sold out".
- **Separate the hot path from the slow path.** Reserving a unit must be fast. Payment, order creation and email can happen afterwards.
- **Think about failure.** What if payment fails? What if a reservation is never paid? What if Redis restarts at 12:00:05?

A good SDE-2 answer does not need every detail. It needs a clear inventory strategy, a believable plan for the spike, and honest trade-offs.

## 1. Clarify requirements

### Questions to ask

Ask these early. Each answer changes the design.

| Question | Why it matters |
|---|---|
| How many products are in the flash sale, and how many units of each? | 10 products with 10,000 units each is a different problem from 50,000 products with 50 units each. |
| How many users do we expect at the start moment? | Sets the peak QPS for everything. |
| Is there a per-user limit (for example 1 phone per account)? | Needs a per-user check on the hot path. |
| How long does a user get to pay after reserving? | Sets the reservation expiry (TTL, "time to live"). |
| Does the sale start at a fixed time for everyone? | A fixed start creates a thundering herd: everyone arrives in the same second. |
| Do users need to register interest before the sale? | Pre-registration lets us know the crowd size and pre-warm. |
| Is a queue or waiting room acceptable from a product point of view? | Some teams prefer a lottery or a waiting room to a pure race. |
| Which payment methods? UPI, cards, wallets, COD? | COD skips the online payment step, which changes the reservation flow. |

### Functional requirements

1. Admins create a sale: product, number of units, sale price, start and end time, per-user limit.
2. Users see a product page with a countdown and, once live, a stock indicator ("Few left", "Sold out").
3. Users click "Buy now" and either get a **reservation** (a hold on one unit for N minutes) or a clear "sold out".
4. Users pay within the hold window. On success the order is confirmed.
5. If payment fails or the hold expires, the unit goes back to the pool for someone else.
6. Per-user purchase limit is enforced.

### Non-functional requirements

| Property | Target |
|---|---|
| Correctness | Zero overselling. This is non-negotiable. |
| Latency | "Buy now" answer in under 300 ms at p99, even at peak. |
| Availability | The sale must not take down normal browsing, cart and checkout for other products. |
| Fairness | Roughly first-come, first-served, with bots throttled. |
| Consistency | Stock count shown on the page can be a few seconds stale. The reservation decision must be strongly consistent. |
| Durability | A confirmed order must never be lost. |

### Out of scope

- Product search and recommendations.
- The full payment gateway internals (we call a payment service; see design 15).
- Warehouse and delivery logistics.
- Pricing engine and coupon stacking.

Say these out loud. It shows you know where the edges are and saves time.

## 2. Back-of-the-envelope estimates

All numbers here are **assumptions** for the interview, not real Flipkart figures.

### Users and traffic

- Assume 5 crore (50 million) daily active users on a big sale day.
- Assume one headline flash sale: 10,000 units of a phone, with 20 lakh (2 million) users waiting on the page at 12:00.
- Assume each waiting user's app polls or refreshes the page every few seconds before start, and about 50% press "Buy" within the first 10 seconds.

**Product page reads before start:**
2,000,000 users / 5 seconds per refresh = **4,00,000 reads per second** for one product page. This must come from CDN and cache, never from the database.

**"Buy now" writes at start:**
50% of 2,000,000 = 10,00,000 clicks in about 10 seconds = **1,00,000 buy requests per second** on average over those 10 seconds. Peak in the first second could be 2 to 3 times that, so plan for **about 3,00,000 per second** at the edge.

**Successful reservations:** only 10,000. So 99% of buy requests must end in a quick "sold out". That is a key insight: most of the work is saying no cheaply.

### Normal traffic for comparison

- Normal day checkout: assume 50 lakh orders per day.
- 5,000,000 / 86,400 ≈ **58 orders per second** average, maybe 300 per second at evening peak.
- So the flash sale buy spike is about **1,000 times** normal checkout traffic for a few seconds. This is why it needs its own path.

### Storage

- Each reservation record: about 200 bytes (user id, sale id, product id, status, timestamps).
- 10,000 reservations × 200 bytes = 2 MB. Tiny.
- Even with 100 flash sales a day, each with 10,000 units: 1 million reservations × 200 bytes = 200 MB per day. Storage is not the problem. Throughput and correctness are.

### Bandwidth

- Product page HTML and JSON: say 50 KB, but mostly cached on the CDN.
- Buy request and response: about 1 KB each.
- 3,00,000 buy requests/s × 1 KB ≈ 300 MB/s ≈ 2.4 Gbps at the edge for a few seconds. Load balancers and CDN edges can handle this, but our application servers should see a much smaller number after filtering.

## 3. API design

All APIs are authenticated with a user token. All write APIs take an `Idempotency-Key` header so that a retried click does not create two reservations.

### Get sale details

```
GET /v1/sales/{saleId}
Response 200
{
  "saleId": "bbd-2026-phone-x",
  "productId": "P123",
  "title": "Phone X 8GB/128GB",
  "salePrice": 999900,          // in paise
  "startsAt": "2026-10-01T12:00:00+05:30",
  "endsAt": "2026-10-01T14:00:00+05:30",
  "perUserLimit": 1,
  "status": "UPCOMING" | "LIVE" | "SOLD_OUT" | "ENDED",
  "stockHint": "AVAILABLE" | "FEW_LEFT" | "SOLD_OUT",
  "serverTime": "2026-10-01T11:59:42+05:30"
}
```

`serverTime` lets the client show an accurate countdown even when the phone clock is wrong. `stockHint` is deliberately vague so we can cache it for a few seconds.

### Reserve a unit

```
POST /v1/sales/{saleId}/reservations
Headers: Idempotency-Key: 7f3c...
Body: { "quantity": 1, "addressId": "A9" }

Response 201
{
  "reservationId": "R-88213",
  "expiresAt": "2026-10-01T12:10:03+05:30",
  "amount": 999900
}

Response 409  { "error": "SOLD_OUT" }
Response 409  { "error": "LIMIT_REACHED" }
Response 425  { "error": "SALE_NOT_STARTED" }
Response 429  { "error": "TOO_MANY_REQUESTS", "retryAfterMs": 2000 }
```

### Pay for a reservation

```
POST /v1/reservations/{reservationId}/checkout
Headers: Idempotency-Key: ...
Body: { "paymentMethod": "UPI", "vpa": "user@okbank" }

Response 202
{ "orderId": "O-55120", "paymentStatus": "PENDING", "paymentIntentId": "PI-..." }
```

### Get reservation or order status

```
GET /v1/reservations/{reservationId}
Response 200 { "status": "HELD" | "PAID" | "EXPIRED" | "CANCELLED", "orderId": "O-55120" }
```

### Admin: create sale

```
POST /admin/v1/sales
Body: { "productId": "P123", "units": 10000, "salePrice": 999900,
        "startsAt": "...", "endsAt": "...", "perUserLimit": 1 }
```

## 4. Data model

We use two kinds of storage on purpose:

- **Redis** (an in-memory key-value store) for the hot counter and per-user limits during the sale. It is fast and has atomic operations.
- **MySQL or PostgreSQL** (relational databases) as the source of truth for sales, reservations and orders. We need transactions and durable records for money.

### Relational tables

**sales**

| Column | Type | Notes |
|---|---|---|
| sale_id | VARCHAR PK | |
| product_id | VARCHAR | |
| total_units | INT | |
| sale_price_paise | BIGINT | Store money as integer paise, never floats |
| per_user_limit | INT | |
| starts_at, ends_at | TIMESTAMP | Stored in UTC, shown in IST |
| status | ENUM | DRAFT, SCHEDULED, LIVE, ENDED |

**reservations**

| Column | Type | Notes |
|---|---|---|
| reservation_id | VARCHAR PK | |
| sale_id | VARCHAR | Index with user_id |
| user_id | VARCHAR | |
| quantity | INT | |
| status | ENUM | HELD, PAID, EXPIRED, CANCELLED |
| expires_at | TIMESTAMP | Index for the expiry sweeper |
| idempotency_key | VARCHAR | Unique index on (user_id, idempotency_key) |
| created_at | TIMESTAMP | |

Unique index on `(sale_id, user_id)` when the per-user limit is 1. This gives a second, database-level guard against double reservations.

**orders**: order_id, reservation_id (unique), user_id, amount, payment_status, created_at. The unique `reservation_id` ensures one reservation can create at most one order.

**inventory_ledger** (optional but useful): one row per stock movement (`RESERVE`, `RELEASE`, `CONFIRM`) for audit and reconciliation.

### Redis keys

| Key | Type | Meaning |
|---|---|---|
| `sale:{saleId}:stock` | integer | Units still available to reserve |
| `sale:{saleId}:users` | set | User ids who already reserved (for the per-user limit) |
| `sale:{saleId}:status` | string | UPCOMING, LIVE, SOLD_OUT |
| `resv:{reservationId}` | hash with TTL | Optional fast lookup of hold status |

### Why this split

The relational database cannot handle 1,00,000 conditional writes per second on a single row. Every write on the same row has to wait for the row lock, so throughput on one row is roughly a few thousand per second at best. Redis runs single-threaded per shard and executes a Lua script atomically, so it can make tens of thousands of decisions per second on one key with no locks. We use Redis as the **gate** and the database as the **record**.

## 5. High-level architecture

```mermaid
flowchart LR
    U[Users: app and web] --> CDN[CDN: static pages, sale JSON]
    U --> WAF[WAF and bot filter]
    WAF --> LB[Load balancer]
    LB --> GW[API gateway: auth, rate limit]
    GW --> WR[Waiting room / token service]
    GW --> SS[Sale service]
    WR --> SS
    SS --> RC[(Redis cluster: stock, user sets)]
    SS --> MQ[[Kafka: reservation events]]
    MQ --> RW[Reservation writer]
    RW --> DB[(MySQL: sales, reservations, orders)]
    U --> CO[Checkout service]
    CO --> DB
    CO --> PAY[Payment service]
    PAY --> MQ2[[Kafka: payment events]]
    MQ2 --> OS[Order service]
    OS --> DB
    EX[Expiry worker] --> DB
    EX --> RC
    OS --> NS[Notification service]
```

### Flow 1: before the sale starts

1. The sale page is mostly static. The CDN serves the HTML, images and a small JSON with `startsAt` and `serverTime`.
2. The "Buy now" button is disabled until `startsAt`. The client adds a small random delay of 0 to 2 seconds before enabling it. This spreads the herd a bit without being noticeable.
3. Ops pre-warms: Redis keys loaded (`stock = 10000`), extra application pods scaled up 30 minutes before, database connection pools warmed.

### Flow 2: the buy click

1. Request hits the WAF (web application firewall). It blocks known bad IPs and obvious bot patterns.
2. The API gateway checks the user token and applies a **per-user rate limit** (for example 1 buy request per second per user).
3. If the waiting room is enabled, the user gets a queue token and waits (see deep dive 2). Otherwise go straight to the sale service.
4. The sale service first reads a **local in-memory flag** `soldOut[saleId]`. If true, it returns `SOLD_OUT` immediately without touching Redis. This is how we say no cheaply to 99% of requests.
5. Otherwise it runs a Lua script in Redis that atomically checks the user set, checks stock, decrements stock and adds the user. (Details in deep dive 1.)
6. If the script says OK, the service generates a `reservationId`, publishes a `ReservationCreated` event to Kafka, and returns 201 to the user with `expiresAt`.
7. If the script says stock is 0, the service flips its local `soldOut` flag and returns 409.

### Flow 3: writing the reservation

1. The reservation writer consumes from Kafka and inserts the row into MySQL with status `HELD`.
2. The insert uses the unique index on `(sale_id, user_id)`, so duplicates from retries are ignored.
3. This is at most 10,000 writes for the whole sale. The database can easily handle that, spread over seconds.

### Flow 4: payment

1. User taps "Pay". Checkout service reads the reservation from MySQL. If it is not `HELD` or has expired, reject.
2. Checkout creates an order with `PENDING` payment and calls the payment service, which returns a UPI intent or redirects to the card flow.
3. When the payment service reports success (via webhook into Kafka), the order service marks the order `PAID` and the reservation `PAID` in one transaction, and sends a confirmation.

### Flow 5: expiry

1. Every few seconds the expiry worker finds reservations with `status = HELD AND expires_at < now()`.
2. For each, in a transaction it sets status `EXPIRED` (only if still `HELD`, a conditional update), then increments Redis stock and removes the user from the set.
3. If stock goes from 0 to positive, it clears the `SOLD_OUT` status so the local flags refresh.

## 6. Deep dives

### Deep dive 1: never oversell

This is the heart of the problem. Let us compare the options.

**Option A: database row with a lock.**

```sql
UPDATE inventory SET available = available - 1
WHERE sale_id = ? AND available > 0;
```

This is correct because the `WHERE available > 0` check and the decrement happen together under the row lock. The problem is throughput. Every request for that sale queues on the same row lock. At 1,00,000 requests per second, the database's connection pool fills, latency climbs to seconds, and other tables on the same database suffer. Good for small sales, not for this.

**Option B: read then write in the application.**

```
stock = GET stock
if stock > 0: SET stock = stock - 1
```

This is wrong. Two servers read 1 at the same time, both write 0, both sell. This is the classic race condition. Mention it only to reject it.

**Option C: Redis atomic decrement.**

`DECR sale:X:stock` is atomic. If the result is below 0, we `INCR` it back and say sold out. This is correct for stock but cannot also check the per-user limit atomically.

**Option D: Redis Lua script (chosen).**

Redis runs a Lua script as one atomic step. No other command runs on that shard in the middle.

```lua
-- KEYS[1] = stock key, KEYS[2] = user set key
-- ARGV[1] = userId, ARGV[2] = quantity, ARGV[3] = perUserLimit (1 here)
if redis.call('SISMEMBER', KEYS[2], ARGV[1]) == 1 then
  return -2  -- limit reached
end
local stock = tonumber(redis.call('GET', KEYS[1]) or '0')
local qty = tonumber(ARGV[2])
if stock < qty then
  return -1  -- sold out
end
redis.call('DECRBY', KEYS[1], qty)
redis.call('SADD', KEYS[2], ARGV[1])
return stock - qty  -- remaining
```

Both keys must live on the same Redis shard. In Redis Cluster, we force this with a **hash tag**: name keys `sale:{X}:stock` and `sale:{X}:users`. Only the part in braces is hashed, so both keys go to the same slot.

**How fast is one key?** A single Redis shard can run simple Lua scripts at roughly 50,000 to 100,000 per second (an assumption, depends on hardware). But we have filtered most traffic before Redis: rate limiting, the waiting room and the local sold-out flag. So Redis sees far less than the raw 3,00,000 per second.

**Option E: split the stock into buckets.** If one key is still too hot, split 10,000 units into 10 keys of 1,000 each, on different shards. A request picks a random bucket. If that bucket is empty, try another. This spreads load across shards. The cost is the per-user limit: the user set must still be checked somewhere central, or we accept a separate per-user key `sale:{X}:user:{userId}` with `SET NX` that lives on its own shard. Mention this as the scale-up path.

**Option F: pre-allocate tokens.** Put 10,000 "tickets" in a queue (Redis list or a Kafka topic). Each buyer pops one. If the list is empty, sold out. `LPOP` is atomic. This is neat and also gives you a natural reservation number. It is equivalent to Option C in power.

**What I would choose:** Option D for one hot product, with Option E ready if a single shard becomes the bottleneck. Mention that the database unique constraint is the second line of defence.

### Deep dive 2: the thundering herd and the waiting room

Even with a fast Redis gate, 3,00,000 requests per second at the app layer needs many servers, and the requests that pass the gate all try to load checkout pages and call payment. A **virtual waiting room** turns a spike into a steady stream.

How it works:

1. When the sale goes live, every buy click first calls the token service: `POST /queue/{saleId}/join`.
2. The token service assigns a position using `INCR sale:X:queue_seq` in Redis. Position 1 to N.
3. The client polls `GET /queue/{saleId}/status?pos=...` every few seconds (or keeps a WebSocket). The response says "you are number 54,213. Estimated wait 40 seconds".
4. A controller advances `sale:X:admitted_up_to` at a fixed rate, for example 2,000 per second, which is what the sale and checkout services can comfortably handle.
5. When a user's position is below `admitted_up_to`, they get a signed **admission token** (a short-lived JWT, a signed JSON token) and can call reserve.
6. Once stock reaches 0, the waiting room tells everyone still in line "sold out" in one broadcast. No one waits forever.

**Why this is fair:** it preserves arrival order. **Why this is safe:** downstream load is capped no matter how many arrive. **Cost:** more moving parts and a slightly slower experience for users who would have won anyway.

An alternative is a **lottery**: collect "I want to buy" registrations for 5 minutes, then randomly pick 10,000 winners. It removes the herd completely and is fairer against bots with fast connections. The product team must agree, because it changes the user experience.

You can also simply admit everyone up to, say, 3 times the stock count (30,000 users) into the reservation path, and tell the rest "sold out" or "waitlisted" right away. Most of those 30,000 will lose anyway, but some reservations expire and the waitlist can be used.

### Deep dive 3: reservations, payment and expiry

The user holds a unit for 10 minutes. Three things can happen:

| Outcome | What we do |
|---|---|
| Pays in time | Order `PAID`, reservation `PAID`. Stock stays decremented. Done. |
| Payment fails | Let the user retry within the window. If the window ends, expire. |
| Never pays | Expiry worker sets `EXPIRED` and returns the unit to Redis. |

**The race between payment success and expiry** is the tricky part. Imagine payment succeeds at 12:09:59.9 but the expiry worker runs at 12:10:00.0.

The fix is a **conditional state transition** in the database:

```sql
-- expiry worker
UPDATE reservations SET status = 'EXPIRED'
WHERE reservation_id = ? AND status = 'HELD' AND expires_at < NOW();

-- payment success handler
UPDATE reservations SET status = 'PAID'
WHERE reservation_id = ? AND status = 'HELD';
```

Only one of these can succeed, because both require `status = 'HELD'`. Whoever wins, the other sees "0 rows updated".

- If expiry won and then payment success arrives, we have taken money for an expired hold. We do not silently refund right away. First we try to re-reserve a unit (a quick Redis decrement). If stock exists, we confirm the order anyway. If not, we refund automatically and tell the user. This case should be rare.
- To make it rarer, give the expiry worker a **grace period**: only expire holds where `expires_at < now() - 60 seconds`, while the user-facing timer shows 10 minutes. UPI payments often take 10 to 30 seconds to confirm.

**Delayed jobs instead of polling.** The expiry worker can poll an index on `expires_at`, which is simple and robust. Alternatively, put a delayed message in a queue (for example a Redis sorted set keyed by expiry time, or a delayed queue like SQS with delay). Polling every 5 seconds is fine for 10,000 rows.

### Deep dive 4: bots and fairness

Bots are the biggest real-world headache. Layered defences:

1. **Pre-registration with verified accounts.** Only accounts older than X days, with a verified phone number, can join. Raises the cost of fake accounts.
2. **Per-user and per-device limits** at the gateway (token bucket per user id and per device fingerprint).
3. **Per-IP limits**, but careful: in India many users share mobile carrier IPs (CGNAT, many phones behind one public IP). Tight IP limits hurt real users. Use them loosely.
4. **Challenge on suspicion.** CAPTCHA or a device attestation check (Play Integrity, App Attest) only for suspicious traffic.
5. **Randomised enable time** of a few hundred milliseconds so scripted clicks at exactly 12:00:00.000 gain less advantage.
6. **Post-sale audit.** Cancel orders that share addresses, payment instruments or device ids beyond the limit, and release units to the waitlist.

## 7. Scaling and bottlenecks

### Caching

- Product page and images on the CDN with long TTLs. Sale status JSON on the CDN with a 2 to 5 second TTL.
- `stockHint` derived from Redis stock every second by a small job and pushed to a cache key, so product page reads never hit the stock key itself.
- Local in-process cache in the sale service for `soldOut` and `status`, refreshed every 500 ms or by a pub/sub message.

### Isolation

- Run the flash sale path on **separate pods and a separate Redis cluster** from normal checkout. If the sale melts, normal shopping continues. This is called a **bulkhead**.
- Separate database connection pools for sale writes.

### Sharding

- Redis: shard by sale id. One big sale lives on one shard; many small sales spread across shards.
- MySQL: reservations and orders sharded by user id for the long term, because most queries are "my orders". Sale-level reports go to an analytics store.

### Hot keys

- The stock key is the hottest key. Reduce load on it with the local sold-out flag, the waiting room, and stock bucketing if needed.
- Do not let clients poll the stock key directly. They read the cached hint.

### Queues

- Kafka between "decision" and "durable write" smooths writes to MySQL.
- Kafka for payment events so the order service can process at its own pace and retry.

### Autoscaling

- Autoscaling based on CPU reacts too slowly for a spike that lasts seconds. **Pre-scale** on a schedule 30 to 60 minutes before the sale. Load test the day before at 1.5 times the expected peak.

## 8. Reliability and failure handling

| Failure | Impact | Handling |
|---|---|---|
| Redis primary dies during sale | Gate is down; also risk of lost decrements if replication lagged | Redis replica promoted by Sentinel or cluster failover. Because replication is asynchronous, a few decrements may be lost, so stock could appear higher. Protect with the DB unique constraint and a reconciliation step: count `HELD + PAID` rows in MySQL and reset Redis stock = total - that count. During failover, return "please retry" rather than guessing. |
| Kafka is slow | Reservations decided but not written to MySQL yet | User already has a reservation id. Checkout reads from Redis `resv:` hash as a fallback, or waits a second and retries. Kafka retains events, so nothing is lost. |
| Sale service crashes after Redis decrement but before publishing to Kafka | A unit is held in Redis but no reservation exists | Reconciliation job compares Redis stock with DB counts every minute and returns orphaned units. Or use a Redis Stream written in the same Lua script as the outbox, and a consumer that moves it to Kafka. |
| Payment provider outage | Users cannot pay; holds expire | Extend all hold expiries by the outage duration (a feature flag). Show a clear banner. |
| Database overload | Checkout slow | Checkout and order writes are only a few thousand per minute; protect with connection limits and queueing. Normal checkout is on separate pools. |
| Clock differences between servers | Sale opens early on some servers | Use one authoritative `status` flag in Redis flipped by a scheduler, rather than each server comparing its own clock. |

**Graceful degradation:** if things go badly, the safe failure is "sold out" or "try again", never "you got it" without a real unit. Oversell is worse than undersell, because overselling means cancelling paid orders and angry users.

**Reconciliation after the sale:** run a job that checks `total_units = available_in_redis + HELD + PAID` and that every PAID order has a payment record. Fix and alert on any mismatch.

## 9. Trade-offs and alternatives

| Decision | Choice | Alternative | Why |
|---|---|---|---|
| Inventory gate | Redis Lua script | DB row lock | DB row lock cannot handle 1 lakh writes/s on one row |
| Durable write | Async via Kafka | Sync DB insert in request | Async keeps the hot path fast; only 10k rows anyway |
| Herd control | Waiting room | Pure race / lottery | Waiting room keeps order and caps load; lottery is fairer but changes UX |
| Stock display | Vague hint, cached | Exact live count | Exact count needs a hot read per page view |
| Hold time | 10 min + grace | Pay immediately, no hold | Hold allows UPI flow; no-hold oversells or punishes slow payers |
| Isolation | Separate cluster for sale | Shared infra | Protect the rest of the site |
| Expiry | DB polling every 5 s | Delayed queue | Simple, small data, easy to reason about |

## 10. Follow-up questions

**1. What if the item has 1 crore units instead of 10,000, for example a ₹1 deal on a cheap item?**
Then stock is not scarce, and the bottleneck is checkout and payment throughput, not inventory. Bucket the stock across many Redis shards, and focus on scaling checkout, payment and order writing. The waiting room rate becomes "what can payment handle".

**2. How do you show "Only 23 left" accurately?**
You do not need perfect accuracy. A background job reads Redis stock every second and writes it to a cached key that the CDN or API returns. Two-second staleness is acceptable. If the number is close to 0, show "Few left" instead of a number, so you never show "3 left" when it is already 0.

**3. How do you handle a user clicking "Buy" five times quickly?**
Client disables the button after the first click. The gateway rate limits per user. The idempotency key makes retries return the same reservation. The Lua script's user set blocks a second reservation. The DB unique index is the final guard.

**4. Can you do this without Redis?**
Yes, with careful design. Pre-create 10,000 rows in a `units` table, each with status `FREE`. Reserve with `UPDATE units SET status='HELD', user_id=? WHERE sale_id=? AND status='FREE' LIMIT 1` using `SKIP LOCKED` in PostgreSQL or MySQL 8, so concurrent transactions grab different rows instead of waiting on one. This spreads locks across rows. It handles thousands per second, not lakhs, so you still need the waiting room in front.

**5. What happens if Redis and MySQL disagree?**
MySQL is the source of truth for reservations and orders. Redis is a cache of "how many are left". The reconciliation job resets Redis from MySQL. During the sale, if Redis says fewer are left than reality, we undersell a little and the waitlist picks it up. If Redis says more, the DB unique constraint and the final confirmation step catch it, and we must never confirm more orders than total units. Add a final check in the order service: count PAID orders for the sale under a lock before confirming the last few.

**6. How would you test this before the real day?**
Load test in a production-like environment with recorded traffic shapes, at 1.5 to 2 times the expected peak. Run game days: kill a Redis primary during the test, slow down the payment mock, and check that no oversell happens. Verify with the reconciliation query after each run.

**7. How do you open the sale at exactly 12:00 for everyone?**
A scheduler flips `sale:X:status` from `UPCOMING` to `LIVE` in Redis at 12:00:00 IST. Servers check that flag (cached locally for 200 ms) rather than their own clocks. Clients use `serverTime` from the API to show the countdown, not the phone clock.

**8. How do you handle a waitlist?**
Users who got "sold out" can join a waitlist (a Redis list or a DB table ordered by time). When the expiry worker returns a unit, it pops the next waitlisted user and creates a reservation for them, then sends a push notification: "A unit is available, pay in 10 minutes".

## 11. Common mistakes

- Using `SELECT stock` then `UPDATE stock` in the application. This is a race condition and oversells.
- Putting the inventory decrement in the main database on a single row and calling it done. It is correct but will not survive the spike.
- Forgetting that holds expire, or expiring holds without handling the payment-arrives-late race.
- Showing an exact live stock count to every viewer, which turns page views into hot-key reads.
- Relying on autoscaling to react in time. Spikes are seconds long; you must pre-scale.
- Strict per-IP limits that block real users behind mobile carrier NAT.
- Not isolating the sale from the rest of the site, so one product takes down all checkout.
- Treating "Redis said OK" as the final word without any reconciliation with the durable store.
- Ignoring idempotency on the buy and pay calls.

## 12. How to run the 45 minutes

| Minutes | What to do |
|---|---|
| 0 to 5 | Clarify: units, crowd size, per-user limit, hold time, payment methods, fixed start time. State out of scope. |
| 5 to 10 | Estimates: page reads per second, buy requests per second, successful reservations. Point out that 99% of requests must get a cheap "no". |
| 10 to 14 | APIs: sale details, reserve, checkout, status. Mention idempotency keys. |
| 14 to 18 | Data model: Redis keys for the gate, SQL tables for record. Explain why the split. |
| 18 to 26 | Architecture diagram and the buy flow end to end, including Kafka to DB and the payment flow. |
| 26 to 36 | Deep dives: Lua script for no oversell (5 minutes), waiting room (3 minutes), expiry vs payment race (2 minutes). |
| 36 to 41 | Scaling, isolation, bots, failure of Redis and reconciliation. |
| 41 to 45 | Trade-offs table out loud, then invite follow-ups. |

If the interviewer pushes in one direction early (for example bots), follow them. Keep the oversell guarantee as the thread that ties everything together.

## Practise it

1. Draw the architecture from memory in 5 minutes. Check that you included: CDN, gateway rate limit, waiting room, Redis gate, Kafka, DB, expiry worker, payment.
2. Write the Lua script on paper without looking. Then explain why both keys need the same hash tag.
3. Explain the payment-vs-expiry race to a friend in under 2 minutes, using the two conditional `UPDATE` statements.
4. Redo the estimates with different numbers: 50 lakh waiting users, 1,000 units, 5-minute holds. What changes?
5. Answer out loud: "Your Redis primary dies at 12:00:03. Walk me through what happens." Time yourself; aim for 90 seconds.
6. Do a full 45-minute mock with a friend playing the interviewer. Ask them to interrupt with "what about bots?" at minute 20.
