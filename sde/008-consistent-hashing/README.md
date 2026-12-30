# 008 · Consistent hashing ring

**Topic:** distributed systems, partitioning · **Asked at:** system design and backend rounds everywhere (Amazon, Google, Uber, Flipkart, Hotstar); it underpins "design a distributed cache" and "design a key-value store"

Spread keys across servers so that adding or removing a server moves only a small share of the keys. With plain `hash(key) % N`, changing N moves almost every key. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 008                # your code
npm run test:solution -- 008   # the reference solution
```

---

## L1 · The ring

```ts
const ring = new HashRing();
ring.addNode('cache-1');
ring.addNode('cache-2');
ring.addNode('cache-3');
ring.getNode('user:42');   // e.g. 'cache-2', and always the same answer
ring.removeNode('cache-2'); // only cache-2's keys move
```

- Export `hash32(input: string): number`: a deterministic hash that returns an unsigned 32-bit integer (0 to 2³² − 1). Similar inputs should give very different outputs. FNV-1a followed by the MurmurHash3 "fmix32" finaliser is a good choice. Use `Math.imul` and `>>> 0`.
- `new HashRing({ hash? })`. `hash` defaults to `hash32`. The tests sometimes pass a fake hash to put points exactly where they want.
- With one point per node (L1), a node `id` sits on the ring at `hash(id + '#0')`.
- `getNode(key)` hashes the key and returns the node of the **first point with hash ≥ the key's hash**, wrapping around to the first point if there is none. An empty ring returns `undefined`.
- `addNode(id)` returns `true`, or `false` if the node is already there. An empty `id` throws a `RangeError`. `removeNode(id)` returns whether it removed something. `nodes()` returns the node ids sorted.
- If two points have the same hash, order them by node id.
- `getNode` must be O(log n): keep the points sorted and binary search.

## L2 · Virtual nodes and evenness

- `new HashRing({ virtualNodes })` (integer ≥ 1, default 1, otherwise `RangeError`). Each node gets that many points, at `hash(id + '#' + i)` for `i` from 0 to `virtualNodes - 1`. Removing a node removes all its points.
- `distribution(keys)` returns `{ [nodeId]: numberOfKeys }` for the given keys, including nodes with 0 keys.
- With 4 nodes, 200 virtual nodes each and 30,000 keys, every node must get within 25% of the average.

## L3 · Replication and rebalancing reports

- `getNodes(key, n)`: walk clockwise from the key's position and return the first `n` **distinct physical** nodes (skip points of a node already chosen). The first one equals `getNode(key)`. If there are fewer than `n` nodes, return them all. An empty ring returns `[]`. `n` must be an integer ≥ 1, or it throws a `RangeError`.
- `assign(keys)` returns a `Map` of key → owning node (or `undefined`).
- Export `movedKeys(before, after)`: given two such maps, return the keys whose owner changed, in the order of `before`.
- Adding a fifth node to four nodes should move roughly a fifth of the keys, and every moved key should move **to** the new node.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
