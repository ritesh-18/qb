# 13 · Distributed key-value store (Dynamo)

**Asked at:** Amazon, Google, Microsoft, Uber, Atlassian, Rubrik, Nutanix · **Level:** SDE-2 · **Time:** 45 to 60 minutes

## What the interviewer is looking for

This is the most "distributed systems theory" question in the standard set. You are asked to build something like Amazon's Dynamo (the 2007 paper), Apache Cassandra or Riak: a store with a simple interface (`get(key)`, `put(key, value)`) that runs on hundreds of machines, keeps working when machines fail, and stores data durably on disk.

Unlike the cache question, **data must not be lost**. The interviewer is checking whether you can:

- Partition data with **consistent hashing** and replicate it to N nodes.
- Explain **quorums** (N, R, W) and how they trade consistency for latency and availability.
- Talk about **CAP** in practical terms: during a network partition, do we reject writes (CP) or accept them and reconcile later (AP)?
- Handle **conflicts** when two replicas accept different writes: last-write-wins vs vector clocks.
- Handle **failures**: hinted handoff, read repair, anti-entropy with Merkle trees, gossip membership.
- Describe the **storage engine** on one node: write-ahead log, memtable, SSTables, compaction (an LSM tree).

You won't cover all of this in depth. Pick and go deep on two or three, and make sure the basics are right.

## 1. Clarify requirements

### Questions to ask

- What are the operations? (`get`, `put`, `delete`. No range queries, no secondary indexes. Ask if range scans are needed, since that changes partitioning.)
- Key and value size? (Key up to 256 B, value up to 1 MB, typically 1 to 10 KB.)
- Do we favour availability or consistency? (Classic Dynamo: highly available, "always writable", like a shopping cart. Make it tunable.)
- How durable? (No data loss once a write is acknowledged, unless N replicas fail at once.)
- Multi-region? (Single region with multiple availability zones first; multi-region as a follow-up.)

### Functional requirements

1. `put(key, value)` stores a value; `get(key)` returns it; `delete(key)` removes it.
2. Tunable consistency per request or per table (for example, `consistency=ONE | QUORUM | ALL`).
3. Data automatically spread across nodes and rebalanced when nodes join or leave.

### Non-functional requirements

| Property | Target |
|---|---|
| Availability | 99.99%+; reads and writes succeed even when some nodes are down |
| Latency | p99 under 10 ms for reads and writes within a region |
| Durability | Acknowledged writes survive single-node and single-zone failures |
| Scalability | Petabytes of data, millions of ops/sec; add nodes linearly |
| Consistency | Eventual by default, strong-ish (quorum) on request |

### Out of scope

SQL, joins, multi-key transactions, secondary indexes, range queries (mention as follow-up).

## 2. Back-of-the-envelope estimates

All numbers are **assumptions**.

**Data**

- 100 billion keys × 2 KB average = 200 TB of unique data.
- Replication factor N = 3: 600 TB on disk.
- Plus overhead for compaction space and indexes (assume 50%): about **900 TB raw capacity**.
- With nodes holding 8 TB of usable SSD each: 900 / 8 ≈ 113, round to **about 120 nodes**.

**Traffic**

- Peak: 10 lakh (1 million) reads/s and 3 lakh (300,000) writes/s.
- Each write goes to 3 replicas: 900,000 replica writes/s across 120 nodes ≈ 7,500 writes/s per node. An LSM-tree engine on SSD handles tens of thousands of small writes per second per node, so that's fine.
- Each quorum read (R = 2) touches 2 replicas: 2 million replica reads/s ÷ 120 ≈ 17,000 reads/s per node. Reads may need disk seeks if not cached; NVMe SSDs handle lakhs of IOPS, so that's OK, but keep a block cache in RAM.

**Network**

- Writes: 300,000 × 2 KB × 3 replicas ≈ 1.8 GB/s across the cluster, about 15 MB/s per node. Fine.

Takeaway: **disk capacity and replication decide node count; per-node QPS is comfortable.**

## 3. API design

Clients talk to any node (which becomes the **coordinator** for that request) or use a partition-aware client library.

```http
PUT /v1/tables/carts/keys/user_42?consistency=QUORUM
Content-Type: application/octet-stream
X-Context: <opaque version token from a previous GET, optional>
<value bytes>
→ 200 { "version": "vc:A3,B1" }

GET /v1/tables/carts/keys/user_42?consistency=QUORUM
→ 200
{ "values": [ { "data": "<base64>", "version": "vc:A3,B1" } ] }
-- normally one value; may return several "sibling" values if a conflict exists

DELETE /v1/tables/carts/keys/user_42
→ 200   (writes a tombstone)
```

Notes:

- The `context` / `version` token carries the vector clock. A client must pass back the version it read when it writes, so the store knows which versions the new write supersedes.
- If the store returns multiple siblings, the client merges them (for a cart: union of items) and writes back.

## 4. Data model

The logical model is just `table → key → value + metadata`.

**Per-record metadata**

```text
key:        bytes
value:      bytes | TOMBSTONE
version:    vector clock [(node_id, counter), ...]  or  (timestamp, node_id) for LWW
ttl:        optional
```

**On-disk layout on each node: LSM tree**

```text
write → [Write-ahead log (append, fsync)] → [Memtable (sorted, in RAM)]
                                                   │ when full (e.g. 64 MB)
                                                   ▼
                                     [SSTable L0] [SSTable L0] ...   immutable sorted files
                                                   │ compaction merges and drops old versions
                                                   ▼
                                     [L1] → [L2] → ...                larger, fewer files
read → memtable → bloom filters per SSTable → index block → data block
```

Why an LSM tree and not a B-tree? Writes become sequential appends, which SSDs and disks love. Reads check the memtable, then the newest SSTables first, using **Bloom filters** to skip files that definitely don't contain the key. Compaction runs in the background to merge files and drop overwritten and deleted entries.

**Cluster metadata**

```text
ring:     list of (token, node_id)    -- virtual node positions
members:  node_id → { address, zone, status: UP | DOWN | JOINING | LEAVING, heartbeat }
```

Spread by **gossip**: every second, each node exchanges its membership view with a few random nodes. Information reaches all nodes in O(log N) rounds.

## 5. High-level architecture

```mermaid
flowchart TB
  C[Client] -->|put key| CO[Coordinator node<br/>any node]

  subgraph Ring[Consistent hash ring, N=3]
    A[Node A<br/>zone 1]
    B[Node B<br/>zone 2]
    Cn[Node C<br/>zone 3]
    D[Node D<br/>zone 1]
    E[Node E<br/>zone 2]
  end

  CO -->|replica 1| B
  CO -->|replica 2| Cn
  CO -->|replica 3| D

  B -. gossip .- Cn
  Cn -. gossip .- D
  D -. gossip .- A
  A -. gossip .- E

  subgraph NodeInternals[Inside each node]
    WAL[Write-ahead log] --> MT[Memtable]
    MT --> SST[SSTables + Bloom filters]
    SST --> COMP[Compaction]
    MK[Merkle trees<br/>for anti-entropy]
  end
```

### Write path (N = 3, W = 2)

1. Client sends `put(k, v)` to a coordinator. The coordinator hashes `k`, finds its position on the ring, and walks clockwise to pick the first 3 **distinct physical nodes in different zones**. This list is the key's **preference list**.
2. Coordinator sends the write to all 3 in parallel.
3. Each replica appends to its WAL, updates its memtable, and acks.
4. As soon as **2** acks arrive, the coordinator replies success. The third replica finishes in the background.

### Read path (R = 2)

1. Coordinator sends `get(k)` to the 3 replicas (or to 2 and a cheap "digest" request to the third).
2. When 2 respond, it compares versions. If they agree, return. If one is newer, return the newest and **read-repair** the stale replica in the background. If they conflict (neither supersedes the other), return both as siblings or resolve by policy.

## 6. Deep dives

### Deep dive 1: Partitioning and replication with consistent hashing

- Hash each key with a uniform function (MD5 or Murmur3) onto a ring of 2⁶⁴ (or 2¹²⁸) positions.
- Each physical node owns many **virtual nodes** (tokens), say 256. More vnodes means smoother load and faster rebuilds (a failed node's data is re-replicated from many peers in parallel, not just two neighbours).
- Replicas: the key's N replicas are the next N distinct physical nodes clockwise, **skipping nodes in a zone already chosen**, so that losing one availability zone never loses all copies.

Adding a node: it takes ownership of some token ranges. It streams data for those ranges from the current owners, then announces itself as the owner via gossip. Only about 1/N of the data moves.

If range queries are needed, hashing destroys key order. The alternative is **range partitioning** (like Bigtable, HBase or Spanner): split the key space into ordered ranges ("tablets") and assign them to nodes, with a master that tracks splits. Mention this trade-off briefly.

### Deep dive 2: Quorums and tunable consistency

With N replicas, a write waits for W acks and a read waits for R responses.

| Setting | Behaviour |
|---|---|
| R + W > N (e.g. N=3, R=2, W=2) | Every read set overlaps every write set in at least one node, so a read sees the latest acknowledged write in normal conditions |
| W = 1, R = 1 | Fastest, most available, weakest: reads may be stale |
| W = N (ALL) | Every replica must ack; one down node blocks writes |
| R = 1, W = N | Fast reads, slow and fragile writes |

Important caveats to say out loud (they show depth):

- R + W > N does **not** give full linearizability. Sloppy quorums (below), concurrent writes and clock-based conflict resolution can still return surprising results. For true strong consistency you need a consensus protocol (Raft or Paxos) per partition, like etcd, CockroachDB or Spanner.
- Latency is set by the slowest of the W or R fastest replicas. Spreading replicas across zones adds a millisecond or two.

**CAP in practice.** During a network partition, a CP system refuses requests that can't reach a quorum; an AP system accepts them on whichever nodes are reachable and reconciles later. Dynamo chose AP ("the cart must always accept add-to-cart"). The **PACELC** extension adds: even with no partition (Else), you trade Latency vs Consistency. Dynamo-style stores choose low latency there too.

**Sloppy quorum and hinted handoff.** If replica B is down, the coordinator writes B's copy to the next healthy node on the ring, say E, with a **hint**: "this belongs to B". When B comes back (gossip tells E), E sends the data to B and deletes its copy. This keeps writes available during short failures. The cost: a later quorum read might not include E, so it may miss the latest write until handoff completes.

### Deep dive 3: Conflict resolution: last-write-wins vs vector clocks

Two clients update the same cart at the same time, on different replicas, during a partition. Now replicas hold different values. Which wins?

**Last-write-wins (LWW).** Each write carries a timestamp; highest wins. Cassandra does this per column.
- Simple and needs no client merge.
- But clocks drift across machines (NTP is accurate to milliseconds, not perfect), so a "later" write can lose. And concurrent writes silently drop one update: a user adds item X on their phone and item Y on their laptop, and one item vanishes.

**Vector clocks.** Each value carries a list of `(node, counter)` pairs. When node A coordinates a write, it increments A's counter.

```text
v1 = [A:1]                    write via A
v2 = [A:2]                    write via A, based on v1     → v2 supersedes v1
v3 = [A:1, B:1]               write via B, based on v1     → concurrent with v2
read sees v2 and v3: neither ≥ the other in every entry → conflict → return both siblings
client merges (cart union) and writes v4 = [A:2, B:1, C:1] via C
```

- Detects true concurrency, never silently loses an update.
- Clients must handle siblings, which is extra work, and the clock list can grow (prune old entries by size or age).

**CRDTs** (conflict-free replicated data types) are a third option: data types like counters, sets and maps that merge automatically and deterministically. A cart as an "observed-remove set" merges without the client doing anything.

What I'd choose: LWW by default for simple values where occasional loss on concurrent writes is acceptable (user profile fields), and vector clocks or CRDTs for data where both concurrent updates matter (carts, counters).

### Deep dive 4: Repairing replicas: read repair and anti-entropy

Replicas drift apart through failures, dropped hinted handoffs and missed writes. Three mechanisms bring them back:

1. **Read repair**: on every read, if some replicas are stale, update them. Cheap, but only fixes keys that are read.
2. **Hinted handoff**: covers short outages (see above).
3. **Anti-entropy with Merkle trees**: for data nobody reads. Each node builds a **Merkle tree** per token range: leaves are hashes of key ranges, and each parent is the hash of its children. Two replicas compare root hashes; if equal, the whole range matches. If not, they walk down only the differing branches, so they find mismatched keys by exchanging a few KB of hashes instead of terabytes of data.

```text
                root: H(H12, H34)
               /                 \
        H12 = H(H1,H2)        H34 = H(H3,H4)
         /      \              /      \
       H1        H2          H3        H4      ← hashes of key sub-ranges
```

Run anti-entropy in the background on a schedule (for example weekly per range), and throttle it so it doesn't hurt foreground latency.

**Deletes and tombstones.** A delete writes a tombstone instead of removing data, so the deletion can replicate. If we dropped it immediately, a replica that missed the delete would "resurrect" the value during repair. Tombstones are removed by compaction after a grace period (for example 10 days) that must be longer than the maximum time a node can be down without being rebuilt.

## 7. Scaling and bottlenecks

- **Add nodes** to scale capacity and throughput; streaming moves about 1/N of data. Throttle streaming to protect latency.
- **Hot partitions**: a single very popular key can overload its 3 replicas. Options: cache it in front (see the cache design), let reads go to any one replica (R = 1) for that table, or have the application split the key (`counter:{shard}`).
- **Large partitions**: avoid unbounded values per key (for example, appending to a list forever). Enforce value size limits.
- **Compaction debt**: if writes outpace compaction, reads slow down (more SSTables to check) and disk fills up. Monitor pending compactions; choose the strategy per workload: **size-tiered** (better for write-heavy) or **leveled** (better for read-heavy, more write amplification).
- **Read latency**: keep Bloom filters and index blocks in RAM; use a row or block cache; use **speculative retry** (if a replica hasn't responded by the p95 time, send the request to another replica).
- **Multi-region**: replicate asynchronously between regions, with per-region quorums (`LOCAL_QUORUM`) so requests don't wait for cross-region round trips.

## 8. Reliability and failure handling

| Failure | Handling |
|---|---|
| Single node crash, comes back in minutes | Hinted handoff replays missed writes; WAL replays its own memtable on restart |
| Node dead permanently | Gossip marks it down; operator (or automation) removes it; its ranges are re-replicated from surviving replicas in parallel thanks to vnodes |
| Availability zone outage | Replicas spread across 3 zones, so each key still has 2 copies; QUORUM still works |
| Network partition | AP mode: both sides accept writes (sloppy quorum); conflicts reconciled later by vector clocks or LWW |
| Disk corruption | Checksums on every SSTable block detect it; repair from replicas |
| Clock skew | Affects LWW only; run NTP and alarm on skew; use vector clocks where it matters |
| Coordinator dies mid-write | Client times out and retries; writes must be idempotent (same version token) |
| Gossip false positives | Use a phi-accrual failure detector, which outputs a suspicion level based on heartbeat history rather than a fixed timeout |

Durability math (assumption-based): if each node independently has, say, a 2% chance of failing in a year and rebuild takes about an hour, the chance that all 3 replicas of a range fail within the same hour is tiny. Correlated failures (same rack, same power, same bad deploy) are the real risk, hence zone-aware placement and staged rollouts.

## 9. Trade-offs and alternatives

| Decision | Chosen | Alternative | Reason |
|---|---|---|---|
| Partitioning | Consistent hashing + vnodes | Range partitioning | Even spread, no master; ranges needed only for scans |
| Replication | Leaderless, N=3, tunable R/W | Leader per partition (Raft) | Higher availability; Raft gives strong consistency at the cost of availability during leader elections |
| Conflict resolution | LWW default, vector clocks/CRDTs opt-in | Only LWW | Don't lose concurrent cart updates |
| Membership | Gossip | Central coordinator (ZooKeeper) | No single point of failure; slower convergence |
| Storage engine | LSM tree | B-tree (InnoDB style) | Write-optimised, sequential I/O; B-tree better for read-heavy with in-place updates |
| Repair | Read repair + hinted handoff + Merkle anti-entropy | Only one | Each covers a different gap |
| Consistency model | AP with tunable quorum | CP | Matches "always writable" requirement |

## 10. Follow-up questions

**Q1. With N=3, R=2, W=2, can a read still return stale data?**
Yes, in edge cases: with sloppy quorum, the write's 2 acks might come from a fallback node not in the read set; with concurrent writes and LWW, clock skew can pick the older value; and a read racing a write in progress can see either. Quorum overlap is a strong hint, not a linearizability guarantee.

**Q2. How would you add strong consistency for some tables?**
Use a leader-based consensus protocol per partition (Raft group per range), like CockroachDB, TiKV or etcd. Writes go to the leader and commit when a majority persist the log entry. Reads go through the leader (with a lease). You lose availability on the minority side of a partition, which is the CAP trade.

**Q3. How does a new node learn about the cluster?**
It's configured with a few **seed nodes**. It contacts them, receives the membership list via gossip, picks its tokens, streams data for those ranges, then announces itself as UP.

**Q4. How do you support TTLs?**
Store an expiry timestamp per record. Reads treat expired records as missing. Compaction drops expired records (converting them to tombstones first if needed so replicas agree).

**Q5. How do you do a consistent backup?**
Each node flushes memtables and takes a snapshot of its SSTables (they're immutable, so snapshots are just hard links). Upload to object storage. Because snapshots across nodes aren't taken at the exact same instant, restore plus repair brings replicas to a consistent state.

**Q6. Why does a write need fsync to the WAL before ack?**
Without fsync, an acknowledged write could still be sitting in the OS page cache when power fails, and it would be lost. Some systems batch fsyncs every few milliseconds (group commit) to trade a tiny durability window for much higher throughput.

**Q7. How would you add range queries?**
Either switch to order-preserving range partitioning, or keep hashing on a **partition key** and sort within a partition by a **clustering key** (Cassandra's model: `PRIMARY KEY ((user_id), created_at)`). Then "all orders for user 42 in December" is a range scan within one partition.

**Q8. How is this different from DynamoDB the AWS service?**
DynamoDB (the managed service) evolved from these ideas but uses leader-based replication per partition with Paxos, offers strongly consistent reads as an option, and adds features like global secondary indexes and transactions. The 2007 Dynamo paper describes the leaderless, vector-clock design. Interviewers mostly mean the paper.

## 11. Common mistakes

- Using `hash mod N` partitioning.
- Saying "R + W > N means strong consistency" with no caveats.
- Forgetting tombstones, then being surprised by deleted data coming back.
- Only mentioning read repair, so rarely read keys never get fixed.
- Ignoring zone-aware replica placement.
- Not explaining what happens to a write when a replica is down (hinted handoff).
- Getting lost in Paxos details when the question is about an AP store.
- Forgetting the single-node storage engine entirely.

## 12. How to run the 45 minutes

| Minutes | What to do |
|---|---|
| 0–5 | Clarify operations, sizes, consistency vs availability, durability, regions. |
| 5–9 | Estimates: total data with replication, node count, per-node QPS. |
| 9–12 | API with version context and consistency level. |
| 12–18 | Partitioning and replication: ring, vnodes, preference list across zones. |
| 18–25 | Read and write paths with quorums; CAP and PACELC in one minute. |
| 25–38 | Deep dives: conflict resolution (vector clocks vs LWW), failure handling (hinted handoff, Merkle trees, tombstones), and the LSM storage engine if time allows. |
| 38–45 | Scaling issues, trade-offs table, follow-ups. |

## Practise it

1. Draw the ring with 4 nodes and 3 vnodes each. Place 5 keys and list each key's preference list for N = 3, skipping same-zone nodes.
2. Write out the vector clock sequence for two concurrent cart updates and the merge, by hand.
3. Implement a tiny LSM tree in TypeScript: an in-memory sorted memtable, flush to a sorted JSON "SSTable" file, read through newest-first, and a compaction function that drops overwritten keys and expired tombstones.
4. Explain why R + W > N is not linearizable in under 90 seconds, with an example.
5. Ask a friend to play the interviewer and say "an entire zone just went down, walk me through what happens to reads and writes". Practise a clear, step-by-step answer.
