# 063 · Quorum Reads/Writes

**Topic:** replication, consistency, Dynamo-style storage · **Asked at:** infra and storage teams (Amazon, Uber, Flipkart, Atlassian), and as a deep-dive in system design rounds

Simulate a key-value store replicated on N nodes, where a write must be acknowledged by W replicas and a read asks R replicas. Then add read repair, and finally a sloppy quorum with hinted handoff. Everything runs in memory: "down" is just a flag. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 063                # your code
npm run test:solution -- 063   # the reference solution
```

---

## L1 · N, W and R with versions

```ts
const s = new QuorumStore({ n: 3, w: 2, r: 2 });
s.put('user:1', 'Asha');      // 1 (the version)
s.get('user:1');              // { value: 'Asha', version: 1 }
s.down(2);                    // replica 2 stops responding
s.isStrong;                   // true, because r + w > n
```

- Replicas are numbered `0 .. n-1`. All start **up**. `down(id)` and `up(id)` toggle them. An unknown id throws a `RangeError`.
- The constructor throws a `RangeError` unless `n >= 1`, `1 <= w <= n` and `1 <= r <= n` (all integers).
- `put(key, value): number` gets a new version from a store-wide counter (1, 2, 3, ...). It writes `{ value, version }` to **every up replica**, counting one ack per replica. A replica only accepts a version higher than the one it holds. If acks `< w`, throw a `QuorumError`. The replicas that accepted the write **keep it** (there's no rollback). Otherwise return the version.
- `get(key, { prefer? })` contacts the **first `r` up replicas** in this order: the ids in `prefer` first (in that order), then the remaining replicas by index. If fewer than `r` replicas are up, throw a `QuorumError`. Return a copy of the entry with the **highest version** among the contacted replicas, or `undefined` if none has the key.
- `peek(id, key)` returns what one replica holds, ignoring up/down. Use it to inspect state.
- `isStrong` is `r + w > n`.

## L2 · Read repair

- After `get` finds the newest entry, write it to every **contacted** replica that is missing the key or holds an older version. Don't touch replicas that weren't contacted.
- `stats().readRepairs` counts how many replica updates read repair has made in total.

## L3 · Sloppy quorum and hinted handoff

- New options: `sloppy` (default `false`) and `spares` (default `0`). Spare nodes have ids `n .. n + spares - 1`. You can `down` and `up` them too.
- In sloppy mode, during `put`, for each **down** home replica (in index order), pick the first **up** spare not already used for this write. That spare stores a **hint** `{ target, key, entry }` and the hint counts as one ack. If there's no free spare, there's no ack.
- Whenever any node comes back with `up(id)`, every up spare delivers its hints whose target is up. Delivery follows the normal rule: it never overwrites a newer version. Delivered hints are removed. Hints for targets that are still down stay where they are.
- `hintsPending()` returns the number of undelivered hints. `stats().hintsDelivered` counts delivered hints.
- Reads only use home replicas. Hints never count towards a read quorum.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
