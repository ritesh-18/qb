# 040 · RPM and TPM limiter

**Topic:** rate limiting, capacity · **Why it matters:** LLM providers limit you by requests per minute (RPM) **and** tokens per minute (TPM). If your app doesn't limit itself, users see 429 errors; if it limits too hard, you waste capacity you're paying for.

Build a client-side limiter for both limits, then a scheduler that shares several models' limits fairly between tenants. Time comes from an **injected** clock. Write your code in `src/index.ts`.

```bash
npm test -- 040
npm run test:solution -- 040
```

---

## L1 · Requests per minute

```ts
const limiter = new RpmTpmLimiter({ rpm: 2, now: () => Date.now() });
limiter.tryAcquire(); // { id: 1, at: <now>, estimatedTokens: 0 }
limiter.tryAcquire(); // { id: 2, ... }
limiter.tryAcquire(); // null: wait until the first one is 60 s old
```

- `new RpmTpmLimiter({ rpm, now, windowMs? })`. `windowMs` defaults to `60_000`. `rpm` must be positive, else `RangeError`.
- It's a **sliding window log**: a grant made at time `t` counts while `now() < t + windowMs`, and stops counting at exactly `t + windowMs`.
- `tryAcquire(estimatedTokens = 0)` returns a `Lease` `{ id, at, estimatedTokens }` (ids `1, 2, 3, ...`) if fewer than `rpm` grants are in the window, or `null`. It never waits.
- `usage()` returns `{ requests, tokens }` for grants in the window.
- It must handle 100 000 calls in well under a second.

## L2 · Tokens per minute: reserve, then reconcile

You don't know how many tokens a call will use until the response arrives. So reserve an **estimate** up front, then correct it.

- Option `tpm`. `tryAcquire(estimatedTokens)` also returns `null` if `tokensInWindow + estimatedTokens > tpm`.
- `estimatedTokens < 0`, or `estimatedTokens > tpm` (it could never fit), throws a `RangeError`.
- `reconcile(lease, actualTokens)` replaces that lease's token count with the real one. It can go down (a refund) or up (the response was longer than expected, even past `tpm`). `actualTokens < 0` throws a `RangeError`. Reconciling the same lease twice throws an `Error` containing `already reconciled`. Reconciling a lease that has already left the window does nothing.
- `waitTimeMs(estimatedTokens = 0)` returns how many ms until `tryAcquire(estimatedTokens)` would succeed, considering both limits, or `0` if it would succeed now. Same `RangeError` rules as `tryAcquire`.

## L3 · Per-model limits and fair queueing across tenants

```ts
const s = new FairScheduler({ limits: { 'gpt-big': { rpm: 3, tpm: 90_000 }, 'gpt-mini': { rpm: 500 } }, now });
const lease = s.submit('tenant-a', 'gpt-big', 1200); // a Promise<Lease>
s.pump(); // grants what fits now, returns [{ tenant, model, lease }, ...]
```

- `new FairScheduler({ limits, now, windowMs? })` creates one `RpmTpmLimiter` per model.
- `submit(tenant, model, estimatedTokens)` queues a request and returns a promise of its `Lease`. An unknown model rejects with an `Error` containing `unknown model`. An estimate above that model's `tpm` rejects with a `RangeError`.
- `pump()` grants as many queued requests as currently fit and returns the grants in the order made:
  - Tenants are served **round-robin**, in the order each tenant first submitted. After serving a tenant, the next grant starts looking at the tenant after it, and this position is kept between `pump` calls.
  - Each tenant's queue is **FIFO**. If a tenant's oldest request doesn't fit its model's limits, that tenant is skipped for now (its later requests wait too), and other tenants continue.
  - It stops when a full round over all tenants grants nothing. Granting resolves the `submit` promise.
- `reconcile(model, lease, actualTokens)` passes through to that model's limiter. `queueLength(tenant?)` returns one tenant's queue length, or the total.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
