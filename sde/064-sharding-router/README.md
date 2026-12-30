# 064 · Shard Router

**Topic:** sharding, partitioning, online migrations · **Asked at:** system design rounds everywhere (Razorpay, Swiggy, PhonePe, Uber, Stripe), usually as "your database is too big for one machine"

Route keys to shards three ways: by hash, by key range with automatic splits, and finally through a live resharding from N to M shards using double-writes and a backfill. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 064                # your code
npm run test:solution -- 064   # the reference solution
```

---

## L1 · Hash-based sharding

```ts
const router = new HashShardRouter(4);
router.shardFor('user:42');                 // a number in 0..3, the same every time
router.distribution(['a', 'b', 'c']);       // e.g. [1, 0, 2, 0]
```

- `fnv1a(key)` is 32-bit FNV-1a over the key's **UTF-8 bytes**: start at `0x811c9dc5`; for each byte, `h ^= byte`, then `h = Math.imul(h, 0x01000193) >>> 0`. Return an unsigned integer. (`fnv1a('a') === 0xe40c292c`.)
- `new HashShardRouter(shardCount, hash = fnv1a)`. `shardCount` must be an integer `>= 1`, or the constructor throws a `RangeError`.
- `shardFor(key)` returns `hash(key) % shardCount`.
- `distribution(keys)` returns an array of length `shardCount` with the number of keys routed to each shard.

## L2 · Range-based shards that split

- `new RangeShardRouter({ maxKeysPerShard })`. `maxKeysPerShard` must be an integer `>= 1`, or throw a `RangeError`.
- It starts with one shard `{ id: 'shard-0', start: '', end: null }`. A shard owns keys where `start <= key` and (`end === null` or `key < end`), using normal JavaScript string comparison.
- `shardFor(key)` returns the owning shard's id.
- `insert(key)` adds the key to its shard (a key that's already there is ignored). If the shard now holds **more than** `maxKeysPerShard` keys, split it: sort its keys, take `splitKey = sorted[Math.floor(length / 2)]`. The old shard keeps `[start, splitKey)`. A new shard with the next id (`shard-1`, `shard-2`, ...) gets `[splitKey, end)` and every key `>= splitKey`. Return the id of the shard that holds the key after any split.
- `remove(key)` returns `true` if the key was there.
- `shards()` returns `{ id, start, end, count }` for every shard, sorted by `start`.

## L3 · Resharding from N to M shards

`new ReshardingStore({ from, to, hash? })` holds an "old" cluster of `from` shards and a "new" cluster of `to` shards (each shard is just a `Map<string, string>`). Both use `hash(key) % count`. Counts below 1 throw a `RangeError`.

- `phase` is `'idle'`, then `'migrating'`, then `'done'`.
- `write(key, value)`: in `idle`, write to the old cluster only. In `migrating`, write to **both** (the double-write). In `done`, write to the new cluster only.
- `read(key)`: from the old cluster until `done`, then from the new one.
- `inspect(key)` returns `{ old?, new? }` with the value held by each cluster (leave a property out if that cluster doesn't have the key).
- `plan()` returns `{ total, moving }`: how many keys in the old cluster, and how many would land on a different shard index after the change.
- `start()` moves `idle → migrating` and takes a **snapshot** of all old keys, sorted. Calling it in any other phase throws an `Error` whose message contains `phase <current phase>`.
- `backfill(batchSize)` processes the next `batchSize` snapshot keys: copy the old value to the new cluster **only if the new cluster doesn't already have the key** (a double-write already put a newer value there). Return how many keys it processed. It throws an `Error` mentioning `migrating` outside the `migrating` phase, and a `RangeError` if `batchSize` isn't an integer `>= 1`.
- `progress()` returns `{ copied, total, percent }`, with `percent = Math.floor(copied * 100 / total)`, or `100` when `total` is 0.
- `verify()` returns the sorted keys whose old value differs from the new value (including keys missing from the new cluster).
- `cutover()` moves to `done`. Outside `migrating` it throws an `Error` mentioning `phase <current phase>`. If the backfill hasn't finished, it throws an `Error` mentioning `backfill`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
