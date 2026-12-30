# 006 · Sliding window rate limiter

**Topic:** rate limiting, time windows, memory trade-offs · **Asked at:** system design and backend coding rounds (Cloudflare, Stripe, Google, Razorpay, PhonePe)

Build rate limiters with the contract "at most N requests in any window of W milliseconds", first exactly, then approximately with constant memory, then with several limits at once. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 006                # your code
npm run test:solution -- 006   # the reference solution
```

All three classes take `now?: () => number` (default `Date.now`). `limit` and `windowMs` must be integers of at least 1, or the constructor throws a `RangeError`.

---

## L1 · Sliding log (exact)

```ts
const rl = new SlidingLogLimiter({ limit: 100, windowMs: 60_000 });
rl.allow('user:42'); // true until 100 requests in the last 60 s
rl.count('user:42'); // requests currently inside the window
```

- `SlidingLogLimiter`: keep the timestamp of each **allowed** request per key.
- A request at time `ts` is inside the window at time `now` while `now - ts < windowMs`. So a request made at t=0 with a 1000 ms window stops counting at t=1000.
- `allow(key)` returns `true` and records `now()` if fewer than `limit` requests are in the window. Otherwise it returns `false` and records **nothing**.
- `count(key)` returns how many requests are in the window (0 for an unknown key).
- Unlike a fixed window (which resets at each whole second or minute), this must not allow a double burst around a boundary: 10 requests at t=990 and 10 more at t=1010 must not all pass with `limit: 10, windowMs: 1000`.

## L2 · Sliding window counter (O(1) memory per key)

`SlidingWindowCounterLimiter` stores only a few numbers per key instead of every timestamp.

- Split time into fixed windows: `windowStart = Math.floor(now / windowMs) * windowMs`. Keep a count for the current window and for the one just before it.
- Estimate the requests in the sliding window as `previous * (windowMs - (now - windowStart)) / windowMs + current`. If the last activity was more than one window ago, `previous` is 0.
- `allow(key)` allows the request if `estimate + 1 <= limit`, and then adds 1 to `current`. Rejected requests aren't counted.
- `estimate(key)` returns that estimate (0 for an unknown key).

Example with `limit: 10, windowMs: 1000`: 10 requests during [0, 1000). At t=1500, the previous window still overlaps by half, so the estimate is 10 × 0.5 = 5 and 5 more requests are allowed.

## L3 · Several limits at once

```ts
const rl = new MultiLimiter({
  limits: [
    { name: 'per-second', limit: 10, windowMs: 1000 },
    { name: 'per-minute', limit: 100, windowMs: 60_000 },
  ],
});
rl.check('user:42'); // { allowed: true, failed: [], retryAfterMs: 0 }
```

- `MultiLimiter({ limits, now? })` applies every limit to each key using exact sliding logs. An empty `limits` array, or two limits with the same `name`, throws a `RangeError` (the duplicate message contains `duplicate`).
- `check(key)` returns `{ allowed, failed, retryAfterMs }`. A request is allowed only if **every** limit passes. `failed` lists the names of the limits that failed, in config order.
- If the request is rejected, it is recorded in **none** of the limits, not even the ones that passed.
- `retryAfterMs` is 0 when allowed. When rejected, it's the longest wait among the failed limits, where a limit's wait is `oldestTimestampInWindow + windowMs - now`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
