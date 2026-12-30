# 003 · Cache-aside with stampede protection

**Topic:** caching, concurrency, async · **Asked at:** backend loops at high-traffic companies (Meta, Netflix, Swiggy, Zomato, Hotstar)

Build a "read-through" cache: callers ask for a key and pass a function that loads it from the database. The cache must make sure that when a popular key expires, a thousand concurrent requests cause **one** database call, not a thousand. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 003                # your code
npm run test:solution -- 003   # the reference solution
```

---

## L1 · Cache-aside with a TTL

```ts
const cache = new LoadingCache<User>({ ttlMs: 60_000 });
const user = await cache.getOrLoad('user:42', () => db.findUser(42)); // miss: calls the loader
const again = await cache.getOrLoad('user:42', () => db.findUser(42)); // hit: no loader call
cache.invalidate('user:42'); // after an update, force the next read to reload
```

- `new LoadingCache<V>({ ttlMs, now? })`. `ttlMs` must be greater than 0, or the constructor throws a `RangeError`. `now` defaults to `Date.now`.
- `getOrLoad(key, loader)`: if the key has a fresh value, return it. Otherwise call `loader()`, store the result with `expiresAt = now() + ttl` (time measured when the load **finishes**), and return it.
- A value is fresh while `now() < expiresAt`.
- `get(key)` returns the fresh cached value or `undefined`. It never loads.
- `invalidate(key)` removes the key and returns `true` if there was a cached value or a load in flight.

## L2 · One load per key at a time

- While a load for a key is running, every other `getOrLoad` for the same key must **join it** (await the same promise) instead of calling its own loader. Different keys load independently.
- If the load fails, every waiter gets the same rejection, nothing is cached, and the next call tries again.
- A loader that throws synchronously must behave like one that rejects, and must not leave the key stuck "in flight".
- If `invalidate(key)` is called while a load is running, the callers still get the loaded value, but it must **not** be written to the cache (it may already be out of date).
- `inFlightCount` (a getter) is the number of keys currently loading.
- `stats()` returns `{ hits, misses, loads, staleHits }`. `hits` counts calls answered with a fresh value. `misses` counts calls that had to wait for a load (including ones that joined an existing load). `loads` counts loader calls. `staleHits` stays 0 until L3.

## L3 · Stale-while-revalidate and jittered TTL

- Optional `staleWhileRevalidateMs`. If a value has expired but `now() < expiresAt + staleWhileRevalidateMs`, `getOrLoad` returns the stale value **immediately** and starts a background refresh (at most one per key, using the L2 rule). It counts as a `staleHit`.
- If the background refresh fails, keep the stale value and call `onRefreshError(key, error)` if it's given. The failure must not cause an unhandled promise rejection. The next stale read tries to refresh again.
- After the grace window, the call is a normal miss: it waits for the load.
- Optional `jitter` (a fraction, `0 <= jitter < 1`, otherwise `RangeError`) and `random: () => number` (default `Math.random`). The TTL of each stored value is `Math.floor(ttlMs * (1 - jitter * random()))`. Jitter only ever **shortens** the TTL.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
