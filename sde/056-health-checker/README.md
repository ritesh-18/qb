# 056 · Health check aggregator

**Topic:** reliability, Kubernetes probes, async timeouts · **Asked at:** PhonePe, Flipkart, Atlassian, AWS, any team that runs services behind a load balancer

Build the code behind a `/health` endpoint: run every dependency check in parallel, time out slow ones, separate critical from optional dependencies, cache the result, and stop a flaky dependency from flipping the status on every probe. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 056                # your code
npm run test:solution -- 056   # the reference solution
```

---

## L1 · Run checks, overall status

```ts
const health = new HealthAggregator();
health.register('db', () => pool.query('SELECT 1'));
health.register('cache', () => redis.ping());
const report = await health.run();
// { status: 'up', timestamp: 1700000000123,
//   checks: { db: { status: 'up', rawStatus: 'up', critical: true, durationMs: 4 }, cache: { ... } } }
```

- `new HealthAggregator({ now? })`. `now` defaults to `Date.now` (the tests use fake timers, which also fake `Date.now`).
- `register(name, fn, opts?)` adds a check. A check **passes** if `fn` returns (or resolves to) anything, and **fails** if it throws synchronously or rejects. A duplicate name throws an `Error` containing `already registered`.
- `unregister(name): boolean`.
- `run(): Promise<HealthReport>` runs every check **in parallel** and returns:
  - `checks[name]`: `{ status, rawStatus, critical, durationMs, error? }`. At L1, `status` and `rawStatus` are the same. `error` is the error's `message`, present only on failure. `durationMs` is `now()` after the check minus `now()` before.
  - `status`: `'down'` if any check is down, otherwise `'up'`. No checks at all is `'up'`.
  - `timestamp`: `now()` when the run finished.

## L2 · Timeouts, critical vs non-critical

- Constructor option `defaultTimeoutMs` (default 5000). Check option `timeoutMs` overrides it. A timeout that isn't greater than 0 throws a `RangeError` from `register`.
- A check that hasn't settled by its timeout is down with `error: 'timeout after <ms>ms'` (for example `'timeout after 1000ms'`).
- Always clear the timer when a check finishes in time. No timers should be left behind after `run()` resolves.
- Check option `critical` (default `true`). Overall status:
  - `'down'` if any **critical** check is down,
  - else `'degraded'` if any non-critical check is down,
  - else `'up'`.

## L3 · Caching and flapping protection

**Caching.** Option `cacheTtlMs` (default 0, meaning no cache).

- If the last report's `timestamp` is less than `cacheTtlMs` old, `run()` returns **the same report object** without running any check.
- Calls to `run()` while a run is already in progress get the **same promise**, whatever the cache setting.
- `register` and `unregister` throw the cache away.

**Hysteresis.** Options `failureThreshold` and `successThreshold` (both default 1, must be integers of at least 1, or the constructor throws a `RangeError`).

- `rawStatus` is what the check did this time. `status` is what we report.
- The first result of a check is reported as-is.
- After that, a reported `up` check changes to `down` only after `failureThreshold` raw failures **in a row**. A reported `down` check changes to `up` only after `successThreshold` raw successes in a row.
- A raw result that agrees with the reported status resets the streak.
- The overall status uses the reported `status`, not `rawStatus`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
