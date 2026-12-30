# 013 · Circuit breaker: Solution and analysis

## Why interviewers ask this

- **It's a state machine in disguise.** Three states, a handful of transitions, and timing. Interviewers want to see you name the states and transitions before you code, and keep the transitions in one place.
- **It's how real systems avoid cascading failure.** If the payments service is down and every checkout request waits 30 seconds for a timeout, your own service runs out of threads or connections and goes down too. A breaker turns a slow failure into a fast one. Netflix's Hystrix made the pattern famous. Today you see it in resilience4j (Java), Polly (.NET), Envoy and Istio (service mesh "outlier detection") and opossum (Node).
- **It tests concurrency thinking even in single-threaded JavaScript.** Several calls can be in flight at once, so the half-open state has to limit how many probes get through.

**At SDE-2 level, they expect you to:** draw the state diagram, code L1 and L2 cleanly, explain why the rate-based rule needs a minimum number of calls, and discuss where the breaker sits relative to retries and timeouts.

## The key idea

```
             failures reach threshold
   ┌────────┐ ─────────────────────────► ┌──────┐
   │ CLOSED │                            │ OPEN │ ◄─────────┐
   └────────┘ ◄──────────┐               └──────┘           │
                         │  enough trial     │ cooldown      │ any trial
                         │  successes        ▼ elapsed       │ fails
                         │              ┌───────────┐        │
                         └───────────── │ HALF-OPEN │ ───────┘
                                        └───────────┘
```

- **Closed:** normal. Calls go through. Failures are counted.
- **Open:** the downstream is assumed broken. Calls fail immediately with `CircuitOpenError`, which gives the downstream time to recover and keeps your own latency low.
- **Half-open:** after the cooldown, let a few probe calls through. If they succeed, close. If one fails, open again.

One `transition(to)` method changes state, resets counters and fires the event. Every rule just decides *when* to call it.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Consecutive-failure counting, fail fast | `execute` wraps `fn`. Errors are rethrown unchanged so callers can still inspect them. |
| L2 | Cooldown, half-open, trial slots | **Lazy** time-based transition: check the clock when someone reads `state` or calls `execute`. No timers. Trial slots count calls in flight plus successes. |
| L3 | Rolling window, failure rate, `minimumCalls`, events | Store `(time, ok)` outcomes and prune from the front. Either rule can trip the breaker. |

### Why a lazy transition to half-open?

A `setTimeout` that flips the state works, but then the breaker owns a timer, which keeps Node processes alive and makes tests depend on fake timers. Checking `now() - openedAt >= cooldownMs` on access gives the same visible behaviour with no background work. Nobody can observe the state without calling `state` or `execute`, so the result is identical.

### Why limit trial calls?

If the cooldown ends while 500 requests per second are arriving, letting all of them through a half-open breaker is the same as just closing it. A recovering service often can't handle full load straight away. Allowing one probe (or a few) is like testing the water before jumping in.

### Why `minimumCalls` for the rate rule?

At 3 a.m. you might see 1 call, and it fails: a 100% failure rate. Opening the circuit on that would be silly. A minimum sample size makes the rate meaningful. resilience4j calls this `minimumNumberOfCalls`, and its default is 100.

### Consecutive count vs rate: why both?

The consecutive count reacts quickly to a hard outage (every call fails). The rate catches partial failure, such as one bad replica out of three, where successes keep resetting a consecutive counter so it never trips.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
async execute<T>(fn: () => Promise<T>): Promise<T> {
  this.refresh();                                   // maybe open -> half-open
  if (this.current === 'open') throw new CircuitOpenError();
  const isTrial = this.current === 'half-open';
  if (isTrial) {
    if (this.trialsInFlight + this.trialSuccesses >= this.halfOpenMaxCalls) throw new CircuitOpenError();
    this.trialsInFlight++;
  }
  try {
    const result = await fn();
    this.onSuccess(isTrial);
    return result;
  } catch (error) {
    this.onFailure(isTrial);
    throw error;                                    // same error, unchanged
  }
}

private onFailure(isTrial: boolean): void {
  if (isTrial) { this.trialsInFlight--; if (this.current === 'half-open') this.transition('open'); return; }
  if (this.current !== 'closed') return;             // a late result from before we opened
  this.consecutiveFailures++;
  this.record(false);
  if (this.consecutiveFailures >= this.failureThreshold || this.rateTripped()) this.transition('open');
}

private transition(to: CircuitState): void {
  const from = this.current;
  if (from === to) return;
  this.current = to;
  this.consecutiveFailures = 0; this.trialSuccesses = 0; this.window = [];
  if (to === 'open') this.openedAt = this.now();
  this.onStateChange?.(from, to);
}
```

Note the `if (this.current !== 'closed') return;` guard. A call that started while closed can finish after the breaker has opened. Its result is stale and must not change the counters of the new state.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `execute` (consecutive rule only) | O(1) | |
| `execute` with the rate rule | O(w) | `w` = outcomes in the window, for the prune and the failure count. Fine for an interview. |
| Space | O(w) | |

To make the rate rule O(1), use fixed time buckets (for example 10 buckets of 1 second each) holding `{ calls, failures }`, and keep running totals. That's what Hystrix did, and resilience4j has a "count-based" and a "time-based" sliding window built the same way.

## Common mistakes

1. **Counting total failures instead of consecutive ones** in L1. Then a service that fails 1% of the time eventually trips the breaker.
2. **Letting every request through in half-open.** That's a thundering herd on a service that is barely back up.
3. **Not restarting the cooldown when a trial fails.** The breaker then flaps between half-open and open on every call.
4. **Late results changing the new state.** A slow call from the closed period finishes after the breaker opened, and its failure bumps a counter it shouldn't.
5. **Wrapping the original error.** Callers lose the ability to handle `NotFound` or `RateLimited` differently.
6. **Treating every error as a failure.** A `400 Bad Request` means the caller sent bad data, not that the service is sick. Real breakers take an `isFailure(error)` predicate. (A good follow-up to mention.)
7. **Using real timers in tests.** Inject `now`.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| starts closed, passes results and errors through | The wrapper is transparent when healthy. |
| opens after N consecutive failures | The basic rule. |
| a success resets the count | Consecutive, not total (mistake 1). |
| fails fast without calling `fn` | The whole point of the open state. |
| invalid threshold | Input validation with a specific error type. |
| cooldown boundary 999 → 1000 | Lazy transition at exactly `cooldownMs`. |
| trial success closes | Half-open → closed. |
| trial failure reopens and restarts the cooldown | Mistake 3. |
| only `halfOpenMaxCalls` trials at once | Mistake 2, using deferred promises to keep calls in flight. |
| no `cooldownMs` stays open | The default. |
| rate rule with `minimumCalls` | 2 of 4 failures trips at 0.5. |
| 100% failures below the minimum | `minimumCalls` protects low-traffic periods. |
| window forgets old outcomes | Pruning by time. |
| state change events | Order and exact pairs of the transitions. |

## How to test

```bash
cd practice/sde
npm test -- 013
npx vitest 013                  # watch mode
npx vitest run 013 -t "L2"      # one level
npm run test:solution -- 013
```

## Follow-up questions to expect

- **"Where does the breaker go relative to retries and timeouts?"** Usually: `retry( breaker( timeout( call ) ) )`. The timeout makes slow calls count as failures. The breaker sees every attempt. The retry loop sees `CircuitOpenError` and should treat it as non-retryable (or wait for the cooldown), so it stops hammering a known-dead service.
- **"One breaker per what?"** Per downstream dependency, and often per host or per endpoint. One breaker for "all of AWS" would open for everything when one region has trouble. Envoy ejects individual unhealthy hosts from a load-balancing pool, which is the per-host version of this idea.
- **"You have 50 pods. Should they share breaker state?"** Usually no. Each pod sees the downstream from its own network position, and local state needs no coordination. Shared state in Redis adds a network call to every request and a new failure mode. Local breakers converge quickly anyway, because every pod sees the same outage.
- **"What do you return when the circuit is open?"** A fallback if one makes sense: a cached value, a default ("recommendations unavailable"), or a queued write to replay later. Otherwise a fast error, such as HTTP 503 with `Retry-After`.
- **"How do you monitor it?"** Emit metrics on every state change (that's what `onStateChange` is for), and count rejected calls. Alert when a breaker stays open for longer than a few cooldowns, because that means the downstream isn't recovering.
