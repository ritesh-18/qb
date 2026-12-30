# 002 · LFU Cache: Solution and analysis

## Why interviewers ask this

- **It's the harder sibling of LRU.** Most candidates have practised LRU. LFU checks whether you can design an O(1) structure yourself instead of recalling one. Finding "the minimum count" in O(1) is the whole puzzle.
- **It tests reasoning about invariants.** You have to keep a map, a set of buckets and a `minFreq` pointer consistent through get, put, delete, expiry and decay. Interviewers watch whether you notice when `minFreq` goes stale.
- **It's a real eviction policy.** CDNs, database buffer pools and Redis (`maxmemory-policy allkeys-lfu`) offer LFU-style eviction. Redis keeps an approximate, decaying counter per key, which is exactly the L3 idea.

**At SDE-2 level, they expect you to:** reach the O(1) design with little help, code L1 cleanly, explain the tie-breaking rule, and know why plain LFU needs aging in production.

## The key idea

Group keys by their use count. Each group (a "bucket") is ordered by recency. Keep a pointer to the smallest non-empty bucket.

```
entries: key -> { value, freq }

buckets:
  freq 1: [d, e]        <- minFreq. Evict 'd' (first = least recently used)
  freq 2: [b]
  freq 5: [a, c]

minFreq = 1
```

- **get(a):** remove `a` from bucket 5, add it to the end of bucket 6. If bucket 5 is now empty and `minFreq` was 5, `minFreq` becomes 6. O(1).
- **put(new key) when full:** evict the first key of `buckets[minFreq]`, then insert the new key into bucket 1 and set `minFreq = 1`. O(1).

A JavaScript `Set` keeps insertion order, so `set.delete(k)` followed by `set.add(k)` moves a key to the "most recent" end, and `set.values().next()` gives the least recent one. That makes each bucket an ordered O(1) list. In Java you would use `LinkedHashSet`. In C++ you'd use a `std::list` plus iterators.

### Why `minFreq` only ever needs `+1`

When you touch a key, its count goes up by exactly one. If it was the only key in the minimum bucket, the new minimum is exactly `old + 1`, because that's where the key just moved. A new key always resets `minFreq` to 1. No scan is needed in these two paths.

The scan is only needed after `delete` or expiry, which can empty the minimum bucket without putting anything in `old + 1`. The solution recomputes the minimum lazily when it next needs to evict. That costs O(number of distinct counts), which is small in practice.

## L1 → L2 → L3: how the design grows

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | get, put, eviction by count then recency | `Map<key, entry>` plus `Map<freq, Set<key>>` plus `minFreq`. Evict before inserting. |
| L2 | TTL, `has`, `delete`, `frequency` | `expiresAt` on each entry, lazy expiry on access, a sweep when full. `delete` can make `minFreq` stale, so fix it lazily. |
| L3 | decay every N operations, `stats` | Halve all counts and rebuild the buckets in recency order. Store a logical `lastUsed` counter so the rebuild knows the real order. |

### Evict before insert

If you insert first and then evict, the new key sits alone in bucket 1 and is the obvious victim. The cache would never accept new keys once it's full of popular ones. Always evict first, then insert.

### Why decay is O(n), and why that's fine

Halving every count changes every bucket, so the rebuild touches every entry and sorts by `lastUsed` (O(n log n)). It runs once every `decayEvery` operations. If `decayEvery` is at least the capacity, the cost spread over those operations is about O(log n) each. Production systems avoid even this. Redis stores a small logarithmic counter per key and decays it based on the time since the key was last touched, computed when the key is read. No global pass is needed.

### Why prefer expired entries over live ones

An expired entry is already useless. Evicting a live entry while dead ones take up space lowers the hit rate for no reason. The sweep is O(n), so it only runs when the cache is full.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
private touch(e: Entry<K, V>): void {
  const old = this.buckets.get(e.freq)!;
  old.delete(e.key);
  if (old.size === 0) {
    this.buckets.delete(e.freq);
    if (this.minFreq === e.freq) this.minFreq = e.freq + 1;
  }
  e.freq++;
  e.lastUsed = ++this.clock;
  this.bucket(e.freq).add(e.key);          // add to the "most recent" end
}

put(key: K, value: V, opts?: { ttlMs?: number }): void {
  // ...
  const existing = this.live(key);
  if (existing) { existing.value = value; existing.expiresAt = expiresAt; this.touch(existing); }
  else {
    if (this.entries.size >= this.capacity) this.purgeExpired();
    if (this.entries.size >= this.capacity) this.evictOne();   // evict BEFORE insert
    this.entries.set(key, { key, value, freq: 1, expiresAt, lastUsed: ++this.clock });
    this.bucket(1).add(key);
    this.minFreq = 1;
  }
  this.countOp();                          // may trigger decay
}

private evictOne(): void {
  let b = this.buckets.get(this.minFreq);
  if (!b || b.size === 0) {                // stale after delete or expiry
    this.minFreq = Math.min(...this.buckets.keys());
    b = this.buckets.get(this.minFreq);
  }
  const first = b?.values().next();
  if (!first || first.done) return;
  this.remove(this.entries.get(first.value)!);
  this.evictions++;
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `get`, `put`, `has`, `delete`, `frequency` | O(1) | A full `put` also does an O(n) expiry sweep, and may recompute `minFreq` in O(distinct counts). |
| decay | O(n log n) | Once every `decayEvery` operations. |
| `size` | O(n) | It purges expired entries first. |
| Space | O(capacity) | One entry plus one set slot per key. |

## Common mistakes

1. **Scanning for the minimum on every eviction.** That's O(n), and the interviewer will ask you to fix it.
2. **Inserting before evicting**, so the new key is evicted immediately.
3. **Forgetting the LRU tie-break.** Using a plain array per bucket, or a `Set` without moving the key on access, picks the wrong victim.
4. **Not updating `minFreq` when the minimum bucket empties** in `touch`, or not handling a stale `minFreq` after `delete`.
5. **Leaving empty buckets in the map.** It works but leaks memory and makes the `minFreq` recompute slower.
6. **Counting `has` or `frequency` as a use.** Read-only checks shouldn't change eviction order.
7. **After decay, rebuilding buckets in map order** instead of recency order. Two keys that end up with the same count must still be ordered by when they were last used.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| evicts the least frequently used key | The core rule. |
| breaks ties by LRU | Both keys have count 2. The less recent one must go. |
| new key is never evicted by its own insertion | Catches mistake 2. |
| updating a key counts as a use | `put` on an existing key bumps the count and doesn't grow the cache. |
| 100k rounds finish quickly | A rough check that you didn't scan for the minimum. |
| TTL tests with a fake clock | Deterministic time and the `<=` boundary. |
| drops an expired entry before a live one | Even a once-hot expired key goes before a cold live key. |
| delete, then evict correctly | `minFreq` was stale after the delete. Catches mistake 4. |
| halves every count | Decay timing: after exactly `decayEvery` operations, with a floor of 1. |
| lets an old hot key be evicted | The same workload gives the opposite answer with and without decay. This is why aging exists. |
| ties broken by recency after decay | Catches mistake 7. |
| stats | Only `get` counts hits and misses. Only capacity evictions count. |

## How to test

```bash
cd practice/sde
npm test -- 002
npx vitest 002                  # watch mode
npx vitest run 002 -t "L2"      # one level
npm run test:solution -- 002
```

## Follow-up questions to expect

- **"When is LFU better than LRU, and when is it worse?"** LFU protects keys that are popular over a long time, and survives a one-off scan of many cold keys, which flushes an LRU cache. It reacts slowly when popularity changes, and new keys struggle to stay in. That's why it needs aging, or a hybrid.
- **"What does a production cache actually use?"** Usually a hybrid. W-TinyLFU (used by the Java Caffeine library) keeps a small LRU window for new keys and a compact frequency sketch (a Count-Min sketch, a small table of approximate counters) to decide whether a newcomer deserves to replace a resident. Redis uses approximate LFU: it samples a few keys and evicts the one with the lowest decayed counter.
- **"Counts can grow forever. What about memory and overflow?"** Store a small saturating counter, for example 8 bits incremented with decreasing probability (a logarithmic counter, as Redis does), and decay it over time. You don't need exact counts, only a good ordering.
- **"How would you make it safe for concurrent use?"** In Node a single process has no data races. In Java or Go, every `get` changes the structure, so you'd need a lock even for reads. Caffeine avoids this by recording reads in a buffer and applying them in batches. Sharding the cache by key hash also reduces contention.
- **"How would you share it across servers?"** Use Redis with an LFU eviction policy, or keep a small local cache per server in front of Redis for the hottest keys, and invalidate it with short TTLs or pub/sub messages.
