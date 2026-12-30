# 073 · K Closest Points to Origin

**Topic:** heap · **Asked at:** Amazon, Meta, Uber, Swiggy (nearby drivers, restaurants, stores)

Given points on a 2D grid, return the `k` points nearest to the origin `(0, 0)`. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 073                  # your code
npm run test:solution -- 073     # the reference solution
```

---

## L1 · The k nearest points

```ts
kClosest([[1, 3], [-2, 2], [5, 8], [0, 1]], 2);
// [[0, 1], [-2, 2]]     distances²: 10, 8, 89, 1
```

- `type Point = [number, number]` (Given in the starter).
- `kClosest(points: Point[], k: number): Point[]`.
- Distance is the normal straight-line (Euclidean) distance. Compare **squared** distances `x² + y²`; you don't need `Math.sqrt`.
- Return exactly `k` points, **nearest first**. If two points are the same distance away, the one that appears **earlier in `points`** comes first (and wins a place in the answer if only one fits).
- `k` must be an integer from `0` to `points.length`, or the function throws a `RangeError`. `k = 0` returns `[]`.
- Coordinates are integers with absolute value at most 10⁶, so squared distances are exact.
- Don't change the caller's array.

| points | k | result |
| --- | --- | --- |
| `[[1, 3], [-2, 2]]` | `1` | `[[-2, 2]]` |
| `[[3, 3], [5, -1], [-2, 4]]` | `2` | `[[3, 3], [-2, 4]]` |
| `[[1, 0], [0, 1], [-1, 0]]` | `2` | `[[1, 0], [0, 1]]` (all tie; earliest win) |

## L2 · O(n log k)

- The tests use up to 200,000 points and `k` up to 50,000, with a 1.5 s limit.
- Aim for **O(n log k)** time and **O(k)** extra memory: a max-heap that holds the best `k` seen so far. Picking the nearest point `k` times with a full scan each time (O(n·k)) is far too slow.
- Sorting everything (O(n log n)) passes the tests too. Be ready to say why the heap is better when `k` is much smaller than `n`, and when quickselect would be better still.

## L3 · A stream of points

Points now arrive one at a time (drivers reporting their location) and you can't keep them all.

```ts
const t = new KClosestTracker(2, [10, 10]);
t.add([0, 0]);
t.add([11, 10]);
t.add([10, 12]);
t.closest(); // [[11, 10], [10, 12]]
```

- `new KClosestTracker(k: number, origin: Point = [0, 0])`. Same `RangeError` rule: `k` is an integer `>= 0`.
- `add(p: Point): void` records a point. Keep at most `k` points in memory.
- `closest(): Point[]` returns the up to `k` nearest points to `origin` seen so far, nearest first. Ties go to the point that **arrived earlier**.
- `closest()` can be called any number of times, between `add` calls, and must not change the tracker's state.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
