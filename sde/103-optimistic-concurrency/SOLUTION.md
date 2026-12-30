# 103 · Optimistic Concurrency Control: Solution and analysis

## Why interviewers ask this

- **The "lost update" is one of the most common real bugs in backend code.** Two requests read a wallet balance of 100, both add 10, both write 110. One credit is gone. It happens in Node just as easily as in Java, because the gap between "read" and "write" contains an `await`. Interviewers want to see that you know this, can reproduce it, and can fix it.
- **Optimistic concurrency is how much of the industry fixes it.** DynamoDB conditional writes, the `version` column with `UPDATE ... WHERE version = ?` (JPA's `@Version`, Rails' `lock_version`), Elasticsearch's `if_seq_no`/`if_primary_term`, Kubernetes' `resourceVersion`, etcd transactions, and HTTP `ETag` with `If-Match` are all the same idea.
- **The retry loop is where design judgement shows.** How many retries? Do you back off? Is `fn` safe to call twice? What happens under heavy contention on one hot key?

**At SDE-2 level, they expect you to:** explain the lost update, implement compare-and-set with versions, write a correct retry loop with a limit, explain jittered backoff, and say when optimistic locking is the wrong choice and you should use a pessimistic lock or a queue instead.

## The key idea

Every value carries a version. A write says "set this, **but only if** the version is still what I read":

```
 time   request A                     request B                store
 t0     read  → 100 (v1)                                       100 v1
 t1                                   read  → 100 (v1)
 t2     CAS(v1 → 110) ✓                                        110 v2
 t3                                   CAS(v1 → 110) ✗ stale
 t4                                   re-read → 110 (v2)
 t5                                   CAS(v2 → 120) ✓          120 v3
```

Without the version check, step t3 would succeed and overwrite 110 with 110, losing A's update.

It's called **optimistic** because it assumes conflicts are rare: nobody waits for a lock, and you pay only when a conflict really happens (one more read and compute). **Pessimistic** locking (`SELECT ... FOR UPDATE`, a mutex) assumes conflicts are common and makes everyone wait in line.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `get`, `compareAndSet`, `set` | Version 0 means "absent", so create and update are the same operation. `get` returns a copy. |
| L2 | `unsafeUpdate`, `update` with retries | Read version, await `fn`, CAS with that version. Retry from a **fresh read** on conflict. `maxRetries` counts extra attempts. |
| L3 | Backoff with jitter, metrics, `compareAndSetMany` | Injected `sleep` and `random` for deterministic tests. Multi-key CAS validates every key before writing any. |

### Why is CAS atomic here without a lock?

JavaScript runs one piece of code at a time on a thread. `compareAndSet` has no `await` inside, so nothing can run between the version check and the write. **The danger is only across `await`s**, and that's exactly where `update` calls `fn`. This is the most important thing to say in a Node interview about concurrency: race conditions in Node happen at `await` points, never in the middle of synchronous code.

### Why "full jitter"?

If 50 requests conflict at the same moment and all retry after exactly 100 ms, they conflict again at exactly 100 ms. Exponential backoff spreads retries out over time; **jitter** (a random part) spreads them out within each window. AWS's well-known article on backoff and jitter compared several strategies and found that plain exponential backoff without jitter did worst, while "full jitter" (wait a random time between 0 and the exponential cap) was among the best and is simple to write. The cap (`maxMs`) stops waits from growing without limit.

### Multi-key CAS

A transfer between two accounts must change both or neither. `compareAndSetMany` checks every version first and only then writes. In a single process that's atomic because there's no `await`. In a database this is a transaction (DynamoDB's `TransactWriteItems` with a condition per item, or a SQL transaction with `WHERE version = ?` on each row and a rollback if any update affects 0 rows).

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
compareAndSet(key: string, expectedVersion: number, value: V): boolean {
  const current = this.data.get(key)?.version ?? 0;
  if (current !== expectedVersion) return false;
  this.data.set(key, { value, version: current + 1 });
  return true;
}

async update(key, fn, opts = {}) {
  const maxRetries = opts.maxRetries ?? 5;
  if (!Number.isInteger(maxRetries) || maxRetries < 0) throw new RangeError('maxRetries must be an integer >= 0');

  for (let attempt = 1; ; attempt++) {
    const snap = this.data.get(key);
    const expected = snap?.version ?? 0;
    const next = await fn(snap?.value);          // other updates can run here
    if (this.compareAndSet(key, expected, next)) {
      this.m.updates++;
      return { value: next, version: expected + 1, attempts: attempt };
    }
    this.m.conflicts++;
    if (attempt > maxRetries) { this.m.failures++; throw new ConflictError(key, attempt); }
    this.m.retries++;
    if (opts.backoff) {
      const sleep = opts.sleep ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
      await sleep(backoffDelay(attempt, opts.backoff, opts.random ?? Math.random));
    }
  }
}

export function backoffDelay(retry, { baseMs, maxMs }, random) {
  return random() * Math.min(maxMs, baseMs * 2 ** (retry - 1));
}
```

## The same problem with real threads (Java and Go)

| Concern | This JavaScript version | Java | Go |
| --- | --- | --- | --- |
| Where races happen | Only at `await` points. Synchronous code can't be interrupted. | Anywhere: between any two instructions, even inside `count++` (read, add, write). | Same as Java. `go test -race` finds many of these. |
| In-memory CAS | A plain `if` then assignment. | `AtomicInteger.compareAndSet`, `AtomicReference.compareAndSet`, or `ConcurrentHashMap.compute`/`replace(key, old, new)`. These compile down to a CPU compare-and-swap instruction. | `atomic.CompareAndSwapInt64`, `atomic.Pointer[T].CompareAndSwap`, or a `sync.Mutex` around a map. |
| Versioned rows | Version number per key. | JPA `@Version`: Hibernate adds `WHERE version = ?` and throws `OptimisticLockException` when 0 rows change. | Hand-written `UPDATE ... SET version = version + 1 WHERE id = ? AND version = ?` and check `RowsAffected()`. |
| Retry loop | `for` loop with `await sleep`. | Same loop, often with Spring Retry's `@Retryable`. Busy-spinning CAS loops in memory use `Thread.onSpinWait()`. | Same loop; `time.Sleep` with jitter. |
| Multi-key atomic | Check all, then write all, with no `await` in between. | No CAS across several atomics. Use a lock (acquired in a fixed order), or a database transaction. | Same: a mutex, or the database. |

**ABA problem.** With in-memory CAS on raw values (Java's `AtomicReference`), a value can change from A to B and back to A between your read and your CAS, so the CAS succeeds even though things changed. For a counter that might be fine; for a lock-free stack it corrupts the structure. **Version numbers fix ABA**, because the version only goes up. Java offers `AtomicStampedReference` for this. Mentioning ABA is a strong signal in an interview.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `get`, `set`, `compareAndSet` | O(1) | Map lookup. |
| `compareAndSetMany` | O(k) for k keys | One pass to check, one to write. |
| `update` | O(attempts × cost of `fn`) | Under heavy contention on one key, attempts grow and most work is wasted. |
| Space | O(keys) | One version per key. |

## Common mistakes

1. **Retrying with the old value.** After a conflict you must **re-read** and call `fn` again with the fresh value. Retrying the same CAS with the same stale value just fails again, or (with a buggy version check) writes stale data.
2. **Reading the version after `await fn()`.** Then you compare against a version that already includes the other writer's change, and the CAS succeeds when it shouldn't. Capture the version **before** the await.
3. **Retrying forever.** Under heavy contention on one hot key, unlimited retries turn into a livelock. Always have a limit, and surface `ConflictError` to the caller (often as HTTP 409 Conflict).
4. **Retrying with no backoff, or with backoff but no jitter.** Everyone retries at the same moment and conflicts again.
5. **`fn` with side effects.** `fn` can run several times, so it must be a pure computation. Sending an email or charging a card inside `fn` repeats the side effect on every retry.
6. **Multi-key writes done one key at a time.** If the second CAS fails after the first succeeded, money disappears. Check everything, then write everything.
7. **Using optimistic locking for a very hot key.** A single counter hit thousands of times a second will mostly fail. Use an atomic increment (`INCR` in Redis, `UPDATE ... SET n = n + 1`), sharded counters, or a single-writer queue.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| version 0 means create / new keys start at 1 | One rule for create and update. |
| succeeds only with the current version | Rejects stale and "future" versions. |
| `get` returns a copy | Callers can't corrupt versions. |
| `unsafeUpdate` loses an update | Reproduces the bug deterministically with two gates: both read before either writes. |
| `update` keeps both increments, and the retry re-read 1 | Mistakes 1 and 2. |
| throws `ConflictError` after `maxRetries + 1` attempts | Mistake 3, and the exact attempt count. |
| ten concurrent updates released in reverse order | No lost increments under a worst-case interleaving. |
| `backoffDelay` values | Full jitter with an exponential cap. |
| sleeps with injected `sleep` and `random` | Backoff happens only between retries, and the delays grow. |
| no sleep without conflict | Backoff doesn't slow down the common case. |
| metrics | Exact counts for success, conflict, retry and failure. |
| `compareAndSetMany` all or nothing, create, duplicates | Mistake 6. |
| seeded random transfers keep the total at 300 | An invariant check across many interleavings, the way you'd test real concurrent code. |

## How to test

```bash
cd practice/sde
npm test -- 103
npx vitest 103                  # watch mode
npx vitest run 103 -t "L2"      # one level
npm run test:solution -- 103
```

The tests force interleavings with **deferred promises** (gates): each update pauses after reading, and the test decides which one continues first. The random transfer test uses a seeded random number generator to choose how many times each task yields, so the "random" interleaving is the same on every run.

## Follow-up questions to expect

- **"Optimistic or pessimistic locking: when do you use which?"** Optimistic when conflicts are rare and the critical section includes slow work (a user editing a document for minutes; you can't hold a database lock that long). Pessimistic when conflicts are frequent or retries are expensive (stock reservation for a flash sale), because otherwise most work is thrown away.
- **"How do you expose this over HTTP?"** Return an `ETag` (the version) on `GET`. The client sends `If-Match: <etag>` on `PUT`. On a mismatch, respond `412 Precondition Failed`, and the client re-fetches. Kubernetes does this with `resourceVersion` and responds `409 Conflict`.
- **"One key gets thousands of writes per second. What now?"** Optimistic locking will mostly fail. Options: atomic server-side operations (Redis `INCRBY`, SQL `SET n = n + ?`), sharded counters summed on read, or route all writes for that key through a single queue consumer so there's no contention at all.
- **"Is `update` safe if `fn` calls another service?"** It's correct, but each retry calls the service again. Make that call idempotent, or move it outside the retry loop, and keep only pure computation inside `fn`.
- **"How would you do multi-key CAS across shards?"** There's no single atomic check. You need a distributed transaction (two-phase commit, or a database that supports it, like Spanner or CockroachDB), or a saga with compensating actions, or you redesign so the keys that must change together live on the same shard.
