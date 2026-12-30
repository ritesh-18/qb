# 14 · Distributed message queue (Kafka)

**Asked at:** Amazon, Uber, LinkedIn, Confluent, Flipkart, PhonePe, Razorpay, Walmart · **Level:** SDE-2 · **Time:** 45 to 60 minutes

## What the interviewer is looking for

Most of your other designs use "Kafka" as a box. Here you open the box. The interviewer wants to see that you understand:

- The difference between a **traditional queue** (RabbitMQ, SQS: a message is deleted once consumed) and a **log** (Kafka: messages are appended and kept for days; consumers track their own position).
- **Partitions** as the unit of parallelism and ordering, and how producers choose a partition.
- **Replication** with leaders, followers and the in-sync replica set (ISR), and how `acks` settings trade durability for latency.
- **Consumer groups** and **offsets**: how many consumers share work, and how they resume after a crash.
- **Delivery semantics**: at-most-once, at-least-once, exactly-once, and what each really costs.
- Why Kafka is fast: sequential disk writes, the OS page cache, batching, compression and zero-copy.
- Operational problems: hot partitions, consumer lag, rebalancing storms, retention and disk usage.

## 1. Clarify requirements

### Questions to ask

- Is this a log-style system (replayable, many independent consumers) or a task queue (each message processed by one worker then deleted)? (Log-style, Kafka-like. Mention the task-queue variant at the end.)
- Do we need ordering? Global or per key? (Per key, for example all events for one order in order.)
- How long do we keep messages? (7 days by default, configurable per topic; some topics compacted forever.)
- Delivery guarantee required? (At-least-once by default, exactly-once as an option.)
- Message size? (Typical 1 KB, max 1 MB.)
- Multi-region? (Single region with 3 availability zones; cross-region mirroring as a follow-up.)

### Functional requirements

1. Producers publish messages to a named **topic**.
2. Consumers subscribe to topics, in **consumer groups**; each message is delivered to one consumer per group, and every group gets every message.
3. Messages with the same key keep their order.
4. Consumers can replay from an older position (offset or timestamp).
5. Messages are kept for a configurable retention time or size.

### Non-functional requirements

| Property | Target |
|---|---|
| Throughput | Millions of messages per second across the cluster |
| Latency | p99 under 10 to 20 ms from produce to consume within a region with `acks=all` |
| Durability | No loss of acknowledged messages with one broker or one zone down |
| Availability | 99.95%+ for produce and consume |
| Scalability | Add brokers and partitions without downtime |

### Out of scope

Stream processing (joins, windows; that's Kafka Streams or Flink), schema registry internals, message routing rules like RabbitMQ exchanges.

## 2. Back-of-the-envelope estimates

All numbers are **assumptions** for a large Indian tech company's central event bus.

**Traffic in**

- 20 lakh (2 million) messages per second at peak, average size 1 KB.
- Ingress: 2 × 10⁶ × 1 KB = **2 GB/s**.

**Replication and traffic out**

- Replication factor 3: each byte is written to 3 brokers, so brokers receive 2 GB/s from producers plus 4 GB/s of follower fetches = 6 GB/s of disk writes cluster-wide.
- Assume each message is read by 3 consumer groups on average: egress 6 GB/s to consumers, plus 4 GB/s of follower reads between brokers.

**Storage**

- 2 GB/s × 86,400 s = 172.8 TB per day before replication. Average is lower than peak; assume the daily average is half the peak: about 86 TB per day.
- 7-day retention × 3 replicas: 86 × 7 × 3 ≈ 1.8 PB. Compression (lz4 or zstd, assume 3x on JSON) brings this to about **600 TB**.

**Brokers**

- Assume a broker can sustain about 200 MB/s of inbound replicated writes comfortably, and has 24 TB of usable disk.
- By disk write throughput: 6 GB/s / 0.2 GB/s = 30 brokers.
- By storage: 600 TB / 24 TB = 25 brokers.
- By network egress: each broker serving 10 GB/s / 30 ≈ 330 MB/s out, under a 25 Gbit NIC (about 3 GB/s).
- With headroom for failures and rebalancing: **about 40 to 50 brokers**.

**Partitions**

- If one consumer instance can process 5,000 messages/s, a topic with 5 lakh messages/s needs at least 100 consumers, so at least 100 partitions (you can't have more active consumers in a group than partitions). Total cluster partitions might be in the tens of thousands.

## 3. API design

Producers and consumers use a binary protocol over TCP with batching. Show the client-level API.

**Producer**

```ts
producer.send({
  topic: "order-events",
  key: "order_9001",                 // decides the partition, keeps order per order
  value: JSON.stringify({ type: "OrderPlaced", ... }),
  headers: { "trace-id": "abc" },
}, { acks: "all" });                  // 0 | 1 | all
// → { partition: 17, offset: 4829301 }
```

**Consumer**

```ts
const consumer = kafka.consumer({ groupId: "notification-service" });
await consumer.subscribe({ topics: ["order-events"] });
for await (const batch of consumer.poll({ maxRecords: 500, timeoutMs: 100 })) {
  await handle(batch);
  await consumer.commit(batch.lastOffsets);   // commit after processing = at-least-once
}
```

**Wire-level requests (simplified)**

```text
Produce(topic, partition, records[], acks, timeout)   → base_offset | error
Fetch(topic, partition, offset, max_bytes, max_wait)   → records[], high_watermark
OffsetCommit(group, [(topic, partition, offset)])      → ok
FindCoordinator(group)                                 → broker id
JoinGroup / SyncGroup / Heartbeat / LeaveGroup         → group membership protocol
Metadata(topics)                                       → partition → leader broker map
```

**Admin**

```http
POST /v1/topics { "name": "order-events", "partitions": 120, "replication_factor": 3, "retention_hours": 168, "cleanup_policy": "delete" }
```

## 4. Data model

### On a broker's disk

Each partition is a directory of **segment files**, append-only:

```text
/data/order-events-17/
  00000000000004800000.log        -- messages, in batches, append-only
  00000000000004800000.index      -- sparse: offset → byte position (every 4 KB or so)
  00000000000004800000.timeindex  -- timestamp → offset
  00000000000004900000.log        -- next segment, once the previous hit 1 GB or 1 hour
  ...
```

- The file name is the **base offset** of the first message in that segment.
- To read offset 4,829,301: binary search segment names → binary search the sparse index → scan forward a few KB in the log.
- **Retention** deletes whole old segments, which is just deleting files. Very cheap compared with deleting individual messages.

**Record batch format (simplified)**

```text
base_offset | batch_length | leader_epoch | crc | attributes (compression, transactional)
| producer_id | producer_epoch | base_sequence | records[ (offset_delta, timestamp_delta, key, value, headers) ]
```

The `producer_id` and `base_sequence` fields support idempotent producers (deduplication on retry).

### Metadata (control plane)

```text
topics:      name → { partitions, replication_factor, config }
partitions:  (topic, p) → { leader, replicas[], isr[], leader_epoch }
brokers:     id → { host, rack/zone, status }
```

Kept in a **controller quorum** (newer Kafka uses KRaft, a Raft-based metadata log; older versions used ZooKeeper). One broker is the active controller and makes leadership decisions.

### Consumer offsets

Stored in an internal compacted topic `__consumer_offsets`, keyed by `(group, topic, partition)`. Using the log itself to store offsets means offsets get the same replication and durability.

## 5. High-level architecture

```mermaid
flowchart LR
  subgraph Producers
    P1[Order service]
    P2[Payment service]
  end

  subgraph Cluster[Broker cluster across 3 zones]
    B1[Broker 1<br/>zone A<br/>P0 leader, P1 follower]
    B2[Broker 2<br/>zone B<br/>P1 leader, P2 follower]
    B3[Broker 3<br/>zone C<br/>P2 leader, P0 follower]
    CTRL[Controller quorum<br/>KRaft: metadata, leaders, ISR]
  end

  P1 -->|produce key=order_id| B1
  P2 --> B2
  B1 -. replicate .-> B3
  B2 -. replicate .-> B1
  B3 -. replicate .-> B2
  CTRL --- B1
  CTRL --- B2
  CTRL --- B3

  subgraph G1[Consumer group: notifications]
    C1[Consumer 1: P0, P1]
    C2[Consumer 2: P2]
  end
  subgraph G2[Consumer group: analytics]
    C3[Consumer 3: P0, P1, P2]
  end

  B1 --> C1
  B2 --> C1
  B3 --> C2
  B1 --> C3
  B2 --> C3
  B3 --> C3
```

### Produce flow

1. The producer fetches metadata: which broker leads each partition.
2. It picks a partition: `hash(key) mod partitions` if a key is given; otherwise a "sticky" partition that fills a batch then switches (better batching than pure round-robin).
3. It batches messages per partition for up to `linger.ms` (say 5 ms) or `batch.size` (say 64 KB), compresses the batch, and sends it to the leader.
4. The leader appends the batch to its log (into the OS page cache; it does not fsync each message, durability comes from replication).
5. Followers continuously fetch from the leader and append to their own logs.
6. With `acks=all`, the leader replies once all replicas in the **ISR** have the batch. The **high watermark** advances; consumers can only read up to the high watermark.

### Consume flow

1. A consumer joins a group. The group coordinator (a broker) assigns partitions to group members.
2. The consumer fetches from the last committed offset of each assigned partition. Long-polling: the broker holds the fetch until data arrives or `max_wait` passes.
3. The consumer processes records, then commits offsets.
4. If a consumer dies (no heartbeat within `session.timeout`), the coordinator triggers a **rebalance** and its partitions move to others, which resume from the last committed offset.

## 6. Deep dives

### Deep dive 1: Why a log is fast

Kafka-style systems push millions of messages per second on ordinary hardware for a few reasons. Say them in order:

1. **Sequential I/O only.** Appends go to the end of a file; reads are mostly sequential scans. Disks (even HDDs) are fast at sequential access.
2. **OS page cache.** The broker doesn't keep its own message cache. Recently written data stays in the kernel's page cache, so consumers that are caught up read from memory.
3. **Zero-copy.** For sending data to consumers, the broker uses `sendfile()`, moving bytes from page cache to the network socket without copying them through the application. (This doesn't work with TLS encryption in the broker, which is one reason TLS costs throughput.)
4. **Batching everywhere.** Producers send batches, brokers store batches as-is, consumers fetch batches. Per-message overhead becomes tiny.
5. **Compression per batch.** Compressing 500 similar JSON messages together gets a much better ratio than compressing each one.
6. **Consumers track their own position.** The broker doesn't keep per-message "delivered" state, unlike a classic queue. That removes a huge amount of bookkeeping.

### Deep dive 2: Replication, ISR and durability

Each partition has one **leader** and some **followers** on brokers in different zones.

- **ISR (in-sync replicas):** followers that have caught up with the leader within `replica.lag.time.max.ms` (say 30 s). A slow follower is removed from the ISR, so it doesn't slow writes. When it catches up, it rejoins.
- **acks setting:**

| acks | Producer waits for | Durability | Latency |
|---|---|---|---|
| 0 | Nothing | May lose messages silently | Lowest |
| 1 | Leader only | Lost if leader dies before followers copy | Low |
| all | All ISR members | Survives leader loss as long as one ISR member survives | Higher (a few ms) |

- `min.insync.replicas = 2` with `acks=all` and replication factor 3: a write needs at least 2 copies. If the ISR shrinks to 1 (two brokers down), the partition rejects writes instead of accepting writes that only one machine holds. This is a deliberate consistency-over-availability choice.
- **Leader election:** when a leader dies, the controller picks a new leader **from the ISR**, so no acknowledged message is lost. `unclean.leader.election.enable=false` forbids picking an out-of-sync replica (which would lose data). Turn it on only for topics where availability matters more than loss (for example, metrics).
- **Leader epoch:** each new leader gets a higher epoch number. Followers use it to truncate any messages they had that the new leader doesn't, so all replicas converge on the same log.

### Deep dive 3: Delivery semantics and exactly-once

**At-most-once:** commit the offset before processing. If the consumer crashes mid-processing, the message is skipped. Rarely what you want.

**At-least-once:** process, then commit. If the consumer crashes after processing but before committing, the message is processed again after restart. This is the default and the most common choice. It means **consumers must be idempotent**: for example, store `event_id` in a processed-events table with a unique constraint, or use upserts.

**Exactly-once (effectively once):** Kafka offers it within its own boundaries using:

1. **Idempotent producer:** each producer has an ID and attaches a sequence number per partition. The broker drops duplicates from retries. This removes duplicates caused by network retries on produce.
2. **Transactions:** a producer can write to several partitions and commit consumer offsets **atomically**. Consumers with `isolation.level=read_committed` only see committed transactions.
3. This gives exactly-once for **read from Kafka → process → write to Kafka** pipelines (Kafka Streams uses this).

When the side effect is outside Kafka (charging a card, sending an SMS, writing to Postgres), Kafka's transactions don't cover it. Then you need idempotency at the destination: a dedupe key in the database written in the same transaction as the business change, or an idempotency key sent to the payment provider. Say this clearly; interviewers often probe it.

### Deep dive 4: Partitioning, ordering and consumer groups

**Ordering** is guaranteed only within a partition. Choose the key so that things that must be ordered share a partition: `order_id` for order events, `user_id` for a user's activity feed.

**Choosing partition count:**
- Enough for the peak consumer parallelism you need (one consumer per partition at most, per group).
- Not too many: each partition costs file handles, memory, and leader-election time on failure. A few thousand per broker is a common practical ceiling.
- Increasing partitions later changes `hash(key) mod partitions`, so keys move to new partitions and per-key ordering breaks around the change. Plan partition counts up front, or create a new topic and migrate.

**Hot partitions:** if one key is very hot (a celebrity's user ID, a big merchant on a payment platform), its partition becomes a bottleneck. Options: add a sub-key (`merchant_id + random(0..9)`) and accept per-merchant order loss, or give that merchant its own topic.

**Consumer group rebalancing:** when a consumer joins or leaves, partitions are reassigned. With the old "eager" protocol, every consumer stops and gives up all partitions during a rebalance, causing a pause. Improvements:
- **Cooperative incremental rebalancing:** only partitions that actually move are revoked.
- **Static membership:** a restarting consumer with the same `group.instance.id` gets its partitions back without a full rebalance, which helps rolling deploys.
- Tune `max.poll.interval.ms`: if processing a batch takes longer than this, the consumer is considered dead and is kicked out, a common source of "rebalance storms".

## 7. Scaling and bottlenecks

- **Throughput** scales with partitions and brokers. Spread partition leaders evenly across brokers (preferred leader election).
- **Adding brokers** doesn't move existing partitions automatically. You run a reassignment, which copies data across the network; throttle it to avoid hurting live traffic.
- **Disk**: retention × throughput × replication. Use **tiered storage** to move old segments to object storage (S3) while keeping recent data on local disks. This cuts cost and speeds up broker replacement.
- **Consumer lag**: monitor `log end offset − committed offset` per partition. Rising lag means consumers are too slow: scale consumers (up to the partition count), speed up processing, or batch writes downstream.
- **Slow consumers reading old data** pull from disk instead of page cache and can hurt other consumers. Tiered storage and per-client quotas help.
- **Quotas**: per-client byte-rate limits so one noisy producer can't saturate a broker.
- **Large messages**: keep under 1 MB; put large payloads in object storage and send a pointer (the "claim check" pattern).

## 8. Reliability and failure handling

| Failure | Handling |
|---|---|
| Broker crashes | Controller elects new leaders from ISR for its partitions within seconds; clients refresh metadata and continue |
| Zone outage | Replicas in 3 zones; with RF=3 and min ISR 2, writes continue with 2 zones |
| Controller fails | KRaft quorum elects a new active controller |
| Producer retry after timeout | Idempotent producer prevents duplicates |
| Consumer crashes | Rebalance; partitions resume from last committed offset (some reprocessing) |
| Poison message (always fails processing) | Retry a few times with backoff, then send to a **dead letter topic** with error details; continue with the next message so the partition isn't blocked |
| Disk full on a broker | Alerts at 70–80%; reduce retention; add brokers; tiered storage |
| Network partition isolates a leader | Leader can't reach ISR; with `acks=all` writes fail rather than diverge; controller elects a new leader on the majority side; old leader's epoch is fenced |
| Whole region down | Cross-region replication (MirrorMaker 2 or Cluster Linking) to a standby cluster; consumers fail over using translated offsets; accept some RPO |

## 9. Trade-offs and alternatives

| Decision | Kafka-style log | Alternative | When the alternative wins |
|---|---|---|---|
| Model | Retained log, consumer offsets | Classic queue (RabbitMQ, SQS) | Per-message acks, delays, priorities, task queues where each job is done once and forgotten |
| Ordering | Per partition | Global order | Almost never worth it; global order means one partition, no parallelism |
| Durability | Replication + page cache | fsync every message | Rarely needed; replication across zones is safer and much faster |
| acks | all + min ISR 2 | acks=1 | Metrics, logs where some loss is fine |
| Metadata | KRaft (built-in Raft) | ZooKeeper | Older deployments |
| Storage | Local disk + tiered object storage | Disaggregated storage (e.g. Pulsar with BookKeeper) | Very long retention, faster broker replacement, multi-tenancy |
| Delivery | At-least-once + idempotent consumers | Exactly-once transactions | Use transactions for Kafka-to-Kafka pipelines |

## 10. Follow-up questions

**Q1. How would you implement delayed messages (deliver in 30 minutes)?**
Kafka doesn't support per-message delays natively. Options: a set of delay topics (`delay-1m`, `delay-5m`, `delay-30m`) where a consumer waits until each message's due time before forwarding it; or a separate scheduler service with a timer store (a database indexed by due time). SQS and RabbitMQ (with a plugin) support delays directly.

**Q2. How do you guarantee ordering and still retry failed messages?**
If message 5 fails, you can't skip to 6 without breaking order for that key. Options: block the partition and retry (simple, but one bad message stalls others); or move the failed message and all later messages **for the same key** to a retry topic, while continuing other keys. The second is more complex but keeps the pipeline moving.

**Q3. What's log compaction?**
For compacted topics, the broker keeps at least the latest value for each key and removes older ones in the background. It turns a topic into a durable changelog of current state: good for database change streams and for storing consumer offsets. A message with a null value (tombstone) deletes the key.

**Q4. How do you choose between Kafka and RabbitMQ for a payment retry queue?**
If you need per-message delays, priorities, and per-message acknowledgement with no replay, RabbitMQ or SQS fits naturally. If you need high throughput, replay for audit, and several independent consumers of the same events, Kafka fits. Many companies use both.

**Q5. How do consumers avoid processing the same message twice after a rebalance?**
They can't fully avoid it with at-least-once. Make processing idempotent: dedupe by message ID in the target store, or use upserts with a version. Committing offsets more frequently reduces the duplicate window but doesn't remove it.

**Q6. What happens if a producer sends to a partition whose leader just changed?**
The old leader replies `NOT_LEADER_OR_FOLLOWER`. The producer refreshes metadata and retries to the new leader. With the idempotent producer enabled, retries don't create duplicates.

**Q7. How would you build a multi-tenant Kafka for 200 internal teams?**
Topic naming conventions and ACLs per team, quotas per client, a self-service API that enforces limits on partitions and retention, schema registry for contracts, separate clusters for critical workloads (payments) vs bulk (logs), and good lag and usage dashboards per team.

**Q8. What metrics matter most?**
Under-replicated partitions (must be zero), offline partitions, ISR shrink/expand rate, request latency for produce and fetch, bytes in/out per broker, disk usage, consumer lag per group, controller changes, and rebalance frequency.

## 11. Common mistakes

- Describing Kafka as a queue where messages are deleted after reading.
- Claiming global ordering.
- Saying "exactly-once" without explaining idempotent consumers for side effects outside Kafka.
- More consumers than partitions, expecting more throughput.
- Ignoring the ISR and `min.insync.replicas`, or using `acks=1` for payments.
- Increasing partitions on a keyed topic without noting that key-to-partition mapping changes.
- No dead letter topic, so one bad message blocks a partition forever.
- Forgetting consumer lag as the main health signal.

## 12. How to run the 45 minutes

| Minutes | What to do |
|---|---|
| 0–5 | Clarify: log vs queue, ordering, retention, delivery guarantees, size. |
| 5–10 | Estimates: ingress, replication traffic, storage with retention, broker count, partition count. |
| 10–14 | Producer and consumer APIs, wire requests. |
| 14–20 | Data model: topics, partitions, segments, sparse index, offsets topic, controller metadata. |
| 20–26 | Architecture diagram, produce flow and consume flow. |
| 26–40 | Deep dives: replication and ISR, delivery semantics, partitioning and consumer groups. Mention why it's fast. |
| 40–45 | Failures (poison messages, broker loss), trade-offs vs RabbitMQ/SQS, follow-ups. |

## Practise it

1. Explain "why Kafka is fast" in five points in under 90 seconds.
2. Draw a topic with 3 partitions, RF=3, on 3 brokers in 3 zones; mark leaders and followers. Then kill one broker and show new leaders.
3. Implement a toy append-only log in TypeScript: segments of fixed size, a sparse offset index, `append(record) → offset` and `read(offset, max)`. Test reading across segment boundaries.
4. Write a consumer handler that is idempotent using a processed-IDs set, and test it by delivering the same message twice.
5. With a friend as interviewer, take the question "the notification consumer's lag is growing on a sale day, what do you do?" and practise a step-by-step diagnosis.
