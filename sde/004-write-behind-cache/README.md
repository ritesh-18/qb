# 004 · Write-behind cache

**Topic:** caching, async batching, consistency · **Asked at:** backend and platform loops (Amazon, Uber, Paytm, Dream11), often framed as "the database can't keep up with writes"

Build a cache where writes go to memory straight away and reach the database **later**, in batches. This is called **write-behind** (or write-back). It makes writes fast and cuts database load, at the cost of a window where data exists only in memory. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 004                # your code
npm run test:solution -- 004   # the reference solution
```

---

## L1 · Dirty tracking and a manual flush

```ts
const cache = new WriteBehindCache<string, number>({
  persist: async (batch) => db.upsertMany(batch), // batch: { key, value }[]
});
cache.set('views:home', 10);
cache.get('views:home');      // 10, straight from memory
cache.isDirty('views:home');  // true: not saved yet
await cache.flush();          // persist([{ key: 'views:home', value: 10 }])
cache.isDirty('views:home');  // false
```

- `set(key, value)` stores the value in memory and marks the key **dirty** (changed but not yet persisted). `get(key)` always returns the latest value from memory, or `undefined`.
- `isDirty(key)` and `dirtyCount` (a getter) report what hasn't been persisted.
- `flush()` calls `persist(batch)` once with every dirty entry, as `{ key, value }` objects, in the order the keys **first became dirty**. When `persist` resolves, those keys are clean.
- `flush()` with nothing dirty must not call `persist`.
- If `persist` rejects, `flush()` rejects with the same error and the entries stay dirty.

## L2 · Batching and coalescing

- **Coalescing:** several `set`s to the same key before a flush produce **one** item with the latest value. The key keeps its original place in the order.
- Optional `batchSize` (integer ≥ 1, otherwise `RangeError`). A flush sends at most `batchSize` items per `persist` call, one batch after another.
- After a `set`, if `dirtyCount >= batchSize`, start a flush automatically (don't wait for it). If that automatic flush fails, pass the error to the optional `onError(error)` callback. It must never become an unhandled rejection.
- **Writes during a flush:** a flush works on a snapshot taken when it starts. If a key is set again while its old value is being persisted, the key must **stay dirty** after that persist succeeds, because the new value hasn't been saved.
- **One flush at a time:** if `flush()` is called while a flush is running, queue one more flush to run after it. Every `flush()` call made while that queued flush hasn't started yet returns the **same** promise. Two `persist` calls never run at the same time.

## L3 · Retries, ordering and stats

- Optional `maxRetries` (integer ≥ 0, default 0, otherwise `RangeError`), `baseDelayMs` (default 100) and `sleep: (ms) => Promise<void>` (default a real timer; the tests inject a fake).
- If a batch's `persist` fails, wait `baseDelayMs * 2 ** attempt` (attempt starts at 0: 100, 200, 400, ...) and retry the same batch, up to `maxRetries` retries. If it still fails, `flush()` rejects with the last error, that batch and all later ones stay dirty, and later batches are not attempted.
- Writes to one key must reach `persist` in the order they were made: a newer value is never persisted before an older one.
- `stats()` returns `{ pending, persisted, failedAttempts }`: `pending` is the number of dirty keys (including ones being written right now), `persisted` the number of items successfully persisted so far, and `failedAttempts` the number of `persist` calls that rejected.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
