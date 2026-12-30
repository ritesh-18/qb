# 059 · Leader election with leases

**Topic:** distributed systems, leases, fencing tokens · **Asked at:** Google, Amazon, Confluent, Rubrik, Zerodha, infra and database teams

Many systems need exactly one node doing a job: running the cron scheduler, owning a Kafka partition, being the primary database. Build lease-based leader election, then make it safe against the classic failure: a leader that was paused, lost its lease without knowing, and wakes up still acting as leader. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 059                # your code
npm run test:solution -- 059   # the reference solution
```

---

## L1 · Acquire a lease with a TTL, single leader

```ts
const store = new LeaseStore({ now: () => Date.now() });
store.tryAcquire('scheduler', 'node-a', 5000); // { name, holder: 'node-a', token: 1, expiresAt: now + 5000 }
store.tryAcquire('scheduler', 'node-b', 5000); // null: node-a holds it
```

`LeaseStore` stands in for etcd, ZooKeeper or a database table with conditional writes. It takes an injected clock.

- `tryAcquire(name, holder, ttlMs): Lease | null`
  - No live lease for `name`: create one with `expiresAt = now + ttlMs` and a new `token` (see below), and return it.
  - A live lease held by **someone else**: return `null`.
  - A live lease held by **the same holder**: extend it to `now + ttlMs`, keep the same token, and return it.
  - `ttlMs` must be a positive finite number, or throw a `RangeError`.
- Tokens are per lease name and start at 1. Every **new** lease for a name gets the previous highest token + 1.
- `release(name, holder): boolean` deletes the live lease only if `holder` holds it.
- `current(name): Lease | null` returns the live lease or `null`.
- Return copies: editing a returned lease must not change the store.

## L2 · Renew, expiry, takeover with fencing tokens

- A lease is **expired** when `now() >= expiresAt`. Expired leases behave as if they don't exist.
- `renew(name, holder, token, ttlMs): Lease | null` extends the lease to `now + ttlMs` only if the live lease has **both** this holder and this token. Otherwise return `null`.
- Once a lease has expired, it **can't be renewed**, even if nobody else took it. The old holder must call `tryAcquire` again, which gives a new, higher token.
- Tokens never go down or repeat for a name, including after `release`.

## L3 · Stale leaders rejected by storage

**`FencedStorage`** is the resource the leader protects (a database, a file store).

- `write(key, value, token)` remembers the highest token it has ever seen. A write with a token **lower** than that throws `StaleTokenError` and changes nothing. Equal or higher tokens are accepted (and update the highest). A token that isn't a positive integer throws a `RangeError`.
- `read(key)` and `highestToken()`.

**`Candidate(id, store, { leaseName, ttlMs })`** is one node taking part in the election.

- `tick(): boolean` is called on a timer. If the candidate thinks it's the leader, it tries `renew`. If it isn't (or the renew failed), it tries `tryAcquire`. Returns whether it's now leader.
- `isLeader()` returns what the candidate **believes**, based on its last tick. It does not look at the clock. (A paused process can't know time has passed until it runs again.)
- `token()` returns its current token or `null`.
- `resign()` releases the lease and becomes a follower.
- `write(storage, key, value)` throws `NotLeaderError` if it doesn't believe it's leader. Otherwise it writes with its token.

The test that matters: node A is leader, gets paused past its TTL, node B takes over and writes, then A wakes up and tries to write. Storage must refuse A's write.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
