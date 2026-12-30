# 036 · Time-Based Key-Value Store

**Topic:** binary search, design · **Asked at:** Google, Amazon, Uber, Netflix, Databricks, Rippling

Build a key-value store that keeps every version of a value, and answers "what was the value of this key at time t?" Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 036                # your code
npm run test:solution -- 036   # the reference solution
```

---

## L1 · Set and get by time

```ts
const store = new TimeMap();
store.set('foo', 'bar', 1);
store.get('foo', 1);   // 'bar'
store.get('foo', 3);   // 'bar'  (latest value at or before time 3)
store.set('foo', 'bar2', 4);
store.get('foo', 4);   // 'bar2'
store.get('foo', 5);   // 'bar2'
store.get('foo', 0);   // ''     (nothing existed yet)
store.get('nope', 9);  // ''
```

```ts
export class TimeMap {
  constructor();
  set(key: string, value: string, timestamp: number): void;
  get(key: string, timestamp: number): string;
}
```

- `get(key, t)` returns the value from the `set` call for `key` with the **largest timestamp `<= t`**, or `''` if there is none.
- Timestamps are integers from 1 to 10^9.
- **For L1 and L2, the timestamps passed to `set` are strictly increasing** across all calls (as if they came from a clock).

## L2 · O(log n) reads

- `get` must be **O(log n)**, where n is the number of versions of that key. `set` must be O(1) amortised.
- The tests store 100,000 versions of one key and then call `get` 100,000 times, all in under 1.5 s. Scanning the versions on each `get` would be about 10^10 steps.

## L3 · Out-of-order writes and history

Real systems receive events late. Lift the L1 rule:

- `set` may now be called with **any** timestamp, in any order.
- If `set` is called again with the **same key and timestamp**, the new value replaces the old one.
- `get` keeps the same meaning: the version with the largest timestamp `<= t`.
- Add `history`:

```ts
history(key: string, from: number, to: number): Array<{ timestamp: number; value: string }>;
```

- Returns every version of `key` with `from <= timestamp <= to`, sorted by timestamp ascending. Unknown keys or an empty range give `[]`. If `from > to`, throw a `RangeError`.
- `get` stays O(log n). `history` should be O(log n + k), where k is the number of versions returned. `set` with an old timestamp may cost O(n) for that key, which is fine to explain.

```ts
const s = new TimeMap();
s.set('k', 'v10', 10);
s.set('k', 'v5', 5);          // arrives late
s.get('k', 7);                // 'v5'
s.history('k', 1, 100);       // [{ timestamp: 5, value: 'v5' }, { timestamp: 10, value: 'v10' }]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
