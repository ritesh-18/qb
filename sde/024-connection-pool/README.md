# 024 · Database connection pool

**Topic:** resource pooling, async concurrency, backpressure · **Asked at:** backend and platform teams (Amazon, Uber, PhonePe, Postman, Atlassian)

Build a generic pool that hands out a limited number of expensive resources (database connections) and makes callers wait when they're all in use, like `pg.Pool`, HikariCP or `generic-pool`. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 024          # your code
npm run test:solution -- 024   # the reference solution
```

---

## L1 · Acquire, release and a waiting queue

```ts
const pool = new Pool<Client>({ create: () => connect(), destroy: (c) => c.end(), max: 10 });

const conn = await pool.acquire();
try {
  await conn.query('SELECT 1');
} finally {
  pool.release(conn);
}
pool.stats; // { size: 1, idle: 1, borrowed: 0, pending: 0 }
```

- `new Pool<T>({ create, destroy?, max })`. `max` must be an integer ≥ 1, or the constructor throws a `RangeError`.
- Connections are created **lazily**: only when someone calls `acquire()`, there's no idle one, and the pool has fewer than `max`.
- `acquire()` prefers an idle connection. If none is idle and the pool is full, the caller waits in a **FIFO** queue.
- `release(conn)` returns a connection. If someone is waiting, they get it. Releasing a connection that isn't currently borrowed from this pool (unknown, or released twice) throws an `Error` whose message contains `not borrowed`.
- If `create()` rejects, that `acquire()` rejects with the same error, and the slot is freed (`size` goes back down).
- `stats` returns `{ size, idle, borrowed, pending }`. `size` counts idle, borrowed, and connections still being created, so the pool never goes over `max`.

## L2 · Acquire timeout, validation on borrow, idle eviction

- `acquireTimeoutMs`: a waiting `acquire()` rejects with `PoolTimeoutError` after this long, and leaves the queue (`pending` drops). Clear the timer once the caller is served. Tests use `vi.useFakeTimers()`.
- `validate(conn)` (sync or async) is called when an **idle** connection is about to be handed out. If it returns `false` (or throws), destroy that connection and try again (another idle one, or a new one). Freshly created connections are not validated.
- `now: () => number` (default `Date.now`) is the clock used for idle time and, in L3, for leaks.
- `evictIdle(): Promise<number>` destroys idle connections that have been idle for **at least** `idleTimeoutMs`, and returns how many it destroyed. It never touches borrowed connections. With no `idleTimeoutMs`, it does nothing and returns 0.

## L3 · Min idle, graceful drain, leak detection

- `min` (default 0, must be ≤ `max`, otherwise `RangeError`): `ensureMin()` creates connections until `size >= min`. `evictIdle()` never brings `size` below `min`.
- `drain(): Promise<void>` shuts the pool down gracefully:
  - every caller still waiting rejects with `PoolClosedError`, and new `acquire()` calls reject with `PoolClosedError`;
  - idle connections are destroyed right away;
  - borrowed connections are destroyed when they're released;
  - the promise resolves once every connection has been released and destroyed, so `stats.size` is 0.
- `leakDetectionMs` and `onLeak(conn, heldMs)`: `checkLeaks()` returns `{ conn, heldMs }` for every connection borrowed for **at least** `leakDetectionMs`. `onLeak` is called **once per borrow** for each leaked connection, even if `checkLeaks()` runs many times.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
