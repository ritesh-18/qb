# 002 · LFU Cache

**Topic:** caching, data structures · **Asked at:** backend and platform loops (Amazon, Google, Flipkart, Swiggy), usually as the follow-up to LRU

Build an in-memory cache that evicts the **least frequently used** entry when it's full. When two entries have been used the same number of times, evict the one used least recently. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 002                # your code
npm run test:solution -- 002   # the reference solution
```

---

## L1 · The basic cache

```ts
const cache = new LFUCache<string, number>({ capacity: 2 });
cache.put('a', 1);   // a used 1 time
cache.put('b', 2);   // b used 1 time
cache.get('a');      // 1   (a used 2 times)
cache.put('c', 3);   // full: evict b, the least frequently used
cache.get('b');      // undefined
```

- Every entry has a **use count**. A new key starts at 1. A successful `get` adds 1. A `put` on an existing key updates the value and adds 1.
- `get(key)` returns the value or `undefined`.
- `put(key, value)` inserts or updates. When inserting a **new** key into a full cache, first evict the entry with the lowest count, then insert. (So the new key is never evicted by its own insertion.)
- **Ties:** among entries with the same lowest count, evict the one that was used (read or written) least recently.
- `size` is the number of entries. `capacity` must be an integer of at least 1, or the constructor throws a `RangeError`.
- **`get` and `put` must be O(1).** Don't scan all entries to find the minimum.

## L2 · Expiry (TTL) with an injected clock

- The constructor takes an optional `ttlMs` (default for every entry) and an optional `now: () => number` clock (default `Date.now`).
- `put(key, value, { ttlMs })` overrides the TTL for that entry. An entry with `expiresAt <= now()` has expired.
- An expired entry behaves as if it doesn't exist: `get` returns `undefined`, `has` returns `false`, it doesn't count in `size`, and putting the key again starts it fresh at count 1.
- When the cache is full, drop expired entries **before** evicting a live entry, even a live entry with a low count.
- `has(key)` checks for a live entry and does **not** change its count.
- `delete(key)` returns `true` if a live entry was removed.
- `frequency(key)` returns the current count of a live entry, or `undefined`.

## L3 · Aging (frequency decay) and stats

Plain LFU has a known flaw: a key that was hot an hour ago keeps a huge count and never leaves. Fix it with decay.

- Optional `decayEvery: number` (integer ≥ 1, otherwise `RangeError`). Every `get` and every `put` counts as one operation. Right after each `decayEvery`-th operation finishes, every live entry's count becomes `Math.max(1, Math.floor(count / 2))`.
- After a decay, ties are still broken by real recency: of two entries with the same count, the one used least recently is evicted first.
- `stats()` returns `{ hits, misses, evictions, decays }`. Only `get` counts hits and misses. `evictions` counts capacity evictions only (not expiry, not `delete`). `decays` counts how many times decay has run.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
