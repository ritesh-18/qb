# 005 · Token bucket rate limiter: Solution and analysis

## Why interviewers ask this

- **Rate limiting is the most common system design topic.** "Design a rate limiter" appears in nearly every list of interview questions. Writing a token bucket by hand shows you understand the algorithm the design discussion is built on.
- **It's real.** AWS API Gateway documents its throttling as a token bucket, and Stripe has written publicly about using token buckets for its API limits. Nginx's `limit_req` uses the closely related leaky bucket (question 007).
- **It tests lazy computation.** A weak answer starts a timer per bucket that adds a token every N ms. A strong answer stores two numbers and computes the refill on demand. This is the same idea as lazy expiry in a cache.

**At SDE-2 level, they expect you to:** write L1 with lazy refill in about 15 minutes, explain burst versus sustained rate, return a useful `Retry-After`, and discuss how to run it across many servers with Redis.

## The key idea

Each bucket stores only `tokens` and `last` (the time it was last updated).

```
capacity 10, refillPerSec 10  (1 token per 100 ms)

t=0     tokens=10  -> 10 requests -> tokens=0
t=50    refill: 0 + 50*10/1000 = 0.5      -> request rejected, retryAfter = ceil(0.5/10*1000) = 50 ms
t=100   refill: 0.5 + 50*10/1000 = 1.0    -> request allowed, tokens=0
t=5000  refill: min(10, 0 + 49)  = 10     -> capped at capacity
```

Refill on every access: `tokens = min(capacity, tokens + elapsed * rate / 1000)`, then `last = now`. No timers, no background work, and each check costs O(1).

### Burst versus sustained

The two settings mean different things, and that's the point of the algorithm:

- `capacity` is the **burst**. A client that was quiet can send this many requests at once. A mobile app opening often makes 8 API calls together.
- `refillPerSec` is the **sustained** rate. Over a long period, a client can't average more than this.

Tiers (L3) are only different pairs of these numbers. A free plan might allow bursts of 20 at 2 per second. A paid plan might allow bursts of 200 at 50 per second.

## L1 → L2 → L3: how the design grows

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | per-key buckets, lazy refill | Store `{ tokens, last }`. Refill on access. A new bucket starts full. |
| L2 | request cost, cleanup | Spend `cost` tokens only if all are available. Delete full buckets: they're identical to new ones. |
| L3 | `check` with `retryAfterMs`, tiers | Compute the wait from the deficit. `Infinity` when the cost exceeds the capacity. A bucket per (tier, key). |

### Why "full" is the right idle test

Without cleanup, a public API sees millions of different keys (IP addresses, API keys) and the map grows forever. You could delete buckets unused for N minutes, but that's a guess. A bucket that has refilled to capacity is indistinguishable from a bucket that doesn't exist yet, so deleting it can never change a decision. That's the safe rule, and it needs no extra settings.

### Rejected requests don't spend tokens

If a rejected request still spent tokens, a client retrying in a tight loop would never get through, even after slowing down. Some APIs do penalise abusive clients on purpose, but that should be a deliberate choice, not an accident.

### Why `retryAfterMs` matters

HTTP 429 (Too Many Requests) responses should include a `Retry-After` header. Without one, well-behaved clients guess, usually retry too early, and get rejected again. The token bucket can compute the exact wait. When the cost is larger than the capacity, no amount of waiting helps, so `Infinity` tells the caller to stop instead of retrying forever.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
check(key: string, opts: { cost?: number; tier?: string } = {}): CheckResult {
  const cost = opts.cost ?? 1;
  if (!(cost > 0) || !Number.isFinite(cost)) throw new RangeError('cost must be a positive number');
  const config = this.configFor(opts.tier);
  const id = this.id(key, opts.tier);
  let b = this.buckets.get(id);
  if (!b) { b = { tokens: config.capacity, last: this.now(), config }; this.buckets.set(id, b); }
  const available = this.refill(b);
  if (available >= cost) {
    b.tokens = available - cost;
    return { allowed: true, remaining: Math.floor(b.tokens), retryAfterMs: 0 };
  }
  const retryAfterMs = cost > config.capacity
    ? Infinity
    : Math.ceil(((cost - available) / config.refillPerSec) * 1000);
  return { allowed: false, remaining: Math.floor(available), retryAfterMs };
}

private refill(b: Bucket): number {
  const t = this.now();
  const elapsed = Math.max(0, t - b.last);       // ignore a clock that moved backwards
  b.tokens = Math.min(b.config.capacity, b.tokens + (elapsed * b.config.refillPerSec) / 1000);
  b.last = t;
  return b.tokens;
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `allow`, `check`, `tokens` | O(1) | |
| `cleanup` | O(number of buckets) | Run it every minute or so, not on every request. |
| Space | O(active keys) | Two numbers and a config reference per bucket. |

## Common mistakes

1. **A timer per bucket** to add tokens. It doesn't scale to millions of keys and makes testing hard.
2. **Forgetting the `min(capacity, ...)` cap**, so a client that was quiet for an hour gets a burst of thousands.
3. **Starting new buckets empty.** A brand-new client is then rejected on its first request.
4. **Spending tokens on rejected requests.**
5. **Rounding tokens to whole numbers on every refill.** Frequent checks would each throw away a fraction, and the real rate would drop below the configured one.
6. **`retryAfterMs` that's too low** because of `Math.floor`. Clients retry, fail and retry again. Round up.
7. **Deleting idle buckets by "last used" time without checking they're full**, which lets a client reset its limit by staying quiet for slightly less than the refill time.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| burst up to capacity | The basic behaviour. |
| refills continuously | Half a token isn't enough. A full token is. Fractions are kept (mistake 5). |
| never refills above capacity | Mistake 2. |
| separate buckets per key, unknown keys are full | Isolation, and mistake 3. |
| charges the cost | Costs larger than 1. |
| rejected request spends nothing | Mistake 4. |
| cleanup removes full buckets | Memory control. |
| a cleaned-up key behaves the same | Proves the "full equals new" argument. |
| reports remaining and retryAfterMs | Exact values, then the request succeeds after waiting that long. |
| retryAfterMs rounds up | Mistake 6. |
| cost larger than capacity | `Infinity`, not a misleading small number. |
| tiers | Burst and sustained settings per tier, with separate buckets. |

## How to test

```bash
cd practice/sde
npm test -- 005
npx vitest 005                  # watch mode
npx vitest run 005 -t "L2"      # one level
npm run test:solution -- 005
```

## Follow-up questions to expect

- **"You have 20 API servers. How do you share the limit?"** Keep the bucket in Redis and update it atomically with a Lua script: read `tokens` and `last`, refill, decide, write back, all in one script, so two servers can't both spend the last token. Use Redis's own clock (`TIME`) so server clock differences don't matter. Set a TTL on the key so idle buckets disappear, which is the same cleanup idea as L2.
- **"Redis adds a network hop to every request."** Give each server a share of the limit locally (limit / number of servers), or keep a local bucket and sync with Redis every few hundred milliseconds. You trade some accuracy for latency. Many teams accept a little over-admission.
- **"Token bucket or sliding window?"** A token bucket allows controlled bursts and needs O(1) memory per key. A sliding window (question 006) gives a strict "at most N in any window" guarantee. Use a token bucket for API quotas where bursts are fine, and a sliding window where the contract is literally "100 per minute".
- **"Where should rate limiting live?"** In layers: at the edge or API gateway per IP (cheap, stops floods), in the application per user or API key (knows the plan and tier), and in front of fragile dependencies to protect them.
- **"What do you return when limited?"** HTTP 429 with `Retry-After`, plus headers like `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` so clients can slow down before they hit the limit.
