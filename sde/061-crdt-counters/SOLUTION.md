# 061 · CRDTs: Solution and analysis

## Why interviewers ask this

- **Collaborative and offline-first products run on them.** Figma's multiplayer design, Apple Notes sync, Redis Enterprise's active-active databases and libraries like Automerge and Yjs all use CRDTs or ideas from them. If a product lets two people edit the same thing without locking, someone has thought about this.
- **They make "eventual consistency" concrete.** Instead of hand-waving "replicas sync later", you have to show exactly why replicas end up identical no matter in which order messages arrive, how often they're duplicated, or how they're grouped.
- **They test reasoning with invariants.** The three merge laws are a mathematical property, and checking them with random tests (property-based testing) is a skill that transfers to any tricky code.

**At SDE-2 level, they expect you to:** implement G-Counter and PN-Counter quickly, explain why `max` and not `+` is the merge, describe LWW and its data-loss trade-off, explain add-wins in an OR-Set, and know the three laws and why they guarantee convergence.

## The key idea

Each replica only ever changes **its own part** of the state, and merging takes the "least upper bound" of two states: the smallest state that includes everything both have seen.

```
 G-Counter state: one slot per node
            a   b   c
 replica 1  3   2   0      value 5
 replica 2  1   4   0      value 5   (different knowledge, same total by chance)
 merge      3   4   0      value 7   ← max per slot
```

Why `max` works: slot `a` is only ever incremented by node `a`, so the larger number is simply the newer knowledge. Merging the same state twice changes nothing (idempotent), the order doesn't matter (commutative), nor does grouping (associative). So messages can be duplicated, reordered or delayed, and every replica still ends up with the same state once it has seen everything.

If you used `+`, merging twice would double count. That's the `SumCounter` in the tests, and the checker catches it.

**OR-Set add-wins**, step by step:

```
 a: add(milk) → tag a:1          b: merge(a) → sees a:1
 a: remove(milk) → tombstone a:1 b: add(milk) → tag b:1
 merge: tags {a:1, b:1}, tombstones {a:1} → b:1 is alive → milk is present
```

The remove only kills the tags it **observed**. The concurrent add created a tag the remove never saw, so it survives.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | G-Counter, PN-Counter | Per-node slots, merge by max. PN = two G-Counters, because a single slot that goes up and down can't be merged with max. |
| L2 | LWW-Register, OR-Set | LWW totally orders writes by `(timestamp, nodeId)`. OR-Set tags each add uniquely and tombstones observed tags. |
| L3 | Law checker | Random triples for the three laws, random shuffles for convergence, always on clones. |

### Why can't a PN-Counter be one slot per node?

If node `a` goes `+5` then `-3`, its slot goes 5 → 2. Another replica that saw 5 and now sees 2 can't tell "2 is newer" from "2 is older" using max. Splitting into an increments counter and a decrements counter makes both parts grow only, so max works again.

### The LWW trade-off

LWW is simple and always converges, but it **throws away** the losing write. Two people editing a title at the same time: one edit is lost. It's fine when that's acceptable (a "last seen" time, a profile photo), and Cassandra uses it per column. The tie-break on node id matters: without it, two writes with the same timestamp would be kept differently on different replicas and they'd never converge. Timestamps also come from clocks that drift, so a node with a fast clock wins more often. Hybrid logical clocks reduce that problem.

### Why tombstones, and what do they cost?

Without tombstones, a replica that removed `milk` would merge with one that still has `milk` and get it back, because the merge can't tell "removed" from "never seen". Tombstones remember removals. The cost is that state only grows. Real systems garbage-collect tombstones once every replica is known to have seen them, which needs some coordination, or use more compact designs (optimised OR-Sets with version vectors).

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// GCounter
merge(other: GCounter): void {
  for (const [node, v] of other.counts) this.counts.set(node, Math.max(this.counts.get(node) ?? 0, v));
}

// LWWRegister: one total order used by set and merge
private static wins(a, b) { return a.ts > b.ts || (a.ts === b.ts && a.node > b.node); }

// ORSet
add(e: string): void { this.tagsFor(e).add(`${this.nodeId}:${++this.counter}`); }
remove(e: string): boolean {
  const live = this.liveTags(e);
  for (const t of live) this.tombstones.add(t);       // only tags we can see
  return live.length > 0;
}
merge(other: ORSet): void {
  for (const [e, tags] of other.adds) for (const t of tags) this.tagsFor(e).add(t);
  for (const t of other.tombstones) this.tombstones.add(t);
}

// Law checker
for (let i = 0; i < trials; i++) {
  const a = pick(), b = pick(), c = pick();
  if (!merged(a, b).equals(merged(b, a))) report.commutative = false;
  if (!merged(merged(a, b), c).equals(merged(a, merged(b, c)))) report.associative = false;
  if (!merged(a, a.clone()).equals(a)) report.idempotent = false;
  if (!mergeAll(shuffle(replicas, rng)).equals(reference)) report.convergent = false;
}
```

`merged(x, y)` clones `x` before merging, so the checker never changes the replicas it's testing.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `GCounter.increment` | O(1) | |
| `GCounter.value`, `merge`, `equals` | O(n) | n = number of nodes. |
| `LWWRegister` operations | O(1) | `equals` stringifies the value. |
| `ORSet.add` | O(1) | |
| `ORSet.remove`, `has` | O(tags for that element) | |
| `ORSet.merge`, `equals` | O(total tags + tombstones) | |
| `checkMergeLaws` | O(trials × (merge cost × replicas)) | Convergence merges every replica each trial. |
| Space | G/PN: O(n). OR-Set: grows with every add and remove | That's the tombstone cost. |

## Common mistakes

1. **Merging counters by adding.** Merging the same update twice doubles it. Idempotence is the law that rules this out.
2. **A single slot per node for a PN-Counter.** `max` can't tell a newer lower value from an older one.
3. **Incrementing someone else's slot.** Only node `a` may change slot `a`. Otherwise two nodes increment the same slot concurrently and max loses one of the updates.
4. **LWW without a tie-break.** Equal timestamps then resolve differently on different replicas, and they never converge.
5. **An OR-Set remove that deletes the element instead of tombstoning tags.** The next merge with any replica that still has it brings it back.
6. **A remove that tombstones tags it hasn't seen** (for example "all tags for `e`, including future ones"). That makes it remove-wins, and a concurrent add is lost.
7. **A law checker that mutates its inputs.** The first check changes the replicas, and later checks test something else. Always clone.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| G-Counter counts and validates | Basic slot behaviour. |
| merging twice does not double count | Idempotence in a concrete case (mistake 1). |
| a stale copy never lowers my slot | Max, not overwrite. |
| PN-Counter merges correctly | Two G-Counters (mistake 2). |
| clone is independent | Deep copies, required by the checker. |
| register keeps the highest timestamp | LWW basics. |
| ties broken by node id | Mistake 4: both merge orders pick the same winner. |
| older local set ignored | The local write rule. |
| OR-Set add, remove, re-add | Basic set behaviour and fresh tags on re-add. |
| a concurrent add wins | Add-wins semantics (mistakes 5 and 6). |
| a remove that saw every add sticks | Removes do work when they observed everything. |
| PN-Counters obey the laws, many seeds | Hundreds of random operations, and the merged value equals the true total. |
| OR-Sets converge after gossip | Every replica ends up equal and with the same values. |
| LWW-Registers obey the laws | With colliding timestamps on purpose. |
| detects a non-idempotent merge | The checker catches `SumCounter`. |
| detects an order-dependent merge | The checker catches a non-commutative, non-convergent merge. |

## How to test

```bash
cd practice/sde
npm test -- 061
npx vitest 061                  # watch mode
npx vitest run 061 -t "L2"      # one level
npm run test:solution -- 061
```

## Follow-up questions to expect

- **"State-based vs operation-based CRDTs?"** State-based (these) ship the whole state and merge, so they tolerate duplicated and reordered messages but send more data. Operation-based CRDTs ship each operation, which is smaller, but need delivery exactly once and in causal order. **Delta-state** CRDTs send only the part of the state that changed and keep the tolerance of state-based ones.
- **"How do collaborative text editors use this?"** Sequence CRDTs (RGA, Logoot, and the designs in Yjs and Automerge) give each character a unique, ordered id, so inserts from different users interleave the same way everywhere. Google Docs historically used operational transformation (OT), which needs a central server to order operations. CRDTs work peer to peer and offline.
- **"Can a CRDT enforce 'balance never goes below 0'?"** Not on its own. Two replicas can each allow a withdrawal that's fine locally and together overdraw. Invariants like that need coordination (a lock, consensus, or escrow where each replica gets a share of the balance it can spend locally). Saying this clearly shows you know the limits.
- **"State keeps growing. What do you do?"** Garbage-collect tombstones once all replicas have acknowledged them (requires knowing the set of replicas), compact G-Counter slots for retired nodes, or snapshot and reset with coordination. Optimised OR-Sets track adds with a version vector instead of keeping every tag forever.
- **"Where would you not use CRDTs?"** Where you need strong consistency or a single correct answer immediately: payments, inventory that must not oversell, unique usernames. Use a single leader or consensus there, and keep CRDTs for data where merging is natural (counters, sets, presence, documents).
