# 028 · LSM tree (mini)

**Topic:** storage engines, sorted runs, compaction, bloom filters · **Asked at:** storage and database teams (Meta/RocksDB, Google, Apple/FoundationDB, ScyllaDB, Flipkart infra)

Build a tiny log-structured merge tree: writes go to an in-memory table, which is flushed into immutable sorted "runs". Reads check the newest data first. This is the design behind LevelDB, RocksDB, Cassandra, ScyllaDB and HBase. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 028          # your code
npm run test:solution -- 028   # the reference solution
```

---

## L1 · Memtable, flush, newest wins

```ts
const t = new LSMTree({ memtableLimit: 3 });
t.put('c', '3');
t.put('a', '1');
t.put('b', '2');      // memtable reached 3 keys, so it's flushed
t.runCount;           // 1
t.runs();             // [ [['a','1'], ['b','2'], ['c','3']] ]
t.put('a', 'new');
t.get('a');           // 'new'  (memtable beats runs)
```

- `new LSMTree({ memtableLimit })`. The limit must be an integer ≥ 1, otherwise `RangeError`.
- `put(key, value)` writes to the **memtable**. Writing the same key again replaces it there, so `memtableSize` counts distinct keys.
- When `memtableSize` reaches `memtableLimit` after a write, flush automatically.
- `flush()` turns the memtable into a new **run**: an immutable array of `[key, value]` sorted by key with unique keys. The new run becomes the **newest**. The memtable becomes empty. Flushing an empty memtable does nothing.
- `get(key)` checks the memtable, then runs from **newest to oldest**, and returns the first value found. Use binary search inside a run.
- `runs()` returns copies of all runs, **newest first**. `runCount` and `memtableSize` are getters.

## L2 · Tombstones and range scans

- `delete(key)` writes a **tombstone**: the value `null`. It goes through the memtable like a put (and counts towards the limit). After a flush it appears in the run as `[key, null]`.
- A tombstone hides older values of that key: `get` returns `undefined` as soon as the newest entry it finds is a tombstone.
- `scan(start, end)` returns live `[key, value]` pairs with `start <= key < end`, ascending by key, merging the memtable and every run. For each key the newest entry wins, and keys whose newest entry is a tombstone are left out. If `start >= end`, return `[]`.

## L3 · Compaction and bloom filters

- `compact()` merges **all runs** into one run (or none if nothing is left). For each key keep only the newest entry. Because there's no older data left, tombstones are dropped too. The memtable is not touched.
- Each run gets a **bloom filter** (`bloomBitsPerKey`, default 10) built from its keys when the run is created. `get` asks the filter first and skips the run if the filter says the key is definitely not there.
- `stats()` returns `{ runSearches, bloomSkips }`: how many runs `get` binary-searched and how many it skipped thanks to the filter. A `get` answered by the memtable counts neither. Every run that `get` reaches is counted exactly once, in one of the two.
- With 10 bits per key, around 1% of lookups for missing keys should pass the filter. A filter must never hide a key that is really in the run.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
