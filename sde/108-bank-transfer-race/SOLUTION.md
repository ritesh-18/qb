# 108 · Race Conditions in Bank Transfers: Solution and analysis

## Why interviewers ask this

- **"Single-threaded" does not mean "race-free".** Many Node developers believe JavaScript can't have race conditions. It can't have *data races* (two threads writing the same memory at the same instant), but it has plenty of *race conditions*: any time you read something, `await`, and then write based on what you read, another request may have changed it in between. This question proves it with code.
- **Money makes the bug obvious.** The invariant "total money in the system never changes" is easy to check, so a lost update shows up as money appearing or vanishing. Real incidents look like this: double-spent wallet balances, oversold inventory, a coupon redeemed twice.
- **Deadlock is the classic follow-up.** Once you add a lock per account, the interviewer asks "what if A pays B while B pays A?" The expected answer is **lock ordering**, and you should be able to explain why it works.
- **Testing concurrency is a skill in itself.** Tests that "run it 1000 times and hope" are flaky. A seeded scheduler makes every interleaving reproducible, which is what tools like Java's jcstress, Go's race detector plus stress testing, and FoundationDB's deterministic simulation are aiming for.

**At SDE-2 level, they expect you to:** spot the read-await-write race, fix it with the narrowest lock, explain the four conditions for deadlock and break one of them, and talk about how this is done in a real database (row locks, `SELECT ... FOR UPDATE`, or a single atomic `UPDATE`).

## The key idea

### The race

```
 t1: A→C 10                      t2: B→C 10                C
 a = A (100)      ─ pause ─►     b = B (100)               0
 A = 90           ─ pause ─►     B = 90
 c = C (0)        ─ pause ─►     c = C (0)                  ← both read 0
 C = 10                                                    10
                                 C = 10                    10  ← t1's credit is lost
 total: 190 instead of 200
```

Each `await` is a point where another task can run. Both tasks read `C` before either writes it, so the second write overwrites the first. This is a **lost update**.

### The fix

Hold a lock on every account you touch, from the first read to the last write. Then no other transfer can read `C` while you're between reading and writing it.

### The deadlock

```
 t1: lock A ✔ ── pause ──► lock B … waits for t2
 t2: lock B ✔ ── pause ──► lock A … waits for t1      → neither can ever continue
```

Deadlock needs all four **Coffman conditions**: mutual exclusion, hold-and-wait, no preemption, and a circular wait. Lock ordering removes the circular wait: if every transfer locks the lower id first, nobody can hold B while waiting for A, so a cycle can't form.

### The scheduler

The scheduler is what makes this testable. Tasks only switch at `pause()`, and the scheduler decides who goes next using a seeded random number generator. Seed 17 always produces the same interleaving, so a failing seed is a reproducible bug report.

The subtle part is knowing when a resumed task has "stopped". We wait for `setImmediate`, which only fires after the microtask queue is empty. By then the task has either called `pause()` (it's back in the ready queue), finished, or is waiting on a promise that only another task can resolve, such as a mutex. If the ready queue is empty and tasks are unfinished, nothing can ever wake them: that's a deadlock, detected exactly, with no timeouts.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | seeded RNG, scheduler, naive transfer | Explicit `pause()` points injected into the code under test. Ready queue plus a `pick` function. Round-robin (`pick = () => 0`) gives a hand-written interleaving; a seed gives random but repeatable ones. |
| L2 | `AsyncMutex`, `transferLocked` | One mutex per account. FIFO waiters. Hand the lock straight to the next waiter on release, so nobody can barge in. Release functions are one-shot. |
| L3 | deadlock detection, `transferOrdered`, `acquire` timeout | The scheduler detects "no runnable tasks, but unfinished ones". Lock ordering prevents the cycle. A timeout is the fallback when ordering isn't possible, and must clean up the waiter. |

### Why hand the lock over directly?

When the holder releases and someone is waiting, the solution calls the waiter's `grant` without setting `held = false`. If it set `held = false` first and let the waiter wake up later, a brand-new caller could call `acquire()` in between, see the lock free, and jump the queue. Direct handoff keeps FIFO fairness.

### Why one-shot release functions?

With a plain `unlock()` method, a bug that unlocks twice silently frees a lock someone else now holds, and you're back to a race that is very hard to find. Returning a fresh `release` function per acquire, which only works once, makes that mistake harmless.

### Why does a timed-out waiter have to leave the queue?

If it stays in the queue, the next `release()` hands the lock to a waiter whose promise was already rejected. Nobody will ever release it, so the mutex is locked forever. The test `acquire with timeoutMs ... leaves the queue` checks exactly this.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// Scheduler.run: one decision per step, then wait for the world to settle
for (;;) {
  if (this.errors.length > 0) throw this.errors[0];
  if (this.ready.length === 0) {
    const blocked = this.tasks.filter((t) => !t.done).map((t) => t.name);
    if (blocked.length > 0) throw new DeadlockError(blocked, trace);
    return trace;
  }
  const i = this.pick(this.ready.map((t) => t.name));
  const [t] = this.ready.splice(i, 1) as [TaskState];
  trace.push(t.name);
  const resume = t.resume!; t.resume = undefined; resume();
  await settle();                      // setImmediate: all microtasks have run
}
```

```ts
// AsyncMutex
acquire(options: { timeoutMs?: number } = {}): Promise<() => void> {
  if (!this.held) { this.held = true; return Promise.resolve(this.releaser()); }
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const grant = () => { clearTimeout(timer); resolve(this.releaser()); };
    if (options.timeoutMs !== undefined) {
      timer = setTimeout(() => {
        const idx = this.waiters.indexOf(grant);
        if (idx >= 0) this.waiters.splice(idx, 1);
        reject(new LockTimeoutError(options.timeoutMs!));
      }, options.timeoutMs);
    }
    this.waiters.push(grant);
  });
}

private releaser(): () => void {
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const next = this.waiters.shift();
    if (next) next(); else this.held = false;
  };
}
```

```ts
// Lock ordering
async transferOrdered(from, to, amount, pause = noPause) {
  this.validate(from, to, amount);
  const [first, second] = from < to ? [from, to] : [to, from];
  return this.withLocks(first, second, () => this.move(from, to, amount, pause), pause);
}
```

## JavaScript vs real threads (Java and Go)

| | This TypeScript version | Java | Go |
| --- | --- | --- | --- |
| Where a race can happen | Only at `await` points | Between **any** two instructions, and even inside one: `balance += x` is read, add, write | Same as Java |
| Kind of bug | Race condition (logical interleaving) | Race condition **and** data race (unsynchronised access to shared memory) | Same as Java; `go test -race` finds data races |
| Visibility | Not an issue: one thread, one memory view | Without `synchronized`/`volatile`, one thread may never see another's write (Java Memory Model) | Without a mutex or channel, no *happens-before* edge, so no visibility guarantee |
| Lock | `AsyncMutex` (a promise queue) | `synchronized`, or `ReentrantLock` with `tryLock(timeout)` | `sync.Mutex` (no timeout; use a channel-based lock or `context` for that) |
| Re-entrancy | Not re-entrant: `transfer(A, A)` would deadlock, so it's rejected | `synchronized` and `ReentrantLock` are re-entrant | `sync.Mutex` is not re-entrant |
| Deadlock detection | Exact, inside the simulated world | `jstack` or `ThreadMXBean.findDeadlockedThreads()` | Runtime panics with "all goroutines are asleep - deadlock!" only if **every** goroutine is blocked |

The Java version of the L3 fix, which interviewers often ask you to write on a whiteboard:

```java
void transfer(Account from, Account to, long amount) {
    Account first  = from.id < to.id ? from : to;
    Account second = from.id < to.id ? to : from;
    synchronized (first) {
        synchronized (second) {
            if (from.balance < amount) throw new InsufficientFunds();
            from.balance -= amount;
            to.balance += amount;
        }
    }
}
```

In Go:

```go
first, second := from, to
if to.ID < from.ID { first, second = to, from }
first.mu.Lock(); defer first.mu.Unlock()
second.mu.Lock(); defer second.mu.Unlock()
```

Two points to say out loud:

1. **In Java or Go, the naive version is broken even with no "pause".** `from.balance -= amount` compiles to a read, a subtract and a write, and two threads can interleave inside it. In JavaScript, a synchronous block can't be interrupted, so the naive code is only broken because of the `await`s. Remove them and it's correct in Node, but not in Java.
2. **Go's built-in deadlock detector only fires if the whole program is stuck.** In a server, other goroutines (the HTTP listener) are always alive, so two deadlocked transfers just hang. That's why timeouts (`tryLock(timeout)`, `context.WithTimeout`) matter in production.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `acquire` (free lock) | O(1) | |
| `acquire` (contended) | O(1) to queue | A timeout removal is O(waiters) because of `indexOf`. |
| release | O(1) | `shift()` is O(n) on big queues; use a linked queue if that matters. |
| transfer | O(1) plus lock waits | |
| scheduler step | O(ready) to build the names list | Plus one `setImmediate`. |
| Space | O(accounts + waiters + tasks) | |

## Common mistakes

1. **"Node is single-threaded, so this can't race."** It can, at every `await`.
2. **Locking only the debit side.** The lost update in the example is on the credit side (`C`). Lock every account you read and write.
3. **Releasing the lock between the read and the write.** A lock that covers only the write protects nothing; the read is stale by then.
4. **Acquiring locks in argument order.** That's `transferLocked`. It works until two transfers go in opposite directions.
5. **Forgetting `finally`.** If the transfer throws (insufficient funds as an exception, say) and you don't release, every later transfer on that account waits forever.
6. **Leaving timed-out waiters in the queue.** The lock is then granted to nobody and stays locked.
7. **Testing with `setTimeout(Math.random() * 10)`.** It passes on your machine and fails in CI once a week. Use a seeded scheduler so a failure can be replayed.
8. **Doing this in application memory at all when you have a database.** With more than one server, an in-process mutex protects nothing. See the follow-ups.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| `mulberry32` deterministic | The basis of reproducibility. |
| trace and round-robin | The scheduler resumes exactly one task per step, and paused tasks go to the back. |
| same seed, same trace | Reproducibility; different seeds explore different interleavings. |
| task error | A failing task fails the run instead of hanging it. |
| naive transfer, no interleaving | The logic itself is right, including validation. |
| naive loses money under round-robin | The exact lost update from the diagram: `C` ends at 10, total 190. |
| some seed breaks the naive version | Seeded exploration finds the bug without hand-picking an order. |
| mutex FIFO | Fairness and the `locked`/`waiting` state. |
| double release | Catches the "unlock twice frees someone else's lock" bug. |
| `runExclusive` on throw | Catches mistake 5. |
| locked version, same interleaving | The fix works on the exact case that failed. |
| locked version, 100 seeds | Total stays 300 and no balance goes negative across many interleavings. |
| A→B and B→A deadlock | `DeadlockError` names both tasks. Catches mistake 4. |
| deadlocking seed reproduces | A three-way cycle found by search, replayed with the same trace. |
| ordered version, 200 seeds | Lock ordering never deadlocks and keeps the invariant. |
| lock never released | Detection works for leaked locks too. |
| `acquire` timeout | Rejects at exactly 200 ms with fake timers, and leaves the queue (mistake 6). |
| granted in time | The timer is cleared, so it never fires later. |

## How to test

```bash
cd practice/sde
npm test -- 108
npx vitest 108                  # watch mode
npx vitest run 108 -t "L2"      # one level
npm run test:solution -- 108
```

## Follow-up questions to expect

- **"You have 10 servers and a PostgreSQL database. How do you do this?"** Let the database do it. Either one atomic statement, `UPDATE accounts SET balance = balance - $1 WHERE id = $2 AND balance >= $1`, and check that one row was updated; or a transaction with `SELECT ... FOR UPDATE` on both rows, **in id order**, the same lock-ordering rule. PostgreSQL detects deadlocks itself and aborts one transaction, so you also need a retry.
- **"Isn't there a way without locks?"** Optimistic concurrency (question 103): read the row with a version number and update `WHERE version = $v`. If zero rows changed, someone else won, so retry. That works well when conflicts are rare. Ledger systems avoid the problem differently: they append immutable entries (debit A, credit B) in one transaction and compute balances from them.
- **"Lock ordering isn't possible: you don't know the second account until you've read the first."** Then use `tryLock` with a timeout, release everything on failure, back off for a random time and retry. Or take a single coarser lock. Or detect deadlocks with a wait-for graph (question 104) and abort one victim, which is what databases do.
- **"How do you know your tests explore enough interleavings?"** Random seeds give good coverage cheaply. For small programs, systematic exploration (try every choice at every step) is possible, which is what model checkers do. Mention that the seed is logged on failure so it can be replayed.
- **"What's the difference between a race condition and a data race?"** A data race is unsynchronised concurrent access to the same memory where at least one access is a write. It's undefined behaviour in C++ and Go, and only exists with real threads. A race condition is any bug where the result depends on timing. You can have a race condition with no data race, as in this JavaScript code.
- **"What about idempotency?"** If the client retries a transfer after a timeout, you might move the money twice. Use an idempotency key stored with the transfer (question 011). Locks stop concurrent corruption; idempotency stops duplicate requests.
