# 006 · Sliding window rate limiter: Solution and analysis

## Why interviewers ask this

- **It's the follow-up to "design a rate limiter".** After the token bucket, interviewers ask: "the contract says 100 per minute, exactly. How do you enforce that?" The sliding window is the answer, and the interesting part is the memory cost.
- **It tests trade-off reasoning.** The exact log stores every timestamp. The counter stores three numbers but is approximate. A strong candidate can say what the approximation costs and when it's acceptable.
- **Real systems use these.** Cloudflare has written publicly about using the sliding window counter for its rate limiting. Public APIs often combine limits, for example a per-second and a per-day limit, which is L3.

**At SDE-2 level, they expect you to:** explain why a fixed window is broken at its boundaries, implement the sliding log and counter correctly (boundaries included), and combine several limits without one rejected request using up quota.

## The key idea

### The problem with fixed windows

A fixed window counts requests per calendar second or minute and resets at the boundary.

```
limit 10 per second, fixed windows

   window [0, 1000)          window [1000, 2000)
 ...............||||||||||  ||||||||||...............
               t=990: 10    t=1010: 10
                  \__ 20 requests in 20 ms, all allowed __/
```

### Sliding log: exact

Keep every allowed timestamp. At time `now`, drop the ones where `now - ts >= windowMs`. Allow if fewer than `limit` remain. Exact, but memory is O(limit) per key. With a limit of 10,000 per hour and a million keys, that's too much.

### Sliding window counter: approximate, O(1)

Keep the counts for the current fixed window and the previous one. Assume the previous window's requests were spread evenly, and count only the part that still overlaps the sliding window.

```
previous window [0,1000): 10 requests    current window [1000,2000): 2 requests
                                   now = 1300
sliding window = (300, 1300]
overlap with previous = 700 ms of 1000  -> weight 0.7

estimate = 10 * 0.7 + 2 = 9
```

The error comes from the "spread evenly" assumption. If all 10 previous requests actually happened at t=999, the true count is 12, but the estimate is 9. In practice traffic from many keys is spread out enough that the error is small. When it isn't, use the log.

## L1 → L2 → L3: how the design grows

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | exact sliding log | A queue of timestamps per key. Evict from the front. Record only allowed requests. |
| L2 | counter with O(1) memory | Two counts and a window start. Roll windows forward on access. Weight the previous count by its overlap. |
| L3 | several named limits | Check every limit first, then record in all of them, or in none. Report every failed limit and the longest wait. |

### Evicting from the front cheaply

`Array.shift()` is O(n) because it moves every element. The solution keeps a `head` index and only compacts the array once the dead part is large. Each timestamp is added once and skipped once, so the cost per request is O(1) on average (amortized).

### Rolling the counter forward

When a request arrives in a new fixed window:

- exactly one window later: `previous = current`, `current = 0`
- more than one window later: both are 0, because nothing recent happened

Forgetting the second case is a common bug: a user who was busy an hour ago would be limited now.

### Check all, then record all

If you record in the per-second log and then find that the per-minute limit fails, you've used up per-second quota for a request that never ran. Checking first and recording only on success makes the combined limiter behave like one rule.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// L1
allow(key: string): boolean {
  const t = this.now();
  const log = this.log(key, t);                     // evicts entries with t - ts >= windowMs
  if (log.size >= this.limit) return false;
  log.push(t);
  return true;
}

// L2
private roll(key: string, t: number): Counter {
  const start = Math.floor(t / this.windowMs) * this.windowMs;
  let c = this.counters.get(key);
  if (!c) { c = { windowStart: start, current: 0, previous: 0 }; this.counters.set(key, c); }
  else if (start !== c.windowStart) {
    c.previous = start - c.windowStart === this.windowMs ? c.current : 0;
    c.current = 0;
    c.windowStart = start;
  }
  return c;
}
private weighted(c: Counter, t: number): number {
  return (c.previous * (this.windowMs - (t - c.windowStart))) / this.windowMs + c.current;
}

// L3
this.limits.forEach((l, i) => {
  const log = logs[i]!;
  log.evict(t, l.windowMs);
  if (log.size >= l.limit) {
    failed.push(l.name);
    retryAfterMs = Math.max(retryAfterMs, log.oldest()! + l.windowMs - t);
  }
});
if (failed.length > 0) return { allowed: false, failed, retryAfterMs };
for (const log of logs) log.push(t);               // record in all, only on success
```

## Complexity

| Limiter | Time per request | Memory per key |
| --- | --- | --- |
| Sliding log | O(1) amortized | O(limit) |
| Sliding window counter | O(1) | O(1): three numbers |
| Multi limiter (k limits) | O(k) amortized | O(sum of limits) |

## Common mistakes

1. **Using a fixed window** and calling it a sliding window.
2. **Off-by-one at the boundary.** With `<=` instead of `>=` in the eviction check, a request stays in the window 1 ms too long (or leaves too early). Pick a rule, `now - ts < windowMs` means inside, and test it.
3. **Recording rejected requests in the log.** A client that keeps retrying is then blocked forever.
4. **`Array.shift()` in a hot path**, which is O(n) per call.
5. **Not resetting `previous` after a gap of more than one window.**
6. **Recording in some limits before checking the others** in the combined limiter.
7. **Not cleaning up keys.** Both limiters keep per-key state. In production you'd remove keys whose log is empty or whose counters are both zero, or let Redis TTLs do it.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| at most limit requests | The basic contract. |
| leaves the window exactly windowMs later | The boundary rule (mistake 2). |
| no boundary burst | The reason sliding windows exist (mistake 1). |
| rejected requests are not recorded | Mistake 3. |
| weights the previous window | The core formula, with exact numbers. |
| carries the current window into the next | Rolling forward by one window. |
| forgets after a gap | Mistake 5. |
| 10k keys, 100k requests | O(1) per request. |
| must pass every limit | Combined limits, with the failing limit named and the exact wait. |
| reports every failing limit, longest wait | Order and `max` of the waits. |
| a rejected request doesn't use up the limits that passed | Mistake 6. |

## How to test

```bash
cd practice/sde
npm test -- 006
npx vitest 006                  # watch mode
npx vitest run 006 -t "L2"      # one level
npm run test:solution -- 006
```

## Follow-up questions to expect

- **"Implement the sliding log in Redis."** Use a sorted set per key, with the timestamp as the score: `ZREMRANGEBYSCORE key 0 (now - window)`, `ZCARD key`, and if under the limit `ZADD key now <unique-id>` plus `PEXPIRE key window`. Run it in a Lua script (or a `MULTI` transaction) so concurrent requests can't both see "one slot left".
- **"And the counter in Redis?"** Two plain counters per key, named by window start (`rl:user42:1700000000`), incremented with `INCR` and given a TTL of two windows. Read both, compute the weighted estimate, and decide. It's cheap, but the read-then-increment step needs a Lua script to be exact under concurrency.
- **"How big is the counter's error?"** It depends on how unevenly requests were spread in the previous window. In the worst case it can under-count by up to the previous window's count. If the contract must be exact (billing, legal limits), use the log or a finer-grained set of buckets (for example ten 6-second buckets for a 1-minute window), which reduces the error at the cost of more memory.
- **"Token bucket or sliding window?"** A token bucket allows controlled bursts and gives a natural `Retry-After`. A sliding window matches a written contract like "100 per minute" exactly. Many APIs use a token bucket for short-term smoothing plus a daily quota as a fixed or sliding window.
- **"Which key do you limit on?"** The API key or user ID for logged-in traffic, the IP address for anonymous traffic (careful: many users behind one office or mobile network share an IP), and sometimes the route, since an expensive search endpoint needs a lower limit than a cheap one.
