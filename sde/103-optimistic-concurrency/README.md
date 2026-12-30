# 103 · Optimistic Concurrency Control

**Topic:** concurrency, databases, compare-and-set, retries · **Asked at:** Amazon (DynamoDB), Flipkart, Razorpay, PhonePe, Stripe, and any team that has debugged a "lost update"

Build a key-value store where every value has a **version number**, and writes only succeed if nobody changed the value since you read it. Then build the retry loop that makes it usable. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 103                  # your code
npm run test:solution -- 103     # the reference solution
```

---

## L1 · Versioned store with compareAndSet

```ts
const store = new VersionedStore<number>();
store.compareAndSet('stock:42', 0, 10);   // true: create (version 0 means "must not exist")
store.get('stock:42');                    // { value: 10, version: 1 }
store.compareAndSet('stock:42', 1, 9);    // true  → version 2
store.compareAndSet('stock:42', 1, 8);    // false: someone already moved it past version 1
```

- `get(key)` returns `{ value, version }` or `undefined`. It returns a **copy**: changing the returned object must not change the store.
- `compareAndSet(key, expectedVersion, value): boolean` writes only if the key's current version equals `expectedVersion`. A missing key has version `0`. A successful write sets the version to `expectedVersion + 1`. Returns whether it wrote.
- `set(key, value): number` writes unconditionally ("last writer wins"), bumps the version by 1 (a new key gets version 1), and returns the new version.

## L2 · update() with retries, and the lost update

The usual pattern is read, compute, write. The compute step can be async (a call to another service), and other updates can happen while it runs.

- `unsafeUpdate(key, fn): Promise<number>`: reads the current value, awaits `fn(current)`, then writes with `set`. Returns the new version. This is the **broken** version, so you can see a lost update happen in the tests.
- `update(key, fn, opts?): Promise<{ value, version, attempts }>`:
  1. Read the current value and version (a missing key is `undefined` and version 0).
  2. `await fn(currentValue)`. `fn` may return a value or a promise.
  3. `compareAndSet` with the version from step 1. If it succeeds, return the new value, the new version, and the number of attempts (1 if there was no conflict).
  4. On conflict, go back to step 1. `opts.maxRetries` (default 5) is how many **extra** attempts are allowed, so there are at most `maxRetries + 1` attempts. After that, throw `ConflictError` with `key` and `attempts`.
- A negative or non-integer `maxRetries` rejects with `RangeError`.

## L3 · Backoff with jitter, metrics, multi-key CAS

- **Backoff.** `update` accepts `backoff: { baseMs, maxMs }`, `sleep: (ms) => Promise<void>` and `random: () => number`. When a conflict will be retried, wait `backoffDelay(retryNumber, backoff, random)` ms first, using `sleep`. Without `backoff`, don't sleep at all.
- `backoffDelay(retry, { baseMs, maxMs }, random)` is exported and uses **full jitter**: `random() * min(maxMs, baseMs * 2 ** (retry - 1))`, with `retry` starting at 1.
- **Metrics.** `metrics()` returns `{ updates, conflicts, retries, failures }`, counting only what happens inside `update()`:
  - `updates`: successful `update()` calls
  - `conflicts`: every failed compare-and-set inside `update()`
  - `retries`: every extra attempt made after a conflict
  - `failures`: `update()` calls that threw `ConflictError`
- **Multi-key CAS.** `compareAndSetMany(ops)` where each op is `{ key, expectedVersion, value }`. If **every** key is at its expected version, write them all (each version becomes `expectedVersion + 1`) and return `true`. Otherwise write nothing and return `false`. Throw a `RangeError` if the same key appears twice.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
