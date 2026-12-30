# 005 · Token bucket rate limiter

**Topic:** rate limiting, API design · **Asked at:** almost every system design round (Stripe, Amazon, Razorpay, Cloudflare, CRED), and as a coding question in backend loops

Build a rate limiter that lets each client make short bursts but caps their average rate. Each client has a bucket of tokens. A request spends tokens, and the bucket refills at a steady rate. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 005                # your code
npm run test:solution -- 005   # the reference solution
```

---

## L1 · One bucket per key

```ts
const rl = new TokenBucketLimiter({ capacity: 10, refillPerSec: 5 });
rl.allow('user:42'); // true: spends 1 of 10 tokens
// ... 10 quick requests later
rl.allow('user:42'); // false: the bucket is empty
// 200 ms later the bucket has 1 token again (5 per second)
```

- `new TokenBucketLimiter({ capacity, refillPerSec, now? })`. Both numbers must be finite and greater than 0, or the constructor throws a `RangeError`. `now` defaults to `Date.now`.
- Each key gets its own bucket. A new bucket starts **full** (`capacity` tokens).
- Refill is continuous: a bucket gains `elapsedMs * refillPerSec / 1000` tokens (fractions allowed), never more than `capacity`. Don't use timers. Compute the refill when the bucket is used.
- `allow(key)` spends 1 token and returns `true` if at least 1 is available. Otherwise it returns `false` and spends nothing.
- `tokens(key)` returns the current token count after refill. An unknown key has `capacity` tokens.

## L2 · Cost per request and idle cleanup

- `allow(key, cost)`: a request can cost more than 1 token (a bulk export might cost 10). The cost must be a finite number greater than 0, or it throws a `RangeError`. A rejected request spends nothing.
- `bucketCount` (a getter) is the number of buckets in memory.
- `cleanup()` removes every bucket that has refilled to `capacity` and returns how many it removed. Because a full bucket behaves exactly like a brand-new one, a cleaned-up key must behave as if nothing happened.

## L3 · retryAfterMs and tiers

- `check(key, { cost?, tier? })` returns `{ allowed, remaining, retryAfterMs }`.
  - `remaining` is `Math.floor` of the tokens left after the decision.
  - When allowed, `retryAfterMs` is 0. When rejected, it's how long until enough tokens exist: `Math.ceil((cost - tokens) / refillPerSec * 1000)`. If the cost is larger than the capacity, the request can never succeed, so `retryAfterMs` is `Infinity`.
  - `allow(key, cost)` behaves like `check(key, { cost }).allowed`.
- Optional `tiers: Record<string, { capacity, refillPerSec }>` in the constructor (validated like the default config). `capacity` is the **burst** size and `refillPerSec` is the **sustained** rate. `check(key, { tier })` uses that tier's settings, and each (tier, key) pair has its own bucket. `tokens(key, tier)` reads it.
- An unknown tier throws an `Error` whose message contains `unknown tier`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
