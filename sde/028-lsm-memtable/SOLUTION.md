# 028 · LSM tree (mini): Solution and analysis

## Why interviewers ask this

- **It's one of the two main storage engine designs.** B-trees update pages in place (Postgres, MySQL InnoDB). LSM trees never update in place: they buffer writes in memory and write sorted files sequentially (LevelDB, RocksDB, Cassandra, ScyllaDB, HBase, and the storage under CockroachDB, TiKV and Kafka Streams state stores). Knowing why you'd choose one over the other is a standard system design talking point.
- **It combines several ideas you already know:** a sorted in-memory structure, binary search, k-way merge, tombstones, and bloom filters. Interviewers check whether you can connect them.
- **It explains real production behaviour.** "Reads got slow" (too many runs), "disk filled up after deletes" (tombstones not compacted yet), "write stalls" (compaction can't keep up) are all LSM problems.

**At SDE-2 level, they expect you to:** build L1 and L2 correctly in about 30 minutes, explain why deletes need tombstones, and describe compaction and bloom filters with their trade-offs.

## The key idea

**Writes are cheap because they only touch memory. Reads pay for it by checking several places, newest first.**

```
 put/delete ──► memtable (sorted in memory, mutable)
                  │ full → flush
                  ▼
 run 3 (newest)  [a:v3] [d:⊘] [k:1]          immutable, sorted
 run 2           [a:v2] [b:7] [d:9]
 run 1 (oldest)  [a:v1] [c:4]

 get('d') → memtable? no → run 3: d = ⊘ (tombstone) → undefined   (stop: newer wins)
 get('c') → memtable? no → run 3? no → run 2? no → run 1: 4
```

**Why tombstones?** Runs are immutable, so you can't remove `d` from run 2. If `delete` only removed `d` from the memtable, a later `get` would find the old `d:9` in run 2 and the deleted value would come back. The tombstone is a newer entry that says "deleted", and it shadows everything older.

**Why compaction?** Every flush adds a run, so `get` for a missing key gets slower forever, and overwritten values waste disk space. Compaction merges runs into one, keeps only the newest entry per key, and can drop tombstones once no older run is left that they need to hide.

**Why bloom filters?** For a missing key, `get` would search every run. A bloom filter per run (question 029) answers "definitely not here" for about 99% of them at 10 bits per key, so most runs are skipped without touching them. On disk, each skipped run is a disk read saved.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | memtable, flush, newest wins | `Map` as memtable, sorted at flush time. Runs are sorted arrays, newest first. Binary search per run. |
| L2 | tombstones, range scan | Tombstone = `null` value, stored and flushed like any value. Scan is a **k-way merge** of sorted sources where the newest source wins on equal keys. |
| L3 | compaction, bloom filters | Compaction reuses the same merge, then drops tombstones (safe because it's a *full* compaction). A bloom filter is built when a run is created and checked before each binary search. |

### The merge that does all the work

Both `scan` and `compact` need "walk several sorted lists together, and when the same key appears in more than one, take the newest". The solution keeps one pointer per source. Each step finds the smallest current key, takes the entry from the newest source that has it, and advances every source sitting on that key:

```
 sources (newest first):  mem [a:new, d:d3]   run2 [b:b2, c:c2]   run1 [a:old, c:c1, e:e1]
 step 1: min=a → mem wins (a:new); advance mem and run1
 step 2: min=b → run2 (b:b2)
 step 3: min=c → run2 wins over run1 (c:c2)
 ...
```

### Why can only a *full* compaction drop tombstones?

If you merge just runs 3 and 2 and drop the tombstone for `d`, then `d:old` in run 1 becomes visible again. A tombstone can only go when the compaction includes the oldest data. RocksDB tracks this per level. Cassandra keeps tombstones for `gc_grace_seconds` so replicas that missed the delete don't bring the data back during repair.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
get(key: string): string | undefined {
  if (this.memtable.has(key)) return this.memtable.get(key) ?? undefined;   // null tombstone → undefined
  for (const run of this.runList) {                                          // newest first
    if (!run.bloom.mightContain(key)) { this.skips++; continue; }
    this.searches++;
    const e = run.entries[lowerBound(run.entries, key)];
    if (e && e[0] === key) return e[1] ?? undefined;                         // found: stop, even for a tombstone
  }
  return undefined;
}

function* mergeSources(sources: RunEntry[][], start?: string, end?: string): Generator<RunEntry> {
  const pos = sources.map((s) => (start === undefined ? 0 : lowerBound(s, start)));
  while (true) {
    let minKey: string | undefined;
    for (let i = 0; i < sources.length; i++) {
      const e = sources[i]![pos[i]!];
      if (e && (minKey === undefined || e[0] < minKey)) minKey = e[0];
    }
    if (minKey === undefined || (end !== undefined && minKey >= end)) return;
    let winner: RunEntry | undefined;
    for (let i = 0; i < sources.length; i++) {
      const e = sources[i]![pos[i]!];
      if (e && e[0] === minKey) { winner ??= e; pos[i]!++; }                // first match = newest
    }
    yield winner!;
  }
}

compact(): void {
  const merged: RunEntry[] = [];
  for (const e of mergeSources(this.runList.map((r) => r.entries))) if (e[1] !== null) merged.push(e);
  this.runList = merged.length > 0 ? [this.makeRun(merged)] : [];
}
```

## Complexity

With `R` runs, `N` total entries and `n` entries in the memtable:

| Operation | Time | Notes |
| --- | --- | --- |
| `put`, `delete` | O(1) | Plus a flush now and then. |
| `flush` | O(n log n) | Sorting the memtable. A sorted memtable (skip list, question 030) makes this O(n). |
| `get` | O(R × log N) worst case | With bloom filters, a missing key costs about R filter checks plus ~1% of the binary searches. |
| `scan` | O((n log n) + (R × output)) | This simple merge scans R pointers per step. A min-heap makes it O(output × log R). |
| `compact` | O(N × R) here, O(N log R) with a heap | |
| Space | O(N) plus about 10 bits per key for filters | |

## Common mistakes

1. **Deleting from the memtable instead of writing a tombstone.** Old values in runs come back to life.
2. **Searching runs oldest first**, or continuing after a match. The first match from the newest source is the answer, even if it's a tombstone.
3. **Dropping tombstones in a partial compaction.** Deleted data reappears from older runs.
4. **Scan that concatenates and sorts** without "newest wins" handling. You get duplicate keys or old values.
5. **Building the bloom filter from the wrong keys** (for example only live keys, without tombstones). Then `get` skips a run that holds a tombstone and finds an older live value instead.
6. **Mutating a run after it's created.** Runs must be immutable. Other readers (or files on disk) depend on that.
7. **Forgetting that a tombstone counts towards the memtable limit.** Deletes use memory and disk until compaction.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| auto-flush into a sorted run | The run format and the flush trigger. |
| newest value wins | Mistake 2. |
| overwrites count once, empty flush | `memtableSize` counts distinct keys, and no empty runs are created. |
| tombstone hides older values | Mistake 1, both before and after the flush. |
| put after delete | A newer put beats an older tombstone. |
| scan merges sources | Mistake 4, across the memtable and two runs. |
| scan bounds and tombstones | `[start, end)` and deleted keys are skipped. |
| compaction drops shadowed values and tombstones | The full-compaction rule. |
| only tombstones → no runs | Compaction can shrink to nothing, and leaves the memtable alone. |
| bloom filters skip most runs | Measured, not assumed. The `searches + skips` total checks your counting. |
| no false negatives | Mistake 5's cousin: a filter must never hide a present key. |
| memtable hit | No run is touched when the memtable answers. |

## How to test

```bash
cd practice/sde
npm test -- 028
npx vitest 028                  # watch mode
npx vitest run 028 -t "L2"      # one level
npm run test:solution -- 028
```

## Follow-up questions to expect

- **"LSM tree vs. B-tree: when would you choose each?"** LSM: write-heavy workloads (logs, metrics, messaging, time series), because writes are sequential and batched. B-tree: read-heavy workloads with lots of point reads and range reads, because each key lives in one place. LSM trees have write amplification from compaction and read amplification from many runs. B-trees have random writes and page fragmentation.
- **"What happens if the process crashes before the memtable is flushed?"** That data only lives in memory. Real engines write every change to a write-ahead log first (question 027) and replay it on startup. After a flush, the log segment can be deleted.
- **"Leveled vs. size-tiered compaction?"** Size-tiered (Cassandra's default) merges runs of similar size: cheaper writes, more space and slower reads. Leveled (RocksDB's default, LevelDB) keeps each level non-overlapping and about 10x bigger than the last: faster reads and less space, more write amplification.
- **"How does a range scan stay fast with many runs?"** Each run file has an index of key ranges per block, so the scan seeks directly to `start` in each run. A min-heap merges the iterators in O(log R) per entry. Prefix bloom filters can skip runs for prefix scans.
- **"Deletes made the disk bigger. Why?"** A tombstone is a new entry. Space is only reclaimed when compaction reaches the oldest level. Lots of deletes plus slow compaction can also make reads slow, because scans have to skip over many tombstones.
