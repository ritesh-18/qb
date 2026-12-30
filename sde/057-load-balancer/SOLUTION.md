# 057 · Load balancer strategies: Solution and analysis

## Why interviewers ask this

- **Every request you've ever served went through one.** nginx, HAProxy, Envoy, AWS ALB and client-side libraries like gRPC's all implement these strategies. Knowing how they behave explains real incidents: one slow pod getting hammered, a restarted pod falling over under a flood of traffic, a cluster where every host is "unhealthy".
- **It's a good LLD problem.** Several strategies share an interface (`pick()`), so it tests clean class design. Smooth weighted round robin is a neat algorithm that most people haven't seen, which shows how you reason from a spec.
- **It connects to resilience.** Passive health checks (outlier detection), panic thresholds and slow start are what keep a fleet stable when parts of it fail.

**At SDE-2 level, they expect you to:** implement round robin and least connections without off-by-one bugs, follow the smooth weighted spec correctly, and explain when you'd choose each strategy. For L3, explain why ejection and slow start exist and what panic mode protects against.

## The key idea

**Naive weighted round robin** for `a:5, b:1, c:1` sends `a a a a a b c`: five requests in a row to `a`. **Smooth** weighted round robin interleaves them:

```
 pick   current before (+weight)   chosen   after (−total=7)
  1     a 5   b 1   c 1             a        a −2  b 1   c 1
  2     a 3   b 2   c 2             a        a −4  b 2   c 2
  3     a 1   b 3   c 3             b        a 1   b −4  c 3
  4     a 6   b −3  c 4             a        a −1  b −3  c 4
  5     a 4   b −2  c 5             c        a 4   b −2  c −2
  6     a 9   b −1  c −1            a        a 2   b −1  c −1
  7     a 7   b 0   c 0             a        a 0   b 0   c 0   ← back to the start
```

Each server's `current` grows at the rate of its weight, and picking a server "pays back" the total. Over one full cycle every server is picked exactly `weight` times, and picks are spread out.

**Health-aware** balancing changes the weights over time:

```
 weight
  10 ┤████████                              ████████████
     │        │ ejected (0) │ slow start    ╱
   1 ┤        │             │ ───────────╱
   0 ┤        └─────────────┘
       failures≥N      ejectMs     slowStartMs
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Round robin with add/remove | Index pointer, adjusted when an earlier server is removed. |
| L2 | Smooth WRR, least connections | Per-server `current` counter. Leases with an idempotent `release`. |
| L3 | Ejection, slow start, panic | Effective weight computed at pick time from the clock. Panic mode uses all servers rather than failing. |

### Why leases instead of `release(id)`?

With `release(id)`, a bug that releases twice drives the count negative, and that server then looks idle and gets flooded. A lease object can remember it was released and ignore the second call. It also makes it hard to release a server you never acquired.

### Why slow start?

A server that just came back (or just started) has cold caches, an un-warmed JIT and empty connection pools. If it immediately gets its full share, its latency spikes and it can fail again, which ejects it again. Ramping its weight up over a short period lets it warm up. Envoy and AWS ALB both offer slow start for this reason.

### Why panic mode?

If a bad deploy of a shared dependency makes every server fail health checks, a strict balancer would reject 100% of requests. Often some requests would still succeed. Envoy's "panic threshold" (by default when fewer than half of hosts are healthy) ignores health and spreads traffic across all hosts. Failing some requests is better than failing all of them.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// RoundRobin.remove: keep pointing at the same next server
const i = this.list.indexOf(id);
this.list.splice(i, 1);
if (i < this.next) this.next--;

// Smooth weighted round robin
pick(): string {
  let total = 0, best = null;
  for (const s of this.servers) {
    if (s.weight <= 0) continue;
    s.current += s.weight;
    total += s.weight;
    if (!best || s.current > best.current) best = s;   // strict >: earliest wins ties
  }
  if (!best) throw new NoServersError();
  best.current -= total;
  return best.id;
}

// HealthAwareBalancer
effectiveWeight(id: string): number {
  const s = this.get(id), now = this.now();
  if (now < s.ejectedUntil) return 0;
  if (this.slowStartMs > 0 && s.ejectedUntil > 0) {
    const elapsed = now - s.ejectedUntil;
    if (elapsed < this.slowStartMs) return s.weight * Math.max(0.1, elapsed / this.slowStartMs);
  }
  return s.weight;
}

reportFailure(id: string): void {
  const s = this.get(id);
  if (this.now() < s.ejectedUntil) return;
  if (++s.failures >= this.failureThreshold) { s.failures = 0; s.current = 0; s.ejectedUntil = this.now() + this.ejectMs; }
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `RoundRobin.pick` | O(1) | |
| `RoundRobin.remove` | O(n) | `indexOf` and `splice`. Fine for server lists. |
| `SmoothWeightedRoundRobin.pick` | O(n) | n = servers. Real proxies do the same for small pools. |
| `LeastConnections.acquire` | O(n) | A min-heap gives O(log n), but counts change on release too, so a heap needs decrease-key. |
| `HealthAwareBalancer.pick` | O(n) | |
| Space | O(n) | |

## Common mistakes

1. **Not adjusting the pointer on removal.** Removing an earlier server shifts the array, so the balancer silently skips a server.
2. **Expanding weights into a list** (`[a, a, a, a, a, b, c]`) and round-robining over it. This gives bursts, and with large weights it uses a lot of memory.
3. **Using random selection by weight** when the question asks for round robin. Random is fine statistically but not deterministic, so short-term distribution can be very uneven.
4. **Letting connection counts go negative** through double release.
5. **Ejecting on a single failure.** One timeout removes a healthy server. Use consecutive failures, or a failure rate over a window.
6. **Bringing a server back at full weight.** It falls over again under the sudden load (see slow start).
7. **Throwing when every server is unhealthy.** That turns a partial outage into a total one.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| cycles through servers in order | Basic round robin with wrap-around. |
| removing a server keeps the rotation | Mistake 1, including removing an earlier server. |
| removing the last position wraps | Pointer at the end after removal. |
| add and duplicates | List management and validation. |
| nginx smooth sequence for 5:1:1 | Exact algorithm, ties included, and that it repeats. |
| distributes exactly by weight, without bursts | Correct proportions and no `aaa` run (mistake 2). Zero weight never picked. |
| least connections | Picks the least loaded server and follows releases. |
| release is idempotent | Mistake 4. |
| ejection and return | Consecutive failures, ejection window boundary, traffic resumes. |
| a success resets the streak | Mistake 5. |
| slow start ramps traffic | Exact effective weights at 0%, 50% and 100% of the ramp, and exact pick counts. |
| panic mode | Mistake 7. |
| failures while ejected | The ejection isn't extended by late failures. |

## How to test

```bash
cd practice/sde
npm test -- 057
npx vitest 057                  # watch mode
npx vitest run 057 -t "L2"      # one level
npm run test:solution -- 057
```

## Follow-up questions to expect

- **"Least connections vs round robin: when?"** Round robin is fine when requests cost about the same. Least connections adapts when some requests are long (file uploads, websockets, slow queries), because busy servers get fewer new requests. Least-response-time or EWMA-based balancing (used by Finagle and Linkerd) goes further and accounts for latency.
- **"Least connections with 100 load balancer instances?"** Each balancer only sees its own connections, so they all pick the same "idle" server at once. **Power of two choices** helps: pick two servers at random and send to the less loaded one. It's cheap, needs no global state and avoids herding. Envoy's default `LEAST_REQUEST` works this way.
- **"How is passive health checking different from active?"** Active checks send probe requests on a timer (see question 056). Passive checks (outlier detection) watch real traffic. Passive reacts to real failures fast, active can find a dead server that's getting no traffic. Production systems use both.
- **"Should the ejection time grow?"** Yes. Envoy multiplies the base ejection time by the number of times the host has been ejected, so a server that keeps failing stays out longer. Also cap how many hosts can be ejected at once (`max_ejection_percent`) so a bad check can't empty the pool.
- **"Sticky sessions?"** Hash a session id or user id to a server (consistent hashing, see the consistent hashing question) so the same user hits the same server. This helps local caches but fights with even balancing and makes deploys harder. Prefer storing session state outside the server.
