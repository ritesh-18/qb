# 023 · DataLoader-style batcher: Solution and analysis

## Why interviewers ask this

- **It's the standard fix for the N+1 query problem.** A GraphQL query for 50 posts and each post's author makes 1 query for the posts and 50 for the authors. That's "N+1". A loader turns those 50 calls into one `SELECT ... WHERE id IN (...)`. Facebook wrote the `dataloader` library for exactly this, and almost every GraphQL server (Apollo, Mercurius, graphql-java's `java-dataloader`) uses the same idea.
- **It tests whether you really understand the event loop.** "Batch everything requested in the same tick" only works if you know when microtasks and `process.nextTick` run.
- **It tests careful promise handling.** You need to match results to keys, fail one key without failing the others, and avoid caching failures.

**At SDE-2 level, they expect you to:** build L1 and L2 in about 25 minutes, explain why the cache stores promises, and discuss L3 concerns such as per-request caches and error handling.

## The key idea

`load()` doesn't fetch anything. It **queues the key and returns a promise**. The first `load` in a tick schedules one dispatch for later. When the dispatch runs, it sends all queued keys to `batchFn` and settles each promise with its own result.

```
 tick 1 (synchronous code)                     later (dispatch)
 load(1) ─┐ queue: [1]   ← schedules dispatch
 load(2) ─┤ queue: [1,2]
 load(3) ─┘ queue: [1,2,3]          ──►  batchFn([1,2,3]) → [u1,u2,u3]
                                            resolve p1←u1, p2←u2, p3←u3
```

**Cache promises, not values.** If you store the value, a second `load(1)` made while the first is still in flight can't find it, and you fetch twice. Store the promise as soon as `load` is called, and both callers share it. This one decision gives you de-duplication inside a batch and caching across batches.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | batching in one tick | A queue of `{ key, resolve, reject }` plus a `scheduled` flag. Dispatch is deferred. Results are matched by index. Wrong-length results are a `TypeError` for everyone. |
| L2 | cache, de-dupe, `maxBatchSize` | `Map<cacheKey, Promise<V>>`, filled in `load` before the fetch starts. The queue is sliced into chunks at dispatch time. |
| L3 | per-key `Error`, `prime`/`clear`, `cacheKeyFn` | An `Error` in the results rejects one key. A rejected promise removes itself from the cache. `cacheKeyFn` is applied in exactly one place. |

### When exactly should the batch be dispatched?

- Calling `batchFn` inside `load` gives batches of size 1. No good.
- `setTimeout(fn, 0)` works but adds a full timer delay (at least 1 ms in Node) to every request.
- `queueMicrotask(fn)` is fast, but it runs before other promise callbacks queued later in the same tick. A resolver that does `await something; loader.load(x)` might miss the batch.
- The real `dataloader` library does `Promise.resolve().then(() => process.nextTick(dispatch))`. That waits until the current wave of promise jobs settles, then dispatches before any I/O. The solution does the same.

The tests only check the clear cases (same synchronous block, and separate `await`s), so any of the deferred options passes.

### Why must failures leave the cache?

If the database had a blip and `load(42)` rejected, a cached rejected promise would make user 42 fail forever, until the process restarts. The solution attaches a `.catch` that deletes the entry, but only if the cache still holds **that same promise** (someone may have called `clear` and loaded again since).

### Why is the cache usually per request?

The cache never expires and never sees writes from other servers. In GraphQL servers you create **a new loader for every incoming request**. That gives de-duplication within the request, and fresh data on the next one. It's a memoization cache, not a shared application cache like Redis.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
load(key: K): Promise<V> {
  if (key === null || key === undefined) return Promise.reject(new TypeError('load() needs a key'));
  const ck = this.cacheKeyFn(key);
  if (this.cacheEnabled) {
    const hit = this.cache.get(ck);
    if (hit) return hit;                          // same promise, in flight or done
  }
  const promise = new Promise<V>((resolve, reject) => this.queue.push({ key, resolve, reject }));
  if (this.cacheEnabled) {
    this.cache.set(ck, promise);
    promise.catch(() => { if (this.cache.get(ck) === promise) this.cache.delete(ck); });
  }
  this.schedule();
  return promise;
}

private schedule(): void {
  if (this.scheduled) return;
  this.scheduled = true;
  Promise.resolve().then(() => process.nextTick(() => this.dispatch()));
}

private async runBatch(batch: Pending<K, V>[]): Promise<void> {
  let results;
  try { results = await this.batchFn(batch.map((p) => p.key)); }
  catch (err) { for (const p of batch) p.reject(err as Error); return; }
  if (!Array.isArray(results) || results.length !== batch.length) {
    const e = new TypeError('batchFn must return one result per key');
    for (const p of batch) p.reject(e);
    return;
  }
  batch.forEach((p, i) => (results[i] instanceof Error ? p.reject(results[i]) : p.resolve(results[i])));
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `load` | O(1) | Plus `cacheKeyFn`. |
| dispatch | O(n) for n queued keys | Plus the cost of `batchFn`. Number of `batchFn` calls is `ceil(n / maxBatchSize)`. |
| `prime`, `clear` | O(1) | |
| `clearAll` | O(cache size) | |
| Space | O(cached keys + queued keys) | Unbounded while the loader lives, which is why loaders are per request. |

## Common mistakes

1. **Caching values instead of promises.** Two loads of the same key in the same tick both miss the cache and the key is fetched twice.
2. **Matching results by arrival order or by searching**, for example "find the user with this id". The contract is position: result `i` is for key `i`. If the database returns rows in a different order, the batch function must reorder them (build a map by id, then `keys.map(id => byId.get(id) ?? new Error('not found'))`).
3. **Caching rejections.** One transient failure then breaks that key for the life of the loader.
4. **Scheduling one dispatch per `load`** instead of one per tick. Use a `scheduled` flag.
5. **Sharing one loader across all requests.** User A's data can then be served to user B after permissions changed, and memory grows without limit.
6. **Throwing synchronously from `load`.** Callers expect a promise. Return a rejected promise for bad keys.
7. **Forgetting `maxBatchSize`.** Databases limit query size (Postgres has a parameter limit, many APIs cap batch size at 100). One huge `IN (...)` can fail or be slow.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| one batch call for one tick | The core behaviour. |
| later ticks make a new batch | Dispatch happens per tick, not once forever. |
| matches results by position | A slow batch function doesn't change the mapping. |
| batch rejects / wrong length | Every waiting caller is settled. Nobody hangs forever. |
| null key rejects | Input validation without throwing synchronously. |
| same key returns the same promise | Mistake 1. |
| `cache: false` | The option really turns off both de-dupe and caching. |
| `maxBatchSize` splits in order | Chunking keeps the original order. |
| per-key `Error` | One bad key doesn't fail its neighbours. |
| failures are not cached | Mistake 3. |
| `prime` doesn't overwrite | Matches the real library: an explicit `clear` is needed to replace a value. |
| `cacheKeyFn` | Object keys are compared by value, not by reference. |

## How to test

```bash
cd practice/sde
npm test -- 023
npx vitest 023                  # watch mode
npx vitest run 023 -t "L2"      # one level
npm run test:solution -- 023
```

## Follow-up questions to expect

- **"The database returns rows in a different order, and some ids are missing."** The batch function builds a `Map` from id to row, then returns `keys.map(k => map.get(k) ?? null)` (or an `Error` for missing ones). The loader's contract stays simple, and the batch function owns the reshaping.
- **"How is this different from a Redis cache?"** The loader cache lives for one request and exists to de-duplicate. Redis is shared across servers and requests, has TTLs and needs invalidation. You can put a Redis lookup *inside* the batch function: check Redis for all keys with `MGET`, fetch the misses from the database, write them back.
- **"A mutation updated user 5 mid-request. Now what?"** Call `loader.clear(5)` after the write, or `prime(5, updatedUser)` after `clear`, so later resolvers in the same request see fresh data.
- **"Batching across services, not just a database?"** The same pattern works for any API with a bulk endpoint: a pricing service, a feature-flag service. Some teams add a short time window (for example 2 ms) instead of one tick to collect more keys, trading a little latency for fewer calls.
- **"How would you observe it in production?"** Record batch size and batch latency as histograms (question 055). A batch size that's always 1 means the loader is created in the wrong scope or dispatch is happening too early.
