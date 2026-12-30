# 060 · Vector clocks

**Topic:** distributed systems, causality, replication · **Asked at:** Amazon (Dynamo), Microsoft, Couchbase, Confluent, database and storage teams

Wall clocks can't tell you which of two writes on different machines came first. Vector clocks can tell you whether one write **knew about** the other, or whether they happened concurrently. Build them, use them to detect conflicting writes in a Dynamo-style replicated key-value store, then resolve conflicts and keep clocks small. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 060                # your code
npm run test:solution -- 060   # the reference solution
```

---

## L1 · Increment, merge, compare

```ts
let a = increment({}, 'A');            // { A: 1 }
let b = merge(increment({}, 'B'), a);  // B receives A's message: { B: 1, A: 1 }
b = increment(b, 'B');                 // { A: 1, B: 2 }
compare(a, b);                         // 'before'  (a happened before b)
a = increment(a, 'A');                 // { A: 2 }
compare(a, b);                         // 'concurrent'
```

A vector clock is a map from node id to a counter. **Missing entries count as 0.** All functions are pure: they return new objects and never change their inputs.

- `increment(clock, node)` adds 1 to `node`'s entry. An empty node id throws an `Error` containing `required`.
- `merge(a, b)` takes the maximum of each entry.
- `compare(a, b)` returns:
  - `'equal'` if every entry is the same,
  - `'before'` if every entry of `a` is `<=` the one in `b` and at least one is `<`,
  - `'after'` if the opposite,
  - `'concurrent'` if some entries are bigger in `a` and others are bigger in `b`.

## L2 · Detect concurrent updates in a replicated KV

`new Replica<V>(id)` is one node of a key-value store. Clients read a value with its **context** (a clock) and pass that context back when they write.

- `put(key, value, context = {}): VClock`
  - Build the new clock: copy `context`, then set this replica's entry to a counter that is higher than any it has used before **and** higher than `context[id]`.
  - Remove every stored version of `key` whose clock is `before` or `equal` to the new clock. Keep versions that are `concurrent` with it: those are **siblings**.
  - Store the new version and return its clock.
- `get(key)` returns `{ values, context }`, where `values` are all sibling values and `context` is the `merge` of their clocks. Returns `undefined` for an unknown key.
- `versions(key)` returns copies of `{ value, clock }` for each stored version (`[]` if none).
- `keys()` returns stored keys, sorted.
- `sync(other)` exchanges data both ways. For every key, combine the versions from both replicas, drop any version that is `before` another one, and drop duplicates (`equal` clocks). Afterwards both replicas hold the same versions. Syncing again changes nothing.

## L3 · Sibling resolution and pruning

- `resolve(key, resolver)` calls `resolver(values)` on the current siblings and writes the result using `put` with the merged context, so the new version supersedes all of them. Throws an `Error` containing `no value` if the key doesn't exist. A write made elsewhere that this replica hadn't seen is **not** superseded and stays as a sibling after the next sync.
- `prune(clock, lastUpdated, maxEntries)` keeps at most `maxEntries` entries. Drop the entries with the oldest `lastUpdated[node]` time first (a node missing from `lastUpdated` counts as oldest). Break ties by node id, dropping the alphabetically smaller id first. `maxEntries` must be an integer of at least 1, or throw a `RangeError`. If the clock is already small enough, return a copy.

Pruning is lossy. One test shows a version that was clearly older becoming "concurrent" after its successor's clock is pruned. Read about why in the solution.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
