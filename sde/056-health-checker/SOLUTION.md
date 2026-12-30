# 056 · Health check aggregator: Solution and analysis

## Why interviewers ask this

- **Health checks decide whether your service gets traffic.** Kubernetes readiness probes, AWS load balancer target checks and service meshes all call an endpoint like this. A badly written one causes outages: a slow database makes every pod "unhealthy" at once, and the load balancer removes all of them.
- **It's a compact async problem.** Parallel execution, timeouts with `Promise.race`, cleaning up timers, sharing an in-flight promise, and turning synchronous throws into rejections. These are things an SDE-2 should get right without thinking hard.
- **It leads into resilience design.** Critical vs optional dependencies, caching to protect dependencies from probe load, and hysteresis to prevent flapping are the same ideas you use in circuit breakers and load balancers.

**At SDE-2 level, they expect you to:** write L1 and L2 cleanly with no leaked timers, explain the difference between liveness and readiness, and describe what goes wrong in production when health checks are too strict or too loose.

## The key idea

```
 run()
   ├─ cached and fresh? ─────────────► return last report
   ├─ already running?  ─────────────► return the same promise
   └─ Promise.all(checks.map(runOne))
            runOne = race(check(), timeout) → raw up/down
                     → hysteresis → reported up/down
   overall = any critical down? down : any optional down? degraded : up
```

Hysteresis as a tiny state machine (failureThreshold = 3):

```
 raw:       up  down down  up  down down down
 failures:   0    1    2    0    1    2    3 → flip
 reported:  up   up   up   up   up   up  DOWN
```

One success in the middle resets the streak. That is what stops a dependency that fails one probe in five from flipping your status all day.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Parallel checks, overall status | `Promise.all` over per-check wrappers that never reject. `Promise.resolve().then(fn)` catches synchronous throws too. |
| L2 | Timeouts, critical flag | `Promise.race` with a timer that is always cleared in `finally`. Three-state overall status. |
| L3 | Cache, shared in-flight run, hysteresis | Return the same report object while fresh. One promise for concurrent callers. Per-check streak counters. |

### Why `Promise.resolve().then(fn)` and not `fn()`?

If `fn` throws synchronously, calling `fn()` directly throws before `Promise.race` even runs, and your `try` must catch it separately. Wrapping it in `.then` converts any throw into a rejected promise, so there's one path for every failure.

### Why `degraded`?

If the recommendations service is down, the checkout page can still work without recommendations. Reporting `down` would make the load balancer pull a working instance out of rotation. `degraded` tells humans and dashboards something is wrong without taking traffic away. Spring Boot Actuator and many internal platforms have the same idea under different names.

### Why cache and share in-flight runs?

A Kubernetes cluster may probe each pod every few seconds, and you might have a load balancer and a monitoring system probing as well. Without caching, each probe runs a database query. Sharing the in-flight promise also means 10 simultaneous probes produce one set of checks, not 10.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
run(): Promise<HealthReport> {
  if (this.lastReport && this.now() - this.lastReport.timestamp < this.cacheTtlMs) return Promise.resolve(this.lastReport);
  if (!this.inFlight) this.inFlight = this.runAll().finally(() => { this.inFlight = null; });
  return this.inFlight;
}

private async runOne(c: Registered): Promise<CheckResult> {
  const start = this.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let raw: CheckStatus, error: string | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new TimeoutError(`timeout after ${c.timeoutMs}ms`)), c.timeoutMs);
    });
    await Promise.race([Promise.resolve().then(c.fn), timeout]);
    raw = 'up';
  } catch (err) {
    raw = 'down';
    error = err instanceof Error ? err.message : String(err);
  } finally {
    clearTimeout(timer);                     // no leaked timers
  }
  const status = this.applyHysteresis(c, raw);
  return { status, rawStatus: raw, critical: c.critical, durationMs: this.now() - start, ...(error !== undefined && { error }) };
}

private applyHysteresis(c: Registered, raw: CheckStatus): CheckStatus {
  if (c.reported === undefined) return (c.reported = raw);
  if (raw === c.reported) { c.failures = 0; c.successes = 0; }
  else if (raw === 'down') { if (++c.failures >= this.failureThreshold) { c.reported = 'down'; c.failures = 0; } }
  else { if (++c.successes >= this.successThreshold) { c.reported = 'up'; c.successes = 0; } }
  return c.reported;
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `register`, `unregister` | O(1) | |
| `run` (cache hit) | O(1) | |
| `run` (miss) | O(n) work, wall time = slowest check, capped by its timeout | n = number of checks, all in parallel. |
| Space | O(n) | One report plus a few counters per check. |

## Common mistakes

1. **Running checks one after another.** Five checks of 1 second each make a 5-second health endpoint, which then times out at the load balancer.
2. **Not clearing the timeout timer.** Every probe leaves a timer behind. In tests this shows up as hanging processes; in production as wasted work and, with long timeouts, memory growth.
3. **Letting a synchronous throw escape.** One bad check crashes `run()` instead of being reported as down.
4. **Checking downstream services in a liveness probe.** If the database is down and liveness fails, Kubernetes restarts every pod, which doesn't fix the database and adds a restart storm. Liveness should check only the process itself. Dependency checks belong in readiness.
5. **No hysteresis.** One dropped packet removes an instance from the load balancer, the next probe adds it back, and connections are churned for nothing.
6. **Treating every dependency as critical.** An optional feature's outage then takes the whole service out of rotation.
7. **No caching under heavy probing.** Health checks become a noticeable share of database load.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| all passing checks give status up | Basic shape of the report. |
| rejecting or throwing check is down | Async and sync failures both handled (mistake 3). |
| runs checks in parallel | Completes after 300 ms of fake time, not 400 (mistake 1). Durations come from the clock. |
| no checks, duplicates, unregister | Edge cases of the registry. |
| timeout error | Exact message and duration at the timeout. |
| uses defaultTimeoutMs | Default vs per-check timeout. |
| degraded vs down | Three-state overall status. |
| clears the timeout timer | `vi.getTimerCount()` is 0 afterwards (mistake 2). |
| returns the cached report | Same object while fresh, re-runs exactly at the TTL. |
| concurrent runs share one execution | One call to the check for two `run()` calls. |
| failureThreshold / reset / successThreshold | The hysteresis state machine, including the streak reset (mistake 5). |

## How to test

```bash
cd practice/sde
npm test -- 056
npx vitest 056                  # watch mode
npx vitest run 056 -t "L2"      # one level
npm run test:solution -- 056
```

## Follow-up questions to expect

- **"Liveness vs readiness vs startup probes?"** Liveness: is the process stuck? Failing it restarts the container. Readiness: should this instance get traffic right now? Failing it removes the pod from the Service but doesn't restart it. Startup: give slow-starting apps time before liveness begins. This aggregator is a readiness check.
- **"The database is down for all 50 pods. What happens?"** If the database is critical, all 50 become not-ready and the service returns errors from the load balancer instead of from your app. Sometimes that's right. Often it's better to stay ready and serve degraded responses or clear errors, so think about which dependencies truly make the instance useless. Some load balancers (Envoy's panic threshold) route to all hosts anyway if too many are unhealthy.
- **"Should the health endpoint run checks on request, or in the background?"** Background checks on a timer make the endpoint instant and decouple probe frequency from dependency load. The cost is staleness up to the interval. The cache here is a middle ground.
- **"How do you expose details safely?"** Return only the overall status to the public internet, and the per-check details on an internal port or to authenticated callers. Error messages can leak hostnames and versions.
- **"How is this different from a circuit breaker?"** A health check reports state to others (load balancers, dashboards). A circuit breaker protects the caller by failing fast when a dependency is unhealthy. They share ideas (thresholds, recovery after N successes) and are often used together.
