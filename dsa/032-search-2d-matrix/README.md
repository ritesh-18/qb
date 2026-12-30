# 032 · Search a 2D Matrix

**Topic:** binary search · **Asked at:** Amazon, Microsoft, Adobe, Goldman Sachs, and as a warm-up at many Indian product companies

A sorted list has been cut into rows. Find a value in it without scanning every cell. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 032                # your code
npm run test:solution -- 032   # the reference solution
```

---

## L1 · Does the matrix contain the target?

The matrix has `m` rows and `n` columns. Each row is sorted in ascending order, and **the first value of each row is greater than the last value of the row before it.** Read row by row, it's one sorted list.

```ts
const matrix = [
  [1, 3, 5, 7],
  [10, 11, 16, 20],
  [23, 30, 34, 60],
];
searchMatrix(matrix, 3);   // true
searchMatrix(matrix, 13);  // false
```

```ts
export function searchMatrix(matrix: number[][], target: number): boolean;
```

- Every row has the same length. The matrix may be empty (`[]`) or have empty rows (`[[]]`); then return `false`.
- Values are integers in the range ±10^9. Don't modify the matrix.

## L2 · O(log(m·n)), and return the position

- `searchMatrix` must run in **O(log(m·n))**. The tests search a 1000 × 1000 matrix 100,000 times in under 1.5 s. Scanning every cell would take about 10^11 steps. (Scanning down the first column and then binary searching one row is O(m + log n). It may squeeze under the limit, but it isn't the answer the interviewer wants.)
- Add `locate`, which returns the `[row, col]` of the target, or `null`:

```ts
export function locate(matrix: number[][], target: number): [number, number] | null;

locate(matrix, 16);  // [1, 2]
locate(matrix, 13);  // null
```

## L3 · Rows and columns sorted separately

Now the matrix is only sorted **along each row (left to right) and down each column (top to bottom)**. A row can start with a smaller value than the end of the row above.

```ts
const grid = [
  [1, 4, 7, 11],
  [2, 5, 8, 12],
  [3, 6, 9, 16],
];
searchMatrixII(grid, 5);   // true
searchMatrixII(grid, 10);  // false
kthSmallest(grid, 4);      // 4   (sorted: 1 2 3 4 5 6 7 8 9 11 12 16)
```

```ts
export function searchMatrixII(matrix: number[][], target: number): boolean;
export function kthSmallest(matrix: number[][], k: number): number;
```

- `searchMatrixII` must be **O(m + n)**. The tests run 5,000 searches on a 1000 × 1000 grid.
- `kthSmallest` returns the k-th smallest value (k is 1-based, duplicates count separately). If `k < 1` or `k > m·n`, throw a `RangeError`. It must be much faster than sorting all the values: the tests ask 50 queries on a 1000 × 1000 grid in under 1.5 s. Aim for O((m + n) · log(max − min)).
- Values may repeat in L3.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
