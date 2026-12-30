# 015 · Async semaphore and mutex: Solution and analysis

## Why interviewers ask this

- **"JavaScript is single-threaded, so it doesn't need locks" is wrong, and interviewers want to see that you know why.** Any `await` lets other code run. A read-modify-write that spans an `await` (read a balance, call an API, write the balance) can interleave with another request and lose an update. That's a race condition in a single thread.
- **It's a classic LLD problem.** It tests queues, promise plumbing (storing `resolve` functions to call later), and fairness.
- **It's used in real code.** Limiting parallel database migrations, making sure only one token refresh happens at a time, serialising writes to a file. The `async-mutex` npm package implements exactly these classes.

**At SDE-2 level, they expect you to:** write a correct FIFO semaphore, explain why `release` hands the permit directly to the next waiter, make `runExclusive` exception-safe, and reason about starvation in a read-write lock.

## The key idea

A waiting `acquire()` is just a promise whose `resolve` you keep in a queue. `release()` takes the first waiter out and calls its `resolve`.

```
permits = 0
queue:   [resolveA] [resolveB] [resolveC]
release()  ──►  resolveA()   (permits stays 0: the permit moved straight to A)
```

**Hand the permit over directly.** A tempting version is `permits++; wake next waiter; waiter does permits--`. Between those steps, a brand-new caller can call `acquire()`, see `permits === 1` and take it, jumping ahead of someone who has waited for ages. Handing over directly, and refusing the fast path while anyone is queued, keeps the order fair.

For the read-write lock, the queue stores `{ kind: 'read' | 'write', resolve }`, and a `dispatch()` loop admits from the front:

```
queue: [W] [R] [R] [W] [R]
          ▲ front
- front is a writer: admit it only when there are no active readers. Stop.
- front is a reader: admit it, and keep admitting readers until the next writer.
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Semaphore, FIFO queue | Store `resolve` functions. Hand permits directly to waiters. Detect over-release. |
| L2 | `tryAcquire`, timeouts, `Mutex` | A timeout removes the waiter from the queue. The release function is idempotent. `runExclusive` uses `try/finally`. |
| L3 | `RWLock` with writer preference | One FIFO queue for both kinds. New readers never skip a queued writer. Batches of consecutive readers are admitted together. |

### Why must a timed-out waiter leave the queue?

If it stays, a later `release()` would call its `resolve`, which does nothing because the promise already rejected. The permit would then be lost for ever, and the semaphore slowly leaks capacity until everything deadlocks. The test "the timed-out waiter did not swallow the permit" checks exactly this.

### Why is the release function idempotent?

In real code, release often ends up being called from two places, such as a `finally` and an error handler. Without a guard, the second call releases a permit that someone else now holds, which breaks mutual exclusion in a way that's very hard to debug.

### Reader preference, writer preference, or fair?

- **Reader preference:** readers get in whenever no writer is active. Simple, high read throughput, but a busy read workload starves writers.
- **Writer preference:** once a writer waits, new readers wait. Writers get in promptly, but a constant stream of writers could starve readers.
- **This solution:** FIFO order plus reader batching. A waiting writer blocks later readers (writer preference), but readers queued *before* a writer go first, and a writer only blocks readers that came after it. So nobody waits for ever. Java's `ReentrantReadWriteLock` in fair mode behaves in a similar way.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
acquire(options: AcquireOptions = {}): Promise<void> {
  if (this.permits > 0 && this.queue.length === 0) { this.permits--; return Promise.resolve(); }
  return new Promise<void>((resolve, reject) => {
    const waiter: Waiter = { resolve };
    this.queue.push(waiter);
    if (options.timeoutMs !== undefined) {
      waiter.timer = setTimeout(() => {
        const i = this.queue.indexOf(waiter);
        if (i !== -1) this.queue.splice(i, 1);       // leave the queue
        reject(new TimeoutError());
      }, options.timeoutMs);
    }
  });
}

release(): void {
  const next = this.queue.shift();
  if (next) { if (next.timer !== undefined) clearTimeout(next.timer); next.resolve(); return; }
  if (this.permits >= this.maxPermits) throw new Error('release called more times than acquire');
  this.permits++;
}
```

```ts
// RWLock
private dispatch(): void {
  while (this.queue.length > 0 && !this.writerActive) {
    const head = this.queue[0]!;
    if (head.kind === 'write') {
      if (this.activeReaders > 0) return;            // let the readers drain first
      this.queue.shift(); this.writerActive = true; head.resolve(); return;
    }
    this.queue.shift(); this.activeReaders++; head.resolve();   // keep admitting readers
  }
}
```

`acquireRead` always goes through the queue and `dispatch()`. That's what gives writer preference: if a writer is at the front, the new reader lands behind it.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `acquire`, `tryAcquire` (fast path) | O(1) | |
| `release` | O(1) amortised | `Array.shift` is O(n) in theory; use a linked-list queue for huge queues. |
| Timeout removal | O(n) | `indexOf` + `splice`. A linked list with a node reference makes it O(1). |
| `RWLock` dispatch | O(k) | `k` = readers admitted in one batch. |
| Space | O(waiters) | |

## Common mistakes

1. **`permits++` then wake a waiter.** A newcomer can steal the permit in between (see "The key idea").
2. **Leaving timed-out waiters in the queue.** Permits leak and the system deadlocks over time.
3. **Not using `try/finally` in `runExclusive`.** One thrown error and the lock is held for ever.
4. **A non-idempotent release function.** A double release breaks mutual exclusion.
5. **Reader-preference RW lock** when the question asks for writer preference. A steady read load starves writes.
6. **Forgetting to clear the timeout timer** when a waiter is granted. The timer fires later and rejects a promise that has already resolved. That's harmless for the promise, but if the timer callback also splices the queue, it could remove the wrong item.
7. **Thinking `await` is atomic.** Locks are needed exactly because code between two `await`s can interleave with other requests.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| permits run out, then callers wait | Basic counting. |
| release wakes the next waiter, `available` stays 0 | The permit is handed over directly (mistake 1). |
| FIFO order | Fairness. |
| over-release throws | Catches bugs in callers. |
| invalid permits | Validation. |
| `runExclusive` never overlaps, in order | Mutual exclusion across `await` points. |
| `runExclusive` releases on throw | Mistake 3. |
| release function twice | Mistake 4. |
| `tryAcquire` | Non-blocking path. |
| timeout rejects and leaves the queue | Mistake 2, using fake timers. |
| a waiter granted in time is not rejected later | The timer is cleared (mistake 6). |
| many readers at once | Shared mode. |
| writer waits for readers and excludes readers | Exclusive mode. |
| a new reader doesn't overtake a waiting writer | Writer preference. |
| a stream of readers can't starve a writer | Mistake 5. A reader-preference lock fails this test. |
| `runWrite` releases on error | Exception safety for L3. |

## How to test

```bash
cd practice/sde
npm test -- 015
npx vitest 015                  # watch mode
npx vitest run 015 -t "L2"      # one level
npm run test:solution -- 015
```

## Follow-up questions to expect

- **"Give me a real race condition in Node.js."** Two requests both read `stock = 1`, both `await` a payment call, both write `stock = 0`, and you've sold two items. A mutex per product ID fixes it inside one process. Across processes, you need the database to do it: `UPDATE ... SET stock = stock - 1 WHERE id = ? AND stock > 0`, or `SELECT ... FOR UPDATE`.
- **"How do you lock across many servers?"** A distributed lock, for example Redis `SET key value NX PX 30000` with a unique value, released by a Lua script that checks the value. Always use a lease (expiry), because the holder can crash. Mention **fencing tokens**: a lock holder can pause (GC, network) past its lease, so the storage layer should reject writes carrying an old token. Martin Kleppmann's write-up on Redlock covers this.
- **"Can this deadlock?"** Yes, if two tasks take two mutexes in opposite orders. Avoid it by always locking in a fixed global order, by using timeouts (`acquire({ timeoutMs })`), or by holding only one lock at a time.
- **"Is the mutex re-entrant?"** No. If code holding the lock calls `runExclusive` again on the same mutex, it waits for itself for ever. Re-entrant locks need an owner identity, which async JavaScript doesn't have naturally. You could use `AsyncLocalStorage` to track the owner, but usually it's better to restructure the code.
- **"Why not just use a promise chain as a mutex?"** `this.tail = this.tail.then(fn)` serialises work neatly and is a common trick. But it can't do timeouts, `tryAcquire`, permit counts above 1, or read-write modes, and an error has to be caught carefully or it breaks the chain.
