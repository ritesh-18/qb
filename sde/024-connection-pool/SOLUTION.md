# 024 · Database connection pool: Solution and analysis

## Why interviewers ask this

- **Every backend service has one.** Opening a Postgres or MySQL connection takes a TCP handshake, TLS and authentication, often several milliseconds. A pool keeps a few open and lends them out. `pg.Pool`, HikariCP (the Spring Boot default), Go's `database/sql`, and Prisma's engine all work like this.
- **It tests async state management.** A connection can be idle, borrowed, being created or being validated, and callers can be waiting, timing out or being served. Interviewers watch whether you keep those states consistent, especially around timeouts.
- **Production incidents come from pools.** "The service froze because one code path never released its connection" and "we opened 2,000 connections and the database fell over" are classic outages. L2 and L3 are the features that prevent them.

**At SDE-2 level, they expect you to:** build L1 in about 20 minutes with a correct waiting queue, add timeouts without leaking timers, and explain the production features (validation, idle eviction, leak detection, graceful shutdown) and why each exists.

## The key idea

Keep three collections and one counter, and make sure every connection is in exactly one of them:

```
            create()                    acquire()
  (none) ───────────► inFlight ──────► borrowed ──┐
                         ▲                         │ release()
          validate fails │                         ▼
       ◄── destroy ───── inFlight ◄── acquire ── idle (stack)
                                      (validate)
  waiters: [w1, w2, w3]   FIFO queue of callers in acquire()

  size = idle + borrowed + inFlight   ≤ max
```

All the hand-out logic lives in one `pump()` function. It runs whenever something changes (an acquire, a release, a failed create) and serves waiters while it can:

1. If there's an idle connection, give it to the first waiter.
2. Otherwise, if `size < max`, start creating one for the first waiter.
3. Otherwise stop. The waiters keep waiting.

**Count connections that are still being created.** If `size` only counts finished connections, ten `acquire()` calls in a row all see `size = 0` and create ten connections, even with `max = 2`.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | acquire, release, FIFO waiters | Idle stack, borrowed map, waiter queue, `inFlight` counter. One `pump()` serves everyone. Release of an unknown connection throws. |
| L2 | timeout, validation, idle eviction | Each waiter has a `done` flag and a timer. Anything that settles a waiter checks `done` first. Validation counts as `inFlight`. Idle entries store `since`. |
| L3 | min, drain, leaks | Eviction respects `min`. `drain` sets `closing`, rejects waiters, and waits on an "empty" callback. Borrow time is stored, so leaks are a scan. |

### The race to get right: timeout vs. hand-over

A waiter can time out while its connection is being created or validated. When the connection arrives, the waiter is already gone. If you call `resolve` anyway, nothing happens and the connection is lost forever: it's not idle and not borrowed. The solution's `give()` checks `w.done`, and if the waiter has already left, it puts the connection back in the idle stack.

```ts
private give(w: Waiter<T>, conn: T): void {
  if (w.done) { this.putBack(conn); return; }   // timed out meanwhile: don't lose the connection
  w.done = true;
  if (w.timer) clearTimeout(w.timer);
  this.borrowed.set(conn, this.now());
  w.resolve(conn);
}
```

### Why LIFO for idle connections?

The solution hands out the **most recently released** connection. That keeps a small set of connections busy and lets the others sit idle long enough to be evicted. With FIFO, every connection gets used now and then, none ever reaches the idle timeout, and the pool never shrinks after a traffic spike. HikariCP uses the same idea.

### Why validate on borrow?

Connections die silently: the database restarts, a firewall or load balancer drops idle TCP connections after a few minutes. Without validation the first query on a dead connection fails. A `SELECT 1` check before handing it out costs one round-trip. Many pools only validate connections that have been idle for a while to save that cost.

### Why does `drain` wait for borrowed connections?

During a deploy, Kubernetes sends `SIGTERM`. If you close the pool immediately, requests still running get "connection terminated" errors. A graceful drain stops new work, lets current work finish, then closes everything. Combine it with a deadline in production so a stuck request can't block shutdown forever.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
private pump(): void {
  while (this.waiters.length > 0) {
    const size = this.stats.size;
    const item = this.idle.pop();                // LIFO: reuse the warmest connection
    if (item) {
      this.checkout(this.waiters.shift()!, item.conn);   // validates, then give()
    } else if (size < this.opts.max) {
      const w = this.waiters.shift()!;
      this.inFlight++;                           // reserve the slot before awaiting
      this.opts.create().then(
        (c) => { this.inFlight--; this.give(w, c); },
        (err) => { this.inFlight--; this.settleReject(w, err); this.checkEmpty(); this.pump(); },
      );
    } else {
      break;
    }
  }
}

release(conn: T): void {
  if (!this.borrowed.has(conn)) throw new Error('connection is not borrowed from this pool');
  this.borrowed.delete(conn);
  this.leakReported.delete(conn);
  this.putBack(conn);            // destroys it if closing, otherwise idle + pump()
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `acquire`, `release` | O(1) amortised | `waiters.shift()` is O(n) on a JS array. Use a linked-list queue if thousands of callers can wait. |
| timeout removal | O(waiters) | A filter over the queue. Fine for realistic queue sizes. |
| `evictIdle` | O(idle) | |
| `checkLeaks` | O(borrowed) | |
| Space | O(max + waiters) | |

## Common mistakes

1. **Not counting connections being created.** A burst of acquires creates more than `max`.
2. **Losing a connection when a waiter times out** during creation or validation (see the race above).
3. **Not clearing the timeout** after a caller is served. Timers pile up and later reject a promise that already resolved (harmless but noisy), or keep the process alive.
4. **Allowing double release.** The same connection then sits in the idle list twice and two callers get it at the same time. Two requests sharing one connection can interleave transactions, a serious bug.
5. **Not freeing the slot when `create()` fails.** After a few database blips the pool thinks it's full forever and every request hangs.
6. **Closing borrowed connections in `drain`** instead of waiting for them.
7. **Evicting below `min`**, so the next burst pays the connection cost again.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| creates lazily up to max | Basic accounting. |
| reuses a released connection | Pooling actually pools. |
| FIFO waiters | Fairness: the longest waiter is served first. |
| double release throws | Mistake 4. |
| failed create frees the slot | Mistake 5. |
| timeout rejects with `PoolTimeoutError` | Callers don't hang forever, and the queue is cleaned up. |
| no timeout after being served | Mistake 3. |
| validation replaces broken connections | Dead connections are destroyed, not handed out. |
| evicts only long-idle connections | Boundary at exactly `idleTimeoutMs`, and borrowed ones are never evicted. |
| `ensureMin` and `min` floor | The pool stays warm. |
| drain | Waiters fail, new callers fail, drain waits for the last release. |
| leaks | Held-time maths, and `onLeak` fires once per borrow, not on every check. |

## How to test

```bash
cd practice/sde
npm test -- 024
npx vitest 024                  # watch mode
npx vitest run 024 -t "L2"      # one level
npm run test:solution -- 024
```

## Follow-up questions to expect

- **"How do you choose `max`?"** It's limited by the database, not the app. Postgres handles a limited number of connections well (each one is a process). If 20 app pods each have `max = 20`, that's 400 connections. Teams often put PgBouncer or RDS Proxy in front to multiplex many app connections onto fewer database connections. HikariCP's docs suggest starting small, roughly a couple of connections per database CPU core.
- **"The pool is exhausted under load. What do you do?"** First find out why: slow queries, a missing `release` (leak detection helps), or a transaction held open across an HTTP call. Then add a short acquire timeout so requests fail fast instead of piling up, and return 503 so the load balancer can back off.
- **"Where do you call `evictIdle` and `checkLeaks`?"** On a `setInterval` (unref'd so it doesn't keep the process alive), for example every 30 seconds. Log leaks with the stack trace captured at `acquire` time: that tells you exactly which code path forgot to release.
- **"How do you make it impossible to forget `release`?"** Offer `pool.use(async (conn) => ...)` that acquires, runs the callback, and releases in a `finally`. In newer TypeScript you can use `await using conn = await pool.acquire()` with `Symbol.asyncDispose`.
- **"What about transactions?"** A transaction must stay on one connection from `BEGIN` to `COMMIT`. Acquire once, run all statements on it, release after commit or rollback. A pool in "transaction mode" (like PgBouncer's) gives the connection back after each transaction, which breaks session features such as prepared statements and `SET` variables.
