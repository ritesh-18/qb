# 030 · Skip list

**Topic:** randomised data structures, ordered maps, order statistics · **Asked at:** backend and infra rounds (Redis-style questions at Amazon, Microsoft, Zomato, Dream11, Sharechat)

Build a skip list: a sorted linked list with extra "express lanes" that give O(log n) search, insert and delete on average, without the rotations of a balanced tree. Redis uses one for sorted sets (leaderboards), and LevelDB and RocksDB use one for the memtable. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 030          # your code
npm run test:solution -- 030   # the reference solution
```

---

## L1 · Insert, search, delete with an injected random source

```ts
const s = new SkipList<number, string>({ random: seededRandom(42) });
s.set(5, 'five');
s.set(1, 'one');
s.get(5);       // 'five'
s.has(3);       // false
s.delete(1);    // true
s.size;         // 1
```

- `new SkipList<K, V>(opts?)` with optional `compare(a, b)` (negative, 0, positive; default uses `<` and `>`), `random` (returns a number in `[0, 1)`, default `Math.random`), `maxLevel` (default 32) and `p` (default 0.5).
- `p` must be strictly between 0 and 1 and `maxLevel` an integer ≥ 1, otherwise `RangeError`.
- A new node's height: start at 1, and while `height < maxLevel` and `random() < p`, add one. **Only use the injected `random`**, so tests are repeatable.
- `set(key, value)` inserts or overwrites (overwriting doesn't change `size`). Two keys are equal when `compare` returns 0.
- `get(key)`, `has(key)`, `delete(key): boolean` (true if it existed), `size`.
- Expected O(log n) per operation. A test does 50,000 inserts and 50,000 lookups.
- It must stay correct (just slower) if `random` always returns 0.99 (every node height 1) or always 0 (every node `maxLevel` tall).

## L2 · Ordered iteration and range queries

- `[Symbol.iterator]()` yields `[key, value]` pairs in ascending key order, so `[...list]` works.
- `keys()` returns all keys in order.
- `range(from, to)` returns `[key, value]` pairs with `from <= key < to`, ascending. `from` and `to` don't have to be in the list. If `compare(from, to) >= 0`, return `[]`. Find the start in O(log n), then walk forward.

## L3 · Rank and get-by-index using span counts

- `rank(key)` returns how many keys are **strictly smaller** than `key`. For a key in the list, that's its 0-based index. It works for keys not in the list too.
- `at(index)` returns the `[key, value]` at 0-based position `index`, or `undefined` if `index` isn't an integer in `0..size-1`.
- Both must be **O(log n)**, not a walk along the bottom level. Store a **span** on every forward pointer: how many bottom-level steps that pointer skips. Keep spans correct in `set` and `delete`.
- A test runs 30,000 `at` calls and 30,000 `rank` calls on a list of 30,000 keys.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
