# 061 · CRDTs

**Topic:** distributed systems, eventual consistency, property-based testing · **Asked at:** Figma, Notion, Microsoft (Fluid), Redis Enterprise, Riak, Atlassian, collaborative and offline-first product teams

A CRDT (conflict-free replicated data type) is a data type that replicas can update independently, without coordination, and then merge in any order and still end up identical. Build the four classic ones, then write a property checker that proves their merge functions obey the laws that make this work. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 061                # your code
npm run test:solution -- 061   # the reference solution
```

---

## L1 · G-Counter and PN-Counter

```ts
const a = new GCounter('a');
const b = new GCounter('b');
a.increment(3);
b.increment(2);
a.merge(b);
a.merge(b);    // merging again changes nothing
a.value();     // 5
```

Every CRDT here implements `Mergeable<T>`: `merge(other)` (changes `this`, never `other`), `clone()` (an independent deep copy) and `equals(other)` (same state).

- `new GCounter(nodeId)`. An empty `nodeId` throws an `Error`.
  - `increment(n = 1)` adds to **this node's own slot**. `n` must be a non-negative integer, or throw a `RangeError`.
  - `value()` is the sum of all slots.
  - `state()` returns the slots as `{ nodeId: count }`, sorted by node id, leaving out zeros.
  - `merge(other)` sets each slot to the **maximum** of the two.
  - `equals(other)` compares `state()`.
- `new PNCounter(nodeId)` supports `increment(n = 1)` and `decrement(n = 1)` (both with the same validation). Build it from two G-Counters: one for increments and one for decrements. `value()` is the difference.

## L2 · LWW-Register and OR-Set

**`LWWRegister<T>(nodeId)`**: last writer wins.

- `set(value, timestamp)` stores the value tagged with `(timestamp, nodeId)`. `timestamp` must be finite, or throw a `RangeError`.
- One write beats another if its timestamp is higher, or if the timestamps are equal and its node id is greater (string comparison). Every replica uses the same rule, so they all pick the same winner.
- A local `set` with an **older** timestamp than the current value is ignored. A local `set` with the **same** timestamp as this node's own current value replaces it.
- `get()` returns the value (`undefined` if never set). `timestamp()` returns its timestamp (`undefined` if never set).
- `merge(other)` keeps the winner. `equals` compares value, timestamp and node.

**`ORSet(nodeId)`**: observed-remove set of strings, with **add-wins** semantics.

- `add(e)` attaches a new unique tag to `e`, such as `` `${nodeId}:${counter}` ``.
- `remove(e): boolean` tombstones every tag of `e` that this replica can **currently see**, and returns whether `e` was present.
- `has(e)` is true if `e` has at least one tag that isn't tombstoned. `values()` returns the present elements, sorted.
- `merge(other)` takes the union of the tags and the union of the tombstones.
- Result: if one replica removes `e` while another concurrently adds it, the add wins after merging (the remove never saw the new tag).
- `equals` compares the full state (tags per element and tombstones).

## L3 · Merge laws, checked over random orders

Replicas converge only if `merge` is **commutative** (`a ⊔ b = b ⊔ a`), **associative** (`(a ⊔ b) ⊔ c = a ⊔ (b ⊔ c)`) and **idempotent** (`a ⊔ a = a`).

- `mergeAll(replicas)` returns a clone of the first replica merged with all the others, without changing any input. An empty array throws a `RangeError`.
- `checkMergeLaws(replicas, rng, trials = 20): { commutative, associative, idempotent, convergent }`. Throws a `RangeError` for an empty array. For each trial:
  - pick three replicas `a`, `b`, `c` at random with `rng` (repeats allowed),
  - **commutative**: `clone(a) ⊔ b` equals `clone(b) ⊔ a`,
  - **associative**: `(a ⊔ b) ⊔ c` equals `a ⊔ (b ⊔ c)` (always on clones),
  - **idempotent**: `clone(a) ⊔ clone(a)` equals `a`,
  - **convergent**: shuffle all replicas with `rng` (Fisher–Yates) and `mergeAll` them; the result must equal `mergeAll` in the original order.
  - A law is `false` if any trial breaks it. Never change the input replicas.

The tests generate hundreds of random operations from fixed seeds, check that all four CRDTs pass, and check that two deliberately broken "CRDTs" are caught.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
