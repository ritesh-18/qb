# 023 · DataLoader-style batcher

**Topic:** async batching, N+1 queries, caching · **Asked at:** GraphQL-heavy backends (Meta, Shopify, Swiggy, CRED, Airbnb)

Build a loader that collects every `load(key)` made in the same tick of the event loop and fetches them with **one** call to a batch function, like Facebook's `dataloader` library. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 023          # your code
npm run test:solution -- 023   # the reference solution
```

---

## L1 · Batch loads made in the same tick

```ts
const loader = new DataLoader<number, User>(async (ids) => db.users.findMany(ids));

const [a, b, c] = await Promise.all([loader.load(1), loader.load(2), loader.load(3)]);
// batchFn was called ONCE with [1, 2, 3]

await loader.load(4); // a later tick, so a new batch: [4]
```

- `new DataLoader(batchFn, options?)`. `batchFn(keys)` returns a promise of an array with **one result per key, in the same order as `keys`**.
- `load(key): Promise<V>` queues the key. All keys queued during the current tick are sent in one `batchFn` call. Schedule the dispatch for later (for example with `process.nextTick` or `queueMicrotask` after a resolved promise), and never call `batchFn` synchronously inside `load`.
- Result `i` belongs to key `i`. Never match by the order in which things resolve.
- If `batchFn` rejects (or throws), every `load` in that batch rejects with that error.
- If `batchFn` returns an array of the wrong length (or not an array), every `load` in that batch rejects with a `TypeError`.
- `load(null)` and `load(undefined)` return a promise rejected with a `TypeError`.

## L2 · Cache, de-duplication and `maxBatchSize`

- `options.cache` (default `true`): the loader remembers the **promise** for each key. Loading the same key again returns the **same promise object**, whether the first load is still in flight or finished long ago. So `batchFn` never sees a duplicate key, and a cached key never triggers another call.
- With `cache: false`, nothing is remembered: duplicates in one tick are all sent to `batchFn` (`[1, 1]`), and every tick refetches.
- `options.maxBatchSize` (default `Infinity`): if more keys arrive in one tick, split them into several `batchFn` calls of at most that size, in order: `[1,2] [3,4] [5]`.
- `maxBatchSize` less than 1 throws a `RangeError` from the constructor.

## L3 · Per-key errors, prime/clear, custom cache keys

- If `batchFn`'s result at position `i` is an `Error` instance, only key `i` rejects with it. The other keys still resolve.
- A failed key must **not stay in the cache**: the next `load` of that key calls `batchFn` again.
- `loadMany(keys): Promise<Array<V | Error>>` loads several keys and never rejects: a failed key gives its `Error` object in that position.
- `prime(key, value)` puts a value in the cache **only if the key isn't cached already**. Returns `this`.
- `clear(key)` removes one key from the cache. `clearAll()` removes everything. Both return `this`.
- `options.cacheKeyFn(key)` turns a key into the cache key, so object keys like `{ id: 1 }` can be de-duplicated. `clear` and `prime` use it too. `batchFn` still receives the original keys.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
