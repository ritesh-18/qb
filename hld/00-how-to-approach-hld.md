# 00 · How to approach a system design interview

**Use this for:** every HLD round (system design, architecture, "design X") · **Level:** SDE-2 · **Time:** 45 to 60 minutes

This guide is the method that every other file in this folder follows. Read it once fully, then come back to the cheat sheets before each mock.

---

## Why HLD rounds exist at SDE-2

At SDE-1 you are mostly judged on whether you can write correct code. At SDE-2 the company expects you to own a service or a feature end to end. That means you must be able to:

- turn a vague product ask ("we need notifications") into clear requirements,
- estimate how big the problem is before you build anything,
- pick sensible building blocks and explain why,
- spot what will break first and plan for it,
- talk through trade-offs with a senior engineer without getting defensive.

The HLD round is a 45-minute simulation of a design discussion with a tech lead. Nobody expects you to design all of YouTube. They want to see how you think when the problem is too big to solve perfectly.

---

## How HLD is scored at SDE-2

Most companies use a rubric with 4 or 5 areas. The names differ, but the content is nearly the same everywhere.

| Area | What a "hire" looks like at SDE-2 | What a "no hire" looks like |
|---|---|---|
| Requirements and scoping | Asks 4 to 6 sharp questions, writes down functional and non-functional requirements, cuts scope explicitly | Starts drawing boxes in minute 1, or asks 15 questions and never starts |
| Estimation | Rough numbers with stated assumptions, uses them to make decisions ("1.2 lakh writes per second, so one Postgres primary won't do") | Skips it, or does maths that never influences the design |
| High-level design | A clean diagram covering the main flows, every box has a reason | Lists buzzwords (Kafka, Redis, Kubernetes) without saying what each one does |
| Deep dives | Goes deep on 2 or 3 hard parts, compares options, picks one with a reason | Stays shallow everywhere, or goes deep on something easy |
| Trade-offs and communication | Says "I'm choosing X over Y because..., the cost is..." and adapts to hints | Defends the first idea no matter what, or waits for the interviewer to lead |

What the bar usually is for SDE-2:

- You drive the conversation. The interviewer should not have to pull you from step to step.
- You know the standard building blocks well enough to explain how they behave under load and failure.
- You go deep in at least one area (for example, the database schema and sharding key, or the queue and retry semantics).
- You don't need to know every Staff-level topic (multi-region active-active, custom consensus). Mention them as follow-ups if time allows.

---

## The step-by-step method

Every design in this folder uses the same 9 steps. Practise them until they're automatic, so in the interview your energy goes into the problem and not into "what do I do next".

### Step 1. Clarify requirements (5 to 7 minutes)

Split into three lists and write them on the board.

**Functional requirements**: what the user can do. Keep it to 3 to 5 core features.

**Non-functional requirements**: the qualities.

- Scale: daily active users (DAU), requests per second, data size.
- Latency: what p99 is acceptable for the main path? (p99 means 99 out of 100 requests are faster than this.)
- Availability: 99.9% (about 8.7 hours of downtime a year) or 99.99% (about 53 minutes)?
- Consistency: is it fine if a user sees slightly old data for a few seconds?
- Durability: can we ever lose data? (For payments, never. For "typing..." indicators, who cares.)

**Out of scope**: say it out loud. "I'll skip authentication, billing and analytics unless you want them."

Good generic questions to ask:

1. Who are the users, and how many? Is it global or mostly India?
2. What are the 2 or 3 most important features?
3. Is it read-heavy or write-heavy?
4. What latency does the user expect on the main action?
5. What happens if we show stale data? What happens if we lose data?
6. Are there any special constraints (regulation like RBI data localisation, mobile on 3G networks, cost)?

### Step 2. Back-of-the-envelope estimates (3 to 5 minutes)

The goal is order of magnitude, not precision. You want to know if you need 1 server or 1,000, and 1 GB or 1 PB of storage. Always say "assumption" before a number you made up.

Example: "Assume 10 crore (100 million) DAU, each doing 10 reads a day. That's 100 crore reads a day. A day has about 1 lakh seconds (86,400, round to 100,000). So average is 10,000 reads per second. Peak is usually 2 to 5 times average, so plan for 30,000 to 50,000."

Then say what the number means for the design: "50,000 reads per second is too much for one database, but easy for a Redis cache cluster."

### Step 3. API design (3 to 5 minutes)

Write 3 to 6 endpoints for the core features. Show the method, path, request body and response. Mention:

- authentication (usually a token in a header; you don't need detail),
- pagination (cursor-based for feeds),
- idempotency keys for anything that creates money or side effects.

REST is the safe default. Mention gRPC for internal service-to-service calls, and WebSockets or Server-Sent Events (SSE) for real-time push.

### Step 4. Data model (5 minutes)

List the main entities, their key fields, the primary key, and the indexes you need for your query patterns. Then pick a database and say why. A good rule: **design the schema from the queries, not from the nouns.**

### Step 5. High-level architecture (8 to 10 minutes)

Draw the boxes: client, load balancer, API services, cache, databases, queues, workers, object storage, CDN. Then walk through 2 or 3 main flows ("when a user posts a photo, this happens 1, 2, 3...").

Keep it simple first. A design that works for 1,000 users and is then scaled is better than a design that starts with 40 boxes.

### Step 6. Deep dives (10 to 15 minutes)

Pick the 2 or 3 hardest parts. Often the interviewer picks for you. For each: state the problem, give 2 or 3 options, compare them, choose one.

### Step 7. Scaling and bottlenecks (3 to 5 minutes)

Walk through each box and ask "what happens at 10x load?" Answer with caching, sharding, replication, read replicas, queues, and handling hot keys.

### Step 8. Reliability (3 minutes)

What if a server dies? A database primary? A whole data centre? A downstream dependency becomes slow? Talk about retries with backoff, timeouts, circuit breakers, graceful degradation.

### Step 9. Wrap up (2 minutes)

Summarise the design in 3 sentences, mention what you'd do with more time (monitoring, multi-region, cost), and invite questions.

---

## The 45-minute plan

| Minute | What you do | What you say out loud |
|---|---|---|
| 0 to 2 | Restate the problem | "So we're designing X, where users can A, B and C. Let me ask a few questions first." |
| 2 to 8 | Requirements | Functional, non-functional, out of scope, written on the board |
| 8 to 12 | Estimates | DAU, QPS (average and peak), storage, bandwidth, and one sentence on what each number implies |
| 12 to 16 | API | 3 to 6 endpoints |
| 16 to 20 | Data model | Tables, keys, database choice |
| 20 to 28 | Architecture diagram and main flows | "Let me walk through a write, then a read." |
| 28 to 40 | Deep dives | "The hardest parts are X and Y. Shall I start with X?" |
| 40 to 43 | Scaling and failures | "If traffic goes 10x, the first thing that breaks is..." |
| 43 to 45 | Summary and trade-offs | "To summarise... With more time I'd look at..." |

For a 60-minute round, give the extra 15 minutes to deep dives and scaling.

**Time checks.** Glance at the clock at minutes 12, 20 and 30. If you're still doing requirements at minute 12, you're behind. Say "I'll keep the estimates quick" and move on.

---

## Estimation cheat sheet

### Powers of two and data sizes

| Power | Exact value | Approx | Name |
|---|---|---|---|
| 2^10 | 1,024 | 1 thousand | 1 KB |
| 2^20 | 1,048,576 | 1 million | 1 MB |
| 2^30 | about 1.07 billion | 1 billion | 1 GB |
| 2^40 | about 1.1 trillion | 1 trillion | 1 TB |
| 2^50 | | 1 quadrillion | 1 PB |

Handy sizes:

| Thing | Rough size |
|---|---|
| A char (ASCII) | 1 byte |
| A UUID | 16 bytes binary, 36 as text |
| A 64-bit integer, timestamp | 8 bytes |
| A tweet or chat message with metadata | about 300 bytes to 1 KB |
| A typical database row | 100 bytes to 1 KB |
| A compressed thumbnail | 10 to 30 KB |
| A phone photo (compressed JPEG) | 1 to 3 MB |
| One minute of 720p video | about 25 to 50 MB |
| One minute of 1080p video | about 60 to 100 MB |

### Indian number units

Interviewers in India often mix these, so be fluent:

| Indian | International |
|---|---|
| 1 lakh | 100,000 (10^5) |
| 10 lakh | 1 million (10^6) |
| 1 crore | 10 million (10^7) |
| 100 crore | 1 billion (10^9) |

### Time units

| Period | Seconds | Rounded for maths |
|---|---|---|
| 1 minute | 60 | |
| 1 hour | 3,600 | |
| 1 day | 86,400 | 10^5 (1 lakh) |
| 1 month | about 2.6 million | 2.5 × 10^6 |
| 1 year | about 31.5 million | 3 × 10^7 |

### Latency numbers every engineer should know

These are approximate and widely quoted. The exact values change with hardware, but the ratios are what matter.

| Operation | Time | Notes |
|---|---|---|
| L1 cache reference | about 1 ns | |
| Main memory (RAM) reference | about 100 ns | 100x slower than L1 |
| Compress 1 KB with a fast compressor | about 2 to 3 µs | |
| Read 1 MB sequentially from RAM | about 3 to 10 µs | |
| Round trip within the same data centre | about 0.5 ms | |
| Read 1 MB sequentially from SSD | about 50 µs to 1 ms | |
| Random read from SSD | about 100 µs | |
| Redis GET over the network | about 0.5 to 1 ms | mostly network |
| Simple indexed DB query | about 1 to 5 ms | |
| Disk seek (spinning HDD) | about 10 ms | |
| Mumbai to Singapore round trip | about 60 to 70 ms | |
| Mumbai to US East round trip | about 200 to 250 ms | |

Takeaways:

- Memory is much faster than SSD, which is much faster than network across regions.
- Avoid cross-region calls in the hot path. Keep users close to their data.
- A request that makes 20 sequential DB calls at 5 ms each already takes 100 ms. Batch or parallelise.

### QPS maths

**Formula:** average QPS = (DAU × actions per user per day) ÷ 86,400.

**Shortcut:** 1 million requests a day ≈ 12 requests per second. So:

| Requests per day | Average QPS |
|---|---|
| 1 million (10 lakh) | about 12 |
| 10 million (1 crore) | about 120 |
| 100 million (10 crore) | about 1,200 |
| 1 billion (100 crore) | about 12,000 |

**Peak:** multiply average by 2 to 3 for normal products, and 10 or more for spiky ones (flash sales, cricket matches, New Year's Eve messages).

**Storage:** daily new items × size × retention days. Add replication (usually 3x) and some headroom.

**Bandwidth:** QPS × response size. For example, 10,000 QPS × 50 KB = 500 MB/s, which is 4 Gbps.

### What one machine can roughly handle

Again, rough planning numbers. Always say "roughly" and "depends on the workload".

| Component | Rough capacity |
|---|---|
| A stateless API server (simple JSON, a few ms per request) | 1,000 to 10,000 requests per second |
| A single Postgres or MySQL primary, simple indexed writes | a few thousand to about 10,000 writes per second |
| The same, simple indexed reads | 10,000 to 50,000 reads per second (more with replicas) |
| A single Redis node | about 1 lakh (100,000) simple operations per second |
| A Kafka broker | hundreds of MB per second of writes |
| A WebSocket server with tuned settings | tens of thousands to a few lakh idle connections |

---

## Building blocks

### Load balancer

Spreads requests across many servers and stops sending traffic to unhealthy ones.

- **L4** (transport layer) routes by IP and port. Very fast, can't see the URL.
- **L7** (application layer) routes by URL path, headers or cookies. Can do TLS termination (decrypting HTTPS), routing `/api/*` and `/static/*` differently, and sticky sessions.
- Algorithms: round robin, least connections, consistent hashing (sends the same key to the same server, useful for caches and WebSockets).
- The load balancer itself must be redundant: usually a pair in active-passive mode, or a managed cloud service.

### Cache

Keeps hot data in memory so you don't hit the database every time.

| Pattern | How it works | When to use |
|---|---|---|
| Cache-aside (lazy loading) | App reads cache; on miss, reads DB and fills cache | Default for read-heavy data |
| Write-through | App writes cache and DB together | Data read immediately after writing |
| Write-behind (write-back) | App writes cache; cache flushes to DB later | High write rate, can tolerate a small loss risk |
| Read-through | Cache library loads from DB on miss | Same as cache-aside, logic lives in the cache layer |

Key ideas:

- **TTL** (time to live) bounds how stale data can get.
- **Eviction**: LRU (least recently used) is the usual default.
- **Invalidation** is the hard part. On update, delete the cache key rather than updating it, to avoid race conditions where an older value overwrites a newer one.
- **Thundering herd / cache stampede**: when a hot key expires, 10,000 requests hit the DB at once. Fix with request coalescing (only one request refills the key; others wait), or jittered TTLs, or refreshing early in the background.
- **Hot keys**: one key (say, a celebrity's profile) gets most traffic. Fix with local in-process caches on each server, or by copying the key to several cache shards (`key#1`, `key#2`...).

### CDN (content delivery network)

Servers placed in many cities (edge locations) that cache static content close to users: images, videos, JS and CSS. A user in Chennai gets a photo from a Chennai edge instead of a Mumbai origin. CDNs cut latency and save origin bandwidth. Use signed URLs for private content. Push CDN (you upload) versus pull CDN (edge fetches from origin on first miss): pull is the common default.

### Message queue and event streams

Decouple producers from consumers, absorb spikes, and let slow work happen in the background.

- **Queue** (SQS, RabbitMQ): each message is processed by one consumer, then deleted. Good for task distribution.
- **Log / stream** (Kafka, Kinesis, Pulsar): messages stay for a retention period; many consumer groups read the same data independently; ordering is guaranteed within a partition. Good for event-driven systems and analytics.

Delivery guarantees:

| Guarantee | Meaning | Cost |
|---|---|---|
| At most once | May lose messages, never duplicates | Cheapest |
| At least once | Never loses, may duplicate | The usual default; consumers must be idempotent |
| Exactly once | Neither | Possible within a system like Kafka transactions, but end to end you usually get "at least once plus idempotent consumer" |

Also know: **dead letter queue (DLQ)** for messages that keep failing, **back-pressure** when consumers fall behind, and **consumer lag** as the key metric.

### SQL vs NoSQL

| Question | Leans SQL (Postgres, MySQL) | Leans NoSQL |
|---|---|---|
| Do I need transactions across rows/tables? | Yes | Rarely |
| Are relationships and joins important? | Yes | No, access is by key |
| Schema stable? | Yes | Changing often, or sparse fields |
| Write volume | Up to tens of thousands per second per primary | Hundreds of thousands+ spread across nodes |
| Query pattern | Ad hoc, varied | Known in advance, by key |

NoSQL families:

- **Key-value** (Redis, DynamoDB): get and put by key. Sessions, carts, counters.
- **Wide-column** (Cassandra, ScyllaDB, HBase, Bigtable): huge write volumes, time-ordered data within a partition. Chat messages, feeds, time series.
- **Document** (MongoDB, Couchbase): JSON documents, flexible schema. Product catalogues, user profiles.
- **Graph** (Neo4j): many-hop relationship queries. Recommendations, fraud rings.
- **Search** (Elasticsearch, OpenSearch): full-text and faceted search. Not a primary store.

A good SDE-2 answer is often "Postgres for the core transactional data, plus a specialised store for the one access pattern Postgres can't handle at this scale".

### Sharding (partitioning)

Splitting data across many database nodes, each owning a subset.

| Strategy | How | Pros | Cons |
|---|---|---|---|
| Range | Keys A to F on shard 1, G to M on shard 2 | Range scans are easy | Hot spots if keys aren't spread (for example, by time) |
| Hash | shard = hash(key) mod N | Even spread | Adding a shard moves almost all keys |
| Consistent hashing | Keys and nodes on a ring; a key goes to the next node clockwise; use virtual nodes | Adding a node moves only about 1/N of keys | Slightly more complex |
| Directory / lookup | A table maps key to shard | Full control, easy rebalancing | The lookup service is a dependency |

**Choosing the shard key** is the most important decision. It should spread load evenly and keep the data for one request on one shard. For chat, shard messages by `conversation_id`. For orders, by `user_id` (for "my orders") and maybe a second copy by `restaurant_id`.

### Replication

Copies of the same data on several nodes, for availability and read scaling.

- **Leader-follower (primary-replica)**: writes go to the leader, reads can go to followers. Followers may lag, so a user may not see their own write. Fix: read your own writes from the leader for a few seconds, or track the version.
- **Synchronous vs asynchronous**: synchronous waits for followers to confirm (safer, slower); asynchronous doesn't (faster, may lose the last few writes on failover). Many systems use semi-synchronous: at least one follower must confirm.
- **Multi-leader**: writes in several regions, conflicts possible. Used for multi-region.
- **Leaderless** (Dynamo-style, Cassandra): write to W nodes, read from R nodes out of N. If W + R > N, reads see the latest write (quorum).

### Consistency models

From strongest to weakest:

| Model | What it promises | Example |
|---|---|---|
| Linearizable (strong) | Every read sees the latest write, as if there were one copy | Bank balance, seat booking |
| Sequential / causal | Everyone sees operations in an order that respects cause and effect | A reply never appears before the message it replies to |
| Read-your-writes | You always see your own updates | Your profile edit shows immediately to you |
| Eventual | If writes stop, all copies converge eventually | Like counts, follower counts |

Pick per feature, not per system. A ticket booking app can use strong consistency for seats and eventual consistency for reviews.

### CAP and PACELC

**CAP theorem**: during a network **P**artition, a distributed system must choose between **C**onsistency (refuse requests that can't be answered with the latest data) and **A**vailability (answer anyway, possibly with stale data). Partitions will happen, so the real choice is C or A during a partition.

- CP examples: a seat booking or payment ledger (better to fail than to double-book).
- AP examples: a social feed, a shopping cart (better to show something).

**PACELC** extends it: if there's a **P**artition, choose **A** or **C**; **E**lse (normal operation), choose between **L**atency and **C**onsistency. This is more useful day to day, because partitions are rare but the latency cost of strong consistency is paid on every request. Cassandra is PA/EL (available and fast, eventually consistent). A single-leader Postgres with synchronous replication is PC/EC.

### Idempotency

An operation is idempotent if doing it twice has the same effect as doing it once. This matters because networks retry. If a payment request times out, the client retries, and you must not charge twice.

How: the client sends an `Idempotency-Key` header (a UUID). The server stores the key with the result. On a repeat, it returns the saved result instead of doing the work again. Store keys with a TTL (say 24 hours). Use a unique database constraint so two parallel requests with the same key can't both succeed.

Also: make consumers of at-least-once queues idempotent, using a processed-message table or a natural unique key.

### Rate limiting

Protects services from abuse and overload. Algorithms: token bucket (allows bursts up to bucket size), leaky bucket (smooths output), fixed window counter (simple, but allows 2x burst at window edges), sliding window log (exact, memory heavy), sliding window counter (good approximation). Usually enforced at the API gateway, with counters in Redis. See file 02 for the full design.

### Other blocks you'll mention often

- **API gateway**: one entry point that handles auth, rate limiting, routing and request logging.
- **Service discovery**: how services find each other (Consul, Kubernetes DNS).
- **Object storage** (S3, GCS): cheap, durable storage for files and blobs. Store the file there and only the URL in your database.
- **Blob uploads with pre-signed URLs**: the client uploads directly to object storage, so big files don't pass through your API servers.
- **Search index**: Elasticsearch fed by change data capture (CDC) from the main DB.
- **Change data capture**: streaming every change from the DB's log (for example, with Debezium) into Kafka for other services.
- **Distributed ID generation**: Snowflake-style 64-bit IDs (timestamp + machine ID + sequence) are unique and roughly time-sortable without a central counter.
- **Bloom filter**: a compact structure that answers "definitely not present" or "maybe present". Saves DB lookups.
- **Circuit breaker**: after many failures to a dependency, stop calling it for a while and fail fast or use a fallback.
- **Observability**: metrics (Prometheus), logs (ELK), traces (Jaeger, OpenTelemetry). Mention the 4 golden signals: latency, traffic, errors, saturation.

---

## Communication tips

- **Think out loud.** Silence for 2 minutes looks like being stuck, even if you're thinking well.
- **Write things down.** Requirements, numbers and API on the board stop you contradicting yourself later.
- **Use the phrase "the trade-off is".** It signals seniority.
- **Take hints.** If the interviewer asks "what if this server dies?", they're steering you. Don't brush it off.
- **Name what you're skipping.** "I'm not going to design authentication; I'll assume an auth service gives us a user ID."
- **Don't name-drop without explaining.** "Kafka" is not an answer. "A Kafka topic partitioned by user ID, so all of one user's events stay ordered" is.
- **Start simple, then evolve.** "Version 1 is a single Postgres. At our numbers, the write rate becomes the problem, so in version 2 I'll..."

A short story to remember: a candidate was asked to design a parking lot reservation system and spent 25 minutes on microservices, Kubernetes and Kafka. When the interviewer asked how two people booking the last slot at the same time would be handled, the candidate had no answer. The interviewer's feedback was simple: "Lots of boxes, no core logic." Always solve the core problem (here, the concurrency on the last slot) before decorating.

---

## Common mistakes across all HLD rounds

1. Jumping into the diagram without requirements.
2. Doing estimates and then never using them.
3. Choosing microservices for everything. Fewer services is fine; justify each split.
4. Ignoring the data model. The schema and the shard key decide most scaling behaviour.
5. Saying "we'll use a cache" without saying what is cached, the key, the TTL and how it's invalidated.
6. Forgetting failure: no mention of retries, timeouts, idempotency or what happens when a dependency is down.
7. Over-engineering for Google scale when the requirements say 10 lakh users.
8. Not leaving time for deep dives because the first 30 minutes went on the easy parts.

---

## How the rest of this folder is organised

Every design file follows the same layout:

1. What the interviewer is looking for
2. Clarify requirements
3. Back-of-the-envelope estimates
4. API design
5. Data model
6. High-level architecture
7. Deep dives
8. Scaling and bottlenecks
9. Reliability and failure handling
10. Trade-offs and alternatives
11. Follow-up questions
12. Common mistakes
13. How to run the 45 minutes
14. Practise it

Suggested order if you're short on time: 01 (URL shortener) for the basics, 02 (rate limiter), 04 (chat), 05 (news feed), 08 (ride hailing), then the domain-specific ones for the company you're interviewing with.

---

## Practise it

1. **Memorise the skeleton.** Write the 9 steps on a sticky note. In every mock, follow them in order until you don't need the note.
2. **Estimation drills.** Every day for a week, pick one app you use (Swiggy, Instagram, PhonePe) and estimate DAU, peak QPS, and storage per year in under 3 minutes. Write your assumptions down.
3. **Building block flashcards.** For each block above, explain out loud in 60 seconds: what it does, when you'd use it, and one way it fails.
4. **Timed mocks.** Set a 45-minute timer and do file 01 on paper or Excalidraw, speaking out loud. Record yourself. On replay, check: did you hit minute 12 with estimates done? Did you say "the trade-off is" at least 3 times?
5. **Pair mocks.** Swap roles with a friend. Being the interviewer teaches you what a good answer sounds like faster than anything else.
