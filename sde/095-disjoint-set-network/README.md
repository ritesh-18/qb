# 095 · Union-Find for network connectivity

**Topic:** graphs, disjoint sets, offline algorithms · **Asked at:** Google, Amazon, Uber, Microsoft (network, social-graph and "number of islands" style rounds)

You have a network of `n` machines, numbered `0` to `n - 1`. Cables join pairs of machines. Build a **Union-Find** (also called a disjoint set union, or DSU) that answers "are these two machines connected?" almost instantly, then extend it to handle cables being cut. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 095                  # your code
npm run test:solution -- 095     # the reference solution
```

---

## L1 · Union, find, connected

```ts
const uf = new UnionFind(5);   // machines 0..4, nothing connected yet
uf.union(0, 1);                // true: a new link
uf.union(1, 2);                // true
uf.union(2, 0);                // false: already connected
uf.connected(0, 2);            // true
uf.connected(0, 4);            // false
uf.find(2) === uf.find(0);     // true: same representative ("root")
```

- `new UnionFind(n)`: `n` must be an integer `>= 0`, or the constructor throws a `RangeError`. Every node starts in its own set, so `find(i) === i` at the start.
- `find(x)` returns the representative (root) of the set containing `x`.
- `union(a, b)` merges the two sets. It returns `true` if they were different sets, and `false` if they were already the same set (including `a === b`).
- `connected(a, b)` returns whether `a` and `b` are in the same set.
- Any node that isn't an integer in `0..n-1` throws a `RangeError`.
- **Use path compression and union by size (or rank).** A chain of 200,000 unions must be fast, and must not overflow the call stack, so write `find` iteratively.

## L2 · Counting components and sizes

- `count` (a getter) returns the number of separate components. It starts at `n` and goes down by one for each `union` that returns `true`.
- `sizeOf(x)` returns the number of nodes in `x`'s component.
- `largest()` returns the size of the biggest component, or `0` when `n` is `0`.

## L3 · Cables being cut: offline processing

Union-Find can merge sets but it can't split them. Yet the real question is often "the network starts with these cables, then cables get cut one by one; answer queries along the way". When you know all the operations in advance (an **offline** problem), you can solve it by running time backwards.

```ts
processOffline(n, edges, ops): Array<boolean | number>
```

- `edges` is the starting list of cables as `[a, b]` pairs. Cables are undirected, and the same pair may appear more than once (parallel cables).
- `ops` is a list processed in order:
  - `{ kind: 'cut', a, b }` removes **one** copy of the cable between `a` and `b` (either order of `a` and `b` matches). If no such cable exists at that moment, throw an `Error` whose message contains `edge`.
  - `{ kind: 'connected', a, b }` asks whether `a` and `b` are connected at that moment. Its answer is a `boolean`.
  - `{ kind: 'count' }` asks how many components exist at that moment. Its answer is a `number`.
- Return the answers of the query operations in the order the queries appear.
- Aim for close to O((E + Q) · α(n)), where α is the very slow-growing inverse Ackermann function. Don't rebuild the structure after every cut.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
