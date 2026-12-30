# 12 · Distributed cache (Redis cluster, Memcached)

**Asked at:** Amazon, Microsoft, Google, Flipkart, PhonePe, Razorpay, Atlassian · **Level:** SDE-2 · **Time:** 45 to 60 minutes

## What the interviewer is looking for

Almost every system design answer says "add a cache". This question asks you to **build** that cache: a service that stores key-value pairs in memory across many machines, so that applications can read data in about a millisecond instead of hitting a database.

The interviewer wants to see that you can:

- Explain the **single-node design**: a hash map plus an eviction policy (LRU), memory limits, TTLs.
- **Partition** keys across nodes with consistent hashing or hash slots, and explain what happens when nodes are added or removed.
- Decide on **replication** and what consistency you offer (a cache is usually allowed to be a bit stale, but you must say how stale).
- Handle the classic cache problems: **hot keys, thundering herd (cache stampede), cache penetration, avalanche**, and big values.
- Describe how clients use it: **cache-aside, read-through, write-through, write-behind**, and invalidation.

Think of it as a mix of an LLD question (LRU) and a distributed systems question (sharding, replication, failover).

## 1. Clarify requirements

### Questions to ask

- Is this a general cache service used by many teams, or a cache for one application? (General, multi-tenant, like an internal ElastiCache.)
- What operations? `get`, `set` with TTL, `delete`. Do we need data structures (lists, sorted sets, counters) like Redis? (Basic KV plus atomic increment; data structures are a follow-up.)
- Value sizes? (Mostly under 10 KB, hard limit 1 MB.)
- Can we lose data? (Yes, it's a cache, the source of truth is elsewhere. But losing a whole shard at once should not take down the database behind it.)
- Do we need persistence across restarts? (Optional, nice to have for warm restarts.)
- Read/write ratio? (Read heavy, about 10:1.)

### Functional requirements

1. `GET key`, `SET key value [TTL]`, `DELETE key`, `INCR key`, `MGET keys...`.
2. Keys expire after their TTL.
3. When memory is full, evict entries using a policy (default LRU).
4. Clients find the right node for a key automatically.

### Non-functional requirements

| Property | Target |
|---|---|
| Latency | p99 under 1 ms within a data centre, p99.9 under 5 ms |
| Throughput | Millions of ops per second across the cluster |
| Availability | 99.99%; a node failure should affect only a small fraction of keys, briefly |
| Scalability | Add nodes without downtime |
| Consistency | Eventual between primary and replica; read-your-writes when reading from the primary |

### Out of scope

Full Redis feature parity, Lua scripting, pub/sub, multi-key transactions across shards, durable storage guarantees.

## 2. Back-of-the-envelope estimates

All numbers are **assumptions** for a large consumer company.

**Traffic**

- Peak: 50 lakh (5 million) operations per second across all services.
- 90% reads, 10% writes.

**Per-node capacity**

- A single well-tuned in-memory cache node handles roughly 1 to 2 lakh ops per second per CPU core for small values, and modern multithreaded engines go much higher. Assume a conservative **2 lakh ops/s per node**.
- Nodes needed for throughput: 5,000,000 / 200,000 = 25 primaries. With headroom (run at 50% to survive spikes and failovers): **about 50 primaries**.

**Memory**

- Hot data set: 2 billion keys × (average key 50 B + value 500 B + about 50 B overhead per entry) ≈ 2 × 10⁹ × 600 B = 1.2 TB.
- With nodes of 64 GB usable RAM (keep 25% free for fragmentation and replication buffers, so about 48 GB of data each): 1,200 / 48 = 25 nodes. The throughput number (50) is larger, so it decides. Each node then holds about 24 GB.
- With 1 replica each: **100 nodes** in total.

**Network**

- 5 million ops/s × 600 B ≈ 3 GB/s total, spread across 50 nodes ≈ 60 MB/s each. A 10 Gbit NIC (about 1.25 GB/s) is fine. Watch out for one hot key pushing a single node's NIC to its limit.

Takeaway: **size the cluster by both memory and throughput, and take the larger.**

## 3. API design

A cache usually speaks a binary or text protocol over TCP (like the Redis RESP protocol), not HTTP, because HTTP overhead matters at sub-millisecond latency. Show the logical operations:

```text
GET    key                         → value | nil
MGET   k1 k2 k3                    → [v1, nil, v3]
SET    key value [EX seconds] [NX | XX]    → OK | nil
       NX = only set if not exists (used for locks), XX = only if exists
DEL    key                         → 1 | 0
INCRBY key n                       → new integer value
EXPIRE key seconds                 → 1 | 0
TTL    key                         → seconds left | -1 (no TTL) | -2 (missing)
```

Admin API (HTTP, for operators):

```http
POST /v1/clusters        { "name": "orders-cache", "memory_gb": 512, "replicas": 1, "eviction": "allkeys-lru" }
GET  /v1/clusters/orders-cache/stats
→ { "hit_ratio": 0.94, "ops_per_sec": 410000, "evictions_per_sec": 120, "used_memory_gb": 380 }
POST /v1/clusters/orders-cache/scale   { "add_nodes": 4 }
```

Client library API (what application code sees):

```ts
const user = await cache.getOrLoad(`user:${id}`, () => db.users.find(id), { ttlSeconds: 300 });
```

## 4. Data model

### Inside one node

```text
HashMap<key, Entry>
Entry {
  value: bytes
  expires_at: int64        // 0 = no TTL
  lru_prev, lru_next       // doubly linked list pointers (or an approx-LRU clock)
  size: int32
}
```

- **Hash map** gives O(1) lookup.
- **Doubly linked list** gives O(1) LRU: move to front on access, evict from the tail. This is exactly the classic LRU cache LLD problem.
- **Memory allocator**: Memcached uses a **slab allocator** (pre-sized chunks of 64 B, 128 B, 256 B...) to avoid fragmentation. Redis uses jemalloc.

**Expiry.** Two mechanisms together:
- **Lazy**: when a key is read, check `expires_at`; if past, delete and return miss.
- **Active**: a background task samples random keys with TTLs several times a second and deletes expired ones, so memory is reclaimed even for keys nobody reads.

**Approximate LRU.** A true linked list costs 16 bytes per key and a pointer update on every read (which is a write to shared memory). Redis instead samples a few keys (say 5) and evicts the least recently used among them, using a 24-bit "last access" clock stored in each object. It's nearly as good and much cheaper. Also mention **LFU** (least frequently used), which works better for workloads with a stable popular set.

### Cluster metadata

```text
slot_map: 16,384 hash slots → node_id        (Redis Cluster style)
nodes:    node_id → { host, port, role: primary|replica, primary_of, health }
```

Stored in a small, strongly consistent store (etcd or ZooKeeper), or gossiped among nodes as Redis Cluster does. Clients cache the slot map.

## 5. High-level architecture

```mermaid
flowchart LR
  subgraph App servers
    A1[Service A<br/>smart client]
    A2[Service B<br/>smart client]
  end

  A1 -->|key → slot → node| N1P
  A1 --> N2P
  A2 --> N3P

  subgraph Cache cluster
    N1P[Node 1 primary<br/>slots 0–5460] --> N1R[Node 1 replica]
    N2P[Node 2 primary<br/>slots 5461–10922] --> N2R[Node 2 replica]
    N3P[Node 3 primary<br/>slots 10923–16383] --> N3R[Node 3 replica]
  end

  CFG[(Config store<br/>etcd: slot map, health)]
  MON[Failure detector /<br/>orchestrator]
  MON --> CFG
  MON -. health checks .-> N1P
  MON -.-> N2P
  MON -.-> N3P
  A1 -. fetch slot map .-> CFG
  A2 -.-> CFG

  A1 -->|on miss| DB[(Source database)]
```

### Read flow (cache-aside)

1. The app calls `getOrLoad("user:42")`.
2. The client library computes `slot = CRC16("user:42") mod 16384`, looks up the node in its cached slot map, and sends `GET` over a pooled TCP connection.
3. On a hit, return. On a miss, the app reads from the database, then `SET`s the value with a TTL.

### Write flow

1. The app updates the database first.
2. Then it **deletes** the cache key (rather than updating it). The next read repopulates it. Deleting is safer than setting because two concurrent writers could otherwise leave an old value in the cache.

### Topology change

1. Operator adds a node. The orchestrator moves some slots from existing nodes to the new one, slot by slot.
2. During a slot move, the old owner answers for keys it still has and replies `ASK` (redirect) for keys already moved. After the move completes, nodes reply `MOVED` and clients refresh their slot map.

## 6. Deep dives

### Deep dive 1: Partitioning: modulo vs consistent hashing vs hash slots

**Modulo hashing** (`hash(key) mod N`) is simple, but if N changes from 10 to 11, about 10/11 of all keys move to a different node. For a cache, that is an instant near-total miss storm that can flatten the database.

**Consistent hashing** places nodes and keys on a ring (0 to 2³² − 1). A key belongs to the first node clockwise. Adding a node only takes keys from its neighbour: about 1/N of keys move. Use **virtual nodes** (each physical node appears 100 to 200 times on the ring) so load is even and a failed node's keys spread across many others instead of landing on one neighbour.

```text
          0
     vB1  ●  vA1
   ●           ●
 vC2            vB2      key k → hash → walk clockwise → first vnode → its physical node
   ●           ●
     vA2  ●  vC1
```

**Hash slots** (Redis Cluster): keys map to a fixed number of slots (16,384), and slots are assigned to nodes. Moving capacity means moving whole slots. This has the same "only a fraction moves" property, plus the mapping is explicit, easy to inspect and easy to rebalance by hand.

| Approach | Keys moved on resize | Even load | Operational clarity |
|---|---|---|---|
| Modulo | Almost all | Yes | Simple but dangerous |
| Consistent hashing + vnodes | About 1/N | Yes with enough vnodes | Mapping is implicit |
| Fixed hash slots | Only moved slots | Yes, with balancing | Very clear, easy migration |

What I'd choose: **fixed hash slots** for a managed cluster (clear ownership, controlled migrations), and mention consistent hashing as the client-side approach used by Memcached clients.

**Hash tags.** To keep related keys on one node (so `MGET` works in one round trip), allow `{user:42}:profile` and `{user:42}:settings`: only the part inside `{}` is hashed. Use carefully, since it can create hot slots.

### Deep dive 2: Replication and failover

Each primary has one or two replicas. Writes go to the primary, which replicates **asynchronously** to replicas.

- Async replication keeps latency low. The cost: if a primary dies, the last few milliseconds of writes may be lost. For a cache, that is acceptable; the source of truth is the database.
- **Failure detection**: the orchestrator (or the nodes via gossip) pings each primary. If a majority of observers agree a primary is unreachable for, say, 5 seconds, they promote its replica. Requiring a majority avoids promoting during a network blip seen by one observer (a split-brain risk).
- **Fencing**: when a new primary is promoted, bump a configuration epoch. If the old primary comes back, it sees a higher epoch and demotes itself to replica.
- **Reads from replicas**: allowed for workloads that tolerate staleness, to spread read load. By default, read from primaries for read-your-writes.

**Should a cache replicate at all?** Memcached traditionally doesn't: if a node dies, its keys are lost and the clients rehash. That's fine when the database can absorb the miss traffic for 1/N of keys. With 50 nodes, losing one means 2% more DB load. With 5 nodes, it means 20%, which might be too much. That's the argument for replicas: **protect the database, not the data**.

### Deep dive 3: Hot keys, stampedes, penetration and avalanche

These four problems come up in almost every follow-up.

**Hot key.** One key gets a huge share of traffic, for example the product page of a phone during a Flipkart sale or the live score key during an India vs Pakistan match. One node can't serve it all.

- **Local in-process cache** on app servers with a short TTL (1 to 5 seconds) for known hot keys. This removes most of the traffic.
- **Key replication**: store the value under `score:{1..10}` and have clients pick a random suffix, spreading reads across 10 nodes.
- **Detect hot keys** with sampling on the server (top-K counters per node, like a Count-Min sketch) and alert or auto-enable local caching.

**Cache stampede (thundering herd).** A popular key expires; 10,000 requests miss at the same moment and all hit the database.

- **Request coalescing / single flight**: only one request per key per app server loads from the DB; the rest wait for its result.
- **Distributed lock**: `SET lock:key 1 NX EX 5`; the winner reloads, others serve the stale value or wait briefly.
- **Early refresh**: refresh before expiry, either with a background job or probabilistically (each read near expiry has a small chance to refresh, increasing as expiry nears).
- **Stale-while-revalidate**: keep a "soft TTL" and a "hard TTL"; after the soft TTL, return the stale value and refresh in the background.

**Cache penetration.** Requests for keys that don't exist anywhere (for example, random product IDs from a scraper) always miss and always hit the DB.

- **Cache negative results** ("not found") with a short TTL.
- **Bloom filter** of valid IDs in front of the database.

**Cache avalanche.** Many keys expire at once (all set at deploy time with TTL 3600), or a cache node fails, and the DB is flooded.

- **Add jitter** to TTLs: `ttl = 3600 + random(0, 300)`.
- Replicas and gradual warm-up after failure.
- **Rate-limit or circuit-break** DB access from the cache-miss path so the database survives.

### Deep dive 4: Consistency between cache and database

Caching patterns:

| Pattern | How | Pros | Cons |
|---|---|---|---|
| Cache-aside (lazy) | App reads cache, on miss reads DB and fills cache. Writes go to DB then delete cache key | Simple, cache only holds what's used | First read after change is slow; race conditions possible |
| Read-through | Cache library loads from DB on miss | Cleaner app code | Cache needs DB access logic |
| Write-through | Write to cache and DB together | Cache always fresh | Write latency higher; caches data that may never be read |
| Write-behind | Write to cache, flush to DB later | Very fast writes | Risk of data loss; complex |

**The classic race with cache-aside:**

1. Reader misses, reads value v1 from DB.
2. Writer updates DB to v2, deletes cache key.
3. Reader (slow) writes v1 into the cache.
4. Cache now holds stale v1 until TTL.

Mitigations:
- **Always set a TTL**, so staleness is bounded.
- **Delayed double delete**: delete on write, then delete again after, say, 500 ms.
- **Versioned writes**: store a version with the value; `SET` only if the version is newer (a small Lua script or compare-and-set).
- **CDC-based invalidation**: tail the database's change log (Debezium on the MySQL binlog) and delete affected keys. This catches writes made by any service, not just those that remember to invalidate.

What I'd choose: cache-aside with delete-on-write, TTLs with jitter on every key, and CDC invalidation for critical data.

## 7. Scaling and bottlenecks

- **Scale out** by adding primaries and migrating slots. Migrate slot by slot to limit impact.
- **Scale reads** with replicas for tolerant workloads, and local caches for hot keys.
- **Connection count**: 2,000 app instances × 100 nodes × a pool of 4 = 8 lakh connections. Too many. Use multiplexed connections (one connection per node with pipelining) or a proxy layer (like Twemproxy or Envoy) that pools connections.
- **Big values**: a 1 MB value blocks a single-threaded node while it is sent. Reject values above a limit, or split them, or compress on the client.
- **Big keys in data structures**: a list with 1 crore items deleted at once blocks the node. Delete large structures lazily in the background (Redis `UNLINK`).
- **Multi-tenancy**: give each team a separate cluster or strict per-tenant memory quotas and key prefixes, so one team's eviction storm doesn't hurt another.
- **Cross-region**: keep a cache per region; don't replicate across regions synchronously. Invalidate across regions with CDC events.

## 8. Reliability and failure handling

| Failure | Impact | Handling |
|---|---|---|
| One primary node dies | Keys on it unavailable for seconds | Replica promoted in 5 to 15 s; clients refresh slot map; misses go to DB meanwhile |
| Primary and replica both die | Shard's keys lost | Clients treat as miss; DB absorbs 1/N extra load; rate-limit DB fallback |
| Network partition | Split brain risk | Majority-based failover, epochs; minority-side primary stops accepting writes after a timeout |
| Memory full | Evictions, lower hit ratio | Alerts on eviction rate; scale out; check for missing TTLs |
| Slow node (GC, swap, noisy neighbour) | Latency spikes | Client timeouts (e.g. 50 ms) and treat timeout as a miss; never let the cache be slower than the DB |
| Whole cache cluster down | All traffic hits DB | Circuit breaker and load shedding on DB path; serve degraded responses; warm restart from snapshots if persistence is enabled |
| Cold start after deploy | Hit ratio near zero | Warm the cache from a snapshot or by replaying recent popular keys; roll out restarts gradually |

The guiding rule: **the cache must make the system faster when it works, and must not make it fall over when it fails.**

## 9. Trade-offs and alternatives

| Decision | Chosen | Alternative | Reason |
|---|---|---|---|
| Partitioning | 16,384 hash slots | Consistent hashing ring | Explicit, easy to migrate and inspect |
| Replication | Async, 1 replica | Sync, or none | Low latency; replicas protect DB from miss storms |
| Eviction | Approximate LRU (or LFU) | Exact LRU | Cheaper per access, nearly the same hit ratio |
| Routing | Smart client with slot map | Proxy layer | One fewer hop; proxy is simpler for many languages and connection pooling |
| Write pattern | Cache-aside + delete on write | Write-through | Simpler, fewer stale-update races |
| Threading | Single-threaded event loop per shard (or a few I/O threads) | Fully multithreaded | No locks on hot path; scale by more shards per machine |
| Product | Redis Cluster | Memcached | Redis has replication, data structures, persistence; Memcached is simpler and multithreaded |

## 10. Follow-up questions

**Q1. How would you implement LRU in O(1)?**
A hash map from key to node, and a doubly linked list ordered by recency. `get` moves the node to the head; `put` inserts at the head and, if over capacity, removes the tail and deletes it from the map. Both operations are O(1).

**Q2. Redis is single-threaded. How is it so fast?**
All data is in memory, operations are simple, and one thread avoids locks and context switches. It uses I/O multiplexing (epoll) to handle many connections. Newer versions use extra threads for network I/O. To use many cores, run several shards per machine.

**Q3. How do you implement a distributed lock with the cache, and what are the risks?**
`SET lock:resource <unique-token> NX PX 30000`, then release only if the token matches (a Lua script that checks and deletes). Risks: the lock can expire while the holder is still working (a long GC pause), and async replication can lose the lock during failover. For correctness-critical locks, use a fencing token checked by the resource, or a consensus system like etcd or ZooKeeper.

**Q4. How do you keep the cache consistent across two regions?**
Treat each region's cache independently. Writes go to the primary database region; database changes flow via CDC to both regions, which delete affected keys. Accept a short staleness window, bounded by TTLs.

**Q5. What hit ratio is good, and how do you improve it?**
It depends on the workload, but most read-heavy caches aim for well above 90%. Improve by increasing memory, tuning TTLs, switching to LFU for stable hot sets, caching at the right granularity (whole rendered objects instead of many small pieces), and removing keys nobody reads twice.

**Q6. Should the cache persist to disk?**
Optional. Snapshots (RDB-style, periodic fork and dump) let a node restart warm. An append-only log (AOF) gives more durability at a write cost. For a pure cache, snapshots are enough; for Redis used as a primary store, you need AOF and replicas.

**Q7. How do you handle a key that's 50 MB?**
Don't. Enforce a size limit. Store large blobs in object storage and cache only a pointer or metadata. If it must be cached, chunk it across keys and compress.

**Q8. What metrics do you monitor?**
Hit ratio, ops/sec per node, p99 latency, memory used and fragmentation ratio, evictions per second, expired keys per second, replication lag, connected clients, CPU per node, network bytes per node (to catch hot keys), and slot distribution balance.

## 11. Common mistakes

- Using `hash(key) mod N` without explaining what happens when N changes.
- Saying "just add Redis" without sizing memory and throughput.
- Forgetting TTLs, or using the same TTL for everything (avalanche).
- Not mentioning hot keys or stampedes.
- Updating the cache on write instead of deleting, without discussing the race.
- Treating the cache as the source of truth without durability planning.
- No client timeouts, so a slow cache slows the whole app.
- Forgetting that failover with async replication can lose recent writes.

## 12. How to run the 45 minutes

| Minutes | What to do |
|---|---|
| 0–5 | Clarify: generic or app cache, operations, value sizes, durability, read/write mix. |
| 5–10 | Estimates: ops/s, memory, per-node capacity, number of nodes by both measures. |
| 10–14 | API (GET/SET/DEL/INCR with TTL, NX), client usage pattern. |
| 14–20 | Single-node internals: hash map, LRU, expiry, memory allocation. |
| 20–27 | Cluster: partitioning (slots vs ring), architecture diagram, read and write flows. |
| 27–40 | Deep dives: replication and failover; hot keys and stampede; cache-DB consistency. |
| 40–45 | Failure table, trade-offs, follow-ups. |

## Practise it

1. Implement an LRU cache with TTL in TypeScript in under 20 minutes, with tests for eviction order and expiry.
2. Implement a consistent hash ring with virtual nodes and measure how many keys move when you add a 6th node to 5 (should be about 1/6).
3. Write a `getOrLoad` with single-flight (one in-flight load per key) and test it with 100 concurrent calls: the loader should run once.
4. Explain the cache-aside race condition on a whiteboard in under 2 minutes, with the fix.
5. Do the sizing again for 10 crore keys of 2 KB each at 10 lakh ops/s. Which constraint wins, memory or throughput?
