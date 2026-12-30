# 058 · Service discovery registry

**Topic:** microservices, service discovery, TTL leases · **Asked at:** Swiggy, Ola, Netflix, HashiCorp, Amazon, platform teams running Kubernetes or Consul

Build a small version of Consul, Eureka or etcd-based discovery: services register their instances, keep them alive with heartbeats, and clients look up healthy instances, watch for changes, and prefer their own availability zone. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 058                # your code
npm run test:solution -- 058   # the reference solution
```

---

## L1 · Register, deregister, lookup

```ts
const reg = new ServiceRegistry({ now: () => Date.now() });
reg.register({ service: 'payments', id: 'p-1', host: '10.0.0.5', port: 8080, zone: 'ap-south-1a' });
reg.register({ service: 'payments', id: 'p-2', host: '10.0.0.6', port: 8080 });
reg.lookup('payments');           // [p-1, p-2]
reg.deregister('payments', 'p-1'); // true
```

- `register(input): Instance` adds or replaces an instance and returns it with `registeredAt` and `lastHeartbeat` set to `now()`.
  - Re-registering an existing `(service, id)` replaces its fields, **keeps** the original `registeredAt`, and sets `lastHeartbeat` to `now()`.
  - `port` must be an integer from 1 to 65535, or throw a `RangeError`. An empty `service`, `id` or `host` throws an `Error` containing `required`.
- `deregister(service, id): boolean`.
- `lookup(service): Instance[]` returns instances sorted by `id`, or `[]` for an unknown service.
- `serviceNames(): string[]` returns services that have at least one instance, sorted.
- Everything you return must be a **copy** (including `metadata`), so callers can't change the registry by editing results.

## L2 · Heartbeats with TTL expiry

- Constructor option `ttlMs` (default `Infinity`, which means instances never expire). It must be greater than 0.
- An instance is **expired** when `now() - lastHeartbeat >= ttlMs`.
- `heartbeat(service, id): boolean` sets `lastHeartbeat = now()` and returns `true`. For an unknown **or expired** instance it returns `false`; the instance must register again (as a new instance, with a new `registeredAt`).
- Expired instances never appear in `lookup` or `serviceNames`. Remove them lazily whenever you touch their service (`register`, `deregister`, `lookup`, `heartbeat`).
- `sweep(): Instance[]` removes all expired instances in every service and returns them.

## L3 · Watches and zone-aware lookup

**Watches.** `watch(service, listener): () => void` subscribes to one service and returns an unsubscribe function. The listener gets `{ type, instance, reason? }`:

- `'added'` for a new instance.
- `'updated'` when a re-registration changes `host`, `port`, `zone` or `metadata`. Re-registering with identical values sends **no** event.
- `'removed'` with `reason: 'deregistered'` or `reason: 'expired'`. Each removal produces exactly one event, whichever operation notices it first.
- A listener that throws must not stop other listeners. Pass its error to the `onListenerError` option if given.

**Zone-aware lookup.** `lookup(service, { zone })`:

- Return only the instances in `zone` if there are at least `minPerZone` of them (constructor option, default 1).
- Otherwise return all instances (so callers in a thin or empty zone still get answers).

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
