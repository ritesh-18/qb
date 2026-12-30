# 02 · API rate limiter service: Bugs, fixes and analysis

## What this round tests

- **Debugging method.** Rate limiters are all about time and boundaries. Can you reason with exact numbers ("at t = 1000 the log holds [0, 0, 0], the cutoff is 0, so...") instead of guessing?
- **Reading unfamiliar code fast.** Four small files. The trick is to see that the service caches limiter objects and a timer calls `cleanup` behind your back.
- **Using AI critically.** Two of the visible failures show up far from their cause. An assistant given only the failing test will look in the wrong file.
- **Explaining fixes.** Especially for the tickets: what did the customer see, why, and how does your test prove it's fixed?

What interviewers score: bugs fixed, whether each fix is at the root cause, whether you wrote a failing test for each ticket before fixing it, and how you used the AI.

## Suggested approach for the 45 minutes

1. **(3 min)** `npm test -- 02`. Five failures in four areas: sliding window, middleware, headers, sweep.
2. **(5 min)** Map the code. Request → `handle` → `check` → `tierFor` + `limiterFor(tier).hit(key, now)`. Separately, `start()` runs `sweep()` → `cleanup()` on a timer.
3. **(20 min)** Fix the visible failures. Start with the boundary test, because it also explains the enterprise failure.
4. **(12 min)** Tickets. Turn each into a failing test against `SlidingWindowLimiter` directly, with exact timestamps. Then fix.
5. **(5 min)** `npm run check -- 02`, notes.

## The bugs

| # | Level | Area | File |
| --- | --- | --- | --- |
| 1 | L1 | Window boundary off by one | `sliding-window.ts` `prune` |
| 2 | L1 | Retry-After in milliseconds | `headers.ts` |
| 3 | L2 | Tiers with the same window share a limiter | `service.ts` `limiterFor` |
| 4 | L2 | Sweep deletes keys that are still active | `sliding-window.ts` `cleanup` |
| 5 | L3 | Denied requests are recorded | `sliding-window.ts` `hit` |
| 6 | L3 | Retry-After measured from the newest request | `sliding-window.ts` `hit` |

### Bug 1 (L1): window boundary off by one

- **Symptom:** After three requests at t = 0 (limit 3, window 1000 ms), a request at t = 1000 is denied. The enterprise test (one-second window) fails for the same reason.
- **Where:** `sliding-window.ts`, `prune`.
- **Root cause:** The class comment says "a request exactly `windowMs` old no longer counts". The loop drops entries with `t < cutoff`, so an entry exactly at the cutoff stays.
- **Fix:**
  ```diff
  -    while (drop < log.length && log[drop]! < cutoff) drop++;
  +    while (drop < log.length && log[drop]! <= cutoff) drop++;
  ```
- **How to find it:** Work the numbers by hand. At t = 1000, cutoff = 0, the log is [0, 0, 0]. `0 < 0` is false, so nothing is dropped. Boundary bugs are found by checking the exact edge, not by reading the code and nodding.
- **Good prompt for the AI:** "The comment says a request exactly windowMs old no longer counts. Check `prune` against that at the exact boundary, with now = 1000, windowMs = 1000 and a log of [0, 0, 0]."
- **Where AI goes wrong:** It sometimes changes `cutoff` to `now - this.windowMs + 1`. That gives the same result for integer milliseconds but hides the intent. Or it changes the test to use 1001. The spec is in the comment; the test matches it.

### Bug 2 (L1): Retry-After in milliseconds

- **Symptom:** `Retry-After` is `"400"` when it should be `"1"`. Clients sleep 400 seconds.
- **Where:** `headers.ts`.
- **Root cause:** `retryAfterMs` is milliseconds. The HTTP header is whole seconds.
- **Fix:**
  ```diff
  -  if (!d.allowed) headers['Retry-After'] = String(d.retryAfterMs);
  +  if (!d.allowed) headers['Retry-After'] = String(Math.ceil(d.retryAfterMs / 1000));
  ```
- **How to find it:** The failure message shows the number. Check the units of every value crossing an API boundary. The `Reset` header right above it already divides by 1000.
- **Good prompt for the AI:** "What unit does the Retry-After header use, and what unit is `retryAfterMs`? Fix the conversion so clients never retry too early."
- **Where AI goes wrong:** It often writes `Math.round(ms / 1000)` or `Math.floor`. For 400 ms that gives 0, and the client retries immediately and gets another 429. Always round **up** a wait time. (The checks use 2.4 s, which `Math.round` gets wrong.)

### Bug 3 (L2): tiers with the same window share a limiter

- **Symptom:** A pro key is denied after 10 requests, the free limit. Only if a free key was used first.
- **Where:** The symptom looks like a tier lookup problem (`tiers.ts`), but `tierFor` is correct. The cause is `limiterFor` in `service.ts`.
- **Root cause:** Limiters are cached by `windowMs`. Free and pro both have a 60-second window, so whichever tier is used first creates the limiter, with its `limit`, and the other tier reuses it.
- **Fix:**
  ```diff
  -    const cacheKey = String(tier.windowMs);
  +    const cacheKey = tier.name;
  ```
- **How to find it:** The failing test returns `tier: 'pro'` but `limit: 10`. So the tier is right and the limiter is wrong. That points straight at where limiters come from. Rule of thumb: a cache key must include everything the cached object depends on.
- **Good prompt for the AI:** "`check()` returns tier 'pro' but limit 10. Here's `RateLimitService` and `SlidingWindowLimiter`. How can a pro request reach a limiter built with the free limit?"
- **Where AI goes wrong (this is the AI trap in this question):** Given only the failing test, assistants usually go to `tiers.ts` and "fix" `DEFAULT_TIERS` or `tierFor`, or suggest passing `tier.limit` into `hit()` as a parameter. The first changes correct config. The second makes the cache bug invisible while keeping it (keys from different tiers would still share one `logs` map, so the sweep and `trackedKeys` mix tiers). Make the assistant explain the `limit: 10` in the result before it edits anything.

### Bug 4 (L2): the sweep deletes keys that are still active

- **Symptom:** A key that has used its whole quota suddenly gets `remaining: 9` after about 70 seconds, even though 9 of its requests are still inside the window.
- **Where:** The test drives the service's timer; the cause is `cleanup` in `sliding-window.ts`.
- **Root cause:** `cleanup` treats a key as idle if its **oldest** timestamp is outside the window. It should check the **newest**. A key with one old request and nine recent ones gets deleted, and with it the nine recent requests.
- **Fix:**
  ```diff
  -      if (log.length === 0 || log[0]! <= cutoff) {
  +      if (log.length === 0 || log[log.length - 1]! <= cutoff) {
  ```
- **How to find it:** The symptom only appears with the timer running. Call `svc.sweep()` by hand at t = 71 s in a scratch test and print `trackedKeys` before and after. It drops to 0 while the key is clearly busy.
- **Good prompt for the AI:** "After the background sweep a busy key gets a full quota back. When should `cleanup` consider a key idle? Check the condition against a log of [0, 50000 ×9] at now = 70000 with a 60000 window."
- **Where AI goes wrong:** It may suggest calling `prune` inside `cleanup` and deleting only empty logs. That's correct but bigger than needed. It may also suggest making the sweep interval longer than the window, which only makes the bug rarer.

### Bug 5 (L3): denied requests are recorded

- **Symptom (ticket #2210):** A client that retries in a tight loop never gets back in. It works only if it stops for a full window.
- **Where:** `sliding-window.ts`, `hit`.
- **Root cause:** `hit` pushes the timestamp **before** checking the limit, and checks `> limit` to compensate. So every denied request is stored and fills the window. A client that keeps retrying keeps its own window full forever.
- **Fix:**
  ```diff
       const log = this.prune(key, now);
  -    log.push(now);
  -    if (log.length > this.limit) {
  +    if (log.length >= this.limit) {
         ...
       }
  +    log.push(now);
  ```
- **How to find it:** Turn the ticket into a test: fill the quota, retry every 100 ms, then expect success at exactly one window. Print the log length: it keeps growing while every request is denied.
- **Good prompt for the AI:** "Should a denied request be stored in the log? Show me what the log looks like after 3 allowed and 9 denied requests with limit 3."
- **Where AI goes wrong:** It may add `log.pop()` in the denied branch. That works, but it's a patch on top of the mistake. Moving the push is the real fix and is fewer lines.

### Bug 6 (L3): Retry-After measured from the newest request

- **Symptom (ticket #2231):** `Retry-After` is nearly a full window when a slot frees in a few seconds.
- **Where:** `sliding-window.ts`, `hit`, the denied branch.
- **Root cause:** The next slot opens when the **oldest** request leaves the window, so the wait is `log[0] + windowMs - now`. The code uses the newest entry.
- **Fix:**
  ```diff
  -      const first = log[log.length - 1]!;
  +      const first = log[0]!;
  ```
- **How to find it:** Write the ticket as a test with spread-out timestamps (0, 300, 600, deny at 700). The right answer is 300 ms. If all requests have the same timestamp, oldest and newest are equal and the bug hides, which is why the visible test didn't catch it.
- **Good prompt for the AI:** "With limit 3, window 1000 and requests at 0, 300 and 600, when is the earliest time a 4th request will be allowed? Does `retryAfterMs` at t = 700 agree?"
- **Where AI goes wrong:** If bug 5 is still there, the newest entry is `now` itself and the assistant may "fix" it by subtracting a constant. Fix bug 5 first, then this one becomes obvious.

## Regression tests to write

```ts
it('denied requests do not use up quota', () => {
  const lim = new SlidingWindowLimiter(3, 1000);
  for (let i = 0; i < 3; i++) lim.hit('k', 0);
  for (let t = 100; t < 1000; t += 100) expect(lim.hit('k', t).allowed).toBe(false);
  expect(lim.hit('k', 1000).allowed).toBe(true);
});

it('retry-after waits for the oldest request, not the newest', () => {
  const lim = new SlidingWindowLimiter(3, 1000);
  lim.hit('k', 0); lim.hit('k', 300); lim.hit('k', 600);
  expect(lim.hit('k', 700).retryAfterMs).toBe(300);
});
```

## Using AI well in this round

1. **Give it exact numbers.** "Log is [0, 0, 0], now is 1000, window is 1000" gets a precise answer. "It's off by one somewhere" doesn't.
2. **Paste the call path**, not just the failing function. Bugs 3 and 4 live in a different place from where the test fails.
3. **Ask it to explain the failing value first** (why is `limit` 10?) before asking for a fix.
4. **Ask for the smallest diff** and reject rewrites of the limiter.
5. **Check the rounding direction** of anything it writes for time and money. Assistants default to `Math.round`.
6. **Run the whole suite after each fix.** Fixing bug 1 also fixes the enterprise test; notice that rather than chasing it separately.
7. **Keep a fix log.**

## How to test

```bash
npm test -- 02                 # visible tests (5 fail at the start)
npx vitest 02                  # watch mode
npm run check -- 02            # visible tests + checks for the tickets
npm run test:solution -- 02    # reference solution
npm run check:solution -- 02   # reference solution with checks
```

## What interviewers ask afterwards

- **"Sliding-window log uses memory per request. Alternatives?"** Sliding-window counter (two fixed-window counts, weighted) or a token bucket. Both are O(1) memory per key. The log is exact; the others are approximate but cheap.
- **"How would this work across 20 API servers?"** Keep the state in Redis. A sorted set per key (`ZREMRANGEBYSCORE`, `ZCARD`, `ZADD`) in a Lua script, so prune-check-add is atomic. Or a token bucket in Lua. Without atomicity two servers can both allow the last slot.
- **"How do you stop boundary bugs like bug 1?"** Write the rule as a sentence ("a request exactly one window old no longer counts") and test the exact edge, one below and one above. Property tests with random timestamps help too.
- **"Should denied requests count?"** Usually no, otherwise a misbehaving client locks itself out forever (ticket #2210). Some APIs do count them on purpose as a penalty, but then they document it and cap the penalty.
- **"What would you monitor?"** 429 rate per tier and per key, number of tracked keys (memory), sweep duration, and p99 latency added by the limiter.
