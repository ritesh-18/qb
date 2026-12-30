# 015 · Async semaphore and mutex

**Topic:** concurrency primitives, async coordination · **Asked at:** Microsoft, Atlassian, Rubrik, Nutanix, Google (as an LLD round)

Build the locks that async JavaScript code uses to protect shared resources: a counting semaphore, a mutex, and a read-write lock. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 015                  # your code
npm run test:solution -- 015     # the reference solution
```

`TimeoutError` is already written for you in `src/index.ts`.

---

## L1 · Semaphore with a FIFO queue

```ts
const sem = new Semaphore(3);        // at most 3 holders at once
await sem.acquire();                 // waits if all 3 permits are taken
try {
  await callRateLimitedApi();
} finally {
  sem.release();
}
```

- `new Semaphore(permits)`: `permits` must be an integer `>= 1`, or throw a `RangeError`.
- `acquire()` resolves straight away if a permit is free **and nobody is waiting**. Otherwise it waits.
- `release()` gives the permit to the **longest-waiting** caller (FIFO). If nobody is waiting, the permit goes back to the pool.
- Releasing more times than you acquired throws an `Error` whose message contains `release`.
- `available` is the number of free permits. `waiting` is the number of queued callers.

## L2 · Mutex, `tryAcquire` and timeouts

- `Semaphore.tryAcquire()` takes a permit and returns `true` only if one is free and nobody is waiting. Otherwise it returns `false` and doesn't wait.
- `acquire({ timeoutMs })`: if the permit hasn't been granted within `timeoutMs`, reject with `TimeoutError` and **remove the caller from the queue**, so the permit isn't later given to someone who has gone. If the permit is granted in time, cancel the timer.
- `Mutex` (a semaphore with one permit):
  - `lock(options?)` resolves to a **release function**. Calling it twice does nothing the second time.
  - `runExclusive(fn, options?)` locks, runs `fn` (sync or async), always unlocks (even if `fn` throws), and returns `fn`'s result.
  - `isLocked` is `true` while someone holds the lock.

## L3 · Read-write lock with writer preference

- `RWLock` allows **many readers at once, or one writer**, never both.
- `acquireRead()` and `acquireWrite()` resolve to a release function (safe to call twice). `runRead(fn)` and `runWrite(fn)` work like `runExclusive`.
- `readers` is the number of active readers. `writing` is `true` while a writer holds the lock.
- **Writer preference:** once a writer is waiting, new readers queue **behind** it, even if only readers hold the lock right now. Otherwise a steady stream of readers could starve the writer for ever.
- **No starvation either way:** waiters are served in arrival order. When the front of the queue is a run of readers, admit all of them together.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
