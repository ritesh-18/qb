# 013 · Circuit breaker

**Topic:** resilience, state machines · **Asked at:** Netflix, Amazon, Uber, Swiggy, Flipkart, PhonePe

Build a circuit breaker that wraps calls to a downstream service. When the service keeps failing, the breaker stops calling it for a while and fails fast instead. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 013                  # your code
npm run test:solution -- 013     # the reference solution
```

`CircuitOpenError` is already written for you in `src/index.ts`.

---

## L1 · Closed and open

```ts
const breaker = new CircuitBreaker({ failureThreshold: 3 });
await breaker.execute(() => paymentsApi.charge(order));   // passes through while closed
// ...after 3 failures in a row:
breaker.state;                                             // 'open'
await breaker.execute(() => paymentsApi.charge(order));   // rejects with CircuitOpenError, no call made
```

- `execute(fn)` calls `fn()` and returns its result. If `fn` rejects, `execute` rejects with **the same error**.
- `state` is `'closed'` at the start.
- In the closed state, count **consecutive** failures. A success resets the count to 0. When the count reaches `failureThreshold` (default 5), the state becomes `'open'`.
- While open, `execute` rejects with `CircuitOpenError` and does **not** call `fn`.
- `failureThreshold` must be an integer `>= 1`, or the constructor throws a `RangeError`.

## L2 · Half-open after a cooldown

- New options: `now: () => number` (default `Date.now`) and `cooldownMs` (default `Infinity`, meaning stay open for ever).
- When `now() - openedAt >= cooldownMs`, the state becomes `'half-open'`. Do this lazily: reading `state` or calling `execute` is enough to make the switch.
- In half-open, allow up to `halfOpenMaxCalls` (default 1) **trial calls**. Further calls reject with `CircuitOpenError` while the trial slots are taken.
- If any trial call fails, go back to `'open'` and restart the cooldown from that moment.
- When `halfOpenMaxCalls` trial calls have succeeded, go to `'closed'` with a fresh failure count.
- `halfOpenMaxCalls` must be an integer `>= 1`, or the constructor throws a `RangeError`.

## L3 · Failure rate over a rolling window, and events

- `failureRateThreshold` (a number in `(0, 1]`; otherwise `RangeError`). When set, the breaker also records each closed-state outcome with its time.
- `windowMs` (default 60,000): outcomes recorded at time `t` are forgotten once `now() - t >= windowMs`.
- `minimumCalls` (default 10): the rate rule only applies when the window holds at least this many outcomes.
- After a failure, open the circuit if **either** rule trips: consecutive failures reach `failureThreshold`, or `failures / outcomes in window >= failureRateThreshold`.
- Clear the window whenever the state changes.
- `onStateChange(from, to)` is called once for each change of state, in order.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
