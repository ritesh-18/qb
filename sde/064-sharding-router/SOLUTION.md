# 064 · Shard Router: Solution and analysis

## Why interviewers ask this

- **"The database no longer fits on one machine" is in almost every system design round.** Sharding (splitting data across machines by key) is the standard answer, and the interviewer will push on *how* you pick the shard and *what happens when you add machines*.
- **The interesting part is change, not the routing function.** Anyone can write `hash % n`. The real questions are: what moves when n changes, how do you split a hot shard, and how do you move data while the system is serving traffic?
- **It maps to real systems.** Vitess (used by YouTube and Slack) and Citus do hash sharding over MySQL and Postgres. Bigtable, HBase, CockroachDB and TiDB use range shards that split automatically. Stripe and Figma have both written publicly about migrating live data with double-writes and backfills.

**At SDE-2 level, they expect you to:** know hash vs range sharding and when each fits, explain why plain modulo resharding moves most keys, and describe a safe online migration in clear phases. Writing L1 and L2 in the interview is reasonable; L3 is often discussed rather than coded.

## The key idea

**Hash sharding** spreads keys evenly but destroys order. Range queries (`all orders from last week`) must hit every shard.

**Range sharding** keeps order, so range scans stay on one or two shards. But sequential keys (timestamps, auto-increment ids) all land on the last shard, so it needs **splits**:

```
before:  [ ''  ───────────────────────── ∞ )  shard-0: a b c d e   (too big)
after:   [ ''  ──── 'c' )  [ 'c' ──────── ∞ )
           shard-0: a b      shard-1: c d e
```

**Resharding** without downtime is a sequence of safe steps:

```
idle ──start()──► migrating ────────────────────────────► done
 writes: old       writes: old + new (double-write)          writes: new
 reads:  old       reads:  old                               reads:  new
                   backfill: copy snapshot keys old → new
                             (skip keys the new side already has)
                   verify(): compare old vs new
                                                 cutover() only when backfill is 100%
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Hash routing | FNV-1a is tiny, fast and deterministic across languages and restarts. Never use a randomly seeded hash for routing. The hash function is injectable for tests. |
| L2 | Range shards with splits | Shards are a sorted array of `[start, end)`. Find a shard by binary search. Split at the median key so both halves are about the same size. |
| L3 | Live resharding | Explicit phases. Double-writes keep the new cluster current. Backfill walks a fixed snapshot in batches. Copy only if absent, so the backfill can't overwrite a newer double-write. Cutover is refused until the backfill is complete. |

### Why does `hash % n` move so many keys?

A key stays put only if `h % 4 === h % 5`. That's true for roughly 1 in 5 keys, so about 80% move. Going from 4 to 8 moves about half. The `plan()` test shows both. **Consistent hashing** (question 008) fixes this: adding a fifth node moves only about 1/5 of the keys. Many systems instead create many small **virtual shards** up front (say 1024) and move whole virtual shards between machines, so the key-to-shard mapping never changes. Vitess and Couchbase (with its 1024 vBuckets) work this way.

### Why copy only if absent during backfill?

The race:

1. Backfill reads `k = old` from the old cluster.
2. A client writes `k = new`. The double-write puts `new` in both clusters.
3. Backfill writes `old` to the new cluster. The new value is lost.

In this single-threaded simulation, step 1 and step 3 happen together, so "skip if present" is enough. In a real system, the backfill uses a conditional write (`INSERT ... ON CONFLICT DO NOTHING`, or compare-and-set on a version) for the same reason.

### Why snapshot the keys at `start()`?

Keys written after `start()` are already in the new cluster thanks to double-writes. The backfill only needs keys that existed before. A fixed, sorted snapshot also makes progress measurable (`copied / total`) and lets you resume from a cursor after a crash.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// L2: split at the median
private split(shard: RangeShard): void {
  const sorted = [...shard.keys].sort();
  const splitKey = sorted[Math.floor(sorted.length / 2)]!;
  const right = { id: `shard-${this.nextId++}`, start: splitKey, end: shard.end, keys: new Set<string>() };
  for (const k of sorted) if (k >= splitKey) { shard.keys.delete(k); right.keys.add(k); }
  shard.end = splitKey;
  this.shardsList.splice(this.shardsList.indexOf(shard) + 1, 0, right);
}

// L3: phases decide where writes go
write(key: string, value: string): void {
  if (this.phaseValue !== 'done') this.oldShard(key).set(key, value);
  if (this.phaseValue !== 'idle') this.newShard(key).set(key, value);
}

backfill(batchSize: number): number {
  // ...checks...
  for (; this.cursor < end; this.cursor++) {
    const key = this.snapshot[this.cursor]!;
    const target = this.newShard(key);
    if (!target.has(key)) { /* copy from old */ }
  }
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `fnv1a`, `shardFor` (hash) | O(key length) | |
| `distribution` | O(total key length) | |
| Range `shardFor`, `remove` | O(log S) | S = number of shards, binary search. |
| Range `insert` with a split | O(k log k) | k = keys in the shard being split (sorting). |
| `start` | O(K log K) | K = total keys (snapshot and sort). |
| `backfill(b)` | O(b) | |
| `plan`, `verify` | O(K) | |

## Common mistakes

1. **Using a hash that changes between processes**, such as one seeded randomly at startup. Every server would route keys differently.
2. **Range shards without splits.** Sequential keys make the last shard hot while the others sit idle.
3. **Off-by-one on range bounds.** Pick half-open `[start, end)` and use it everywhere. The split key belongs to the right shard.
4. **Starting the backfill before turning on double-writes.** Writes that happen during the copy are lost from the new cluster.
5. **Letting the backfill overwrite newer data** (the race described above).
6. **Cutting over without verifying.** Always compare (`verify()`, checksums, or sampled reads) before switching reads, and keep a way to switch back.
7. **Moving reads and writes in one big step.** Real migrations move reads first (often shadow reads that compare both sides), then writes, and stop writing to the old side only at the very end.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| fnv1a test vectors | Pins the exact hash, so routing is the same in any language. |
| same key, same shard, in range | Determinism (mistake 1). |
| spreads keys roughly evenly | A sanity check on the hash. |
| custom hash function | Shows dependency injection for testing. |
| splits at the median key | Exact split rules and half-open bounds (mistake 3). |
| duplicate keys don't split | Sets, not lists. |
| sequential inserts stay contiguous | The hot-tail case (mistake 2), and no gaps between shards. |
| plan shows modulo moves most keys | The motivation for consistent hashing or virtual shards. |
| old → both → new | The phases (mistake 4). |
| backfill in batches with progress | Resumable, measurable migrations. |
| backfill never overwrites a double-write | Mistake 5. |
| refuses to cut over early | Mistake 6. |

## How to test

```bash
cd practice/sde
npm test -- 064
npx vitest 064                  # watch mode
npx vitest run 064 -t "L2"      # one level
npm run test:solution -- 064
```

## Follow-up questions to expect

- **"How do you pick a shard key?"** Pick something present in almost every query (often `tenant_id` or `user_id`) so most queries hit one shard. Avoid keys with a few huge values (one giant merchant) or a monotonic order (timestamps) for hash-free range sharding. A good key also keeps data that's updated together in one shard, so you can use local transactions.
- **"What about queries that need several shards?"** Scatter-gather: send the query to all relevant shards and merge the results in the router. It's slower and fails if any shard is down. If it's a common query, keep a secondary index or a separate read model (for example, in Elasticsearch) built from change events.
- **"One customer is so big that their shard is overloaded."** Give that tenant a dedicated shard, or add a second part to the key (`tenant_id + bucket`) to spread their data. Range systems split the hot range. Watch out for transactions that now span shards.
- **"How does the router know the shard map?"** Store it in a strongly consistent place (ZooKeeper, etcd, or a config table) with a version number. Routers cache it and refresh it when a shard replies "wrong shard, map version N+1". Vitess and MongoDB's config servers do this.
- **"Something goes wrong halfway through the migration. How do you roll back?"** Because the old cluster still gets every write until cutover, rolling back is just "stop double-writing and drop the new cluster". After cutover, keep writing back to the old cluster (reverse double-write) for a while, so you can still switch back.
