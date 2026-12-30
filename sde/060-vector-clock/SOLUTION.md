# 060 · Vector clocks: Solution and analysis

## Why interviewers ask this

- **It's the classic answer to "two users updated the same thing on different servers".** Amazon's 2007 Dynamo paper used vector clocks for its shopping cart, and Riak and Voldemort followed. Interviewers use it to see whether you understand that in a distributed system, "which write came last?" often has no answer.
- **It separates causality from time.** Clocks on different machines drift and jump. Last-writer-wins with timestamps silently loses data. Vector clocks track what each write **knew about**, which is what matters for conflicts.
- **It leads straight into design trade-offs.** Siblings push conflict resolution to the application, clocks grow with the number of writers, and pruning trades accuracy for size. These are the conversations interviewers want to have with an SDE-2.

**At SDE-2 level, they expect you to:** implement increment, merge and compare correctly, explain why "concurrent" is different from "simultaneous", walk through the shopping cart example, and discuss alternatives (last-writer-wins, CRDTs, dotted version vectors).

## The key idea

Each node counts its own events. When a node learns about another node's state, it merges clocks. Then:

```
 a happened before b  ⇔  every entry of a ≤ the entry in b, and at least one is <
```

The shopping cart, step by step:

```
 Replica A                         Replica B
 put [milk]          {A:1}
        ── sync ──────────────────►  [milk] {A:1}
 client reads ctx {A:1}            client reads ctx {A:1}
 put [milk,eggs]     {A:2}         put [milk,bread]   {A:1,B:1}
        ◄───────────── sync ──────►
 compare({A:2}, {A:1,B:1}) = concurrent  → keep both as siblings
 get → values [[milk,eggs],[milk,bread]], context {A:2,B:1}
 resolve(union) → put with ctx {A:2,B:1} → {A:3,B:1}, dominates both
```

The **context** is the key to correct writes. It says "this write replaces exactly the versions I saw". A write without context replaces nothing from other nodes, so it can't silently destroy a concurrent update.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | increment, merge, compare | Pure functions over plain objects. Missing entries are 0. |
| L2 | Replica with siblings, sync | New clock = context + a fresh own counter. Keep versions concurrent with it. Sync = union then drop dominated and duplicate versions. |
| L3 | Resolve and prune | Resolution is just a `put` with the merged context. Pruning drops the least recently updated entries and accepts false conflicts. |

### Why a per-replica counter, not `increment(context, id)`?

`increment(context, id)` sets the replica's entry to `context[id] + 1`. If two clients both write to replica A with an empty context, both writes get `{A: 1}`, so two **different values share one clock**. Once those values reach different replicas, sync sees `equal` clocks, keeps whichever copy it looked at first, and replicas can end up disagreeing forever. A counter that only goes up guarantees that a clock identifies exactly one value.

Be honest about the limit, though: with the counter, the second blind write gets `{A: 2}`, which dominates `{A: 1}`, so the first client's value is replaced even though the second client never saw it. Clocks keyed by server id can't tell "two clients writing through the same server" apart from "one client writing twice". **Dotted version vectors** (used by later versions of Riak) fix this by tagging each value with the exact event that created it.

### Why can siblings appear even on a single replica?

A "blind write" (no context) on replica A, when A already holds a version from B, gets a clock like `{A: 1}` that is concurrent with `{B: 1}`. That's correct: the client didn't read B's version, so the store can't assume the client meant to replace it. (A blind write still replaces earlier versions written through A itself, for the reason in the previous section.)

### Why is pruning dangerous?

Clocks grow by one entry for every node that ever coordinated a write. Riak prunes old entries to cap the size. The test shows the cost:

```
 older  = {a:2, b:1}
 newer  = {a:2, b:1, c:1}     older is 'before' newer
 prune newer to 2 entries, dropping a (oldest) → {b:1, c:1}
 compare(older, {b:1, c:1}) = 'concurrent'   ← false conflict
```

A false conflict creates siblings the application must resolve. It doesn't lose data. That's why pruning is acceptable: it fails towards "ask the application", not towards silently dropping a write.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function compare(a: VClock, b: VClock): Ordering {
  let aSmaller = false, aBigger = false;
  for (const node of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[node] ?? 0, y = b[node] ?? 0;
    if (x < y) aSmaller = true;
    if (x > y) aBigger = true;
    if (aSmaller && aBigger) return 'concurrent';
  }
  return aSmaller ? 'before' : aBigger ? 'after' : 'equal';
}

put(key: string, value: V, context: VClock = {}): VClock {
  this.counter = Math.max(this.counter, context[this.id] ?? 0) + 1;
  const clock = { ...context, [this.id]: this.counter };
  const survivors = (this.store.get(key) ?? []).filter((v) => compare(v.clock, clock) === 'concurrent');
  this.store.set(key, [...survivors, { value, clock }]);
  return { ...clock };
}

function reconcile<V>(versions: Version<V>[]): Version<V>[] {
  // keep v unless some other version is strictly after it; drop equal duplicates
}

resolve(key: string, resolver: (values: V[]) => V): VClock {
  const current = this.get(key);
  if (!current) throw new Error(`no value for key ${key}`);
  return this.put(key, resolver(current.values), current.context);
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `increment`, `merge`, `compare` | O(n) | n = entries in the clocks. |
| `put` | O(s × n) | s = siblings for the key. |
| `get` | O(s × n) | Merging sibling clocks. |
| `sync` | O(keys × s² × n) | Pairwise dominance check. s is small in practice. |
| `prune` | O(n log n) | |
| Space | O(keys × s × n) | Clocks grow with the number of writers, hence pruning. |

## Common mistakes

1. **Treating missing entries differently from 0.** `{A: 1}` and `{A: 1, B: 0}` must compare as `equal`.
2. **Returning `before` when only some entries are smaller.** If any entry is bigger in the other direction, it's `concurrent`.
3. **Ignoring the client's context and always incrementing the stored clock.** Then every write looks like it saw everything, and concurrent updates overwrite each other.
4. **Discarding concurrent versions** ("keep the one with the bigger sum", "keep the newest timestamp"). That's last-writer-wins in disguise, and the shopping cart loses items.
5. **Mutating clocks in place.** A clock stored in a version gets changed by a later `increment`, corrupting history.
6. **Forgetting to deduplicate after sync.** The same version from both replicas appears twice as a fake sibling.
7. **Assuming pruning is free.** It can produce false conflicts, so the application must still handle siblings.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| increment returns a new clock | Purity (mistake 5) and validation. |
| merge takes the maximum | Element-wise max with disjoint keys. |
| compare before/after/equal/concurrent | The core ordering rules (mistake 2). |
| missing entries count as zero | Mistake 1. |
| a message round trip | Happened-before through a merge, and concurrency after. |
| a write with the latest context replaces | Normal read-modify-write gives one version. |
| the shopping cart | The Dynamo example: siblings on both replicas after sync, merged context. |
| a blind write does not overwrite | Writes only replace what they've seen (mistake 3). |
| sync keeps only the newest | Dominated versions are dropped. |
| sync is idempotent | No duplicates after repeated syncs (mistake 6). |
| resolve merges siblings | Resolution supersedes both siblings and propagates. |
| a write during resolution survives | Resolution only replaces versions it saw. |
| prune / false conflict | Pruning rules, and the cost of pruning (mistake 7). |

## How to test

```bash
cd practice/sde
npm test -- 060
npx vitest 060                  # watch mode
npx vitest run 060 -t "L2"      # one level
npm run test:solution -- 060
```

## Follow-up questions to expect

- **"Why not just use timestamps?"** Clocks drift and NTP can move them backwards. Last-writer-wins by timestamp silently drops one of two concurrent writes. Cassandra uses LWW per column and accepts this, which is fine for some data (a "last seen" time) and wrong for others (a cart). Hybrid logical clocks (used by CockroachDB) combine physical time with a logical counter for ordering, but still can't detect true concurrency the way vector clocks do.
- **"Clocks get big with many clients."** Use server ids, not client ids, as entries, so the size is bounded by the number of replicas. Riak later moved to **dotted version vectors**, which fix a sibling explosion problem that server-id clocks have under concurrent writes through the same server.
- **"Who resolves siblings?"** The application, on read: it knows that carts should be unioned and that a profile edit might need a user to choose. Or use **CRDTs** (question 061), data types whose merge is automatic and always correct, such as an OR-Set for the cart.
- **"How do replicas find out what to sync?"** Anti-entropy with Merkle trees: replicas compare tree hashes and only exchange keys in branches that differ. Plus read repair (fix stale replicas when a read notices them) and hinted handoff (hold writes for a node that's down).
- **"What does the resolved cart lose?"** With a plain union, an item removed on one replica comes back after merging with a replica that still had it ("deleted items reappear", a known issue in the Dynamo paper). Fixing it needs tombstones or an OR-Set.
