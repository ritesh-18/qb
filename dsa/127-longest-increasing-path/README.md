# 127 · Longest Increasing Path in a Matrix

**Topic:** DP on a DAG (DFS with memoisation, or topological order) · **Asked at:** Google, Meta, Amazon, Microsoft, Uber

You're given a grid of numbers. Starting from any cell, you may step up, down, left or right, but only onto a cell with a **strictly larger** value. How long is the longest walk? Then make it work on huge grids where the walk is hundreds of thousands of cells long, and finally return the walk itself. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 127                # your code
npm run test:solution -- 127   # the reference solution
```

---

## L1 · Length of the longest increasing path

```ts
export function longestIncreasingPath(matrix: number[][]): number;
```

- `matrix` is a rectangle of numbers (integers, possibly negative or very large). Moves are only to the 4 orthogonal neighbours; no diagonals, no wrap-around.
- Each step must go to a strictly larger value. Equal values block the step.
- Return the number of **cells** on the longest path. A single cell is a path of length 1. An empty grid (`[]` or `[[]]`) returns 0.

```ts
longestIncreasingPath([
  [9, 9, 4],
  [6, 6, 8],
  [2, 1, 1],
]); // 4: 1 → 2 → 6 → 9
```

## L2 · Big grids and very deep paths

Same function, harder limits:

- Grids up to **1000 x 1000**, well under 1.5 s.
- The longest path can be **250,000 cells** long (a "snake" grid that winds through every cell). A recursive DFS goes that many calls deep and crashes Node with `RangeError: Maximum call stack size exceeded`. Your solution must not depend on deep recursion.
- Also: a single row or column of 100,000 cells.

## L3 · Return the path

```ts
export type Cell = [row: number, col: number];
export function longestIncreasingPathCells(matrix: number[][]): Cell[];
```

- Return the cells of one longest increasing path, in walking order (smallest value first). Each consecutive pair must be orthogonal neighbours with strictly increasing values, and the length must equal `longestIncreasingPath(matrix)`.
- If several longest paths exist, any of them is accepted. An empty grid returns `[]`.
- Must handle the 250,000-cell snake quickly.

```ts
longestIncreasingPathCells([[9, 9, 4], [6, 6, 8], [2, 1, 1]]);
// [[2, 1], [2, 0], [1, 0], [0, 0]]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
