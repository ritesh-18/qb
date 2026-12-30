# 01 · URL shortener (TinyURL, bit.ly)

**Asked at:** Amazon, Microsoft, Flipkart, Paytm, startups (a very common warm-up design) · **Level:** SDE-2 · **Time:** 45 to 60 minutes

---

## What the interviewer is looking for

The URL shortener looks easy, which is exactly why it's asked. Everyone can draw "client → server → database" in two minutes. What separates an SDE-2 answer:

- **ID generation done properly.** How do you make short, unique codes across many servers without collisions and without a single bottleneck?
- **Read-heavy thinking.** Redirects outnumber creations by 100 to 1 or more. Caching and the redirect latency matter most.
- **Correct HTTP details.** 301 vs 302 redirects, and what each means for analytics.
- **Estimates that drive decisions.** How long should codes be? How much storage over 5 years?
- **Handling abuse.** Spam and phishing links, custom aliases, expiry.

A story to keep in mind: a well-known shortener once had to deal with its short links being used in phishing SMS campaigns. The links were valid, the system was "working", and yet the product was being harmed. Interviewers like candidates who remember that a short link hides the destination, which makes abuse checks part of the core design, not an add-on.

---

## 1. Clarify requirements

### Questions to ask

1. Is this a public service like bit.ly, or internal (say, for a company's SMS campaigns)?
2. How many new links a day? How many clicks?
3. Can users choose a custom alias (`sho.rt/diwali-sale`)?
4. Do links expire? Can a user delete or edit the destination?
5. Do we need click analytics (count, country, device, referrer)?
6. How short should the code be? Any restrictions on characters?
7. Is it OK if a new link takes a second or two to work everywhere?

### Functional requirements (agreed)

- Given a long URL, return a short URL (for example `https://sho.rt/aZ3kP9q`).
- Visiting the short URL redirects to the long URL.
- Optional custom alias.
- Optional expiry time.
- Basic analytics: total clicks per link, and clicks by day, country and device.

### Non-functional requirements

- **Scale**: 10 crore (100 million) new links per month, 100:1 read to write ratio (assumption, confirm with interviewer).
- **Latency**: redirect p99 under 50 ms server-side. Users notice a slow redirect.
- **Availability**: 99.99% for redirects. A broken short link in a printed ad or SMS can't be fixed.
- **Durability**: once created, a link must never be lost.
- **Consistency**: a newly created link should work within about a second. Analytics can lag by minutes.
- **Codes should not be guessable in sequence**, so people can't easily enumerate everyone's links.

### Out of scope

- User accounts and billing (assume an auth service gives a `user_id`).
- Link-in-bio pages, QR code design, A/B testing.

---

## 2. Back-of-the-envelope estimates

All numbers here are assumptions to agree with the interviewer.

**Writes (new links)**

- 10 crore (100 million) per month.
- Per second: 100,000,000 ÷ (30 × 86,400) = 100,000,000 ÷ 2,592,000 ≈ **40 writes per second** average.
- Peak (say 5x for campaign bursts): about **200 writes per second**. This is tiny.

**Reads (redirects)**

- 100:1 ratio → 1,000 crore (10 billion) redirects per month.
- Per second: 40 × 100 = **4,000 redirects per second** average.
- Peak (say 5x, a viral link or a big sale SMS blast): **20,000 redirects per second**.

**Storage**

- Each record: short code (7 bytes), long URL (average 200 bytes, allow up to 2 KB), user ID (8), created and expiry timestamps (16), a few flags. Round to **about 500 bytes per row** including index overhead.
- Per year: 100 million × 12 = 120 crore (1.2 billion) links.
- 1.2 billion × 500 bytes = 600 GB per year.
- 5 years: about **3 TB**. With 3 replicas, about 9 TB. That's modest; a few database nodes can hold it.

**Analytics events**

- 10 billion clicks per month, each event about 100 bytes = 1 TB per month raw. This goes to a separate analytics store, not the main database. Raw events can be kept for 90 days and then only aggregates kept.

**Bandwidth**

- A redirect response is tiny (headers only, about 500 bytes). 20,000 × 500 bytes = 10 MB/s at peak. Not a concern.

**Code length**

Using base62 (a to z, A to Z, 0 to 9, that is 62 characters):

| Length | Possible codes |
|---|---|
| 6 | 62^6 ≈ 5,680 crore (56.8 billion) |
| 7 | 62^7 ≈ 3.5 lakh crore (3.5 trillion) |

We need about 6 billion codes over 5 years. 6 characters (56.8 billion) would technically fit, but random generation gets more collisions as the space fills, so **7 characters** gives a big safety margin. Say this reasoning out loud; it's the most common estimation question in this design.

**What the numbers tell us**

- Writes are easy. One database primary could handle them.
- Reads at 20,000 per second need a cache in front of the database.
- Storage is small enough that sharding is about future growth and availability, not current need.

---

## 3. API design

### Create a short link

```
POST /api/v1/links
Authorization: Bearer <token>
Idempotency-Key: 7f9c...   (optional)

{
  "long_url": "https://www.example.com/products/very/long/path?utm_source=sms",
  "custom_alias": "diwali-sale",      // optional
  "expires_at": "2027-01-31T23:59:59+05:30"   // optional
}

201 Created
{
  "code": "diwali-sale",
  "short_url": "https://sho.rt/diwali-sale",
  "long_url": "https://www.example.com/...",
  "expires_at": "2027-01-31T18:29:59Z",
  "created_at": "2026-12-23T06:30:00Z"
}
```

Errors: `409 Conflict` if the alias is taken, `400` for an invalid URL, `422` if the URL is on a blocklist, `429` if the user is rate-limited.

### Redirect

```
GET /{code}

302 Found
Location: https://www.example.com/products/...
Cache-Control: private, max-age=0
```

Returns `404` if not found and `410 Gone` if expired or deleted.

### Get link stats

```
GET /api/v1/links/{code}/stats?from=2026-12-01&to=2026-12-23&group_by=day

200 OK
{
  "code": "diwali-sale",
  "total_clicks": 182340,
  "series": [ { "date": "2026-12-01", "clicks": 4012 }, ... ],
  "top_countries": [ { "country": "IN", "clicks": 170001 }, ... ]
}
```

### Delete or disable a link

```
DELETE /api/v1/links/{code}
204 No Content
```

### 301 vs 302, and why it matters

- **301 Moved Permanently**: browsers and some proxies cache the redirect. The next click may never reach our server. Faster for the user, less load for us, but we **lose analytics** and can't change or disable the link reliably.
- **302 Found** (or 307): not cached by default. Every click hits us. We get accurate analytics and can disable abusive links instantly.

Choice: **302** for a product with analytics and abuse control. Mention that 301 is fine for a pure "save bandwidth" internal shortener.

---

## 4. Data model

### `links` table

| Column | Type | Notes |
|---|---|---|
| `code` | varchar(16) | **Primary key** (7 chars generated, up to 16 for custom aliases) |
| `long_url` | text | Up to 2 KB |
| `user_id` | bigint | Nullable for anonymous |
| `created_at` | timestamp | |
| `expires_at` | timestamp | Nullable |
| `status` | smallint | active, disabled, deleted |
| `is_custom` | boolean | |

Indexes:

- Primary key on `code` (the redirect lookup).
- Secondary index on `(user_id, created_at)` for "my links" pages.

Optional `long_url_hash` column with an index, if we want "same URL from same user returns the same code" (deduplication). Many real shorteners don't dedupe across users, because different users want separate analytics.

### `click_events` (analytics, separate store)

| Field | Notes |
|---|---|
| `code` | |
| `ts` | Event time |
| `country`, `city` | From IP lookup |
| `device`, `os`, `browser` | From user agent |
| `referrer` | |

Daily aggregates table: `(code, date, country, device) → clicks`.

### Database choice

The access pattern is a single key lookup by `code`, and writes are rare. Two good options:

- **A key-value or wide-column store** (DynamoDB, Cassandra): built for simple key lookups at huge scale, easy to shard by `code`, multi-region replication available. Good fit.
- **Postgres or MySQL**: also works. 3 TB over 5 years fits in a few shards. Familiar, has unique constraints (useful for custom aliases).

I'd say: "Either works. I'll pick DynamoDB/Cassandra-style key-value storage keyed by `code` because the only hot query is a point lookup, it scales horizontally without me managing shards, and a conditional write (`put if not exists`) gives me uniqueness for custom aliases." If the interviewer prefers SQL, Postgres sharded by `hash(code)` is equally fine.

Analytics events go to **Kafka**, then to a column store like **ClickHouse** (or BigQuery/Druid) for aggregation queries.

---

## 5. High-level architecture

```mermaid
flowchart LR
    U[User / Browser] --> CDN[CDN / Edge]
    CDN --> LB[Load balancer]
    LB --> RS[Redirect service]
    LB --> WS[Link write service]
    RS --> C[(Redis cache)]
    RS --> DB[(Links DB<br/>key-value, sharded by code)]
    WS --> IDG[ID generator<br/>range allocator]
    WS --> DB
    WS --> SAFE[URL safety check]
    RS -- click event --> K[[Kafka: clicks]]
    K --> AGG[Stream aggregator]
    AGG --> CH[(ClickHouse<br/>analytics)]
    API[Stats API] --> CH
```

### Flow 1: create a link

1. Client calls `POST /api/v1/links`.
2. Write service validates the URL (format, length, scheme is http or https).
3. Safety check: look up the domain in a blocklist and a malware/phishing reputation service. If unsure, create the link in a "pending review" state.
4. If a custom alias is given: conditional insert `put if code not exists`. If it fails, return 409.
5. Otherwise, get the next ID from the local range (see deep dive 1), encode it to a 7-character base62 code, and insert.
6. Optionally write to cache right away (write-through), so the first click is fast.
7. Return the short URL.

### Flow 2: redirect

1. Browser requests `GET /aZ3kP9q`.
2. Redirect service checks Redis for `code → long_url`.
3. On a hit (expected 90%+ of the time for popular links), check expiry and status, return 302.
4. On a miss, read from the database, fill the cache with a TTL, return 302.
5. Asynchronously publish a click event to Kafka (fire and forget, buffered in memory). The redirect must never wait for analytics.

### Flow 3: analytics

1. Aggregator consumes from Kafka, enriches with country (IP lookup) and device (user agent parsing).
2. Writes per-minute or per-day rollups to ClickHouse.
3. Stats API queries ClickHouse.

---

## 6. Deep dives

### Deep dive 1: generating unique short codes

This is the heart of the interview. Go through the options.

**Option A: hash the long URL**

Take MD5 or SHA-256 of the URL, base62-encode it, keep the first 7 characters.

- Pro: same URL gives the same code (natural dedupe).
- Con: collisions. Two different URLs can share the first 7 characters. You must check the database and, on collision, add a salt and retry. As the table fills, retries increase.
- Con: if two users shorten the same URL, they share analytics, which is usually wrong.

**Option B: random code with a collision check**

Generate 7 random base62 characters, try `insert if not exists`, retry on conflict.

- Pro: simple, not guessable, no coordination.
- Con: every write needs a conditional write; collision probability grows with fill. At 6 billion used out of 3.5 trillion, the chance of a collision per attempt is about 0.17%, so retries are rare. This is actually fine at our scale.

**Option C: a counter, encoded in base62**

Use a global counter. ID 125 → base62 "21". Pad or offset to 7 characters.

- Pro: no collisions ever.
- Con: a single counter is a bottleneck and a single point of failure.
- Con: codes are sequential and guessable (`aaaaab`, `aaaaac`...). Anyone can walk through all links.

**Option D: range allocation (counter, but distributed)**

A small coordination service (ZooKeeper, etcd, or a single DB row updated with a transaction) hands out ranges of IDs, for example 1,000,000 at a time. Each write server takes a range and uses it locally from memory.

- Pro: no collisions, no per-write coordination, very fast.
- Con: if a server crashes, the rest of its range is wasted. With 3.5 trillion codes, wasting a few million is irrelevant.
- To avoid guessable codes: pass the ID through a reversible scramble before encoding. For example, multiply by a large odd constant modulo 62^7, or use a small block cipher (format-preserving encryption). The output is still unique (it's a bijection) but looks random.

**Option E: Snowflake-style IDs**

64-bit IDs with timestamp + machine ID + sequence. Unique without coordination, but the IDs are large (they need 11 base62 characters), so codes are longer than we want.

**My choice:** Option D (range allocation plus scrambling) for generated codes, and conditional insert for custom aliases. Mention Option B as a perfectly acceptable simpler alternative at this scale. The interviewer mainly wants to see you reason about collisions, coordination and guessability.

Base62 encoding pseudo-code:

```
ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
encode(n):
  s = ""
  while n > 0: s = ALPHABET[n % 62] + s; n = n // 62
  return s.padStart(7, "0")
```

**Custom alias collision with generated codes.** If a generated code happens to equal someone's custom alias, the insert fails. Two fixes: use the conditional insert for generated codes too (and skip that ID on failure), or reserve a namespace (custom aliases must contain a hyphen or be 8+ characters). The conditional insert is simplest.

### Deep dive 2: making redirects fast and highly available

The redirect is the product. Targets: p99 under 50 ms server-side, 99.99% availability.

- **Cache**: Redis cluster with `code → {long_url, expires_at, status}`. Popularity follows a power law: a small fraction of links get most clicks. Even a cache holding the top 20% of recently used links gives a high hit rate. Size: 20% of a day's active links. If 1 crore (10 million) distinct links are clicked per day, 20% is 20 lakh × 500 bytes = 1 GB. Tiny.
- **TTL**: 24 hours, plus deletion of the key when a link is disabled or edited.
- **Local in-process cache**: for viral links (a link in a cricket-match SMS blast to 5 crore people), a 30-second in-memory LRU cache on each redirect server removes even Redis from the hot path.
- **Negative caching**: cache "not found" for a short time (60 seconds), so bots scanning random codes don't hammer the database.
- **Edge**: the redirect service can run in several regions (Mumbai, Hyderabad, Singapore) with regional caches and replicated databases. DNS-based or anycast routing sends users to the nearest one.
- **CDN caching of redirects**: possible with short `max-age`, but it reduces analytics accuracy and makes disabling slower. Usually skipped, or used only under a DDoS.

### Deep dive 3: analytics without slowing the redirect

- The redirect service writes the click event into an in-memory buffer and returns immediately. A background thread batches events to Kafka every 100 ms or every 500 events.
- If Kafka is down, the buffer fills; we drop events (with a counter metric) rather than slow down redirects. Analytics is allowed to be slightly lossy; redirects are not.
- Stream processors (Flink, Kafka Streams, or a simple consumer) aggregate per `(code, minute)` and write to ClickHouse.
- Total click count per link: increment a counter in Redis for real-time display, reconcile from ClickHouse daily.
- Bot filtering: mark clicks from known bot user agents and data centre IP ranges, so link owners see human clicks.

### Deep dive 4: abuse, expiry and deletion

- **Abuse**: check new URLs against a blocklist and a reputation service (for example, Google Safe Browsing). Rate-limit link creation per user and per IP. Re-scan popular links periodically, because a clean domain can turn malicious later. On a report, disable the link (status flag plus cache delete) within seconds.
- **Interstitial page**: for suspicious or unverified links, show "You're being redirected to example.com" instead of redirecting silently.
- **Expiry**: check `expires_at` on every redirect (it's in the cached value). A background job periodically deletes long-expired rows. Should expired codes be reused? Usually no. Reusing a code can send old QR codes and printed flyers to a stranger's link. With 3.5 trillion codes, there's no need.

---

## 7. Scaling and bottlenecks

| Component | At 10x load | Fix |
|---|---|---|
| Redirect service | 2 lakh redirects/sec | Stateless, add servers behind the load balancer; autoscale on CPU |
| Redis | Hot keys from viral links | Local in-process cache, read replicas for Redis, replicate hot keys |
| Database | Cache misses grow, mostly long tail | Shard by `hash(code)`; read replicas; DynamoDB scales partitions automatically |
| ID allocator | 2,000 writes/sec | Still trivial with ranges of 1 million; a server asks for a new range about every 8 minutes |
| Kafka | 10x click events | Add partitions, partition by `code` |
| ClickHouse | Bigger aggregations | Pre-aggregate in the stream, keep only rollups after 90 days |

**Sharding the links table**: by `hash(code)`, using consistent hashing. A redirect only ever needs one shard. "My links" queries by `user_id` hit all shards; for that, keep a secondary table `user_links(user_id, created_at, code)` sharded by `user_id`. Writes go to both (or the second is filled from CDC).

**Multi-region**: links are write-once, read-many, and almost never updated. This makes them perfect for asynchronous replication across regions. A link created in Mumbai might take a second to reach Singapore. If a user clicks within that second in Singapore, fall back to reading from the home region on a miss.

---

## 8. Reliability and failure handling

| Failure | Effect | Handling |
|---|---|---|
| A redirect server dies | Some requests fail | Load balancer health checks remove it in seconds; clients retry |
| Redis node dies | Cache misses spike to the DB | Redis replicas with automatic failover; DB is sized to survive a partial cache loss; request coalescing for hot keys |
| Database primary dies | Writes fail briefly; reads continue from replicas and cache | Automatic failover; for writes, return 503 and the client retries with the idempotency key |
| ID allocator down | Servers can't get new ranges | Each server holds its current range plus a prefetched next range, enough for hours; allocator is a replicated etcd/ZooKeeper |
| Kafka down | Click events lost or buffered | Redirects unaffected; bounded buffer, drop with metrics |
| A region goes down | Users in that region | DNS failover to another region; data is replicated |
| Malicious link goes viral | Harm to users and our reputation | Disable switch with cache invalidation, interstitial page |

Graceful degradation order: keep redirects working above all; then link creation; then analytics.

---

## 9. Trade-offs and alternatives

| Decision | Choice | Alternative | Why |
|---|---|---|---|
| Redirect code | 302 | 301 | Analytics and ability to disable links; costs more server load |
| Code generation | Range allocation + scramble | Random + collision check, or hashing | No collisions, no per-write coordination, not guessable |
| Code length | 7 base62 chars | 6 or 8 | 3.5 trillion space for 6 billion links, headroom for growth |
| Main store | Key-value (DynamoDB/Cassandra) | Sharded Postgres | Point lookups at scale, easy horizontal growth; Postgres is fine too |
| Analytics | Async via Kafka to ClickHouse | Synchronous DB counter | Never slow the redirect; column store is built for aggregations |
| Dedupe same URL | No (per user at most) | Global dedupe | Separate analytics and expiry per creator |
| Reuse expired codes | No | Yes | Avoid old flyers and QR codes pointing to new content |

---

## 10. Follow-up questions

**Q1. How would you support 10x the links, say 6 billion a year?**
At 30 billion links over 5 years, 7 characters (3.5 trillion) is still enough. Storage becomes about 15 TB, so shard by `hash(code)` across more nodes. The range allocator design doesn't change.

**Q2. How do you stop people from enumerating all links?**
Don't use sequential codes. Scramble the counter with a reversible permutation, rate-limit 404s per IP, and use negative caching so scans are cheap to reject. Private links can require a longer code (10+ characters) or a token.

**Q3. Can a user edit the destination of a link?**
Yes, for logged-in owners. Update the row, then delete the cache key (not update it, to avoid races). Because we use 302, browsers pick up the change. With 301, they wouldn't. Keep an audit log because changing a destination can be abused (bait and switch).

**Q4. How do you handle a link that gets 1 lakh clicks per second (a link in a national SMS campaign)?**
Local in-process cache on every redirect server, so Redis isn't even touched. Kafka partitioning by `code` would make that one partition hot, so for click events partition by a random key and aggregate later, or pre-aggregate counts in memory per server for 1 second before sending.

**Q5. How would you make the click count shown to users real-time?**
Increment a Redis counter `clicks:{code}` asynchronously (batched per server every second). Show that number in the dashboard. Reconcile with ClickHouse nightly, because Redis counters can drift on failures.

**Q6. Why not generate codes on the client?**
The server must guarantee uniqueness and avoid abuse. A client can't check global uniqueness without a round trip anyway, and you can't trust it.

**Q7. How would you design this for an internal company tool with 1,000 links a day?**
One Postgres table, an auto-increment ID encoded in base62, a single server with an in-memory cache. Saying this shows you can scale down as well as up.

**Q8. How do you handle the same idempotency key arriving at two servers at once?**
Store the idempotency key in a table with a unique constraint, in the same transaction or conditional write as the link. The second request fails the constraint and reads back the first result.

---

## 11. Common mistakes

1. Using MD5 of the URL and ignoring collisions.
2. Choosing a single auto-increment counter without discussing the bottleneck and guessability.
3. Not doing the code-length maths.
4. Saying 301 without knowing that it kills analytics and makes links impossible to disable.
5. Writing analytics synchronously in the redirect path.
6. Forgetting expiry, custom alias conflicts, and abuse.
7. Over-sharding: 3 TB in 5 years doesn't need 100 shards. Size it from the numbers.
8. Not caching "not found" results, so bots scanning random codes hit the database.

---

## 12. How to run the 45 minutes

| Minute | What to do |
|---|---|
| 0 to 4 | Restate, ask about scale, custom aliases, expiry, analytics |
| 4 to 8 | Write functional and non-functional requirements; agree on 100:1 read ratio |
| 8 to 12 | Estimate writes, reads, storage; do the 62^7 calculation |
| 12 to 15 | API: create, redirect, stats; mention 302 vs 301 |
| 15 to 18 | Data model and database choice |
| 18 to 25 | Diagram and walk through create and redirect flows |
| 25 to 33 | Deep dive: ID generation (all options, pick range allocation) |
| 33 to 38 | Deep dive: caching and hot links; analytics via Kafka |
| 38 to 42 | Failures, abuse, multi-region |
| 42 to 45 | Summary and trade-offs table |

---

## Practise it

1. Do the full design on paper in 45 minutes, out loud. Check yourself against the time table.
2. Without notes, explain all 5 ID generation options in under 4 minutes, with one pro and one con each.
3. Calculate code length for three scenarios: 1 lakh links a day for 10 years; 100 crore links a month for 5 years; 1,000 links a day forever. Decide 6, 7 or 8 characters for each.
4. Explain 301 vs 302 to a friend who isn't an engineer, in under a minute.
5. Variation drill: redesign it as Pastebin (store text up to 10 MB instead of a URL). What changes? (Hint: object storage for content, CDN, different size estimates.)
