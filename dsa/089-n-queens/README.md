# 089 · N-Queens

**Topic:** backtracking, bitmasks · **Asked at:** Amazon, Google, Microsoft, Goldman Sachs

Place `n` chess queens on an `n × n` board so that no two attack each other: no two share a row, a column or a diagonal. List every such board, then count them fast, then complete a board where some queens are already fixed. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 089                  # your code
npm run test:solution -- 089     # the reference solution
```

**Constraints:** L1 is tested up to `n = 8`. L2 up to `n = 12`. L3 up to `n = 20`.

---

## L1 · Every solution as a board

```ts
export function solveNQueens(n: number): string[][];
```

```ts
solveNQueens(4);
// [ ['.Q..', '...Q', 'Q...', '..Q.'],
//   ['..Q.', 'Q...', '...Q', '.Q..'] ]
```

- Each board is an array of `n` strings, one per row. `'Q'` is a queen and `'.'` is an empty square.
- Return every solution exactly once. **The order of boards doesn't matter** (the tests sort them).
- `n = 2` and `n = 3` have no solutions, so return `[]`. `n = 1` returns `[['Q']]`.
- Throw a `RangeError` if `n` is not an integer or is less than 1.

## L2 · Count the solutions, fast

```ts
export function totalNQueens(n: number): number;
```

- Return the number of solutions without building boards. For example `totalNQueens(8)` is `92` and `totalNQueens(12)` is `14200`.
- Use **bitmasks**: keep the attacked columns and the two kinds of attacked diagonals as integers, and find free squares with bit operations. The tests count `n = 10, 11, 12` and expect a fraction of the 1.5-second limit. Trying every permutation of columns (`12!` is about 479 million) is far too slow.
- Throw a `RangeError` if `n` is not an integer, is less than 1, or is greater than 30 (so the masks fit in a 32-bit integer).

## L3 · Complete a partly filled board

```ts
export function completeQueens(n: number, placed: number[]): number[] | null;
```

```ts
completeQueens(8, [-1, -1, -1, -1, -1, -1, -1, -1]); // [0, 4, 7, 5, 2, 6, 1, 3]
completeQueens(4, [1, -1, -1, -1]);                  // [1, 3, 0, 2]
completeQueens(4, [0, -1, -1, -1]);                  // null: no solution has a queen at (0, 0)
```

- `placed[r]` is the column of a queen that is already fixed in row `r`, or `-1` if row `r` is still empty.
- Return a full solution as an array `cols` where `cols[r]` is the queen's column in row `r`. It must keep every fixed queen where it is.
- If several completions exist, return the **lexicographically smallest** array (compare `cols[0]` first, then `cols[1]`, and so on).
- Return `null` if the fixed queens already attack each other, or if no completion exists.
- Throw a `RangeError` if `n` is invalid, if `placed.length !== n`, or if any entry is not an integer from `-1` to `n - 1`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
