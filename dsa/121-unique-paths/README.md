# 121 · Unique Paths

**Topic:** 2-D dynamic programming (grid DP) · **Asked at:** Google, Amazon, Microsoft, Bloomberg, and many Indian product companies as a warm-up DP question

A robot stands in the top-left cell of a grid and wants to reach the bottom-right cell. On each step it may move only **down** one row or **right** one column. Count the routes, then make the grid harder. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 121                # your code
npm run test:solution -- 121   # the reference solution
```

---

## L1 · Count paths in an empty grid

```ts
export function uniquePaths(m: number, n: number): number;
```

- `m` is the number of rows and `n` the number of columns. Return how many different down/right routes go from `(0, 0)` to `(m - 1, n - 1)`.
- Constraints: `1 <= m, n <= 100`, and the tests only use sizes whose answer is at most `2 * 10^9`, so a plain `number` is exact.
- If `m` or `n` is not an integer, or is less than 1, throw a `RangeError`.

```ts
uniquePaths(3, 7); // 28
uniquePaths(3, 2); // 3   (RDD, DRD, DDR)
uniquePaths(1, 1); // 1   (you are already there)
```

## L2 · Obstacles, a modulus, and O(columns) memory

```ts
export const MOD = 1_000_000_007;
export function uniquePathsWithObstacles(grid: number[][]): number;
```

- `grid[r][c]` is `0` (open) or `1` (blocked). A route may not step on a blocked cell, including the start and the end.
- Return the number of routes **modulo `MOD`**, because a 1000 x 1000 grid has far more routes than fit in a number.
- An empty grid (`[]` or `[[]]`) has 0 routes. A blocked start or end gives 0.
- Grids can be up to 1000 x 1000. Use O(m·n) time and **O(n) extra memory** (one row, not a full table).

```ts
uniquePathsWithObstacles([
  [0, 0, 0],
  [0, 1, 0],
  [0, 0, 0],
]); // 2
```

## L3 · The cheapest path, and the moves that take it

```ts
export function minPathSum(grid: number[][]): { sum: number; path: string };
```

- Each cell now holds a cost (any integer, negatives allowed). The cost of a route is the sum of every cell it visits, including the start and the end.
- Return the smallest possible `sum`, and `path`: the route as a string of `'D'` and `'R'` characters, of length `(m - 1) + (n - 1)`.
- If several routes share the smallest sum, return the one whose `path` is **lexicographically smallest** (`'D'` comes before `'R'`).
- An empty grid throws a `RangeError`. Grids can be up to 1000 x 1000.

```ts
minPathSum([
  [1, 3, 1],
  [1, 5, 1],
  [4, 2, 1],
]); // { sum: 7, path: 'RRDD' }
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
