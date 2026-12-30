# 071 · Kth Largest Element in a Stream

**Topic:** heap · **Asked at:** Amazon, Meta, Microsoft, Flipkart (leaderboards, "top k" feeds, monitoring)

Numbers arrive one at a time. After each one arrives, report the k-th largest number seen so far. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 071                  # your code
npm run test:solution -- 071     # the reference solution
```

---

## L1 · The basic tracker

```ts
const t = new KthLargest(3, [4, 5, 8, 2]);
t.add(3);   // 4   (stream is 2 3 4 5 8, the 3rd largest is 4)
t.add(5);   // 5
t.add(10);  // 5
t.add(9);   // 8
t.add(4);   // 8
```

- `new KthLargest(k: number, nums: number[] = [])`. `nums` are the values already in the stream. `k` must be a positive integer, or the constructor throws a `RangeError`.
- `add(val: number): number | undefined` adds `val` to the stream and returns the k-th largest value so far, counting duplicates (in `[5, 5, 1]` the 2nd largest is `5`).
- If fewer than `k` values have arrived in total, `add` returns `undefined`.
- Values can be negative, zero or large (any safe integer).
- The constructor must not change the `nums` array you pass in.

Examples:

| k | nums | calls | returns |
| --- | --- | --- | --- |
| 3 | `[4, 5, 8, 2]` | `add(3)`, `add(5)` | `4`, `5` |
| 2 | `[]` | `add(1)`, `add(7)`, `add(3)` | `undefined`, `1`, `3` |
| 1 | `[-5]` | `add(-9)`, `add(0)` | `-5`, `0` |

## L2 · Fast on a long stream

- `add` must run in **O(log k)** time, and you may keep only **O(k)** values in memory.
- The tests use k = 50,000 and 200,000 calls to `add`, with a 1.5 s limit. Sorting on every call, or inserting into a sorted array of everything seen, is far too slow.
- Hint: you never need values smaller than the current k-th largest again.

## L3 · Removals

The stream can now take values back out (think of a leaderboard where a score is deleted). The L2 trick of throwing away small values no longer works, because a removal can bring one of them back into the top k.

```ts
const t = new KthLargestWithRemove(2, [1, 5, 3]);
t.kth();       // 3
t.remove(5);   // true
t.kth();       // 1
t.remove(42);  // false (not in the stream)
```

- `new KthLargestWithRemove(k: number, nums: number[] = [])`. Same `RangeError` rule for `k`.
- `add(val: number): void` adds one copy of `val`.
- `remove(val: number): boolean` removes **one** copy of `val` and returns `true`, or returns `false` if `val` is not in the stream.
- `kth(): number | undefined` returns the k-th largest value currently in the stream, or `undefined` if there are fewer than `k` values.
- `size` (a getter) returns how many values are in the stream.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
