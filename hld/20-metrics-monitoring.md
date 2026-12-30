# 20 · Metrics and monitoring system (Prometheus, Datadog)

**Asked at:** Datadog, Google, Amazon, Microsoft, Uber, Razorpay, PhonePe, Atlassian · **Level:** SDE-2 · **Time:** 45 to 60 minutes

## What the interviewer is looking for

Every service in a company reports numbers: requests per second, error rate, p99 latency, CPU, memory, queue length, payment success rate. Engineers look at these on dashboards and get paged at 3 a.m. when something crosses a threshold. You are designing the system that collects, stores, queries and alerts on these numbers.

What makes it interesting:

- **Write-heavy.** Millions of data points per second arrive constantly. Reads are fewer but can scan a lot of data.
- **Time-series data** has a special shape: (metric name, labels, timestamp, value). You can compress it extremely well if you know the shape.
- **Cardinality** (the number of unique label combinations) is the silent killer. One engineer adding `user_id` as a label can create crores of series and take the system down.
- **Alerting must be more reliable than the things it watches.** If the monitoring system is down during an outage, nobody knows.

The interviewer is checking whether you know the push vs pull debate, time-series storage and compression, downsampling and retention, query and aggregation, and alert evaluation.

## 1. Clarify requirements

### Questions to ask

| Question | Why it matters |
|---|---|
| Metrics only, or also logs and traces? | Logs and traces are separate systems. Focus on metrics. |
| How many hosts or services send data? | Sets the write rate. |
| How often do they report? Every 10 s? 60 s? | Resolution and volume. |
| How long to keep data, and at what resolution? | Retention policy drives storage. |
| Query latency expectation for dashboards? | Seconds is fine; must be fast for recent data. |
| Alerting needed? How quickly after a problem? | Under a minute is typical. |
| Multi-tenant (a SaaS like Datadog) or internal? | Multi-tenancy needs isolation and quotas. |

### Functional requirements

1. Ingest metrics from many sources: counters (only go up, like total requests), gauges (go up and down, like memory), histograms (distribution, like latency buckets).
2. Each data point has a metric name, labels (key-value tags like `service=checkout, region=ap-south-1, status=500`), a timestamp and a value.
3. Query with filters, aggregation and functions: "p99 latency of checkout by region over the last 6 hours", "rate of 5xx errors".
4. Dashboards that refresh every 30 s to 1 min.
5. Alert rules: "if 5xx error rate > 2% for 5 minutes, page the on-call". Notify via PagerDuty, Slack, SMS, phone.
6. Retention: raw data 15 days, 1-minute rollups 3 months, 1-hour rollups 2 years.

### Non-functional requirements

| Property | Target |
|---|---|
| Write throughput | Millions of points per second, sustained. |
| Ingest availability | Very high; agents buffer if the backend is slow. |
| Query latency | Under 1 s for recent dashboards; a few seconds for long ranges. |
| Alert latency | Detect and notify within 1 to 2 minutes of the condition starting. |
| Freshness | New data queryable within 10 to 30 seconds. |
| Durability | Losing a few seconds of data is acceptable. Losing hours is not. |
| Consistency | Eventual. A dashboard can be a few seconds behind. |

### Out of scope

- Log search (ELK) and distributed tracing (Jaeger), though we can mention linking.
- Anomaly detection with ML (mention as extension).
- Billing for a SaaS version.

## 2. Back-of-the-envelope estimates

All numbers are **assumptions**.

### Sources

- 1 lakh (100,000) hosts and containers.
- Each emits 500 time series (CPU per core, memory, disk, per-endpoint request counts, latency buckets, and so on).
- Total active series: 10^5 × 500 = **5 crore (50 million) active time series**.

### Write rate

- Scrape or push interval: 10 seconds.
- 5 × 10^7 / 10 = **50 lakh (5 million) data points per second**.
- Peak (deploy storms, bursts): plan for 2 times, 1 crore points per second.

### Storage

- Uncompressed, one point is 16 bytes (8-byte timestamp + 8-byte float), plus the series id.
- Gorilla-style compression (deep dive 2) gets this to about 1.37 bytes per point in Facebook's published paper on Gorilla. Let us assume **2 bytes per point** to be safe.
- Per day: 5 × 10^6 points/s × 86,400 s = 4.32 × 10^11 points.
- × 2 bytes = **864 GB per day** of raw compressed data.
- Raw retention 15 days: about **13 TB**. With replication factor 3: about 39 TB.

### Rollups

- 1-minute rollups: 6 times fewer points than 10 s, but we store several aggregates (min, max, sum, count), say 4 values. Roughly 4/6 of raw per day ≈ 576 GB/day, for 90 days ≈ 52 TB.
- 1-hour rollups for 2 years: 60 times fewer than 1-minute: about 10 GB/day × 730 days ≈ 7 TB.

### Series index

- 5 crore series × about 200 bytes of labels each = 10 GB. This index must be fast and mostly in memory.
- Series churn: containers come and go. Every new pod creates new series (because `pod=...` is a label). If 20% churn per day, 1 crore new series per day. The index grows unless old series are expired.

### Query load

- Assume 5,000 engineers, 20,000 dashboard panels open during business hours, each refreshing every 60 s: about 333 queries per second.
- Alert rules: assume 50,000 rules evaluated every 30 s: about 1,700 rule evaluations per second.
- Query load is small in count but each query may touch many series and points.

## 3. API design

### Ingest (push)

```
POST /v1/metrics
Content-Encoding: snappy or gzip
Body (protobuf or JSON):
{
  "series": [
    { "metric": "http_requests_total",
      "labels": { "service": "checkout", "region": "ap-south-1", "status": "200" },
      "points": [ [1727764800, 125432], [1727764810, 125601] ] },
    ...
  ]
}
Response 202 { "accepted": 1200 }
Response 429 { "error": "rate limited", "retryAfterMs": 5000 }
```

Batches of hundreds or thousands of series per request, compressed.

### Pull (scrape) format, Prometheus style

Each service exposes `GET /metrics`:

```
# TYPE http_requests_total counter
http_requests_total{service="checkout",status="200"} 125601
http_requests_total{service="checkout",status="500"} 37
# TYPE http_request_duration_seconds histogram
http_request_duration_seconds_bucket{le="0.1"} 98000
http_request_duration_seconds_bucket{le="0.5"} 124000
http_request_duration_seconds_bucket{le="+Inf"} 125638
```

### Query

```
GET /v1/query_range?query=<expr>&start=...&end=...&step=60s

Example expr (PromQL style):
  histogram_quantile(0.99,
    sum by (le, region) (rate(http_request_duration_seconds_bucket{service="checkout"}[5m])))

Response 200
{
  "series": [
    { "labels": { "region": "ap-south-1" }, "points": [[t, 0.231], [t, 0.244], ...] },
    { "labels": { "region": "ap-southeast-1" }, "points": [...] }
  ]
}
```

### Alert rules

```
POST /v1/alerts
{
  "name": "CheckoutHighErrorRate",
  "expr": "sum(rate(http_requests_total{service='checkout',status=~'5..'}[5m])) / sum(rate(http_requests_total{service='checkout'}[5m])) > 0.02",
  "for": "5m",
  "severity": "page",
  "notify": ["pagerduty:checkout-oncall", "slack:#checkout-alerts"],
  "runbook": "https://wiki/checkout/5xx"
}
```

## 4. Data model

### The time series identity

A **series** is a unique combination of metric name and labels:

```
http_requests_total{service="checkout", region="ap-south-1", status="200"}
```

We assign each series a numeric **series id** (for example a hash of the sorted labels, or an id from a counter). Points are stored per series id.

### Storage parts

**1. Series index (inverted index)**

Like a search engine index, but for labels:

| Key | Value |
|---|---|
| `service=checkout` | posting list: [series ids...] |
| `status=500` | [series ids...] |
| `__name__=http_requests_total` | [series ids...] |

A query `{service="checkout", status="500"}` intersects the two posting lists. Store per time block so old series drop out.

**2. Data blocks (the points)**

Points are grouped into chunks per series per time window, for example 2 hours. Each chunk is compressed (deep dive 2). Blocks are immutable once closed.

```
block_2026-10-01T10:00 to 12:00/
   index        (label -> series ids, series id -> chunk offsets)
   chunks/      (compressed points)
   meta.json    (time range, stats)
```

**3. Rollup tables**

For each series and each 1-minute or 1-hour bucket: min, max, sum, count (and histogram buckets merged). Stored in the same block format at lower resolution.

**4. Alert state** (small relational DB): rule id, labels, state (inactive, pending, firing), since, last notified.

### Database choice

- A **purpose-built time-series database (TSDB)**, like the Prometheus TSDB, M3DB, VictoriaMetrics, or a column store like ClickHouse. General relational databases struggle at 50 lakh inserts per second with this data shape.
- Recent data (last 2 hours) lives **in memory plus a write-ahead log** on ingester nodes. Closed blocks are flushed to **object storage** (S3) for long-term, cheap storage, with a cache in front. This is how Cortex, Thanos and Mimir work.
- Wide-column stores (Cassandra, Bigtable) are another option: row key = series id + time bucket. Used by some earlier systems (OpenTSDB on HBase). They work but give less compression than a specialised format.

## 5. High-level architecture

```mermaid
flowchart LR
    subgraph Sources
      S1[Service pods /metrics]
      S2[Host agents]
      S3[Apps pushing via SDK]
    end
    S1 -->|scrape every 10s| AG[Collector / agent per node or cluster]
    S2 --> AG
    S3 -->|push| GW[Ingest gateway: auth, rate limit, validation]
    AG -->|batched remote write| GW
    GW --> KF[[Kafka: metrics topic, partitioned by series hash]]
    KF --> ING[Ingesters: in-memory head block + WAL]
    ING -->|flush 2h blocks| OBJ[(Object storage: blocks)]
    CMP[Compactor and downsampler] --> OBJ
    Q[Query frontend: split, cache, limits] --> QR[Queriers]
    QR --> ING
    QR --> SG[Store gateway: reads blocks from object storage]
    SG --> OBJ
    D[Dashboards: Grafana] --> Q
    R[Rule evaluator / alert engine] --> Q
    R --> AM[Alert manager: dedup, group, route, silence]
    AM --> N[PagerDuty, Slack, SMS, phone]
    MM[Meta-monitoring: watches the watcher] -.-> R
```

### Flow 1: write path

1. Inside each cluster, a collector scrapes every pod's `/metrics` every 10 seconds (pull), or apps push to the collector (push).
2. The collector batches and compresses, then sends to the ingest gateway.
3. The gateway authenticates, enforces per-tenant limits (points per second, number of active series, labels per series), and writes to Kafka partitioned by **hash of series**. All points of one series go to the same partition, so they stay in order.
4. Ingesters consume partitions. Each keeps an in-memory **head block** for the last 2 hours of its series, writes a **write-ahead log (WAL)** to local disk for crash recovery, and appends points to compressed chunks.
5. Every 2 hours, an ingester cuts a block, writes it to object storage and drops it from memory.
6. A **compactor** merges small blocks into larger ones (for example 2h into 24h), and the **downsampler** writes 1-minute and 1-hour rollups.

### Flow 2: query path

1. Grafana sends a PromQL query to the query frontend.
2. The frontend splits a long query into day-sized pieces, checks a **results cache** for pieces already computed (past days do not change), and enforces limits (max series, max time range).
3. Queriers fetch recent data from ingesters and older data from the store gateway (which reads block indexes and chunks from object storage, with an in-memory and on-disk cache).
4. For ranges longer than a few days, the querier automatically picks rollup data instead of raw.
5. Queriers merge, deduplicate (we store replicas), compute functions like `rate` and `histogram_quantile`, and return.

### Flow 3: alerting

1. The rule evaluator runs each alert expression every 30 s against the query layer.
2. If true, the alert moves to **pending**. If it stays true for the `for` duration (5 minutes), it becomes **firing**.
3. Firing alerts are sent to the **alert manager**, which deduplicates (many pods firing the same alert become one), groups (all checkout alerts in one message), applies silences and maintenance windows, and routes to the right channel.
4. When the condition clears, a "resolved" notification is sent.

## 6. Deep dives

### Deep dive 1: push vs pull

| | Pull (Prometheus style) | Push (Datadog agent, StatsD, OTLP) |
|---|---|---|
| Who starts | Server scrapes targets | Clients send to server |
| Knows a target is down | Yes: scrape fails, `up=0` | Harder: silence could mean down or idle |
| Short-lived jobs (cron, Lambda) | Poor: job may end before scrape | Natural |
| Through firewalls and NAT | Server must reach targets | Clients only need outbound access |
| Backpressure | Server controls the rate | Clients can flood the server |
| Service discovery | Needed (Kubernetes API, Consul) | Not needed by server |

**What I'd choose:** a hybrid. Inside each cluster, a local collector **pulls** from pods (gets health detection and controlled rate). The collector then **pushes** batches to the central backend (works across networks and regions). Short-lived jobs push to the collector. This is what many real setups do with Prometheus agents doing remote write, or OpenTelemetry collectors.

### Deep dive 2: time-series compression

Raw: 16 bytes per point. 50 lakh points per second × 16 bytes = 80 MB/s, about 7 TB per day. Compression makes this about 8 times smaller.

Facebook's Gorilla paper (2015) described two tricks that most TSDBs now use:

**Timestamps: delta-of-delta.** Points arrive every 10 s: 1000, 1010, 1020, 1030. Deltas: 10, 10, 10. Delta-of-deltas: 0, 0, 0. A zero can be stored in **1 bit**. Occasional jitter (1031) becomes a small number stored in a few bits.

**Values: XOR with the previous value.** Consecutive values are often equal or close (memory 4.21 GB, 4.21 GB, 4.22 GB). XOR the 64-bit float with the previous one. If equal, the result is 0, stored in 1 bit. If close, the XOR has many leading and trailing zeros, so you store only the middle meaningful bits.

Result: Gorilla reported about 1.37 bytes per point on their data. Our estimate used 2 bytes to be safe.

**Trade-off:** compressed chunks must be read sequentially from the start. That is fine because queries read whole time ranges anyway. Chunks are short (2 hours, about 720 points at 10 s), so decompression is cheap.

### Deep dive 3: cardinality

**Cardinality** is the number of unique series. It drives memory (each active series has an in-memory head chunk and index entries) far more than the number of points.

Example of a disaster: a developer adds `user_id` as a label on `http_requests_total`. With 1 crore users and 50 endpoints and 5 status codes, that is up to 2.5 × 10^9 series. The ingesters run out of memory and the whole tenant's monitoring stops.

Defences:

1. **Per-tenant and per-metric limits** on active series at the gateway. Reject or drop new series beyond the limit, and emit a clear error to the sender.
2. **Label allowlists or denylists** for known high-cardinality keys (`user_id`, `request_id`, `email`, `ip`).
3. **Cardinality dashboards**: top metrics by series count, so teams can see who is growing.
4. **Education:** high-cardinality data belongs in logs or traces, not metrics.
5. **Series churn handling:** pod restarts create new series. Expire series with no new points for, say, 1 hour from the head block. Keep the index per block so old series do not stay in memory.

### Deep dive 4: alerting reliability

Monitoring must work when everything else is broken.

- **Run alerting close to the data and in multiple replicas.** Two or three rule evaluators evaluate the same rules; the alert manager deduplicates their notifications. Losing one evaluator does not stop alerts.
- **Alert manager in a small cluster** that gossips state (which alerts have been sent, silences) so notifications are not duplicated or lost.
- **Watch the watcher.** A separate, simple meta-monitoring system (or a third-party service) checks that the main system is healthy. A **dead man's switch** alert fires constantly; if the receiver stops getting it, it pages, because silence means monitoring itself is down.
- **Missing data is a signal.** An alert on `absent(up{job="checkout"})` fires if the checkout target disappears entirely. Without it, a service that dies and stops reporting looks "fine" because there are no errors.
- **Avoid alert storms.** Group related alerts. Use `for:` to avoid flapping. Add inhibition rules: if the whole region is down, suppress the hundred service-level alerts in that region.
- **Separate infrastructure:** do not run the monitoring system on the same cluster and network it is monitoring, or at least keep alerting independent.

## 7. Scaling and bottlenecks

**Ingest.** Stateless gateways scale horizontally. Kafka absorbs bursts and lets ingesters catch up after a restart. Partition by series hash so a series always lands on the same ingester.

**Ingesters.** Memory-bound by active series. 5 crore series × about 4 KB each in memory (head chunk + index, an assumption) = 200 GB, times replication 3 = 600 GB. With 64 GB per ingester usable, about 10 to 15 ingesters minimum; plan for 30 for headroom.

**Replication.** Each series is written to 3 ingesters (or Kafka is the durable copy and 2 ingesters consume). Queries deduplicate.

**Object storage** holds everything older than 2 hours. Cheap and durable. The store gateway caches block indexes in memory and chunks in Memcached.

**Queries.**
- Results cache for past time ranges.
- Query splitting by day for parallelism.
- Automatic use of rollups for long ranges: a 30-day graph with 1-hour steps reads 720 points per series, not 2,59,200.
- Limits: reject queries that would touch more than, say, 5 lakh series or 50 million points.

**Hot tenants or metrics.** One huge tenant can dominate. Shuffle sharding (each tenant gets a random subset of ingesters) limits the blast radius of a noisy tenant.

**Multi-region.** Keep data in the region where it is produced (lower cost, independent failure). A global query layer fans out to regions for cross-region dashboards. Alerting runs per region so a region failure does not block alerts in others.

## 8. Reliability and failure handling

| Failure | Impact | Handling |
|---|---|---|
| Backend slow or down | Agents cannot send | Agents buffer on local disk for, say, 2 hours and retry with backoff. Data arrives late but is not lost. |
| Ingester crashes | Its in-memory head block is gone | Replay WAL on restart. Replicas still serve queries. Kafka retains data to replay. |
| Kafka partition lag | Fresh data delayed | Alert on lag. Scale consumers. Dashboards show "data delayed" marker. |
| Object storage slow | Long-range queries slow | Caches absorb most reads; recent data from ingesters is unaffected. |
| Cardinality explosion from one team | Memory pressure | Per-tenant series limits reject new series; other tenants unaffected. |
| Alert manager down | No notifications | Run 3 replicas with gossip. Dead man's switch to an external service. |
| Clock skew on a host | Points with future or very old timestamps | Reject points too far in the future or older than the head block window. |

**Degrade gracefully:** under heavy load, drop low-priority metrics first (debug-level), keep critical ones (SLO metrics used by alerts). Tag metrics by priority at ingestion.

## 9. Trade-offs and alternatives

| Decision | Choice | Alternative | Why |
|---|---|---|---|
| Collection | Pull locally, push centrally | Pure pull or pure push | Health detection plus easy cross-network transport |
| Storage engine | Custom TSDB blocks on object storage | Cassandra / HBase | Much better compression; cheap long-term storage |
| Recent data | In-memory head + WAL | Write straight to disk | Fast writes and fast recent queries |
| Buffer | Kafka in front of ingesters | Direct write | Absorbs bursts, allows replay |
| Resolution | Raw 15 d, 1 min 90 d, 1 h 2 y | Keep raw forever | Raw forever costs too much and is slow to query |
| Consistency | Eventual | Strong | Dashboards tolerate seconds of lag |
| Query language | PromQL | SQL | PromQL is designed for time series; SQL is familiar but verbose for rates |

## 10. Follow-up questions

**1. How do you compute p99 latency across 500 pods?**
You cannot average per-pod p99s; that is mathematically wrong. Each pod exports a **histogram** with fixed buckets (counts of requests under 50 ms, 100 ms, 250 ms, ...). Sum the bucket counts across pods, then compute the quantile from the merged histogram. Precision depends on bucket boundaries. Newer formats (native or exponential histograms, or sketches like DDSketch and t-digest) give better accuracy with mergeable summaries.

**2. Why is `rate()` used with counters instead of storing the rate directly?**
Counters only increase, so if a scrape is missed, the next scrape still has the full count and no data is lost. `rate()` computes the per-second increase over a window and handles counter resets (when a process restarts and the counter goes back to 0).

**3. How would you support SLO tracking, for example 99.9% availability over 30 days?**
Record good events and total events as counters. Compute the ratio over 30 days using rollups. Alert on **burn rate**: how fast the error budget is being used, at two windows (for example 1 hour and 6 hours), to page quickly on severe problems and ticket on slow ones.

**4. How do you prevent a dashboard from killing the system with a huge query?**
Query limits on series, points and time range per query; per-tenant concurrency limits; query cost estimation before execution; caching; forcing rollups for long ranges.

**5. How would you add anomaly detection?**
A separate job reads recent series, computes a baseline (for example the same hour last week, or a seasonal model), and writes an "expected" series and a "deviation" score back as metrics. Alerts then use the score. Start with simple seasonal baselines before ML.

**6. How is this different from logging?**
Metrics are numbers aggregated over time, cheap to store and fast to query, but lose detail. Logs keep every event with full detail but are expensive to store and search. Traces follow one request across services. Link them with exemplars: a metric data point can carry a trace id for a sample request.

**7. Why not store metrics in PostgreSQL?**
At small scale (a few thousand series), PostgreSQL with TimescaleDB works well. At 50 lakh points per second, general row storage wastes space (each row has overhead larger than the 16-byte point) and indexes become the bottleneck. A specialised format compresses 8 times better and scans much faster.

**8. How do you handle late or out-of-order data?**
Accept points within the current head block window (say up to 1 hour late). Older points are rejected or written to a separate out-of-order block that is merged later by the compactor.

## 11. Common mistakes

- Storing each point as a row in a general relational table and indexing on every label.
- Ignoring cardinality, or putting user ids in labels.
- Averaging percentiles across hosts.
- Keeping raw 10-second data forever.
- Running alerting inside the same failure domain it monitors, with no meta-monitoring.
- Forgetting that absence of data is a failure mode.
- No limits on queries, so one heavy dashboard slows everyone.
- Spending all the time on dashboards and none on the write path, which is where the scale is.

## 12. How to run the 45 minutes

| Minutes | What to do |
|---|---|
| 0 to 5 | Clarify: metrics only, number of sources, interval, retention, alert latency, multi-tenant or not. |
| 5 to 10 | Estimates: active series, points per second, bytes per point, storage per day, query load. |
| 10 to 13 | APIs: ingest, query_range, alert rule. Show the data point shape with labels. |
| 13 to 17 | Data model: series id, inverted index on labels, compressed chunks in blocks, rollups. |
| 17 to 25 | Architecture: collectors, gateway, Kafka, ingesters, object storage, queriers, rule evaluator, alert manager. Walk write and query paths. |
| 25 to 37 | Deep dives: push vs pull (3 min), compression (3 min), cardinality (3 min), alert reliability (3 min). |
| 37 to 42 | Scaling, failures, degradation. |
| 42 to 45 | Trade-offs and follow-ups. |

## Practise it

1. Recompute the estimates for a startup: 2,000 pods, 300 series each, 15-second interval. Is a single Prometheus server enough? (Rough guide: a single Prometheus server is commonly run with a few million active series.)
2. Encode the timestamps 1000, 1010, 1020, 1031, 1040 with delta-of-delta on paper. Which ones need more than 1 bit?
3. Explain to a friend why you cannot average p99s, using a two-pod example with different traffic.
4. Write an alert rule for "payment success rate below 95% for 5 minutes" and an `absent()` rule for the same service.
5. Draw the architecture from memory and label where the data is in memory, on local disk and in object storage.
6. Do a timed mock. At minute 20, have your partner say "a team just added user_id as a label". Practise your answer.
