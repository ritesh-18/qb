# 011 · Idempotency key middleware: Solution and analysis

## Why interviewers ask this

- **Retries are unavoidable, and double processing is expensive.** Networks time out after the server has already done the work. Mobile apps retry. Load balancers retry. Queues deliver a message more than once. Any operation with side effects (a payment, an order, an email) needs a way to be safe to repeat. "Idempotent" means doing it twice has the same effect as doing it once.
- **It's standard practice in payment APIs.** Stripe's API accepts an `Idempotency-Key` header on POST requests, and an IETF draft standardises the same header. Fintech interviewers often ask this directly.
- **The concurrency details are the test.** Storing results after the fact is easy. Handling a duplicate that arrives *while the first request is still running*, and a key reused with a different body, is where candidates slip.

**At SDE-2 level, they expect you to:** explain the problem with a concrete double-charge story, build the store with correct in-flight handling, decide sensibly which errors to replay, and discuss how this works across many servers with a shared database.

## The key idea

**Claim the key before doing the work, and store the outcome against it.**

```
request 1 (key K, body B) ──► no record ──► claim K: { fp(B), pending, promise P } ──► run fn
request 2 (key K, body B) ──► record pending, same fp ──► await P            (fn not called)
                                    P resolves ──► record: succeeded, result
request 3 (key K, body B) ──► record succeeded ──► replay the result         (fn not called)
request 4 (key K, body B')──► fingerprint differs ──► 409 Conflict
```

Each record holds:

- the **fingerprint** of the request, so a reused key with a different body is caught. Without it, a client bug that reuses keys would silently return the wrong charge.
- the **state** (`pending`, `succeeded`, `failed`) and the **promise** of the outcome, which serves both in-flight duplicates and later replays.
- `completedAt`, for the TTL.

## L1 → L2 → L3: how the design grows

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | replay for a repeated key | A `Map<key, record>`. Errors remove the record so a retry can run. A stable fingerprint helper. |
| L2 | in-flight duplicates, mismatched bodies | Store the record (with its promise) **before** running `fn`. Compare fingerprints first. |
| L3 | TTL, cleanup, error policy | `completedAt` and lazy expiry. A `shouldCacheError` hook, defaulting to "cache 4xx, not 5xx". |

### Why claim the key first

If you check "does the key exist?", then run `fn`, then store the result, two duplicates arriving together both see "no record" and both charge the card. Storing the record (with its pending promise) before `fn` runs closes that gap. In a database, the same step is an `INSERT` with the key as a unique column: whichever insert succeeds owns the key.

### Why a stable fingerprint

`JSON.stringify` follows property insertion order, so `{ amount, currency }` and `{ currency, amount }` produce different strings for the same request. A client library that builds the object in a different order on retry would get a false conflict. Sorting keys at every level fixes that. Hashing keeps the stored value small and of fixed size.

### Which errors to replay

- **4xx (client errors) such as "card declined" or "invalid amount":** the answer won't change on retry. Replay it, so a retry can't sneak through a second attempt.
- **5xx (server errors) and timeouts:** the work may or may not have happened, and a retry might succeed. Don't store them. Let the retry run.

This default is a judgment call, and it depends on whether a failed attempt could have had side effects. That's why it's a pluggable policy. Say this in the interview.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
execute(key: string, fn: () => Promise<R>, request?: unknown): Promise<R> {
  const fp = fingerprint(request);
  const existing = this.live(key);                       // drops expired records
  if (existing) {
    if (existing.fingerprint !== fp) {
      return Promise.reject(new IdempotencyConflictError(`key ${key} was already used with a different request`));
    }
    return existing.promise;                             // pending: wait. done: replay.
  }
  const record = { fingerprint: fp, state: 'pending', completedAt: 0 } as IdemRecord<R>;
  this.records.set(key, record);                         // claim the key BEFORE running fn
  record.promise = (async () => fn())().then(
    (value) => { record.state = 'succeeded'; record.completedAt = this.now(); return value; },
    (error: unknown) => {
      if (this.shouldCacheError(error)) { record.state = 'failed'; record.completedAt = this.now(); }
      else if (this.records.get(key) === record) this.records.delete(key);   // free the key for a retry
      throw error;
    },
  );
  return record.promise;
}
```

`(async () => fn())()` turns a synchronous throw inside `fn` into a rejection, so every failure takes the same path.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `execute` | O(S) | S = size of the request, for the fingerprint. The map work is O(1). |
| `cleanup` | O(records) | Run it periodically. |
| Space | O(records) | One fingerprint, a promise and a few fields per key. |

## Common mistakes

1. **Check, then run, then store**, which lets two concurrent duplicates both run (the race described above).
2. **Ignoring the request body**, so a reused key with a different amount returns the old charge as if it were the new one.
3. **Fingerprinting with plain `JSON.stringify`**, which gives false conflicts when key order changes.
4. **Caching every error**, so a temporary outage permanently fails that key. Or caching no errors, so a declined card can be retried into a second attempt.
5. **Never expiring records.** The store grows forever. Keys only need to live as long as clients might retry, usually hours to a day.
6. **Expiring pending records.** If a slow request's record is removed mid-flight, a retry can run the operation a second time.
7. **Not handling a synchronous throw in `fn`**, which leaves a record stuck in `pending` forever.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| runs fn once, replays after | The core behaviour. |
| an ordinary error is not stored | L1 failure rule, and the key is free again. |
| a synchronous throw becomes a rejection | Mistake 7. |
| fingerprint ignores key order | Mistake 3, including nested objects in arrays. |
| a duplicate during the first call waits | Mistake 1: `fn` runs exactly once for two concurrent calls. |
| different request, same key | Mistake 2, after completion and while still running. |
| same request in a different key order | No false conflict. |
| a failed first attempt releases the key | Waiting duplicates get the error, and a later retry runs. |
| TTL expiry | Exact boundary with a fake clock. |
| cleanup never removes pending records | Mistakes 5 and 6. |
| 4xx cached, 5xx not | The default policy, replaying the very same error object. |
| custom policy | The hook is honoured. |

## How to test

```bash
cd practice/sde
npm test -- 011
npx vitest 011                  # watch mode
npx vitest run 011 -t "L2"      # one level
npm run test:solution -- 011
```

## Follow-up questions to expect

- **"You have 30 API servers."** Move the store to a shared database or Redis. Claim the key with an atomic insert: `INSERT INTO idempotency_keys (key, fingerprint, status) VALUES (...)` with a unique constraint, or Redis `SET key value NX PX ttl`. The loser of the race sees the existing row: if it's still in progress, return 409 ("request in progress, retry later") or poll until it completes. Store the final response (status code and body) in the same row.
- **"The server crashes after charging the card but before saving the result."** Now the key is stuck "in progress", and you don't know whether the charge happened. Record progress in the same database transaction as the business change where you can (write the charge row and mark the key complete together). For external calls, pass the idempotency key on to the payment provider as well, so their side deduplicates too. Add a recovery job that finds stale in-progress keys and checks with the provider.
- **"Who generates the key?"** The client, once per logical operation (for example a UUID created when the user presses "Pay"), and reused on every retry of that operation. If the server generated it, a retry after a timeout couldn't know which key to send.
- **"How long should keys live?"** Long enough to cover every realistic retry: client retry windows, queue redelivery, a user pressing the button again. Payment APIs commonly keep keys for about a day. Keys that live forever cost storage and make the key namespace hard to manage.
- **"Is idempotency the same as exactly-once delivery?"** No. Networks give you at-least-once delivery at best. Idempotent processing turns "at least once" into "effectively once": duplicates arrive, but they don't cause duplicate effects. Kafka consumers, webhook handlers and payment APIs all rely on this.
