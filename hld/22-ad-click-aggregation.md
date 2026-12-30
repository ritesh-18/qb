# 22 · Ad click aggregation (real-time analytics)

**Asked at:** Google, Meta, Amazon, Microsoft, InMobi, Flipkart Ads, Swiggy Ads, Uber · **Level:** SDE-2 · **Time:** 45 to 60 minutes

## What the interviewer is looking for

An advertiser runs a campaign on your platform and pays per click. They open a dashboard and want to see "clicks per ad in the last 1 minute, 1 hour, today", updated almost live. The billing team needs the **exact** count at the end of the day, because money depends on it. The fraud team wants to drop fake clicks from bots. The ad-serving system wants live counts to stop showing an ad once its daily budget is spent.

This is a classic **streaming aggregation** problem. The interviewer wants to see that you can:

- Ingest a very high event rate reliably.
- Aggregate events into **time windows** (per minute, per hour) by key (ad id, campaign, country).
- Handle **late and duplicate events** correctly.
- Explain **event time vs processing time**.
- Provide both a **fast, approximate** real-time view and an **accurate, reconciled** view for billing. This is the Lambda vs Kappa architecture discussion.
- Answer "top N ads in the last M minutes" efficiently.

## 1. Clarify requirements

### Questions to ask

| Question | Why it matters |
|---|---|
| What queries must we support? Count per ad per minute? Top N ads? Filter by country or device? | Drives the aggregation keys. |
| How fresh must the dashboard be? | Seconds or minutes changes the design. |
| How accurate? Is approximate OK for dashboards? Exact for billing? | Two paths, or one exact path. |
| How late can events arrive? | Mobile apps send clicks hours later when offline. |
| Do we need deduplication? | Clients retry; network duplicates happen. |
| Retention of raw events and aggregates? | Storage sizing. |
| Is fraud filtering in scope? | Affects whether a click counts. |

### Functional requirements

1. Record click events: `{clickId, adId, campaignId, advertiserId, userId/deviceId, timestamp, country, device, ip}`.
2. Query the number of clicks for an ad (or campaign) in any minute over the last 90 days, and roll up to hours and days.
3. Query top 100 most-clicked ads in the last 1 minute, 5 minutes, 1 hour, optionally filtered by country.
4. Provide end-of-day exact counts for billing.
5. Filter invalid clicks (duplicates, known bots) before they count.
6. Feed live per-campaign spend to the ad server for budget pacing.

### Non-functional requirements

| Property | Target |
|---|---|
| Throughput | 1 lakh (100,000) clicks per second average; plan for 5 lakh at peak. |
| Freshness | Dashboard data within 30 seconds to 1 minute of the click. |
| Correctness | Billing counts exact: every valid click counted exactly once. |
| Durability | No click lost once accepted. |
| Query latency | Dashboard queries under 1 second. |
| Availability | Ingestion must be highly available; dashboards can degrade. |

### Out of scope

- The ad auction and ad serving itself.
- Impression tracking (similar design, 100 times the volume; mention).
- Advanced ML fraud detection (a filter stage, not designed in depth).
- Conversion attribution.

## 2. Back-of-the-envelope estimates

All numbers are **assumptions**.

### Event rate

- 1 lakh clicks per second average = 10^5 × 86,400 ≈ **86 crore (864 million) clicks per day**. Peak 5 lakh per second.
- (Impressions would be far higher. Typical click-through rates are around 1% or lower, so impressions could be 100 times this. We are only counting clicks here.)

### Raw event storage

- Each click event: about 300 bytes in a compact format (Avro or Protobuf).
- Per day: 8.64 × 10^8 × 300 bytes ≈ **260 GB per day**.
- Keep raw 90 days for audit and recomputation: about 23 TB. Compressed columnar files (Parquet) cut this by perhaps 4 to 5 times.

### Aggregated storage

- Active ads: assume 20 lakh (2 million) ads.
- Per-minute rows: only ads with at least one click in that minute produce a row. Assume 5 lakh ads clicked in any minute.
- 5 × 10^5 rows per minute × 1,440 minutes = 7.2 × 10^8 rows per day.
- Each row (ad_id, minute, count, maybe a few dimension breakdowns) about 50 bytes: ≈ **36 GB per day**. 90 days ≈ 3.2 TB. With dimensions (country, device), multiply by a few times.

### Bandwidth

- 1 lakh events/s × 300 bytes = 30 MB/s in. Peak 150 MB/s. Kafka handles this comfortably with enough partitions.

### Query load

- Assume 50,000 advertisers, each dashboard refreshing every 30 s during business hours, with 10% online: 5,000 / 30 ≈ 170 queries per second. Small.

## 3. API design

### Click ingestion

Clicks usually come via a redirect: the ad links to `https://click.example.com/c?token=...`. The click service logs the event and redirects (HTTP 302) to the advertiser's page.

```
GET /c?token=<signed: adId, campaignId, impressionId, ts>
-> 302 Location: https://advertiser.com/landing
```

The signed token prevents tampering. The `impressionId` ties the click to a served ad, which helps fraud checks and deduplication.

Server-to-server or SDK batch:

```
POST /v1/events/clicks
Body: { "events": [ { "clickId": "uuid", "adId": "A1", "ts": 1727764800123, ... } ] }
Response 202
```

### Query APIs

```
GET /v1/ads/{adId}/clicks?from=2026-10-01T10:00:00+05:30&to=2026-10-01T11:00:00+05:30&granularity=minute
Response 200
{ "adId": "A1", "points": [ { "t": "2026-10-01T10:00:00+05:30", "clicks": 132 }, ... ],
  "dataStatus": "PRELIMINARY" | "FINAL" }

GET /v1/ads/top?window=5m&limit=100&country=IN
Response 200
{ "asOf": "...", "ads": [ { "adId": "A9", "clicks": 52340 }, ... ] }

GET /v1/campaigns/{campaignId}/spend?date=2026-10-01
Response 200 { "validClicks": 120034, "spendPaise": 600170000, "status": "FINAL" }
```

`dataStatus` tells the advertiser whether a number is preliminary (real-time path) or final (reconciled).

## 4. Data model

### Raw events (Kafka, then object storage)

```
ClickEvent {
  clickId: string        // unique, generated at the click server
  impressionId: string
  adId, campaignId, advertiserId: string
  deviceId, ipHash: string
  country, deviceType: string
  eventTime: long        // when the click happened (ms)
  receivedTime: long     // when our server got it
}
```

Kafka topic `clicks.raw`, partitioned by `adId` so all clicks for an ad go to the same partition and the same aggregation task.

Raw events are also written to object storage as Parquet files partitioned by `date/hour`. This is the **immutable source of truth** for billing and recomputation.

### Aggregates (OLAP store)

**ad_clicks_minute**

| Column | Notes |
|---|---|
| ad_id | |
| minute_start | Event-time minute (UTC) |
| country, device_type | Optional dimensions |
| clicks | Count |
| version / source | REALTIME or BATCH |

Primary key or sort key: `(ad_id, minute_start)`.

Rollup tables: `ad_clicks_hour`, `ad_clicks_day`, `campaign_clicks_day`.

### Database choice

- An **OLAP (analytical) column store** such as Apache Druid, Apache Pinot or ClickHouse. These are built for fast filtered aggregations over time ranges, with real-time ingestion from Kafka. LinkedIn built Pinot for exactly this kind of user-facing analytics.
- Alternatively, Cassandra with row key `(ad_id, day)` and clustering on minute, if queries are only "per ad over time". Cassandra is weaker for ad hoc group-bys like "top ads by country".

**Top-N in real time:** a small Redis sorted set per window and country, or computed inside the stream processor and written to a cache.

## 5. High-level architecture

```mermaid
flowchart LR
    U[Users click ads] --> CS[Click service: log + 302 redirect]
    CS --> K1[[Kafka: clicks.raw<br/>partitioned by adId]]
    K1 --> DD[Dedup + fraud filter<br/>stream job]
    DD --> K2[[Kafka: clicks.valid]]
    K2 --> AGG[Stream aggregator: Flink<br/>1-min tumbling windows by adId]
    AGG --> OLAP[(OLAP store: Druid / Pinot / ClickHouse)]
    AGG --> TOPN[Top-N job] --> RC[(Redis: top ads cache)]
    AGG --> BUD[[Kafka: campaign spend]] --> ADS[Ad server: budget pacing]
    K1 --> ARCH[Archiver] --> S3[(Object storage: raw Parquet)]
    S3 --> BATCH[Daily batch job: Spark<br/>exact recount]
    BATCH --> OLAP
    BATCH --> BILL[(Billing DB)]
    Q[Query service] --> OLAP
    Q --> RC
    DASH[Advertiser dashboard] --> Q
```

### Flow 1: a click

1. User taps an ad. The click service validates the signed token, generates a `clickId` (UUID), writes the event to Kafka with `acks=all` (wait for replicas), then redirects the user. Writing to Kafka is fast (a few ms). If Kafka is slow, we still redirect and buffer locally, because users should not be kept waiting.
2. The archiver writes raw events to object storage every few minutes.

### Flow 2: real-time aggregation

1. A **dedup and filter** stream job removes duplicate `clickId`s (keeps a short-lived set of seen ids) and applies simple fraud rules (too many clicks from one device on one ad in a minute, known bad IPs). Valid clicks go to `clicks.valid`.
2. The **aggregator** (Apache Flink) reads `clicks.valid`, groups by `adId` and **event-time** minute, and counts. When a minute's window closes (after the watermark passes, see deep dive 2), it emits `(adId, minute, count)`.
3. Results are written to the OLAP store, which makes them queryable within seconds.
4. A top-N job keeps a running count per ad over sliding windows and publishes the top 100 to Redis every few seconds.
5. Per-campaign spend updates go to the ad server so it can stop serving ads whose budget is exhausted.

### Flow 3: daily reconciliation

1. After the day ends plus a grace period (for late events), a Spark batch job reads the day's raw Parquet files.
2. It deduplicates by `clickId` across the whole day, applies the full fraud model (which may be slower and smarter than the streaming filter), and computes exact counts per ad per minute and per campaign per day.
3. It overwrites the real-time aggregates for that day in the OLAP store and marks them `FINAL`. It writes billing totals to the billing DB.

## 6. Deep dives

### Deep dive 1: Lambda vs Kappa, and why we have two paths

**Lambda architecture:** a fast streaming path for fresh approximate results, plus a batch path that recomputes exact results from raw data later. The batch result replaces the streaming result.

- Pros: billing is based on a simple, reproducible batch over immutable data. Bugs in the streaming job can be fixed by recomputing.
- Cons: two code paths computing the same thing; they can drift.

**Kappa architecture:** one streaming path only. To recompute, replay the raw events from Kafka (or storage) through a new version of the stream job.

- Pros: one code base.
- Cons: needs long retention in Kafka or replay from storage; exactly-once streaming must be rock solid for billing.

**What I'd choose:** for money, a Lambda-style design with a batch reconciliation for billing is the safer, more explainable answer. Modern engines like Flink can run the same code in batch and streaming mode, which reduces the drift problem. Mention that some companies run Kappa with exactly-once Flink and are happy with it.

### Deep dive 2: event time, windows, watermarks and late events

**Event time** is when the click happened on the phone. **Processing time** is when our system processed it. They differ because of network delays, mobile apps sending events in batches, and backlogs.

If we bucket by processing time, a click at 10:00:58 that arrives at 10:01:03 lands in the wrong minute. For billing and accurate graphs, use **event time**. (Be careful with client-supplied times: they can be wrong or fake. Use server receive time for clicks through our redirect, and client time only for SDK events, with sanity limits.)

**Tumbling windows:** fixed, non-overlapping intervals (10:00 to 10:01, 10:01 to 10:02). Used for per-minute counts.

**Sliding windows:** overlapping (last 5 minutes, updated every 10 seconds). Used for "top ads in the last 5 minutes".

**Watermark:** the stream processor's estimate that "all events with event time before T have probably arrived". A common rule: watermark = max event time seen minus 30 seconds. When the watermark passes 10:01:00, the 10:00 window is closed and emitted.

**Late events:** events with event time before the watermark.

| Option | Effect |
|---|---|
| Drop them | Simple; slightly undercounts |
| Allowed lateness (say 5 minutes): re-emit an updated count for that window | OLAP store upserts the new count |
| Send to a side output; let the batch job fix it | Real-time slightly off; final exact |

**What I'd choose:** watermark 30 seconds behind, allowed lateness of a few minutes with updates, and anything later goes to the batch reconciliation. Billing always uses the batch numbers.

### Deep dive 3: exactly-once counting and deduplication

Duplicates come from: user double-taps, client retries, the click service retrying a Kafka write, and the stream job restarting and reprocessing.

**At the source:** every click gets a `clickId` at the click service. Retries of the Kafka write reuse it. Kafka's **idempotent producer** setting removes duplicates caused by producer retries within a session.

**In the stream:** the dedup job keeps `seen clickIds` in its state store (RocksDB inside Flink) with a TTL of, say, 1 hour. A second event with the same id is dropped. For 1 lakh/s × 3,600 s = 36 crore ids per hour × ~16 bytes ≈ 6 GB of state, spread across tasks. Fine. A Bloom filter (a compact probabilistic set) can cut memory further at the cost of rare false "seen" results, which would undercount; acceptable for real-time, corrected by batch.

**Exactly-once processing in Flink:** Flink takes periodic **checkpoints** of its state and Kafka offsets together. On a crash, it restores state and rewinds Kafka to the matching offsets, so each event affects state exactly once. For the **output**, either use a transactional sink (Kafka transactions, committed with the checkpoint) or make writes **idempotent**: write `(adId, minute) = count` as an upsert, not `count += n`. Upserting a full count is safe to repeat.

**In batch:** `SELECT DISTINCT clickId` over the whole day. This is the final word.

### Deep dive 4: top N ads in the last M minutes

The naive way: count every ad in the window, sort, take top 100. With 20 lakh ads, sorting every few seconds is wasteful but not impossible.

Better approaches:

1. **Two-stage aggregation.** Each Flink task (one per Kafka partition) counts ads in its partition for the window and computes its local top 100... but careful: because we partition by `adId`, every ad lives on exactly one task, so local top-k lists are complete for their ads. Merge the local top 100 lists from all tasks into a global top 100. This is correct only because of the partitioning; if an ad's clicks were spread across tasks, local top-k lists could miss an ad that is medium on each task but top overall.
2. **Min-heap of size N** per task: as counts update, keep only the top N. O(log N) per update.
3. **Approximate with Count-Min Sketch** (a small 2D array of counters with several hash functions that gives an overestimate of each item's count) plus a heap. Uses fixed memory no matter how many ads. Useful for very high-cardinality keys (like search queries), less needed for 20 lakh ads.
4. **Precompute per filter:** top N for each country is a separate key. With 200 countries and 3 windows, 600 small lists in Redis.

For sliding windows like "last 5 minutes", keep per-minute counts per ad and sum the last 5 buckets, rather than storing every event.

## 7. Scaling and bottlenecks

**Kafka.** 5 lakh events/s peak at 300 bytes = 150 MB/s. With 100 to 200 partitions across a dozen brokers this is comfortable. Partition count also sets maximum parallelism for consumers.

**Hot ads.** A viral ad or a big brand during a cricket match may get a large share of clicks. Partitioning by `adId` sends all of them to one task. Fix: **key salting** — partition by `adId + random(0..9)`, aggregate partially in 10 tasks, then a second small stage sums the 10 partial counts per ad. This is a standard two-phase aggregation.

**Stream processing.** Flink scales by parallelism (tasks). State (dedup sets, window counts) is partitioned by key and checkpointed to object storage.

**OLAP store.** Druid and Pinot split data into time-based segments and distribute them. Recent segments are built in real time from Kafka; older segments are compacted. Queries are scatter-gather across segments. Pre-aggregate at ingestion (rollup) to reduce rows.

**Query caching.** Past minutes do not change after finalisation, so cache query results for completed ranges. Only the latest few minutes need fresh reads.

**Batch.** Spark over a day's Parquet (a few hundred GB) finishes in tens of minutes on a modest cluster.

## 8. Reliability and failure handling

| Failure | Impact | Handling |
|---|---|---|
| Click service cannot reach Kafka | Clicks at risk | Local disk buffer on click servers; still redirect users. Replay when Kafka returns. |
| Kafka broker dies | Partition leadership moves | Replication factor 3, `min.insync.replicas=2`, `acks=all`. No data loss. |
| Flink job crashes | Real-time numbers pause | Restart from last checkpoint; reprocess from saved offsets. Exactly-once state means no double count. |
| Flink job bug miscounts | Dashboards wrong | Batch job recomputes the truth; fix the job and replay. |
| OLAP store slow | Dashboards slow | Serve cached results; show "data delayed". Ingestion keeps buffering in Kafka. |
| Very late events (hours) | Real-time undercount | Batch job includes them; final numbers corrected. |
| Fraud spike (bot farm) | Advertisers charged for fake clicks | Streaming rules catch obvious cases; batch fraud model removes more before billing. Refunds for anything found later. |

**Monitoring:** consumer lag per job, watermark delay, late-event rate, difference between real-time and batch counts per day (should be small; alert if above, say, 1%).

## 9. Trade-offs and alternatives

| Decision | Choice | Alternative | Why |
|---|---|---|---|
| Architecture | Stream + batch reconciliation (Lambda) | Stream only (Kappa) | Billing needs reproducible exact counts |
| Time semantics | Event time with watermarks | Processing time | Correct minute buckets despite delays |
| Late data | Allowed lateness + batch fix | Drop | Balance freshness and accuracy |
| Dedup | clickId state in Flink + batch DISTINCT | No dedup | Duplicates mean overbilling |
| Aggregate store | Druid / Pinot / ClickHouse | Cassandra / MySQL | Fast filtered aggregations, real-time ingest |
| Hot keys | Salting + two-phase aggregation | Single key partition | Spread load of viral ads |
| Output writes | Idempotent upserts | Increment counters | Safe on retries and replays |

## 10. Follow-up questions

**1. How would you handle impressions, which are 100 times more events?**
Same pipeline, more partitions and tasks. Aggregate earlier (pre-aggregate on the ad server for a few seconds before sending), sample for some analytics, and keep raw impressions for a shorter time. Billing per impression still needs exact counts via batch.

**2. How do you make sure an advertiser is never overcharged?**
Bill only from batch FINAL numbers after dedup and fraud filtering. Real-time numbers are labelled preliminary. Keep raw events for audits and disputes.

**3. How does budget pacing use these counts?**
The aggregator emits per-campaign spend every few seconds to the ad server. The ad server stops or slows serving when spend nears the budget. Small overspend due to lag is expected; many platforms absorb or cap it as a policy.

**4. Why partition by adId and not randomly?**
So all clicks for an ad go to one task, making windowed counts and top-k local and correct without a shuffle. Random partitioning would need a second shuffle stage. For hot ads, we deliberately add salting and a second stage.

**5. What if we need counts by many dimensions (country × device × OS × age)?**
Too many combinations to precompute all. Store minute-level rows with the main dimensions in the OLAP store and let it aggregate at query time. Druid and Pinot are designed for this. Precompute only the most common views.

**6. How do you handle time zones in "today's clicks"?**
Store everything in UTC. Compute "today" in the advertiser's time zone at query time by choosing the right UTC range. Daily billing rollups are computed per advertiser time zone (for Indian advertisers, IST midnight, which is 18:30 UTC).

**7. How would you recompute after finding a bug from last week?**
Run the fixed batch job on the raw Parquet for the affected days and overwrite the aggregates. This is why raw events are kept immutable.

**8. What is a Count-Min Sketch and when would you use it?**
A fixed-size table of counters with d rows and w columns. Each item is hashed by d hash functions, one per row, and increments one counter per row. Its estimated count is the minimum across rows. It never underestimates and overestimates by a bounded amount. Use it for heavy hitters over huge key spaces with fixed memory.

## 11. Common mistakes

- Writing each click as an `UPDATE counts SET c = c + 1` in a relational database.
- Using processing time for windows and ignoring late events.
- No deduplication, or dedup that relies on the stream job never restarting.
- Using increment-style output writes that double count on replay.
- No raw event storage, so no way to recompute or audit.
- Ignoring hot keys from viral ads.
- Computing top N by sorting all ads from scratch every second, or merging local top-k lists when keys are spread across tasks.
- Treating real-time numbers as billing numbers.

## 12. How to run the 45 minutes

| Minutes | What to do |
|---|---|
| 0 to 5 | Clarify queries, freshness, accuracy for billing vs dashboard, lateness, dedup. |
| 5 to 9 | Estimates: events per second, raw storage per day, aggregated rows per day. |
| 9 to 12 | APIs: click redirect, per-ad clicks, top N, spend. Mention PRELIMINARY vs FINAL. |
| 12 to 16 | Data model: raw event, minute aggregates, OLAP store choice. |
| 16 to 24 | Architecture: click service, Kafka, dedup/filter, Flink aggregator, OLAP, top-N, raw archive, batch. Walk flows. |
| 24 to 36 | Deep dives: Lambda vs Kappa (3 min), event time and watermarks (4 min), exactly-once and dedup (3 min), top N (2 min). |
| 36 to 41 | Hot ads, scaling, failures. |
| 41 to 45 | Trade-offs and follow-ups. |

## Practise it

1. Draw a timeline with three clicks: at 10:00:50 (arrives 10:00:52), at 10:00:58 (arrives 10:01:40) and at 10:01:05 (arrives 10:01:06). With a 30-second watermark, which window does each go to, and is any of them late?
2. Explain Lambda vs Kappa in 60 seconds and say which you would pick for billing and why.
3. Explain why `count += n` is unsafe on replay and `count = N` upsert is safe.
4. Show with a small example why merging local top-2 lists is wrong when the same ad appears on multiple tasks. (Task 1: A=5, B=4, C=3. Task 2: D=5, E=4, C=3. True top-2?)
5. Recompute the estimates for 20,000 clicks per second. Would you still need Flink, or would something simpler work?
6. Do a timed mock. Have your partner ask "a cricket final just started and one ad gets 40% of all clicks" at minute 30.
