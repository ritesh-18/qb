# 107 · Swim in Rising Water

**Topic:** "minimax" shortest path: Dijkstra, binary search on the answer, union-find · **Asked at:** Google, Amazon, Meta, Uber

Each cell of a grid has an elevation. Rain raises the water level by one unit per second, and at time `t` you can swim through any cell whose elevation is at most `t`. How soon can you get from the top-left corner to the bottom-right? Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 107                 # your code
npm run test:solution -- 107    # the reference solution
```

---

## L1 · The earliest time you can cross

```ts
export function swimInWater(grid: number[][]): number;

swimInWater([[0, 2], [1, 3]]); // 3   (you must stand on the 3 at the end)

swimInWater([
  [0, 1, 2, 3, 4],
  [24, 23, 22, 21, 5],
  [12, 13, 14, 15, 16],
  [11, 17, 18, 19, 20],
  [10, 9, 8, 7, 6],
]); // 16  (follow the outer ring; the highest cell on it is 16)
```

- Move up, down, left or right, never diagonally. Swimming takes no time.
- The answer is the smallest `t` such that some path from `(0, 0)` to the bottom-right cell has **every** cell, including both ends, at elevation `<= t`. In other words: over all paths, minimise the highest cell on the path.
- The grid may be rectangular (`rows × cols`), and values may repeat. Values are finite numbers.
- A single-cell grid returns that cell's value.
- **Errors:** throw a `RangeError` for an empty grid (`[]` or `[[]]`), rows of different lengths, or a value that is `NaN` or infinite.

## L2 · Fast on a 300 × 300 grid

- Handle a **300 × 300** grid (90,000 cells) quickly.
- The simple idea, "for t = 0, 1, 2, ..., run BFS and see if you can cross", repeats a 90,000-cell BFS up to 90,000 times. That's about 8 billion steps.
- Get to **O(N log N)**, where N is the number of cells. Any of these work:
  - **Dijkstra** where a path's cost is its highest cell instead of a sum,
  - **binary search** on t, with one BFS per guess,
  - **union-find**: add cells in increasing order of elevation until the start and end join.

## L3 · Path With Minimum Effort

A related problem with the same shape. Now the cost of a path is the **largest height difference between two neighbouring cells** on it. Find the path with the smallest such cost.

```ts
export function minimumEffortPath(heights: number[][]): number;

minimumEffortPath([[1, 2, 2], [3, 8, 2], [5, 3, 5]]); // 2   (1 -> 3 -> 5 -> 3 -> 5)
minimumEffortPath([[1, 2, 3], [3, 8, 4], [5, 3, 5]]); // 1
minimumEffortPath([[42]]);                            // 0
```

- Same moves and same grid rules as L1. Heights may be negative.
- The same `RangeError` rules apply.
- A 200 × 200 grid must run quickly.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
