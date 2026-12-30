# 149 · Spiral Matrix

**Topic:** matrix · **Asked at:** Microsoft, Amazon, Apple, Google, Meta

Read a matrix in **spiral order**: along the top row to the right, down the right column, back along the bottom row, up the left column, then the same again one ring further in, until every cell is visited. Then find the k-th cell of the spiral without walking it, and build a spiral-numbered matrix. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 149                  # your code
npm run test:solution -- 149     # the reference solution
```

**Input:** a matrix as an array of rows. All rows must have the same length.

**Coordinates:** `[row, col]`, 0-based, with row 0 at the top.

---

## L1 · Spiral order

```ts
spiralOrder([
  [1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
]);
// [1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7]
```

```ts
export function spiralOrder<T>(matrix: T[][]): T[];
```

- Every cell appears exactly once. Watch out for the last ring when it is a single row or a single column: don't walk it twice.
- `[]` and `[[]]` return `[]`. Rows of different lengths throw a `RangeError`.

## L2 · Jump straight to the k-th cell

```ts
export type Cell = [row: number, col: number];
export function spiralCellAt(rows: number, cols: number, k: number): Cell;

spiralCellAt(3, 4, 0);   // [0, 0]
spiralCellAt(3, 4, 4);   // [1, 3]
spiralCellAt(3, 4, 11);  // [1, 2]  (the last cell)
```

- Return the cell visited at step `k` (0-based) of the spiral over a `rows × cols` grid, **without walking the spiral**.
- The test uses a 10,000,000 × 9,000,000 grid (9 × 10^13 cells) and 100,000 random queries, in under 1.5 seconds. Walking even one query is impossible; you need roughly O(log(min(rows, cols))) per query.
- Hint: ring L (0-based) starts after `rows · cols − (rows − 2L) · (cols − 2L)` cells. That count grows with L, so you can binary search for the ring, then work out the position on its four sides.
- `rows` and `cols` must be positive safe integers, and `k` an integer in `[0, rows · cols − 1]`. Otherwise throw a `RangeError`.

## L3 · Generate a spiral matrix

```ts
export function generateSpiral(rows: number, cols: number): number[][];

generateSpiral(3, 3);
// [[1, 2, 3],
//  [8, 9, 4],
//  [7, 6, 5]]
```

- Fill a `rows × cols` matrix with `1, 2, ..., rows · cols` in spiral order. Reading the result with `spiralOrder` gives `1, 2, 3, ...`.
- If either size is 0, return `[]`. Negative or non-integer sizes throw a `RangeError`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
