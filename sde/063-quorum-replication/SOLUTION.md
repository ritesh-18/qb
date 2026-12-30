# 063 · Quorum Reads/Writes: Solution and analysis

## Why interviewers ask this

- **It's the core of leaderless replication.** Amazon's Dynamo paper, Cassandra, Riak and ScyllaDB all let you pick N, W and R. Cassandra's `QUORUM`, `ONE` and `ALL` consistency levels are exactly this knob.
- **It tests whether you can reason about consistency, not just recite CAP.** Why does `R + W > N` give you the latest write? What happens to a write that fails the quorum? Why can a "successful" sloppy write still be invisible to a quorum read?
- **It brings in the repair mechanisms** that make eventual consistency actually converge: read repair, hinted handoff, and anti-entropy with Merkle trees (question 062).

**At SDE-2 level, they expect you to:** explain the overlap argument for `R + W > N`, implement L1 and L2 cleanly, and describe the trade-offs of L3 even if you don't finish coding it. You should also know that "strong" here still has holes (see the follow-ups).

## The key idea

If every write reaches W replicas and every read asks R replicas, and `R + W > N`, then any read set and any write set **must share at least one replica**. That shared replica has the latest version, so picking the highest version wins.

```
N = 3, W = 2, R = 2

write v2 →  [ r0 ✓ ] [ r1 ✓ ] [ r2 ✗ down ]
read     →           [ r1   ] [ r2       ]
                        ▲
                 overlap: r1 has v2, r2 has v1 → answer v2
```

With `N = 3, W = 1, R = 1` there's no guaranteed overlap, so you can read from the one replica that missed the write. The test `a weak quorum can return a stale value` shows exactly this.

**Versions** decide which copy is newest. This simulation uses one store-wide counter, which is like having a single coordinator. Real systems use vector clocks (question 060) or timestamps, and that's where conflicts come in.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | N/W/R, versions | Each replica is a `Map<key, {value, version}>` with an `up` flag. Write to all up replicas and count acks. Read the first R up replicas and take the highest version. No rollback on a failed write. |
| L2 | Read repair | After a read, push the newest entry to contacted replicas that are behind. Cheap, because you already have the data in hand. |
| L3 | Sloppy quorum, hinted handoff | Spare nodes accept writes on behalf of down replicas and keep them as hints. Hints are delivered when the target comes back. Delivery uses the same "only newer versions" rule, so a late hint can't clobber fresh data. |

### Why no rollback on a failed write?

Rolling back would need a second round of messages to replicas that may now be unreachable, and the rollback itself could fail. Dynamo-style systems simply report the failure and leave the partial write in place. It may later spread through read repair. That's why a failed write in Cassandra means "unknown outcome", not "didn't happen". The test `fails a write with too few acks, but keeps the partial write` pins this down. Clients should retry with the same idempotency key (question 011).

### Why does the version check on every write matter?

Hints and read repairs arrive late and out of order. If a replica blindly accepted whatever arrived, an old hint would overwrite newer data. With "accept only higher versions", every path (normal write, repair, handoff) is safe to apply in any order. The test `a late hint never overwrites newer data` covers this.

### Sloppy quorum: availability at a cost

A sloppy quorum counts acks from *any* healthy nodes, not just the key's home replicas. Writes keep succeeding during a partition, which is what Amazon wanted for the shopping cart. The cost: a quorum read from home replicas might not see that write until hints are delivered. So `R + W > N` no longer guarantees you read your write. The test `hints do not count towards read quorums` shows the read side.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
put(key: string, value: V): number {
  const entry = { value, version: ++this.clock };
  let acks = 0;
  const usedSpares = new Set<number>();
  for (let i = 0; i < this.n; i++) {
    const node = this.nodes[i]!;
    if (node.up) { this.apply(node, key, entry); acks++; }
    else if (this.sloppy) {
      const spare = this.findSpare(usedSpares);
      if (spare !== undefined) { usedSpares.add(spare); this.nodes[spare]!.hints.push({ target: i, key, entry }); acks++; }
    }
  }
  if (acks < this.w) throw new QuorumError(`write got ${acks} acks, needed ${this.w}`);
  return entry.version;
}

get(key: string, opts?: { prefer?: number[] }) {
  const contacted = this.readOrder(opts?.prefer ?? []).filter((i) => this.nodes[i]!.up).slice(0, this.r);
  if (contacted.length < this.r) throw new QuorumError('...');
  // pick the newest, then read-repair the contacted replicas that are behind
}

private apply(node: Node<V>, key: string, entry: Versioned<V>): void {
  const current = node.data.get(key);
  if (!current || current.version < entry.version) node.data.set(key, entry);
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `put` | O(N + S) | S = spares. Real systems send in parallel and wait for the first W acks. |
| `get` | O(N) | O(R) replicas contacted, plus building the order. |
| `up(id)` | O(total hints) | Every spare scans its hints. Fine for a simulation; real systems index hints by target. |
| Space | O(N × keys + hints) | |

## Common mistakes

1. **Writing to only W replicas.** The coordinator sends to all N and *waits* for W acks. The others still get the write. Writing to exactly W leaves replicas stale for no reason.
2. **Reading from "any R" without choosing the highest version.** The overlap argument only works if you compare versions.
3. **Rolling back partial writes**, or treating a failed write as "nothing happened".
4. **Repairing replicas you didn't contact.** That's anti-entropy, not read repair, and it costs extra network calls on the read path.
5. **Applying hints or repairs without a version check**, so an old value overwrites a new one.
6. **Counting hints towards read quorums**, which hides the main trade-off of sloppy quorums.
7. **Thinking `R + W > N` gives linearizability.** It doesn't (see follow-ups).

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| writes and reads back with increasing versions | The basic contract and the version counter. |
| reports whether R + W > N | The overlap rule. |
| fails a write with too few acks, keeps the partial write | No rollback (mistake 3). |
| fails a read when fewer than R are up | Reads need a quorum too. |
| a weak quorum can return a stale value | Shows *why* the rule matters. |
| a strong quorum always overlaps | The overlap argument in action (mistake 2). |
| read repair tests | Only contacted replicas, missing keys count, no double repair (mistake 4). |
| sloppy vs strict | The availability gain. |
| hands hints back / down spare | The handoff mechanics. |
| a late hint never overwrites newer data | Mistake 5. |
| hints do not count towards read quorums | Mistake 6. |

## How to test

```bash
cd practice/sde
npm test -- 063
npx vitest 063                  # watch mode
npx vitest run 063 -t "L2"      # one level
npm run test:solution -- 063
```

## Follow-up questions to expect

- **"Is R + W > N linearizable?"** No. A read can overlap a write that's still in progress and see the new value, and a later read may hit replicas that haven't got it yet and see the old one. Read repair done synchronously before returning helps. Also, with timestamps instead of a single counter, clock skew can make a later write lose. Strong consistency needs consensus (Raft, Paxos).
- **"Two clients write the same key at the same time on different coordinators. What happens?"** With a single counter, that can't happen here. In reality you get two concurrent versions. Cassandra uses last-write-wins by timestamp, which silently drops one. Dynamo and Riak keep both as siblings (detected with vector clocks) and let the application merge them, or use CRDTs (question 061).
- **"How do you choose N, W and R?"** N = 3 is the usual default. W = R = 2 (quorum) balances read and write latency. W = 1 gives fast writes for logging-style data where losing a little is fine. R = 1, W = N gives fast reads but writes fail if any replica is down. Many teams use `LOCAL_QUORUM` in Cassandra to stay inside one data centre.
- **"Hints pile up because a node is down for days. Then what?"** Hints are usually kept for a limited time (Cassandra's default hint window is 3 hours). After that, the node must be repaired by anti-entropy: replicas compare Merkle trees (question 062) and stream only the differing ranges.
- **"What about deletes?"** You can't just remove the key, because a stale replica would bring it back through read repair. You write a **tombstone**, a versioned "deleted" marker, and garbage-collect it after every replica has surely seen it (Cassandra's `gc_grace_seconds`).
