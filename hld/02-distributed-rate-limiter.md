# 02 · Distributed rate limiter

**Asked at:** Amazon, Google, Stripe, Razorpay, Atlassian, Uber · **Level:** SDE-2 · **Time:** 45 to 60 minutes

---

## What the interviewer is looking for

A rate limiter controls how many requests a client can make in a time window, for example "100 requests per minute per API key". The question tests:

- **Algorithm knowledge.** Can you explain token bucket, leaky bucket, fixed window, sliding window log and sliding window counter, with their trade-offs?
- **Distributed correctness.** With 50 API servers, how do they share one count without race conditions?
- **Latency discipline.** The limiter sits in front of every request. It must add about 1 ms, not 20.
- **Failure thinking.** If Redis is down, do you let everyone through (fail open) or block everyone (fail closed)?
- **Product sense.** Clear `429` responses, headers that tell clients when to retry, different limits per plan.

A useful story: a payments API once had a client with a retry bug that sent the same failing request in a tight loop. Within minutes that one client was using a large share of the capacity, and other merchants saw timeouts. A per-key rate limiter would have contained it to that one key. That's the core value: **one noisy neighbour shouldn't hurt everyone else.**

---

## 1. Clarify requirements

### Questions to ask

1. Is this a library inside each service, a sidecar, or a central service / API gateway feature?
2. What do we limit on: user ID, API key, IP address, endpoint, or a combination?
3. What kind of rules: "100 per minute", "10 per second with bursts up to 20", daily quotas?
4. How accurate must it be? Is 105 requests allowed instead of 100 acceptable during a race?
5. What's the scale: total requests per second across the system, number of distinct clients?
6. Single region or multiple regions?
7. If the limiter itself fails, should we allow or reject traffic?

### Functional requirements (agreed)

- Limit requests per client key (API key, user ID or IP) per rule.
- Rules are configurable per endpoint and per plan (free: 100/min, paid: 10,000/min).
- When limited, return `HTTP 429 Too Many Requests` with headers: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `Retry-After`.
- Support burst-friendly limits (token bucket) and strict windows.
- Rule changes take effect within about a minute without redeploys.

### Non-functional requirements

- **Latency**: under 2 ms added at p99 for the check.
- **Scale**: 10 lakh (1 million) requests per second at peak across all API servers (assumption).
- **Availability**: the limiter must not become a single point of failure for the whole API.
- **Accuracy**: approximately correct. Small overshoot (say under 5%) during races is acceptable for API limits. For things like "OTP: max 3 per hour", we want it strict.
- **Distributed**: limits are global across all servers, not per server.

### Out of scope

- DDoS protection at the network layer (handled by the CDN / WAF, for example Cloudflare or AWS Shield).
- Billing for quota overages.

---

## 2. Back-of-the-envelope estimates

Assumptions:

- 10 lakh (1 million) requests per second at peak.
- 1 crore (10 million) distinct active keys per day (users and API keys), of which maybe 10 lakh are active in any given minute.
- Each request checks 1 to 2 rules (for example, per-user and per-endpoint).

**Limiter operations**

- 1 million requests × 1.5 rules = **15 lakh (1.5 million) counter operations per second** at peak.
- A single Redis node handles roughly 1 lakh simple operations per second. Our operations are small Lua scripts, so assume about 50,000 to 1 lakh per node.
- So we need roughly **15 to 30 Redis shards** (primaries), each with a replica. That's a medium Redis cluster.

**Memory**

- Token bucket state per key per rule: tokens (8 bytes) + last refill time (8 bytes) + key name (about 40 bytes) + Redis overhead (about 50 bytes) ≈ 100 bytes.
- 10 lakh active keys × 2 rules × 100 bytes = **200 MB**. Tiny. Even 1 crore keys is 2 GB.
- Sliding window log would be much larger: storing every timestamp for a 10,000/min limit is 10,000 × 8 bytes = 80 KB per key. For 10 lakh keys, 80 GB. This number is why we avoid the log algorithm for high limits.

**Network**

- Each check is one round trip to Redis, about 0.5 to 1 ms within the same data centre. That fits the 2 ms budget only if we do **one** round trip per check (hence Lua scripts or pipelining).

**What the numbers tell us**

- Memory is not a concern; throughput and latency are.
- One Redis node can't do it; a sharded cluster is needed.
- We need a local fallback or approximation to avoid a Redis round trip for every single request if we grow 10x.

---

## 3. API design

The rate limiter is mostly internal. It has two interfaces: a check API used by the gateway, and an admin API for rules.

### Check (internal, called by gateway or middleware)

```
POST /internal/v1/ratelimit/check
{
  "keys": [
    { "rule_id": "api_default_paid", "key": "apikey:ak_9f8e7d" },
    { "rule_id": "endpoint_payments_create", "key": "apikey:ak_9f8e7d" }
  ],
  "cost": 1
}

200 OK
{
  "allowed": false,
  "limit": 100,
  "remaining": 0,
  "reset_at_ms": 1766471460000,
  "retry_after_ms": 1800,
  "violated_rule": "endpoint_payments_create"
}
```

In practice this is a gRPC call or an in-process library call that talks to Redis directly, to save a network hop. `cost` lets expensive endpoints (like a report export) consume more than 1 token.

### Response to the end client when limited

```
HTTP/1.1 429 Too Many Requests
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1766471460
Retry-After: 2
Content-Type: application/json

{ "error": "rate_limited", "message": "Too many requests. Retry after 2 seconds." }
```

### Rules admin

```
PUT /admin/v1/rules/api_default_paid
{
  "match": { "plan": "paid" },
  "algorithm": "token_bucket",
  "capacity": 200,
  "refill_per_second": 100,
  "key_by": ["api_key"],
  "mode": "enforce"        // or "shadow" to only log
}
200 OK
```

**Shadow mode** is worth mentioning: a new rule first runs in "log only" mode so you can see who would be blocked before turning it on. It's how you avoid accidentally blocking your biggest customer.

---

## 4. Data model

### Rules (source of truth)

Stored in a small relational table or a config service (etcd, Consul, or a Git-backed config).

| Field | Example |
|---|---|
| `rule_id` | `api_default_paid` |
| `match` | plan = paid, endpoint = `/v1/payments` |
| `algorithm` | token_bucket / sliding_window |
| `capacity` | 200 |
| `refill_per_second` / `window_seconds` + `limit` | 100 / (60, 1000) |
| `key_by` | api_key, ip, user_id |
| `mode` | enforce / shadow |
| `updated_at`, `version` | |

Rules are few (hundreds), read constantly, and change rarely. Every gateway node caches all rules in memory and refreshes every 30 seconds or on a push notification.

### Counter state (Redis)

Token bucket, one hash per key:

```
Key:   rl:{api_default_paid}:apikey:ak_9f8e7d
Value: hash { tokens: 137.5, ts: 1766471458123 }
TTL:   2 × (capacity / refill rate), so idle keys disappear
```

Sliding window counter, two counters per key:

```
rl:{rule}:{key}:{window_start}  → integer count, TTL = 2 × window
```

### Why Redis

- In-memory, sub-millisecond operations.
- Atomic increments and **Lua scripts** that run atomically on the server, so read-modify-write races disappear.
- Built-in TTLs to clean up idle keys.
- Redis Cluster shards keys by hash slot automatically.

Alternatives: Memcached (no scripting, only atomic increment, enough for fixed windows), or a custom in-memory service. DynamoDB with conditional writes works but costs about 5 to 10 ms per check and is expensive at this QPS.

---

## 5. High-level architecture

```mermaid
flowchart LR
    C[Clients] --> EDGE[CDN / WAF<br/>IP-level DDoS limits]
    EDGE --> LB[Load balancer]
    LB --> GW1[API gateway node 1<br/>+ limiter library]
    LB --> GW2[API gateway node 2<br/>+ limiter library]
    LB --> GW3[API gateway node N]
    GW1 --> R[(Redis Cluster<br/>counters, sharded)]
    GW2 --> R
    GW3 --> R
    CFG[(Rules store<br/>Postgres / etcd)] --> RS[Rules service]
    RS -- push / poll --> GW1
    RS -- push / poll --> GW2
    RS -- push / poll --> GW3
    GW1 --> SVC[Backend services]
    GW1 -- decisions, metrics --> M[Metrics / logs]
```

### Where the limiter lives: options

| Placement | Pros | Cons |
|---|---|---|
| Inside each service (library) | No extra hop | Each team re-implements; inconsistent |
| API gateway (library inside gateway) | One place, consistent, before traffic reaches services | Gateway becomes critical; only limits at the edge |
| Sidecar (service mesh, for example Envoy) | Language-agnostic, also for internal calls | Operational complexity |
| Separate central limiter service | Clean separation, easy to update | Extra network hop per request (1 to 2 ms) |

**Choice:** rate limiting in the **API gateway** as a library that talks directly to Redis. Envoy's global rate limit service is a real-world example of the central-service approach; mention it as an alternative.

### Request flow

1. Request arrives at a gateway node.
2. Gateway authenticates and extracts the key (API key, user ID; IP for anonymous traffic).
3. Gateway finds matching rules from its in-memory rule cache.
4. Gateway runs one Lua script on Redis per rule (or one script for all rules if the keys are on the same shard, using hash tags).
5. If any rule denies: return 429 with headers. Log the decision.
6. Else forward to the backend, adding `X-RateLimit-Remaining` to the response.

### Rule update flow

1. Admin updates a rule through the admin API.
2. Rules service writes it to the store with a new version.
3. Gateways get a push (or poll every 30 seconds), swap the in-memory rule set atomically.

---

## 6. Deep dives

### Deep dive 1: choosing the algorithm

| Algorithm | How it works | Pros | Cons | Memory per key |
|---|---|---|---|---|
| Fixed window counter | Count requests in each calendar minute; reset at the minute boundary | Simplest, one INCR | Burst of 2x at boundaries: 100 at 10:00:59 and 100 at 10:01:00 | 1 counter |
| Sliding window log | Store a timestamp per request; count those in the last 60 s | Exact | Memory grows with the limit | Up to `limit` timestamps |
| Sliding window counter | Weighted mix of current and previous window: `prev × (1 − elapsed fraction) + current` | Smooth, cheap, close to exact | Approximation (assumes even spread in the previous window) | 2 counters |
| Token bucket | Bucket holds up to `capacity` tokens, refills at `r` per second; each request takes 1 | Allows controlled bursts, smooth average; widely used | Two values to update atomically | 2 numbers |
| Leaky bucket | Requests enter a queue, processed at a fixed rate | Perfectly smooth output | Adds latency; queued requests may become stale | Queue |

Worked example of the fixed window problem: limit is 100 per minute. A client sends 100 requests at 10:00:59 and 100 at 10:01:01. Both windows are within limit, but the server got 200 requests in 2 seconds.

Worked example of the sliding window counter: limit 100 per minute. Previous minute had 80 requests; we are 15 seconds (25%) into the current minute, which has 30 so far. Estimated count = 80 × 0.75 + 30 = 90. Under 100, so allowed.

**Choice:** **token bucket** as the default, because API clients naturally burst (a page load fires 10 calls at once), and it's easy to explain to customers ("100 per second, bursts up to 200"). Use **sliding window counter** for strict "N per window" rules like OTP limits. Mention that Stripe has publicly described using token buckets for its API rate limiting.

### Deep dive 2: race conditions in a distributed counter

The naive approach:

```
tokens = GET key          # server A reads 1
if tokens > 0:            # server B also reads 1
    SET key tokens - 1    # both write 0, both allow
```

Two servers both read "1 token left", both allow, and the client gets 2 requests through. At high concurrency this overshoot can be large.

Fixes:

1. **Atomic operations**: for fixed windows, `INCR` is atomic. Check the returned value: if it's greater than the limit, deny. Set the TTL with `EXPIRE` on first creation (or use `SET key 0 EX 60 NX` then `INCR`).
2. **Lua script**: Redis runs a Lua script atomically, so read, compute, write happens without interleaving. This is the standard answer for token bucket.
3. **Locks**: a distributed lock per key. Too slow; avoid.

Token bucket Lua script (sketch):

```lua
-- KEYS[1] = bucket key; ARGV = capacity, refill_per_ms, now_ms, cost
local b = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local capacity, rate, now, cost = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3]), tonumber(ARGV[4])
local tokens = tonumber(b[1]) or capacity
local ts = tonumber(b[2]) or now
tokens = math.min(capacity, tokens + (now - ts) * rate)
local allowed = 0
if tokens >= cost then tokens = tokens - cost; allowed = 1 end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', now)
redis.call('PEXPIRE', KEYS[1], math.ceil(capacity / rate) * 2)
return { allowed, tokens }
```

**Clock problem**: `now_ms` comes from the gateway's clock. Different gateways may differ by a few milliseconds, which is harmless. To avoid it entirely, use Redis's own clock (`redis.call('TIME')`) inside the script.

### Deep dive 3: scaling beyond one Redis round trip per request

At 10 lakh requests per second, even a well-sharded Redis cluster is a big shared dependency. Options:

**A. Shard by key.** Redis Cluster spreads keys by hash slot. Each key lives on one shard. Use hash tags (`rl:{ak_9f8e7d}:...`) to keep all of one client's rule keys on the same shard, so one script can check several rules at once.

**B. Local token buckets with periodic sync.** Each gateway keeps a local bucket per key, holding a share of the global limit. For example, with 10 gateways and a limit of 1,000/s, each local bucket allows 100/s. This needs no network call per request. The problem: load is rarely spread evenly, so a client hitting one gateway only gets 100/s. Improvement: gateways report usage to Redis every 100 ms and fetch an updated share. This trades accuracy for latency.

**C. Batching ("lease" tokens).** A gateway takes 50 tokens from Redis at once and serves the next 50 requests locally. Fewer Redis calls, small risk of over-allocation if the gateway dies with leased tokens (they're just lost, which only makes the limit stricter).

**D. Hot keys.** One giant customer sending 1 lakh requests per second all hits one Redis shard. Use approach C for that key, or split the key into sub-buckets (`key#0` to `key#9`, each with one-tenth of the limit, picked at random).

**Choice:** Approach A by default. Add C for high-volume keys. Mention B as the way to keep working when Redis is unreachable.

### Deep dive 4: failure mode (fail open or fail closed?)

If Redis is slow or down:

- **Fail open** (allow all traffic): the API stays up, but we lose protection. Fine for general API limits, because the backend usually has its own capacity protections (autoscaling, load shedding).
- **Fail closed** (deny all): safe for abuse-sensitive limits (OTP sending, login attempts, money transfers), but causes a full outage for the feature.

Practical answer:

- Set a tight timeout on the Redis call (for example, 5 ms).
- On timeout or error, fall back to a **local in-memory limiter** with a conservative per-node share of the limit. This is approximate but still protects.
- Per rule, configure `on_failure: open | closed | local`. OTP and login rules use `closed` or `local`; general API rules use `local`.
- Circuit breaker: after many Redis errors, stop calling Redis for 10 seconds and use local mode, to avoid piling on.
- Alert loudly, because running in degraded mode is invisible otherwise.

---

## 7. Scaling and bottlenecks

| Bottleneck | Symptom | Fix |
|---|---|---|
| Redis CPU on a shard | Latency rising for some keys | More shards; reshard hash slots; spread hot keys |
| Network round trips | p99 above 2 ms | Lua scripts (one trip), pipelining, token leasing |
| Hot key (big customer) | One shard much busier | Sub-buckets, leasing, local buckets for that key |
| Rule matching cost | CPU on gateway | Precompile rules into a lookup map by (plan, endpoint) |
| Multi-region | Global limit across regions | Per-region limits (split the quota, for example 60/40 by traffic), with async sync of totals; strict global limits need a cross-region call, which is too slow for most cases |
| Memory | Many idle keys | TTLs on every key |

**Multi-region** deserves a sentence: true global accuracy across Mumbai and Virginia would need a 200 ms round trip, which is unacceptable. So split limits per region, or accept that a client can briefly exceed the limit by using two regions at once.

---

## 8. Reliability and failure handling

| Failure | Impact | Handling |
|---|---|---|
| Redis shard primary dies | Keys on that shard unavailable for seconds | Replica promotion (Redis Sentinel or Cluster failover); local fallback during failover. Some counts reset, which briefly lets extra traffic through. Acceptable. |
| Redis whole cluster down | No global counts | Local limiter mode, alert, per-rule fail policy |
| Rule service down | No rule updates | Gateways keep using last known rules; they're cached in memory and on disk |
| Bad rule pushed (limit = 0) | Everyone blocked | Shadow mode first, validation (reject limits below a floor), quick rollback by version |
| Gateway clock skew | Slight token errors | Use Redis server time in scripts |
| Client ignores 429 and retries in a loop | Wasted capacity | 429s are cheap (no backend call); escalate to IP-level block at the WAF for repeat offenders |

**Observability**: track allowed versus denied per rule, Redis latency p99, fallback-mode activations, top limited keys. A dashboard "who is being limited right now" helps support teams answer customer tickets.

---

## 9. Trade-offs and alternatives

| Decision | Choice | Alternative | Trade-off |
|---|---|---|---|
| Algorithm | Token bucket (default), sliding window counter (strict) | Fixed window, sliding log | Bursts allowed and cheap memory vs exactness |
| Placement | API gateway library + Redis | Central limiter service, sidecar | One less hop vs cleaner separation |
| State store | Redis Cluster | Memcached, DynamoDB, in-memory only | Atomic scripts + speed vs cost and durability |
| Atomicity | Lua scripts | Locks, optimistic retries | Fast and simple vs portability |
| Failure | Local fallback, per-rule open/closed | Always open or always closed | Protection plus availability vs simplicity |
| Accuracy | Approximate (small overshoot) | Strictly exact | Latency and cost vs precision |
| Multi-region | Per-region quotas | Global synchronous counter | Low latency vs exact global limit |

---

## 10. Follow-up questions

**Q1. How do you limit by IP when many users share one IP (an office or a mobile carrier's NAT)?**
IP limits must be generous and used only for unauthenticated traffic. For logged-in traffic, limit by user ID or API key. Indian mobile carriers put many users behind shared IPs, so a strict per-IP limit would block legitimate users.

**Q2. How do you implement "max 3 OTPs per phone number per hour, and 10 per day"?**
Two sliding window counter rules keyed by phone number, both checked in one Lua script, fail closed. Also limit per device and per IP to stop someone cycling through phone numbers.

**Q3. How do clients know how to behave?**
Return `Retry-After` and `X-RateLimit-*` headers. Document them. Good SDKs read them and back off with jitter.

**Q4. How would you rate limit a long-running or expensive operation, not just requests?**
Use cost-based tokens (a report export costs 50 tokens), or limit concurrency (max 5 in-flight exports per account) with a counter that is incremented at start and decremented at finish, with a TTL to handle crashes.

**Q5. How do you test a rate limiter?**
Unit tests with a fake clock for each algorithm; concurrency tests firing parallel requests and checking the overshoot; load tests at target QPS measuring p99 latency; chaos tests killing a Redis shard.

**Q6. How is a rate limiter different from load shedding?**
A rate limiter enforces fairness per client according to a contract. Load shedding protects the server as a whole: when overloaded, drop low-priority traffic regardless of who sent it. You need both.

**Q7. Can you do this without Redis?**
Yes: local limiters per node with limit divided by node count, if accuracy can be loose. Or a gossip protocol where nodes share counts. Or a dedicated limiter service that owns keys via consistent hashing (each key's counter lives in the memory of one limiter node).

**Q8. A customer says "I was limited at 80 requests, but my limit is 100." How do you debug?**
Check which rule fired (logged in the decision), whether there's a second rule (per endpoint), whether their traffic came through two API keys or a shared IP, and the token bucket state over time. Logging `violated_rule` in every 429 makes this quick.

---

## 11. Common mistakes

1. Only knowing one algorithm, or describing the fixed window without its boundary problem.
2. GET then SET in Redis, with no mention of race conditions.
3. Two or three Redis round trips per request.
4. Not deciding what happens when Redis fails.
5. Limiting only by IP.
6. Forgetting headers and `Retry-After`, so clients retry immediately and make it worse.
7. No TTLs, so memory grows forever.
8. Ignoring hot keys from very large customers.

---

## 12. How to run the 45 minutes

| Minute | What to do |
|---|---|
| 0 to 5 | Clarify: placement, key types, rule types, accuracy, failure policy |
| 5 to 9 | Requirements written down; estimates of ops/sec, memory, Redis shards |
| 9 to 13 | API: check, 429 response with headers, admin rules API |
| 13 to 22 | Algorithms table with worked examples; pick token bucket |
| 22 to 28 | Architecture diagram; request flow; rule distribution |
| 28 to 35 | Race conditions and Lua script |
| 35 to 40 | Scaling: sharding, hot keys, leasing; multi-region |
| 40 to 44 | Failure modes: fail open/closed, local fallback |
| 44 to 45 | Summary |

---

## Practise it

1. Explain all 5 algorithms in under 5 minutes, each with a 1-line weakness. Draw the fixed window boundary burst.
2. Write the token bucket logic in pseudo-code from memory, then the Lua version.
3. Calculate Redis shards needed for 2 lakh, 10 lakh and 50 lakh requests per second.
4. Answer out loud: "Redis is down. What happens to login, OTP and search endpoints?" Each should have a different answer.
5. Variation drill: design a rate limiter for a single-node service with no Redis. Then for a mobile app SDK that must limit its own calls.
