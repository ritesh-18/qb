# 034 · Top-K heavy hitters in a stream

**Topic:** heaps, streaming algorithms, probabilistic data structures · **Asked at:** Twitter/X (trending topics), Amazon, Google, LinkedIn, Flipkart

Find the most frequent items in a stream: first exactly, then approximately with a count-min sketch, then over a sliding time window. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 034                  # your code
npm run test:solution -- 034     # the reference solution
```

---

## L1 · Exact top-k with a hash map and a heap

```ts
const hh = new HeavyHitters();
for (const w of 'a b a c a b d'.split(' ')) hh.add(w);
hh.topK(2);      // [{ item: 'a', count: 3 }, { item: 'b', count: 2 }]
hh.count('a');   // 3
```

- `add(item, count = 1)`: `count` must be a positive integer, or throw a `RangeError`.
- `count(item)` returns the exact count (0 if never seen).
- `topK(k)` returns up to `k` `{ item, count }` objects, highest count first. **Ties are broken by item name, ascending** (plain `<` string comparison). `k` must be a non-negative integer, or throw a `RangeError`. `topK(0)` is `[]`.
- Use a **heap of size k**, so `topK` is O(n log k), not a full sort.

## L2 · Count-min sketch

When there are too many distinct items to keep a counter for each, use a count-min sketch: a small `depth × width` table of counters.

- `new CountMinSketch({ width, depth })`: both must be positive integers, or throw a `RangeError`. Expose `width` and `depth` as read-only properties.
- `CountMinSketch.fromError(epsilon, delta)` creates a sketch with `width = ceil(e / epsilon)` and `depth = ceil(ln(1 / delta))`. Both arguments must be strictly between 0 and 1, or throw a `RangeError`.
- `add(item, count = 1)`: for each row, hash the item to a column and add `count`. Use a different hash per row (for example, a seeded FNV-1a).
- `estimate(item)`: the **minimum** over the rows. It must **never be lower than the true count**. With `fromError(eps, delta)` it should be at most `true + eps × totalCount` (the tests check this for one heavy item).
- `totalCount` is the sum of all counts added.
- `merge(other)` adds another sketch's counters into this one. If `width` or `depth` differ, throw an `Error` whose message contains `dimension`.

## L3 · Sliding time window top-k

- `new SlidingTopK({ windowMs, now? })`. `windowMs` must be > 0, or throw a `RangeError`. `now` defaults to `Date.now`; the tests pass a fake clock.
- `add(item, count = 1)` records an event at `now()`.
- An event at time `t` counts while `now() - t < windowMs`. When the event is exactly `windowMs` old, it has expired.
- `count(item)`, `size` (distinct items with a live event) and `topK(k)` only see live events. Same ordering and validation rules as L1.
- Expiry must be incremental: don't rescan every event on every call. 100k adds with a moving clock must stay fast.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
