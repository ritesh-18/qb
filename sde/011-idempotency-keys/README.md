# 011 · Idempotency key middleware

**Topic:** API design, reliability, payments · **Asked at:** payments and fintech loops (Stripe, Razorpay, PhonePe, Juspay, Paytm, CRED) and any backend round about "safe retries"

A client sends "charge ₹500", the network times out, and the client retries. Without protection, the customer is charged twice. The fix: the client sends a unique **idempotency key** with the request, and the server makes sure each key is processed at most once, replaying the original response for any repeat. Build that server-side store. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 011                # your code
npm run test:solution -- 011   # the reference solution
```

---

## L1 · Replay the result for a repeated key

```ts
const store = new IdempotencyStore<Charge>();
// in the POST /charges handler:
const charge = await store.execute(req.headers['idempotency-key'], () => payments.charge(req.body), req.body);
// a retry with the same key returns the same charge, and payments.charge is not called again
```

- `new IdempotencyStore<R>({ now? })`. `now` defaults to `Date.now`.
- `execute(key, fn, request?)` returns a promise. The first call for a key runs `fn()` and stores the result. Later calls with that key return the stored result **without** calling `fn`.
- If `fn` fails (rejects, or throws synchronously), `execute` rejects with the same error and **nothing is stored**, so the next call with that key runs `fn` again. (L3 refines this.)
- `size` (a getter) is the number of stored records, including ones still running.
- Export `fingerprint(request: unknown): string`: the SHA-256 hex digest (from `node:crypto`) of a **stable** JSON form of the request, where object keys are sorted at every level and object properties set to `undefined` are left out. `{ amount: 100, currency: 'INR' }` and `{ currency: 'INR', amount: 100 }` must give the same fingerprint. `fingerprint(undefined)` must still return a 64-character hex string.

## L2 · Concurrent duplicates and mismatched requests

- **In-progress duplicates:** if a call arrives for a key whose first call is still running, it must **not** call `fn`. It waits for the first call and gets the same result, or the same error.
- **Mismatched request:** every call stores or compares `fingerprint(request)`. If a key is reused with a **different** request (for example a different amount), reject with `IdempotencyConflictError` (exported) without calling `fn`. This applies whether the first call has finished or is still running.
- If the first call fails, its waiting duplicates fail with the same error, and the key is free again for a later retry.

## L3 · TTL cleanup and an error caching policy

- Optional `ttlMs` (> 0, otherwise `RangeError`). A **completed** record (succeeded, or failed with a cached error) expires when `now() - completedAt >= ttlMs`. An expired record behaves as if it doesn't exist, so the next call runs `fn` again. Records that are still running never expire.
- `cleanup()` deletes all expired records and returns how many it deleted.
- Some errors should be stored and replayed, because retrying can't change the answer. Optional `shouldCacheError(error) => boolean`. The default, exported as `defaultShouldCacheError`, returns `true` when the error has a numeric `status` from 400 to 499 (a client error, like "card declined").
  - When it returns `true`, the failure is stored: later calls with the key reject with the **same error object**, without running `fn`.
  - When it returns `false` (for example a 503, or an error without a status), the record is removed, as in L1.
- `HttpError(status, message)` is exported for the tests and for you to use.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
