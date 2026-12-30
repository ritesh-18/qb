# 057 · Load balancer strategies

**Topic:** load balancing, resilience, LLD · **Asked at:** Flipkart, Uber, Cloudflare, Amazon, Nutanix, infra and gateway teams

Implement the strategies used by nginx, HAProxy and Envoy: plain round robin, smooth weighted round robin, least connections, and a health-aware balancer that ejects failing servers and eases them back in. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 057                # your code
npm run test:solution -- 057   # the reference solution
```

---

## L1 · Round robin

```ts
const rr = new RoundRobin(['a', 'b', 'c']);
rr.pick(); // 'a'
rr.pick(); // 'b'
rr.remove('a');
rr.pick(); // 'c'  (no server skipped or repeated because of the removal)
```

- `new RoundRobin(servers: string[])`. Duplicate ids throw an `Error` containing `duplicate`.
- `pick()` returns servers in order and wraps around. With no servers, throw `NoServersError` (already defined in the starter).
- `add(id)` appends to the rotation. An existing id throws an `Error` containing `exists`.
- `remove(id): boolean`. After a removal, the next pick is the server that would have come next anyway (if it's still there). If you remove the server that was next, the one after it is picked.
- `servers()` returns a copy of the current list.

## L2 · Smooth weighted round robin and least connections

**`SmoothWeightedRoundRobin([{ id, weight }])`**, the algorithm nginx uses. Each server has a `current` value starting at 0. On every `pick()`:

1. Add each server's `weight` to its `current`, and sum the weights into `total`.
2. Pick the server with the highest `current` (on a tie, the one earliest in the list).
3. Subtract `total` from the picked server's `current`.

With weights `a: 5, b: 1, c: 1` this gives `a a b a c a a`, then repeats. Servers with weight 0 never take part. Negative or non-finite weights throw a `RangeError`. Duplicate ids throw. If no server has a positive weight, `pick()` throws `NoServersError`.

**`LeastConnections(servers: string[])`**

- `acquire(): Lease` picks the server with the fewest active requests (tie: earliest in the list), increments its count and returns `{ id, release() }`.
- `release()` decrements the count. Calling it twice must only decrement once.
- `connections(id)` returns the current count. Throw `NoServersError` from `acquire` if there are no servers.

## L3 · Health-aware: passive ejection and slow start

`new HealthAwareBalancer({ servers, failureThreshold = 3, ejectMs = 30000, slowStartMs = 0, now })` uses smooth weighted round robin over **effective** weights.

- `reportFailure(id)` / `reportSuccess(id)` are called by the proxy after each request. A success resets the failure streak.
- After `failureThreshold` failures **in a row**, the server is **ejected** until `now + ejectMs`. Reset its streak and its `current` to 0. Failures reported while it's ejected are ignored (they don't extend the ejection).
- `isEjected(id)` is true while `now() < ejectedUntil`.
- `effectiveWeight(id)`:
  - `0` while ejected.
  - During slow start (the first `slowStartMs` after the ejection ends): `weight * max(0.1, elapsed / slowStartMs)`, where `elapsed = now() - ejectedUntil`.
  - Otherwise the full `weight`.
- `pick()` runs the smooth weighted algorithm over servers with effective weight > 0. **Panic mode:** if that leaves no server, use all servers with weight > 0 at full weight instead of failing. Throw `NoServersError` only if there's truly nothing.
- Unknown ids passed to any method throw an `Error` containing `unknown`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
