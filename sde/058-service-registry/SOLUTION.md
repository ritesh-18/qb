# 058 · Service discovery registry: Solution and analysis

## Why interviewers ask this

- **Microservices need to find each other.** IP addresses change on every deploy and every autoscaling event. Netflix built Eureka for this, HashiCorp built Consul, and Kubernetes does it with endpoints stored in etcd. Interviewers want to know you understand how a service finds a healthy instance of another service.
- **It tests failure detection with leases.** A crashed instance can't deregister itself. The registry has to notice silence, which means heartbeats and TTLs, and that brings in clocks, false positives and timing trade-offs.
- **It tests the observer pattern in a real setting.** Clients don't want to poll the registry every second. Watches push changes, and getting them right (one event per change, no event for no-op updates, isolated listeners) is a correctness exercise.

**At SDE-2 level, they expect you to:** implement the in-memory registry cleanly, explain TTL-based expiry and why lazy expiry is fine, and discuss the trade-offs of client-side vs server-side discovery and zone-aware routing.

## The key idea

```
 Map<service, Map<id, Instance>>

 payments ─┬─ p-1  10.0.0.5:8080  zone a  lastHeartbeat 4500
           └─ p-2  10.0.0.6:8080  zone b  lastHeartbeat 3100   ← expired if now - 3100 >= ttl

 instance ──heartbeat every ttl/3──► registry
 client   ──lookup / watch─────────► registry ──► [healthy instances]
```

An instance's registration is a **lease**: it stays valid only as long as the instance keeps renewing it. If the process crashes, the network breaks, or the machine dies, the heartbeats stop and the lease runs out. The registry never needs to know which of those happened.

Expiry is **lazy**: we don't run a timer per instance. Any operation on a service first purges its expired instances (and emits `removed` events), and `sweep()` exists for a periodic background pass. That keeps the code deterministic and testable with an injected clock.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Register, deregister, lookup | Nested maps. Copies on the way out. Re-register keeps `registeredAt`. |
| L2 | Heartbeats and TTL | `now - lastHeartbeat >= ttl` means expired. Lazy purge per service plus `sweep()`. Expired instances must re-register. |
| L3 | Watches and zones | All removals go through one place that emits exactly one event. Zone filter with a minimum-size fallback. |

### Why must an expired instance register again?

If a heartbeat could revive an expired instance, a client might have already been told it's gone (a `removed` event) and then never hear that it's back. Forcing a fresh `register` means the client gets an `added` event, so the watch stream stays consistent. Eureka and Consul behave similarly: an instance whose lease expired must register again.

### Why the zone fallback?

Calls within an availability zone are faster and, on AWS and GCP, cross-zone traffic costs money. So prefer the local zone. But if the local zone has one instance left (or none), sending all of that zone's traffic there would overload it. `minPerZone` says "only stay local if there's enough capacity here". Envoy's zone-aware routing makes a similar decision based on relative capacity in each zone.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
register(input: InstanceInput): Instance {
  // ...validate...
  this.purge(input.service);
  const existing = instances.get(input.id);
  const instance = { ...input, registeredAt: existing?.registeredAt ?? now, lastHeartbeat: now };
  instances.set(input.id, instance);
  if (!existing) this.emit(service, { type: 'added', instance: copy(instance) });
  else if (!sameEndpoint(existing, input)) this.emit(service, { type: 'updated', instance: copy(instance) });
  return copy(instance);
}

private purge(service: string): Instance[] {
  const now = this.now();
  for (const [id, inst] of instances) {
    if (now - inst.lastHeartbeat >= this.ttlMs) { instances.delete(id); removed.push(copy(inst)); }
  }
  if (instances.size === 0) this.services.delete(service);
  for (const inst of removed) this.emit(service, { type: 'removed', instance: inst, reason: 'expired' });
  return removed;
}

lookup(service: string, opts: LookupOptions = {}): Instance[] {
  this.purge(service);
  const all = [...(this.services.get(service)?.values() ?? [])].sort(byId);
  if (opts.zone !== undefined) {
    const local = all.filter((i) => i.zone === opts.zone);
    if (local.length >= this.minPerZone) return local.map(copy);
  }
  return all.map(copy);
}
```

Because an expired instance is deleted the moment it's noticed, a later `sweep()` can't find it again, so there's never a second `removed` event.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `register`, `deregister`, `heartbeat` | O(k) | k = instances of that service, because of the purge. O(1) without it. |
| `lookup` | O(k log k) | Purge, sort and copy. |
| `sweep` | O(total instances) | |
| `watch` | O(1) | |
| Space | O(instances + watchers) | |

To make purges cheaper at scale, keep a min-heap (or a timer wheel) ordered by `lastHeartbeat + ttl` and only look at the front.

## Common mistakes

1. **Returning internal objects.** A caller that sorts or edits the result changes the registry for everyone.
2. **Resetting `registeredAt` on re-registration.** It's useful for "how long has this instance been up", and the tests check it's preserved.
3. **Letting a heartbeat revive an expired instance.** Watchers get a `removed` event and never an `added`, so their view drifts from reality.
4. **Emitting `removed` twice** (once on lookup, again on sweep). Watchers that count instances go wrong.
5. **Emitting `updated` on every re-registration.** Many clients re-register periodically as a heartbeat. Every watcher would get a flood of meaningless events.
6. **TTL shorter than about three heartbeat intervals.** One delayed heartbeat (a GC pause, a slow network) then removes a healthy instance. Consul and Eureka defaults leave room for missed heartbeats.
7. **Strict zone affinity with no fallback.** A zone with one surviving instance gets all of that zone's traffic and falls over.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| registers and looks up sorted by id | Basic behaviour and timestamps. |
| re-registering keeps registeredAt | Mistake 2. |
| deregister and serviceNames | Removal and empty services disappearing. |
| returns copies | Mistake 1, including nested `metadata`. |
| validates input | Port range and required fields. |
| instances expire at ttlMs | The `>=` boundary with a fake clock. |
| heartbeats keep an instance alive | Renewal updates `lastHeartbeat`. |
| heartbeat for expired instance returns false | Mistake 3, and a fresh `registeredAt` after re-registering. |
| sweep across services | Global cleanup and return value. |
| watchers get added/updated/removed | Event types, no event for identical re-registration (mistake 5), per-service isolation. |
| expiry produces one removed event | Reason `expired`, and no duplicate from `sweep` (mistake 4). |
| unsubscribe and throwing watchers | Listener isolation. |
| zone-aware lookup / fallback | Local zone preference and `minPerZone` (mistake 7). |

## How to test

```bash
cd practice/sde
npm test -- 058
npx vitest 058                  # watch mode
npx vitest run 058 -t "L2"      # one level
npm run test:solution -- 058
```

## Follow-up questions to expect

- **"The registry is a single point of failure."** Run it as a replicated cluster. Consul and etcd use Raft for strongly consistent replication. Eureka chose availability instead: peers replicate asynchronously and clients cache the last known list, so discovery keeps working during a partition even if it's a bit stale. Say which trade-off you'd pick and why.
- **"Client-side or server-side discovery?"** Client-side: the client looks up instances and balances itself (Eureka with Ribbon, gRPC with xDS). Fewer hops, but every client needs the library. Server-side: clients call a stable name and a load balancer or proxy resolves it (Kubernetes Services, AWS ALB, a service mesh). Simpler clients, one more hop.
- **"How do watches work across the network?"** Long polling (Consul blocking queries with an index), streaming (etcd watch over gRPC), or server-sent events. Each event carries a revision number, so a client that reconnects can say "send me everything after revision 1042".
- **"What about a network partition where the instance is fine but can't reach the registry?"** It gets removed even though it's healthy. Eureka has a "self-preservation" mode: if too many instances miss heartbeats at once, it assumes the problem is the network and stops expiring them. That trades stale entries for not wiping out the whole registry.
- **"How do you deregister cleanly on deploy?"** On `SIGTERM`, deregister first, wait for clients to notice (a few seconds, or a watch round trip), finish in-flight requests, then exit. Otherwise clients keep sending traffic to a process that's shutting down.
