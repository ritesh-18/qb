# 003 · Cache-aside with stampede protection: Solution and analysis

## Why interviewers ask this

- **It's the most common production caching bug.** A hot key expires. Every request in flight sees a miss at the same moment and goes to the database. The database slows down, more requests pile up, and the outage spreads. This is called a **cache stampede** (or "thundering herd", or "dog-piling").
- **It tests async thinking.** The fix is short, but only if you understand that a `Promise` is a value you can store and share. Candidates who think in callbacks or locks often over-build it.
- **It tests edge cases that matter in production:** failures must not be cached, a loader that throws synchronously must not wedge the key, and an invalidation that arrives during a load must not be undone by that load.

**At SDE-2 level, they expect you to:** write cache-aside correctly, spot the stampede without being told, fix it with request coalescing, and discuss stale-while-revalidate and TTL jitter as the next steps.

## The key idea

Cache the **promise** of the value while it loads, not only the value itself.

```
t=0   request A: miss -> start load, inFlight['user:42'] = P
t=1   request B: miss -> inFlight has 'user:42' -> await P   (no DB call)
t=2   request C: miss -> await P                              (no DB call)
t=5   P resolves  -> entries['user:42'] = value; delete inFlight['user:42']
                  -> A, B and C all get the value
```

Two maps:

- `entries`: key → `{ value, expiresAt }`, the finished values.
- `inFlight`: key → the running load. Anyone who misses while a load is running joins it.

Go's `singleflight` package and the "request coalescing" setting in CDNs such as Varnish and Fastly do exactly this.

## L1 → L2 → L3: how the design grows

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `getOrLoad`, TTL, `invalidate` | Plain cache-aside. Set `expiresAt` when the load finishes, not when it starts. |
| L2 | coalescing, failure handling | An `inFlight` map of shared promises. Clean up in `finally`. Only write back if the in-flight record is still ours. |
| L3 | stale-while-revalidate, jitter | Serve stale data during a grace window and refresh in the background. Shorten TTLs randomly so keys loaded together don't expire together. |

### Who owns the write-back?

The load stores its result only if `inFlight.get(key) === flight`, meaning nobody invalidated the key (or started a newer load) while it ran. Without this check, this sequence corrupts the cache:

```
load starts, reads the old row
user updates the row -> invalidate('user:42')
load finishes -> writes the OLD row into the cache for the full TTL
```

The same "is this still my request?" check is how you handle out-of-order responses in a search box.

### Register before you call the loader

`inFlight.set` happens before `loader()` is called. If the loader throws synchronously, the `finally` block still finds and removes the record. If you register after calling the loader, a synchronous throw leaves a record behind that is never cleaned up, and every later request for that key waits forever on a finished promise.

### Stale-while-revalidate

For most data, a value a few seconds old is far better than a slow page. Within the grace window the caller gets the old value immediately, and one background refresh updates the cache. HTTP has the same idea in the `Cache-Control: stale-while-revalidate` header. The background promise needs its own `.catch`. Otherwise a failed refresh becomes an unhandled rejection, which crashes Node by default.

### Why jitter shortens and never lengthens

If 10,000 keys were loaded during a deploy, they would all expire at the same moment and hit the database together. Random TTLs spread the expiries out. Jitter only shortens the TTL so that the configured `ttlMs` stays a promise about the maximum age of data.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
async getOrLoad(key: string, loader: () => Promise<V>): Promise<V> {
  const t = this.now();
  const entry = this.entries.get(key);
  if (entry && t < entry.expiresAt) { this.hits++; return entry.value; }
  if (entry && t < entry.expiresAt + this.swrMs) {
    this.staleHits++;
    if (!this.inFlight.has(key)) {
      this.load(key, loader).catch((err) => this.onRefreshError?.(key, err));
    }
    return entry.value;
  }
  this.misses++;
  return this.load(key, loader);
}

private load(key: string, loader: () => Promise<V>): Promise<V> {
  const existing = this.inFlight.get(key);
  if (existing) return existing.promise;           // join the running load
  this.loads++;
  const flight = {} as InFlight<V>;
  this.inFlight.set(key, flight);                  // register BEFORE calling the loader
  flight.promise = (async () => {
    try {
      const value = await loader();
      if (this.inFlight.get(key) === flight) {     // not invalidated meanwhile
        this.entries.set(key, { value, expiresAt: this.now() + this.effectiveTtl() });
      }
      return value;
    } finally {
      if (this.inFlight.get(key) === flight) this.inFlight.delete(key);
    }
  })();
  return flight.promise;
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `getOrLoad` hit | O(1) | |
| `getOrLoad` miss | O(1) plus the loader | Waiters share one loader call. |
| `get`, `invalidate`, `inFlightCount` | O(1) | |
| Space | O(keys + keys loading) | This cache has no size limit. Combine it with question 001 for that. |

## Common mistakes

1. **Caching the value but not the promise**, so concurrent misses each call the loader. This is the stampede.
2. **Caching a rejected promise.** Every later caller gets the same error until the TTL ends. Failures must be removed straight away.
3. **Cleaning up in `.then` instead of `finally`**, so failed loads stay "in flight" forever.
4. **Calling the loader before registering the in-flight record**, which leaks a stuck record if the loader throws synchronously.
5. **Writing back after an invalidation**, which puts stale data in the cache for a full TTL.
6. **Fire-and-forget refresh without `.catch`**, which causes an unhandled rejection.
7. **Setting `expiresAt` from the start of the load.** A slow 3-second load with a 5-second TTL would leave only 2 seconds of freshness.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| loads on a miss, hits after | Basic cache-aside. |
| reloads after the ttl | The `<` freshness boundary with a fake clock. |
| 50 concurrent callers share one load | The core of the question. The loader is called exactly once. |
| different keys load in parallel | Coalescing is per key, not one global lock. |
| a failed load rejects every waiter and is not cached | Mistakes 2 and 3. |
| a synchronous throw does not leave a stuck entry | Mistake 4. |
| invalidate during a load | Mistake 5. |
| stale value inside the grace window, one refresh | Stale-while-revalidate, with coalesced refreshes. |
| past the grace window it waits | The window has an end. |
| failed background refresh keeps the stale value | Mistake 6, plus the error callback. |
| jitter tests | Deterministic jitter through an injected `random`, and it never lengthens the TTL. |

## How to test

```bash
cd practice/sde
npm test -- 003
npx vitest 003                  # watch mode
npx vitest run 003 -t "L2"      # one level
npm run test:solution -- 003
```

## Follow-up questions to expect

- **"This only coalesces inside one server. You have 50 servers."** Each server still sends one load per key, so 50 instead of thousands, which is often good enough. To get down to one, use a short distributed lock in Redis (`SET lock:key token NX PX 5000`): the winner loads, the others wait briefly and re-read the cache, or serve stale data.
- **"What if the loader hangs?"** Add a timeout around the loader so a hung database call doesn't keep all waiters stuck. When it times out, remove the in-flight record so the next request can try again.
- **"Can you refresh before expiry instead?"** Yes. "Probabilistic early expiration" lets each request refresh a little early, with a probability that rises as expiry gets closer, so one request refreshes before the crowd arrives. Another option is a background job that refreshes known hot keys.
- **"How do you keep the cache consistent with the database?"** Usually: write to the database, then delete the cache key (not update it). Deleting is safe to repeat and avoids races between two writers. Short TTLs limit how long any mistake lasts. For stronger guarantees, use change data capture (reading the database's change log, for example with Debezium) to invalidate keys.
- **"What about negative caching?"** If the key doesn't exist in the database, cache "not found" for a short time. Otherwise someone requesting random missing IDs sends every request to the database.
