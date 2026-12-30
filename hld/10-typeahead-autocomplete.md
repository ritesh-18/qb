# 10 · Search autocomplete (typeahead)

**Asked at:** Google, Amazon, Flipkart, Microsoft, LinkedIn, Swiggy, Myntra · **Level:** SDE-2 · **Time:** 45 to 60 minutes

## What the interviewer is looking for

As you type "iph" into a search box, a list appears: "iphone 16", "iphone 16 pro max", "iphone cover". That list has to arrive in under about 100 ms, for every keystroke, for crores of users. This question tests whether you can:

- Pick a data structure that answers prefix queries fast (a **trie**, or precomputed prefix → top-K tables) and explain why a plain database `LIKE 'iph%'` query won't do.
- Separate the **read path** (serve suggestions in milliseconds) from the **write path** (collect what people search, count it, rebuild the index offline or in near real time).
- Do the estimates and notice that QPS is very high (one request per keystroke) while the data set is small enough to fit in memory.
- Handle real concerns: trending queries, personalisation, typos, multiple languages (Hinglish), and filtering offensive suggestions.

A strong SDE-2 answer keeps the serving path dumb and fast, and pushes the clever work (ranking, aggregation) offline.

## 1. Clarify requirements

### Questions to ask

- Is this for a web search engine, or for an e-commerce site's product search? (Assume a large e-commerce or general search box. The design is nearly the same.)
- How many suggestions? (Top 5 to 10.)
- Ranked by what? Popularity only, or also freshness and personalisation? (Popularity plus recency, with light personalisation as a follow-up.)
- How fresh must new trends be? If a cricket match ends and everyone searches "ind vs aus highlights", how quickly should it appear? (Within about 10 to 15 minutes is fine.)
- Do we need spelling correction? (Nice to have, discuss briefly.)
- Languages? (English and Hinglish typed in Latin script; other scripts as a follow-up.)

### Functional requirements

1. Given a prefix typed by the user, return the top K (say 8) suggested completions.
2. Suggestions are ranked mostly by how often people searched for them, weighted towards recent searches.
3. New popular queries appear within about 15 minutes.
4. Offensive or blocked terms never appear.

### Non-functional requirements

| Property | Target |
|---|---|
| Latency | p99 under 50 ms server side, so the user sees results under about 100 ms end to end |
| Availability | 99.99%; if suggestions fail, search still works, so the feature can degrade silently |
| Consistency | Eventual. Two users seeing slightly different lists is fine |
| Scale | Very high read QPS, see estimates |

### Out of scope

Full search results ranking, ads in suggestions, voice search, and the search engine itself.

## 2. Back-of-the-envelope estimates

All numbers are **assumptions** for a large Indian consumer platform.

**Traffic**

- Daily active users: 10 crore (100 million).
- Searches per user per day: 5.
- Characters typed per search: about 15, but the client only calls the API after debouncing (wait about 100 ms of no typing) and skips the first character. Assume **6 API calls per search**.
- Requests per day: 100M × 5 × 6 = 3 billion.
- Average QPS: 3 × 10⁹ / 86,400 ≈ **35,000 QPS**.
- Peak (assume 3x average, evening): **about 1 lakh (100,000) QPS**.

**Data size**

- Unique queries worth suggesting: suppose we keep the top 10 crore (100 million) distinct queries after removing the long tail (queries searched fewer than a few times).
- Average query length: 20 bytes. Raw strings: 100M × 20 B = 2 GB.
- A trie that also stores a top-K list at each node is bigger. Rough estimate: number of nodes ≈ total characters in unique queries, but heavy sharing of prefixes. Say 50 crore (500 million) nodes in the worst case. That is too big for one naive object trie. Two ways to shrink: (a) store top-K only for prefixes up to length 15 or so; (b) use a compact precomputed table of `prefix → top-K` for only the prefixes that actually get typed.
- A practical number: about 30 crore distinct prefixes × (8 suggestions × 8-byte ID + overhead about 100 B) ≈ 30 GB. Fits across a handful of servers, or even one large-memory machine, with replicas.

**Write side (logging)**

- Every completed search is logged: 100M × 5 = 50 crore (500 million) search events per day ≈ 6,000 per second. At 100 bytes each that is 50 GB per day of logs, processed by a stream and a daily batch job.

Takeaway: **reads are huge and latency critical; the index is small enough for memory; writes are batched.**

## 3. API design

```http
GET /v1/suggest?q=iph&limit=8&lang=en&ctx=home
→ 200
{
  "prefix": "iph",
  "suggestions": [
    { "text": "iphone 16", "type": "query" },
    { "text": "iphone 16 pro max", "type": "query" },
    { "text": "iphone cover", "type": "query" },
    { "text": "Apple iPhone 15 (Black, 128 GB)", "type": "product", "id": "p_88" }
  ],
  "version": "2026-12-23T10:15Z"
}
```

Notes to mention:

- It is a `GET`, so responses can be cached by the CDN and browser for a short time (`Cache-Control: max-age=60`).
- The prefix is normalised before lookup: lowercase, trim, collapse spaces, remove most punctuation.
- Logging of the final search happens on a separate endpoint, not on every keystroke:

```http
POST /v1/search/log
{ "query": "iphone 16 pro", "user_id": "u_1", "ts": 1734950000, "selected_from_suggest": true }
→ 202
```

## 4. Data model

There are two "databases" here, one for each path.

**Serving index (in memory)**

Option A, trie with cached top-K at each node:

```text
TrieNode {
  children: Map<char, TrieNode>
  topK: [ (queryId, score) x 8 ]    // precomputed during build
  isEnd: bool
}
```

Option B, flat prefix table (what many real systems end up with):

```text
key:   "iph"
value: ["iphone 16", "iphone 16 pro max", "iphone cover", ...]   // already sorted
```

Option B can live in a key-value store (Redis, RocksDB, or an in-process hash map loaded from a file). Lookup is one hash probe: O(1) and very cache friendly.

**Query statistics (offline)**

```text
query_counts_daily   (in a data warehouse / Hive / BigQuery / Spark tables)
  date, normalised_query, count

query_scores        (output of the aggregation job)
  normalised_query PK, score, last_seen, is_blocked
```

**Blocklist**

A small table of banned terms and patterns, managed by a trust and safety team, applied during build and again at serve time as a cheap safety net.

**Choice of store:** the serving index is built as an immutable file (for example a sorted SSTable or a serialized trie), shipped to object storage, and loaded into memory by serving nodes. This is simpler and faster than querying a live database, and lets us roll back by loading the previous file.

## 5. High-level architecture

```mermaid
flowchart LR
  U[User typing] -->|debounced GET| CDN[CDN / edge cache]
  CDN --> LB[Load balancer]
  LB --> SS1[Suggest server 1<br/>in-memory index]
  LB --> SS2[Suggest server N<br/>in-memory index]

  U -->|search submitted| LOG[Search log API]
  LOG --> K[(Kafka: search-events)]

  K --> STREAM[Stream job<br/>Flink: 5-min windows]
  K --> LAKE[(Data lake / S3)]
  LAKE --> BATCH[Daily Spark job<br/>counts + decay]

  BATCH --> BUILD[Index builder]
  STREAM --> BUILD
  BL[(Blocklist)] --> BUILD
  BUILD --> OBJ[(Object storage<br/>versioned index files)]
  OBJ -->|load new version| SS1
  OBJ -->|load new version| SS2
```

### Read path

1. The browser debounces keystrokes and calls `/suggest?q=iph`.
2. The CDN may have the answer for popular short prefixes (`"i"`, `"ip"`, `"iph"` are the same for everyone without personalisation). A large share of traffic can be absorbed here.
3. On a miss, a suggest server normalises the prefix, looks it up in its in-memory index, and returns the top K. No network hop to a database.

### Write path

1. Submitted searches are logged to Kafka.
2. A **daily batch job** computes long-term popularity with time decay (searches from last week count more than from six months ago).
3. A **streaming job** computes counts over the last 5 to 15 minutes to catch trending queries.
4. The **index builder** merges both, filters the blocklist, computes the top K per prefix, writes a new index file version, and tells servers to load it.

## 6. Deep dives

### Deep dive 1: Trie vs prefix table vs search engine

| Approach | Lookup cost | Memory | Updates | Notes |
|---|---|---|---|---|
| SQL `LIKE 'iph%'` + `ORDER BY count` | Index range scan, then sort | Small | Easy | Too slow at 1 lakh QPS, sort per request |
| Plain trie, walk the subtree to find top K | O(p + size of subtree) | Medium | Easy | Subtree for "a" has crores of nodes; too slow |
| Trie with top-K cached at each node | O(p) | Larger (K entries per node) | Rebuild offline | Classic interview answer |
| Flat prefix → top-K table | O(1) hash lookup | Similar to above, no pointer overhead | Rebuild offline | Simplest to shard and cache |
| Elasticsearch completion suggester (FST) | Very fast | Compact | Near real time | Good off-the-shelf choice |

**What I'd choose:** build a trie **offline** because it is the easiest way to compute top-K for every prefix (do a post-order walk: each node's top-K is the merge of its children's top-K plus itself). Then **serialise the result as a flat prefix table** for serving. You get the clarity of a trie and the speed and shardability of a hash map.

Limit prefix length to around 20 characters. Beyond that, very few queries share a prefix, and you can fall back to a slower path or return nothing.

How the top-K merge works during build: each child already holds its best K. The parent merges up to 26+ small sorted lists of length K and keeps the best K. With K = 8 this is cheap, and the whole build is roughly linear in the number of nodes.

### Deep dive 2: Ranking: popularity, recency and trends

A raw count would keep "facebook login" on top forever and never show "ind vs aus live" during a match. Use a score like:

```text
score(q) = Σ over days d of  count(q, d) × decay^(days_ago(d))      // long-term, decay ≈ 0.9
         + w_trend × count_last_15_min(q) / expected_count(q)          // short-term spike
```

- The decay term means a query searched heavily a year ago slowly fades.
- The trend term compares recent volume with the normal volume, so a sudden spike rises fast.
- Clamp the trend boost so one bot can't push a query to the top: count **unique users**, not raw searches, and drop traffic flagged as automated.

Freshness strategy: rebuild the full index once a day; every 10 to 15 minutes, build a small **delta index** containing only trending queries and their prefixes. Serving merges the base and delta lists at read time (two lookups, merge two sorted lists of 8). Cheap and fresh.

### Deep dive 3: Sharding and replication of the serving index

If the index is 30 GB, one server with 64 GB RAM can hold all of it. Then you don't need sharding at all: just replicate the full index to N servers and load-balance. That is the simplest answer and you should say so.

If the index grows (more languages, personalised entries), shard it:

- **By first characters** ("a–c" on shard 1, ...). Simple, but very uneven, since far more queries start with "s" than with "x". You'd need a mapping table based on actual traffic.
- **By hash of the prefix.** Even distribution. Each lookup goes to exactly one shard because we look up the exact prefix string. This works well with the flat prefix table.

Then replicate each shard 3 or more times across zones. A thin routing layer (or client-side consistent hashing) sends `hash(prefix) → shard`.

Rolling out a new index version: servers download the new file in the background, load it into a second memory region, then atomically swap a pointer. The old version stays for one cycle so we can roll back if the new one is bad (for example, it contains an offensive term that slipped through).

### Deep dive 4: Personalisation, typos and languages

**Personalisation.** Keep a small per-user history (last 50 searches) in a fast key-value store. At serve time, fetch global top-K and user top-K for the prefix and blend them. This adds one lookup; keep it optional with a strict 10 ms timeout. Personalised responses must not be cached at the CDN; mark them `Cache-Control: private`.

**Typos.** "iphnoe" should still suggest "iphone". Options:
- Build the index with common misspellings mapped to correct queries (learned from logs: users who typed X then immediately searched Y).
- At serve time, if the exact prefix returns too few results, try edit-distance-1 variants of the prefix. Use a BK-tree or SymSpell-style precomputed deletes to keep it fast.

**Hinglish and scripts.** Indian users type "kurti for women", "kurtiyaan", or in Devanagari "कुर्ती". Normalise with transliteration, and store suggestions per language. The prefix table key becomes `(lang, prefix)`.

## 7. Scaling and bottlenecks

- **Client side first.** Debounce (100 to 150 ms), don't call for 1 character, cancel in-flight requests when a new key is pressed, and cache results in the browser. "ip" then "iph" then backspace to "ip" should not call the server again.
- **CDN caching.** Non-personalised suggestions for short prefixes are the same for everyone, and short prefixes are the most common. Cache them at the edge for 1 to 5 minutes.
- **Hot prefixes.** "a", "s", "i" are extremely hot. They are served from CDN and from in-process memory on every server, so there's no single hot shard.
- **Memory.** Limit K, limit prefix length, drop long-tail queries (fewer than N unique users), and use compact encodings (store query IDs, not strings, in each list; keep one string table).
- **Build time.** The daily batch job runs on Spark over billions of log rows. Partition by query hash to count, then build the trie per first-character partition in parallel.
- **Network.** Responses are tiny (under 1 KB), so bandwidth is not the bottleneck; connection handling is. Use HTTP/2 keep-alive.

## 8. Reliability and failure handling

| Failure | Effect | Handling |
|---|---|---|
| A suggest server dies | Some requests fail | Load balancer health checks remove it; others have the full index |
| Bad index version (offensive or empty) | Wrong suggestions | Validation step in builder (size checks, sample queries, blocklist check), canary rollout to 1% of servers, instant rollback to previous version |
| Kafka or stream job down | Trends go stale | Serve the last good index; trends just update later |
| Batch job fails | Index not refreshed | Keep yesterday's index; alert; it's still mostly correct |
| Personalisation store slow | Higher latency | 10 ms timeout, return global suggestions only |
| Whole suggest service down | No suggestions | Search box still works; client hides the dropdown. The feature fails open |

The important point: autocomplete is a nice-to-have on top of search. Design it so its failure is invisible except for the missing dropdown.

## 9. Trade-offs and alternatives

| Decision | Chosen | Alternative | Reason |
|---|---|---|---|
| Serving structure | Flat prefix → top-K table in memory | Live trie with subtree search | O(1) lookups, easy to shard and cache |
| Index updates | Immutable versions, daily base + 15-min delta | Update counts in place per search | Simpler, safe rollbacks, no locking on hot path |
| Ranking | Decayed popularity + trend boost | Pure count | Fresh and resistant to stale leaders |
| Off-the-shelf | Custom service | Elasticsearch completion suggester | ES is fine to start; custom wins at very high QPS and custom ranking |
| Caching | CDN for non-personalised prefixes | No edge caching | Absorbs a large share of traffic for free |
| Personalisation | Blend at serve time | Precompute per user | Per-user indexes are too big; blending is cheap |

## 10. Follow-up questions

**Q1. How do you make a breaking news query appear within minutes?**
Stream job (Flink or Kafka Streams) counts unique users per query in sliding 5-minute windows. Queries whose recent rate is far above their normal rate go into a delta index every few minutes. Servers merge delta and base at read time.

**Q2. How do you stop people from gaming suggestions, like a seller searching their own brand 10,000 times?**
Count unique users (and unique devices or IPs), not raw searches. Drop traffic from bots and known abusive accounts. Cap the contribution of any one user per query per day. Require a minimum number of distinct users before a query becomes eligible.

**Q3. How do you remove an offensive suggestion immediately?**
Add it to the blocklist. Serving nodes pull the blocklist every minute (it is small) and filter at read time, so it disappears within a minute, without waiting for the next index build. The next build drops it permanently.

**Q4. Why not just update the trie in place on every search?**
1 lakh QPS of reads plus thousands of writes per second on a shared structure needs locking, and each write must update top-K for every prefix of the query (up to 20 nodes). It makes the hot path slow and complex. Batch updates give 99% of the value with none of the contention.

**Q5. How would you support "search within category", like suggestions only in Electronics?**
Add the category to the key: `(category, prefix) → top-K`. Only build it for top categories to control size, and fall back to global suggestions filtered by category for the rest.

**Q6. How do you measure whether autocomplete is good?**
Suggestion click-through rate, keystrokes saved per search, the position of the clicked suggestion (lower is better), zero-result rate for searches started from suggestions, and latency p99. Run A/B tests for ranking changes.

**Q7. What is the memory cost of storing top-K at every trie node, and how do you reduce it?**
K pointers per node times the number of nodes. Reduce by storing top-K only for nodes with enough traffic, using 4-byte query IDs instead of strings, limiting depth, and compressing the trie into a radix tree (merge chains of single-child nodes).

**Q8. Would you use Redis sorted sets?**
A sorted set per prefix (`ZADD prefix:iph score "iphone 16"`) works and supports in-place updates with `ZINCRBY`. Good for a medium-scale system. At very high scale, memory for millions of sorted sets is large, and updates still need to touch every prefix. An in-process immutable table is faster and cheaper.

## 11. Common mistakes

- Querying a SQL database with `LIKE` on every keystroke.
- Walking the whole subtree of a trie on every request to find the top results.
- Not mentioning debouncing and client-side caching, which remove a large share of traffic.
- Trying to update counts in the serving structure on every search.
- Forgetting the write path entirely: where do the counts come from?
- Ignoring trends and offensive content filtering.
- Over-sharding: the whole index often fits in the RAM of one machine.
- Caching personalised results at the CDN.

## 12. How to run the 45 minutes

| Minutes | What to do |
|---|---|
| 0–5 | Clarify: top K, ranking signal, freshness, personalisation, languages. |
| 5–10 | Estimates: QPS per keystroke with debouncing, index size. Conclude "fits in memory, reads dominate". |
| 10–14 | API (GET with caching), normalisation, logging endpoint. |
| 14–20 | Data structures: trie, top-K per node, flat prefix table. Pick one and justify. |
| 20–28 | Architecture: read path (CDN → suggest servers), write path (Kafka → batch + stream → builder → object store). |
| 28–40 | Deep dives: ranking with decay and trends; sharding and index rollout; personalisation or typos if asked. |
| 40–45 | Failure handling, trade-offs, follow-ups. |

## Practise it

1. Implement a tiny version in TypeScript: build a trie from 1,000 (query, count) pairs, compute top-5 at each node with a post-order merge, and answer prefix queries. Then serialise it to a `Map<string, string[]>` and compare memory.
2. Redo the estimate assuming no debouncing (one call per character). How much does QPS grow? How would you defend the CDN layer?
3. Practise explaining the score formula with decay and trend boost in under 90 seconds.
4. With a friend as interviewer, have them ask "now add personalisation" at minute 30 and see if you can fit it in without redrawing everything.
5. Write down three ways the feature can fail open, and what the user sees in each.
