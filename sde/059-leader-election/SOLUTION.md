# 059 · Leader election with leases: Solution and analysis

## Why interviewers ask this

- **"Only one node should do this" is everywhere.** Cron schedulers, Kafka partition leaders, the Kubernetes controller manager (it uses a `Lease` object for exactly this), primary databases. If two nodes both think they're leader, you get double charges, duplicate emails or corrupted data.
- **It's the cleanest way to test distributed systems thinking.** Candidates usually build "acquire a lock with a TTL" correctly. The interview is about what happens next: a GC pause, a network delay or a VM migration means a node can lose its lease without noticing. Martin Kleppmann's article "How to do distributed locking" and *Designing Data-Intensive Applications* both use this example.
- **The fix, fencing tokens, is simple once you know it.** Knowing it is a signal that you've thought about failure, not just the happy path.

**At SDE-2 level, they expect you to:** build a correct lease store with expiry and renewal, explain why a lease alone isn't enough, and describe fencing tokens and who must check them (the storage, not the client).

## The key idea

A lease is a lock with an expiry. The holder must renew it before it runs out. If the holder dies, the lease expires and someone else takes over. No one has to detect the death directly.

The problem is the holder can't tell the difference between "I'm fine" and "I was frozen for 10 seconds":

```
 time ──────────────────────────────────────────────────────────►
 node A  [acquire, token 1]──[GC pause.............]──write(999, token 1) ✗ rejected
 lease          valid ───────┤ expires
 node B                        [acquire, token 2]──write(200, token 2) ✓
 storage highest token:   1                         2              still 2
```

Node A checked "am I leader?" before the pause. After the pause it continues as if nothing happened. No check on A's side can close this gap, because the pause can happen between the check and the write. So the **storage** must check: every lease gets a token that only goes up, every write carries the token, and the storage rejects any token lower than one it has already seen.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Acquire, release, single holder | `Map<name, Lease>` plus a per-name counter. The holder re-acquiring extends its own lease. |
| L2 | Renew, expiry, takeover | `now >= expiresAt` means gone. Renew needs holder **and** token to match. No renewing after expiry. |
| L3 | Fencing | Storage keeps the highest token seen and rejects lower ones. Candidates act on their belief, and storage is the safety net. |

### Why can't an expired lease be renewed?

Between the expiry and A's renewal, anything could have happened: B could have acquired the lease (token 2), written to storage, and released it again. When A comes back, the store may show "no lease", but A's old term is over and someone else may have acted in between. If A could quietly revive token 1, it would be leader with a token that storage already considers stale, and every write would fail in confusing ways. Requiring a fresh `tryAcquire` keeps the rule simple: a new period of leadership always means a new, higher token, and an expired lease is simply gone.

### Why does renew check the token, not only the holder?

A node might restart with the same id. The old process (perhaps a zombie still running) and the new one would both pass a holder-only check. The token identifies one specific term of leadership.

### Why put the check in storage?

The client can't reliably know it's still leader at the moment the write lands. The storage sees writes in the order they actually arrive, so it's the only place that can enforce "nothing older than what I've already accepted". ZooKeeper's `zxid`, Raft's term numbers and Kafka's leader epochs are all versions of this idea.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
tryAcquire(name: string, holder: string, ttlMs: number): Lease | null {
  const current = this.live(name);                 // deletes it if expired
  if (current) {
    if (current.holder !== holder) return null;
    current.expiresAt = this.now() + ttlMs;        // holder re-acquiring = renew
    return { ...current };
  }
  const token = (this.counters.get(name) ?? 0) + 1;
  this.counters.set(name, token);
  const lease = { name, holder, token, expiresAt: this.now() + ttlMs };
  this.leases.set(name, lease);
  return { ...lease };
}

renew(name, holder, token, ttlMs): Lease | null {
  const current = this.live(name);
  if (!current || current.holder !== holder || current.token !== token) return null;
  current.expiresAt = this.now() + ttlMs;
  return { ...current };
}

// FencedStorage
write(key: string, value: unknown, token: number): void {
  if (token < this.highest) throw new StaleTokenError(token, this.highest);
  this.highest = token;
  this.data.set(key, value);
}

// Candidate
tick(): boolean {
  if (this.lease) this.lease = this.store.renew(this.opts.leaseName, this.id, this.lease.token, this.opts.ttlMs);
  if (!this.lease) this.lease = this.store.tryAcquire(this.opts.leaseName, this.id, this.opts.ttlMs);
  return this.lease !== null;
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `tryAcquire`, `renew`, `release`, `current` | O(1) | |
| `FencedStorage.write`, `read` | O(1) | |
| `Candidate.tick` | O(1) | At most one renew and one acquire. |
| Space | O(lease names + stored keys) | |

In a real system each operation is a network call to a consensus store, so the cost that matters is latency and the number of round trips per tick.

## Common mistakes

1. **Assuming the TTL protects you.** "The lease expires after 10 s, and my job finishes in 2 s" ignores pauses. Stop-the-world GC, VM live migration, a swapped-out process, or a slow disk can all freeze a process for longer than the TTL.
2. **Checking "am I leader?" right before writing and thinking that's enough.** The pause can happen between the check and the write.
3. **Using timestamps as tokens.** Clocks on different machines disagree and can jump backwards (NTP adjustments). Tokens must come from one source that only increments.
4. **Letting the holder renew an expired lease.** See "Why can't an expired lease be renewed?" above.
5. **Rejecting equal tokens in storage.** The same leader writes many times with the same token. Only lower tokens are stale.
6. **A renewal interval close to the TTL.** Renew at about a third of the TTL, so one slow or failed renewal doesn't lose the lease.
7. **Releasing a lease you don't hold.** `release` must check the holder, or a stale node can kick out the real leader.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| first caller gets the lease | Mutual exclusion and the exact lease shape. |
| different lease names are independent | Tokens are per name. |
| holder acquiring again extends | Same token, new expiry. |
| release rules | Only the holder can release (mistake 7). |
| renew needs holder and token | Both conditions checked. |
| expires exactly at expiresAt | The `>=` boundary. |
| takeover with a higher token | Old holder can't renew after takeover. |
| expired lease can't be renewed | Mistake 4, and a new token on re-acquire. |
| tokens increase after release | Tokens never repeat. |
| storage rejects lower tokens | Equal accepted (mistake 5), lower rejected, nothing changed. |
| candidates elect one leader | Ticks renew the leader and keep the follower out. |
| the GC pause scenario | The whole point: A believes it's leader and storage still refuses it. |
| resign | Fast handover with a new token. |

## How to test

```bash
cd practice/sde
npm test -- 059
npx vitest 059                  # watch mode
npx vitest run 059 -t "L2"      # one level
npm run test:solution -- 059
```

## Follow-up questions to expect

- **"Can I use Redis for this?"** A single Redis with `SET key value NX PX ttl` gives you a lease, and `INCR` can give you a token. But if that Redis fails over, an async replica may not have the latest lease, and two nodes can hold it. Redlock (locks across several Redis nodes) was criticised by Kleppmann exactly because it has no fencing token. For correctness-critical leadership, use a consensus system: etcd, ZooKeeper or Consul.
- **"What if the storage can't check tokens?"** Then you can't make it fully safe. You can reduce the risk: keep the TTL much longer than any expected pause, check leadership right before each write, and make operations idempotent so a duplicate does less harm. Be honest that it's not a guarantee.
- **"How does Kubernetes do it?"** Controllers use a `Lease` object in the API server (backed by etcd). Updates use optimistic concurrency with `resourceVersion`, so only one candidate's update succeeds. The `client-go` leader election library renews periodically and stops acting as leader if it can't renew before a deadline.
- **"How do Raft and Kafka do fencing?"** Raft has a term number that increases with each election. Followers reject messages from an older term. Kafka has leader epochs per partition, and brokers reject requests from a fenced (older) epoch. Same idea, built into the protocol.
- **"How long should the TTL be?"** Short TTL means fast failover but more false failovers during pauses and network blips. Long TTL means fewer false failovers but longer outages when the leader really dies. Typical values are 10 to 30 seconds with renewal every few seconds, and fencing to make the rare overlap harmless.
