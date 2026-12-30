# 001 · LRU Cache

**Topic:** caching, data structures · **Asked at:** almost every backend loop (Amazon, Flipkart, Uber, Razorpay)

Build an in-memory cache that evicts the **least recently used** entry when it's full. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 001          # your code
npm run test:solution -- 001   # the reference solution
```

---

## L1 · The basic cache

```ts
const cache = new LRUCache<string, number>({ capacity: 2 });
cache.put('a', 1);
cache.put('b', 2);
cache.get('a');      // 1  ('a' is now the most recently used)
cache.put('c', 3);   // full, so evict 'b', the least recently used
cache.get('b');      // undefined
```

- `get(key)` returns the value or `undefined`, and marks the key as recently used.
- `put(key, value)` inserts or updates, and marks the key as recently used. If the cache is over capacity, evict the least recently used key.
- `size` returns the number of entries. `capacity` must be at least 1, or the constructor throws a `RangeError`.
- **`get` and `put` must be O(1).** Don't scan an array.

## L2 · Expiry (TTL)

- The constructor takes an optional `ttlMs` (default for every entry) and an optional `now: () => number` clock (default `Date.now`). The tests pass in a fake clock.
- `put(key, value, { ttlMs })` can override the TTL for that entry.
- An expired entry behaves as if it doesn't exist: `get` returns `undefined`, `has` returns `false`, and it doesn't count towards `size`.
- Add `has(key)`. It doesn't change recency.
- Add `delete(key)`, which returns `true` if something was removed.

## L3 · Production touches

- `onEvict?: (key, value, reason) => void`, where `reason` is `'capacity' | 'expired' | 'deleted'`. It's called once for each entry that leaves the cache for one of those reasons. Overwriting a key with `put` is **not** an eviction.
- `stats()` returns `{ hits, misses, evictions }`. Only `get` counts hits and misses. `evictions` counts capacity evictions.
- `peek(key)` returns the value **without** changing recency, and returns `undefined` if the entry has expired.
- `keys()` returns the live keys, from most to least recently used.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
