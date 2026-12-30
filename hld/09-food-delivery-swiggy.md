# 09 · Food delivery (Swiggy, Zomato)

**Asked at:** Swiggy, Zomato, Uber Eats, DoorDash, Zepto, Flipkart, Amazon · **Level:** SDE-2 · **Time:** 45 to 60 minutes

## What the interviewer is looking for

Food delivery looks like "an e-commerce app plus maps", but it is really three systems tied together:

1. A **read-heavy discovery system**: "show me restaurants near me that are open and deliver here in under 40 minutes".
2. A **transactional order system**: cart, payment and order state that must never be lost or double-charged.
3. A **real-time logistics system**: finding a delivery partner, tracking their location, and predicting arrival times.

At SDE-2 level, the interviewer wants to see that you:

- Split these three parts cleanly, and pick different storage and consistency for each.
- Model the order as a **state machine** and handle the messy transitions (restaurant rejects, partner cancels, payment pending).
- Know how to do **geo queries** (geohash, S2 or H3 cells) without scanning every restaurant.
- Think about **peaks**: lunch (12:30 to 14:00) and dinner (19:30 to 22:00) in Indian cities, IPL final nights, New Year's Eve.
- Talk about failure: what happens if the payment gateway times out, or a rider's phone goes offline mid-delivery.

You don't need to design the ML for ETA prediction or rider assignment in detail. You do need to show where it plugs in.

## 1. Clarify requirements

### Questions to ask

- Which actors are in scope? Customer, restaurant, delivery partner (rider), and ops? Usually all three apps, with the customer flow as the focus.
- Do we handle payments ourselves or use a gateway like Razorpay or Juspay? (Assume a gateway.)
- Is it one city or national? (National, with many cities.)
- Do we need live rider tracking on a map? (Yes.)
- Do we need scheduled orders, group orders, grocery (Instamart-style)? (Out of scope.)
- Is search by dish name needed or only by restaurant? (Both, but basic.)

### Functional requirements

1. Customer sees restaurants near their delivery address, filtered by open status, deliverability and cuisine.
2. Customer views a menu, adds items to a cart, and places an order with online payment or cash on delivery.
3. Restaurant receives the order, accepts or rejects it, and marks it "food ready".
4. The system assigns a nearby delivery partner, who picks up and delivers.
5. Customer tracks order status and the rider's live location, with an ETA.
6. Notifications at each step (push, SMS fallback).
7. Ratings after delivery.

### Non-functional requirements

| Property | Target | Why |
|---|---|---|
| Availability | 99.95% for ordering and browsing | Lost orders mean lost money and hungry customers |
| Browse latency | p99 under 200 ms for the restaurant list | Discovery must feel instant |
| Order placement | p99 under 1 s (excluding payment redirect) | |
| Consistency | Strong for orders and payments, eventual for listings, ratings and location | Never lose or duplicate an order; a slightly stale rating is fine |
| Location freshness | Rider location on the customer map within about 5 seconds | |
| Durability | No order lost once confirmed | |

### Out of scope

Restaurant onboarding and KYC, promotions engine internals, ML model training, rider payouts, customer support tooling. Mention them in one line so the interviewer knows you know they exist.

## 2. Back-of-the-envelope estimates

All numbers below are **assumptions** for a large Indian food delivery platform, not real company figures.

**Users and orders**

- Monthly active users: 5 crore (50 million).
- Orders per day: 30 lakh (3 million).
- Restaurants: 3 lakh (300,000) listed.
- Delivery partners online at peak: 2 lakh (200,000).

**Order QPS**

- Average: 3,000,000 / 86,400 ≈ 35 orders per second.
- Food is very peaky. Assume about 30% of daily orders land in the two-hour dinner window: 900,000 / 7,200 s ≈ 125 per second. Add a 3x spike factor for special events: **peak about 400 orders per second**.

**Browse QPS**

- Assume each order comes after about 20 browse calls (home feed, menu views, search, cart updates), and 4 people browse for every 1 who orders.
- Daily browse calls: 3M × 20 × 4 = 240 million per day ≈ 2,800 per second average.
- Peak with the same dinner skew and spike factor: roughly **30,000 to 40,000 read QPS**.

**Rider location updates**

- 2 lakh online riders, each sending a GPS ping every 4 seconds: 200,000 / 4 = **50,000 writes per second**. This is the highest write volume in the whole system, higher than orders by two orders of magnitude.

**Storage**

- Order record with items, addresses and state history: about 5 KB.
- 3M × 5 KB = 15 GB per day ≈ 5.5 TB per year. Easily handled by a sharded relational database, with older orders moved to cheaper storage.
- Menus: 3 lakh restaurants × 100 items × 1 KB ≈ 30 GB. Small enough to cache heavily.
- Location history: 50,000 pings/s × 50 bytes × 86,400 ≈ 216 GB per day. Keep the latest location in memory; push history to cheap columnar storage for ETA model training.

**Bandwidth**

- Restaurant list response of about 20 KB × 3,000 QPS ≈ 60 MB/s average. Images come from a CDN, so they don't hit our servers.

The key takeaways to say out loud: orders are low QPS but must be correct; browsing is high QPS but can be stale; location is very high write QPS but each value is disposable.

## 3. API design

REST for the apps, with a WebSocket or server-sent events (SSE) channel for live tracking. All write calls take an `Idempotency-Key` header so retries over flaky mobile networks don't create duplicate orders.

**Discovery**

```http
GET /v1/restaurants?lat=12.9352&lng=77.6245&cuisine=biryani&sort=eta&cursor=abc
→ 200
{
  "restaurants": [
    { "id": "r_123", "name": "Biryani House", "rating": 4.4,
      "eta_minutes": 32, "cost_for_two": 600, "is_open": true,
      "image_url": "https://cdn.../r_123.jpg" }
  ],
  "next_cursor": "def"
}

GET /v1/restaurants/{id}/menu
→ 200 { "restaurant_id": "r_123", "version": 87, "categories": [ { "name": "Biryani", "items": [ { "id": "i_9", "name": "Chicken Biryani", "price": 320, "in_stock": true } ] } ] }
```

**Cart and order**

```http
POST /v1/cart            { "restaurant_id": "r_123", "items": [{ "item_id": "i_9", "qty": 2 }] }
→ 200 { "cart_id": "c_77", "subtotal": 640, "delivery_fee": 30, "taxes": 34, "total": 704 }

POST /v1/orders
Idempotency-Key: 6f1c...
{ "cart_id": "c_77", "address_id": "a_5", "payment_method": "UPI" }
→ 201 { "order_id": "o_9001", "status": "PAYMENT_PENDING", "payment": { "redirect_url": "upi://pay?..." } }

GET /v1/orders/{id}
→ 200 { "order_id": "o_9001", "status": "OUT_FOR_DELIVERY", "eta_minutes": 12, "rider": { "name": "Ravi", "phone_masked": "..." } }

GET /v1/orders/{id}/track   (WebSocket or SSE)
→ stream of { "lat": 12.93, "lng": 77.62, "status": "OUT_FOR_DELIVERY", "eta_minutes": 11, "ts": 1734950000 }
```

**Restaurant app**

```http
POST /v1/restaurant/orders/{id}/accept   { "prep_time_minutes": 15 }
POST /v1/restaurant/orders/{id}/reject   { "reason": "ITEM_OUT_OF_STOCK" }
POST /v1/restaurant/orders/{id}/ready
PATCH /v1/restaurant/items/{item_id}     { "in_stock": false }
```

**Rider app**

```http
POST /v1/rider/location   { "lat": 12.93, "lng": 77.62, "speed": 6.2, "ts": 1734950000 }   (batched every 4 s)
POST /v1/rider/offers/{offer_id}/accept
POST /v1/rider/orders/{id}/picked-up
POST /v1/rider/orders/{id}/delivered   { "otp": "4821" }
```

## 4. Data model

Different data, different stores. Say this explicitly; it is one of the main signals the interviewer is checking.

**Orders: PostgreSQL (or MySQL), sharded by `order_id` or by city**

Orders need transactions, strong consistency and flexible queries for support and finance. A relational database is the safe choice.

```text
orders
  order_id        BIGINT PK        -- Snowflake-style ID, time-sortable
  customer_id     BIGINT  (index)
  restaurant_id   BIGINT  (index)
  rider_id        BIGINT  NULL (index)
  city_id         INT
  status          VARCHAR          -- see state machine
  version         INT              -- for optimistic locking
  subtotal, fees, taxes, total  DECIMAL
  payment_id      VARCHAR NULL
  address_json    JSONB            -- snapshot, not a foreign key
  created_at, updated_at

order_items
  order_id, item_id, name_snapshot, price_snapshot, qty

order_events      -- append-only history of state changes
  order_id, seq, from_status, to_status, actor, ts, payload_json

idempotency_keys
  key PK, customer_id, order_id, response_json, created_at  (TTL 24 h)
```

Note the **snapshots**: the item name, price and address are copied into the order. If the restaurant changes the price of biryani tomorrow, yesterday's bill must not change.

**Restaurants and menus: a document store (MongoDB, DynamoDB) or Postgres + cache**

Menus are nested and read far more than written. Store a menu as one document per restaurant with a `version`. Put it behind Redis and a CDN-style edge cache with short TTLs.

**Discovery index: Elasticsearch or OpenSearch**

Holds restaurant documents with `location` (geo_point), `geo_cell` (H3 index), cuisines, rating, open hours, average prep time. This powers the "restaurants near me" and dish search.

**Live rider locations: Redis**

```text
rider:loc:{rider_id}  → { lat, lng, ts, status }       TTL 30 s
cell:{h3_res8}:idle   → SET of rider_ids currently idle in that cell
```

The TTL means a rider whose phone dies simply disappears from the available pool after 30 seconds.

**Location history and analytics: Kafka → object storage (S3) → a warehouse**

Used for ETA training, disputes and fraud checks.

## 5. High-level architecture

```mermaid
flowchart LR
  subgraph Clients
    CA[Customer app]
    RA[Restaurant app]
    DA[Rider app]
  end

  CA --> GW[API gateway<br/>auth, rate limit]
  RA --> GW
  DA --> GW

  GW --> DS[Discovery service]
  GW --> MS[Menu service]
  GW --> CS[Cart service]
  GW --> OS[Order service]
  GW --> LS[Location ingest]
  GW --> TS[Tracking service<br/>WebSocket/SSE]

  DS --> ES[(Elasticsearch<br/>geo index)]
  DS --> ETA[ETA service]
  MS --> MC[(Redis menu cache)]
  MS --> MDB[(Menu DB)]
  CS --> CR[(Redis carts)]
  OS --> ODB[(Orders Postgres<br/>sharded)]
  OS --> PAY[Payment service]
  PAY --> PG[Payment gateway<br/>Razorpay/Juspay]

  OS -- order events --> K[(Kafka)]
  K --> DISP[Dispatch service]
  K --> NOTIF[Notification service]
  K --> AN[Analytics]

  LS --> RL[(Redis live locations)]
  LS --> K
  DISP --> RL
  DISP --> ETA
  TS --> RL
  TS --> K
```

### Flow 1: Browse restaurants

1. App sends `lat, lng` to the discovery service.
2. Discovery converts the point to an H3 cell and asks Elasticsearch for restaurants whose delivery area covers that cell, are open now and match filters.
3. For the top 50 or so candidates it asks the ETA service for a delivery estimate (often precomputed per cell pair and cached).
4. It ranks (distance, ETA, rating, personalisation, ads) and returns a page. Results for a cell and filter combination can be cached for 30 to 60 seconds, since thousands of people in the same neighbourhood ask the same question.

### Flow 2: Place an order

1. Customer taps "Pay". The order service checks the idempotency key, re-prices the cart (never trust prices from the client), confirms items are in stock and the restaurant is open.
2. It writes the order as `PAYMENT_PENDING` in Postgres, plus an outbox row, in one transaction.
3. It creates a payment intent with the gateway and returns a redirect or UPI intent to the app.
4. The gateway calls our webhook when payment succeeds. The order moves to `PLACED`, and an `OrderPlaced` event goes to Kafka via the outbox.
5. The restaurant app receives it (push plus a persistent connection; many restaurants also have a tablet that rings loudly).

### Flow 3: Dispatch and delivery

1. On `OrderAccepted` (with prep time), dispatch decides **when** to look for a rider. If prep is 20 minutes and a rider is 5 minutes away, assigning immediately wastes the rider's time standing at the restaurant.
2. Dispatch finds idle riders in nearby H3 cells from Redis, scores them, and sends an offer to the best one with a 30-second timeout.
3. Rider accepts, picks up, delivers with an OTP. Each step emits an event; the order service updates status; notifications go out.

### Flow 4: Live tracking

1. Rider app batches GPS points and posts every 4 seconds to location ingest.
2. Ingest writes the latest point to Redis and publishes it to a Kafka topic partitioned by `rider_id`.
3. The tracking service holds the customer's WebSocket. It subscribes to updates for the rider assigned to that order and pushes them down, along with a refreshed ETA.

## 6. Deep dives

### Deep dive 1: The order state machine

The order is the heart of the system. Draw it.

```mermaid
stateDiagram-v2
  [*] --> PAYMENT_PENDING
  PAYMENT_PENDING --> PLACED: payment success / COD
  PAYMENT_PENDING --> CANCELLED: payment failed or timed out
  PLACED --> ACCEPTED: restaurant accepts
  PLACED --> CANCELLED: restaurant rejects or no response in 3 min (refund)
  ACCEPTED --> RIDER_ASSIGNED
  RIDER_ASSIGNED --> ACCEPTED: rider cancels (re-dispatch)
  RIDER_ASSIGNED --> FOOD_READY
  ACCEPTED --> FOOD_READY
  FOOD_READY --> PICKED_UP
  PICKED_UP --> DELIVERED
  DELIVERED --> [*]
  CANCELLED --> [*]
```

Rules that make this safe:

- **Transitions are guarded.** Every update is `UPDATE orders SET status = 'PICKED_UP', version = version + 1 WHERE order_id = ? AND status IN ('FOOD_READY','RIDER_ASSIGNED') AND version = ?`. If zero rows change, someone else moved the order first; re-read and decide. This is optimistic locking.
- **Events are written with the state change.** Use the **transactional outbox pattern**: write the order row and an `outbox` row in the same transaction; a separate relay publishes outbox rows to Kafka. This avoids the classic bug where the DB commit succeeds but the Kafka publish fails (or the other way round), and the restaurant never hears about a paid order.
- **Timeouts are first-class.** A scheduler (or delayed messages) checks "PLACED for more than 3 minutes with no accept". The system then auto-calls the restaurant through an IVR, and if that fails, cancels and refunds. A food system without timeouts leaves customers staring at "Waiting for restaurant" forever.

### Deep dive 2: "Restaurants near me": geo indexing

Naive approach: compute the distance from the user to all 3 lakh restaurants. Far too slow at 30,000 QPS.

Options:

| Option | How it works | Fit |
|---|---|---|
| Geohash | Encode lat/lng into a string; nearby points share prefixes | Simple, works in any DB with prefix index; edge effects at cell borders, so query the 8 neighbours too |
| Quadtree | Split the map recursively where density is high | Good for in-memory services; harder to shard |
| Uber H3 / Google S2 | Hierarchical hexagons or cells with stable integer IDs | Even neighbour distances (hexagons), great for "ring of cells" queries; widely used in logistics |
| Elasticsearch geo_distance | Built-in BKD tree index | Easy and fast enough at this scale, plus full-text search |

Important nuance: the real question is not "restaurants within 5 km". It is "restaurants **whose delivery zone includes my address**". Restaurants have custom delivery polygons (a river or a highway can make a place 2 km away undeliverable). A clean approach:

- Precompute, for each restaurant, the set of H3 cells (resolution 8, about 0.7 km² each) it serves.
- Build an inverted index: `cell → [restaurant_ids]`. About 3 lakh restaurants × perhaps 50 cells each = 1.5 crore entries. Fits in memory easily.
- A browse request maps the user to one cell, fetches the candidate list in one lookup, then filters by open status and ranks.

What I'd choose: Elasticsearch for search and filtering, with an H3 `serviceable_cells` field per restaurant, and a Redis cache in front keyed by `cell + filters`.

### Deep dive 3: Dispatch: matching orders to riders

This is where the business makes or loses money. Talk in layers.

**Finding candidates.** Use the order's restaurant cell and its 1-ring and 2-ring neighbours. Read idle riders from `cell:{id}:idle` sets in Redis. If too few, widen the ring.

**Scoring.** For each candidate, estimate time to reach the restaurant (road distance, not straight-line), their current load (a rider can carry 2 orders from the same restaurant), acceptance history and fairness (riders who have waited longest get priority, which matters for earnings).

**Timing.** Ideal arrival at the restaurant is just when the food is ready. So dispatch starts searching at `ready_time − travel_time − buffer`.

**Greedy vs batched.** Greedy (assign each order the moment it is ready) is simple but leads to bad global choices: the closest rider for order A might have been the only option for order B. Batched matching collects orders and riders in a zone every 10 to 30 seconds and solves an assignment problem (Hungarian algorithm or a min-cost flow). Better results, slightly more latency. Most large platforms use batching in dense areas.

**Concurrency.** Two dispatch workers must not offer the same rider two different orders. Partition dispatch by **zone** (a cluster of cells), so one worker owns a zone at a time. A rider's state change uses a Redis atomic operation: `SET rider:{id}:lock order_id NX EX 40`. Offer expiry is 30 s; if no reply, release the lock and try the next rider.

### Deep dive 4: Location ingest and tracking at 50,000 writes per second

- **Don't write each ping to Postgres.** Write the latest location to Redis (overwrite, no history) and append the raw stream to Kafka for history.
- **Batch on the device.** Send 2 or 3 points every 4 to 5 seconds instead of one per second. Saves battery and connections.
- **Move riders between cells.** When a rider's H3 cell changes, remove them from the old cell set and add them to the new one in a single Redis `MULTI` block or a Lua script.
- **Fan-out to customers is small.** Each rider location is watched by at most 1 or 2 customers (their current orders). The tracking service subscribes per active order. 2 lakh active tracking sessions across, say, 20 WebSocket servers is 10,000 connections each, which is comfortable.
- **Smoothing.** GPS in dense Indian cities jumps around. Snap points to roads (map matching) before showing them, or the rider will appear to drive through buildings.

## 7. Scaling and bottlenecks

- **Caching.** Menus (versioned, cache until version changes), restaurant list per cell (30 to 60 s TTL), ETA per cell pair (1 to 5 minutes). Item stock changes invalidate the menu cache for that restaurant only.
- **Sharding orders.** Shard by `order_id` (hash) for even load. Add a secondary index table or a search index for "orders by customer" and "orders by restaurant". Sharding by city is tempting, but Bengaluru and Mumbai would be much hotter than smaller cities.
- **Hot keys.** A famous biryani place during Ramzan, or a restaurant running a ₹1 deal, gets a flood of menu reads. Menu reads are served from local in-process cache (a few seconds TTL) on each discovery node, on top of Redis, so one Redis shard doesn't melt.
- **Queues to absorb spikes.** Kafka between the order service and dispatch, notifications and analytics. If notifications fall behind during an IPL final, orders still get placed.
- **Read replicas.** Order history pages and support tools read from replicas; only the order service writes to primaries.
- **Per-city isolation.** Deploy dispatch per region so a bug in one city's matching doesn't affect others. This is also a natural blast-radius limit.
- **Load shedding.** At extreme peaks, a platform can temporarily turn off low-priority features (recommendations, "people also ordered") and even mark distant restaurants as unavailable to protect delivery times.

## 8. Reliability and failure handling

| What breaks | Impact | Handling |
|---|---|---|
| Payment gateway times out | Customer charged but order unknown | Keep order `PAYMENT_PENDING`; webhook plus a reconciliation job polls the gateway's status API every minute; idempotent transition to `PLACED` or auto-refund |
| Customer retries "Place order" on a slow network | Duplicate orders | Idempotency key table; second request returns the first response |
| Restaurant tablet offline | Order never accepted | Timeout → automatic IVR call → ops alert → cancel and refund |
| Rider phone dies mid-delivery | Customer sees a frozen map | Redis TTL removes rider from pool; tracking shows "last seen 2 min ago"; ops calls rider; reassign if needed |
| Kafka lag | Late notifications, late dispatch | Monitor consumer lag; dispatch has priority consumer group; scale partitions |
| A Redis node fails | Lose live locations for some riders | Riders resend every 4 s, so the state rebuilds itself within seconds; use Redis replicas with automatic failover |
| Elasticsearch cluster slow | Browse degraded | Serve cached cell results; fall back to a simple "popular in your area" list |
| Whole region down | City cannot order | Active-passive across two regions for order DB; DNS failover; accept a few minutes of RPO for non-critical data, zero for confirmed orders via synchronous replication within region |

Graceful degradation order: keep ordering and payments alive first, then dispatch, then live tracking, then recommendations and ratings.

## 9. Trade-offs and alternatives

| Decision | Option chosen | Alternative | Why |
|---|---|---|---|
| Order store | Sharded Postgres | DynamoDB / Cassandra | Need transactions and guarded state updates; QPS is modest |
| Geo search | Elasticsearch + H3 cells | PostGIS, custom quadtree | Combines search, filters and geo; PostGIS is fine for smaller scale |
| Live location | Redis, latest value only | Write every ping to DB | Values are disposable; 50k writes/s is cheap in Redis |
| Event delivery | Outbox + Kafka | Publish directly after commit | Avoids lost or phantom events |
| Dispatch | Batched matching per zone | Greedy nearest rider | Better global efficiency; small latency cost |
| Tracking push | WebSocket / SSE | Client polling every 5 s | Polling is simpler and acceptable as a fallback; push uses fewer requests |
| Consistency for listings | Eventual (30–60 s) | Strong | Users tolerate a slightly stale rating; they don't tolerate slow pages |

## 10. Follow-up questions

**Q1. How do you calculate the ETA shown on the restaurant card?**
ETA = time for a rider to reach the restaurant + prep time + travel time to the customer. Prep time comes from the restaurant's history (by hour and day). Travel time comes from a road-network model plus live traffic. In practice it is an ML model trained on past deliveries, served from a low-latency service, with results cached per (restaurant cell, customer cell) pair for a few minutes. Show a range ("30–35 min") because a point estimate sets the wrong expectation.

**Q2. A restaurant marks an item out of stock while a customer is checking out. What happens?**
The order service re-validates stock at placement. If an item is now unavailable, it returns a 409 with the changed cart and the app asks the customer to confirm. If the restaurant discovers it after accepting, it can call the "item unavailable" flow: partial refund or a substitute, with customer consent.

**Q3. How do you prevent double charging?**
Idempotency keys on our order API, plus idempotency keys on payment intents with the gateway, plus a unique constraint on `payment_id` per order. Webhooks may arrive more than once, so the handler only moves `PAYMENT_PENDING → PLACED` once (guarded update). A daily reconciliation compares gateway settlement reports with our orders.

**Q4. How would you support a rider carrying two orders at once (batching)?**
Dispatch considers orders from the same or nearby restaurants going in similar directions. The cost function adds the detour for the first customer. Limit to 2 orders and a maximum extra delay, say 8 minutes, for the first customer. The data model already supports it: `rider_id` lives on each order, and the rider has a list of active orders.

**Q5. How do you handle surge pricing or rain?**
A surge service computes demand (orders per cell) and supply (idle riders per cell) every minute from Kafka streams. When the ratio crosses a threshold, it adds a surge fee and can increase rider incentives. It can also shrink delivery radius so riders don't travel far in rain.

**Q6. How do you scale the WebSocket tracking service?**
Stateless servers behind a load balancer that supports sticky connections. Each server subscribes to a pub/sub channel per active order (Redis pub/sub or a Kafka consumer that filters by order). If a server dies, clients reconnect to another and fetch the latest state via `GET /orders/{id}` before resuming the stream.

**Q7. How do you search for "paneer butter masala" across restaurants?**
Index menu items in Elasticsearch with the restaurant's serviceable cells. Query: match on item name (with synonyms and Hinglish spelling variants like "panner"), filter by the user's cell, then group by restaurant. Re-index when menus change via a change-data-capture stream.

**Q8. What metrics would you watch on a busy night?**
Orders per minute vs forecast, payment success rate, restaurant acceptance time, time to assign a rider, percentage of orders delivered after the promised ETA, Kafka consumer lag, and p99 latency of browse and place-order APIs.

## 11. Common mistakes

- Treating it as one big CRUD app with one database. The three workloads (browse, order, location) need different stores.
- Writing every GPS ping into the main database.
- Searching restaurants by straight-line radius and ignoring delivery zones.
- Not drawing the order state machine, or ignoring cancellations and timeouts.
- Publishing to Kafka after a DB commit without an outbox, and never mentioning the "dual write" problem.
- Trusting prices from the client.
- Assigning a rider at the moment of order, so they wait 20 minutes at the restaurant.
- Forgetting idempotency on mobile networks that retry.
- Spending 20 minutes on ML ranking and never reaching dispatch.

## 12. How to run the 45 minutes

| Minutes | What to do |
|---|---|
| 0–5 | Clarify actors, scope, scale. Write the functional and non-functional lists. Agree that live tracking and dispatch are in scope. |
| 5–10 | Estimates: orders per second (average, peak), browse QPS, location writes per second. State the "three workloads" insight. |
| 10–15 | APIs for browse, place order, restaurant accept, rider location, tracking. Mention idempotency keys. |
| 15–20 | Data model: orders in Postgres with snapshots, menus cached, Elasticsearch geo index, Redis live locations. |
| 20–28 | Architecture diagram and the four flows (browse, order, dispatch, tracking). |
| 28–40 | Deep dives: order state machine with outbox, geo indexing with H3, dispatch. Pick the one the interviewer leans towards. |
| 40–45 | Scaling, failures (payment timeout, rider offline), trade-offs. Leave room for follow-ups. |

## Practise it

1. Set a 45-minute timer and design it on paper or Excalidraw without looking at this file. Then compare section by section.
2. Redo the estimates with different assumptions (1 crore orders per day, location ping every 2 seconds) and see which part becomes the bottleneck.
3. Draw the order state machine from memory and list every transition that needs a timeout.
4. Explain the outbox pattern out loud in under 60 seconds, as if to a junior engineer.
5. Pair with a friend: they play interviewer and push on one deep dive ("what if two dispatchers pick the same rider?"). Practise answering with options, a trade-off and a choice.
6. Variation drill: change the problem to grocery delivery in 10 minutes (Blinkit, Zepto). What changes? (Dark stores replace restaurants, inventory becomes strongly consistent, delivery radius shrinks to about 2 km, prep time becomes picking time.)
