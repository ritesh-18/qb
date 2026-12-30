# 090 · Sudoku Solver

**Topic:** backtracking, bitmasks, constraint propagation · **Asked at:** Amazon, Google, Microsoft, Uber, Apple

Fill a 9 × 9 Sudoku grid so that every row, every column and every 3 × 3 box contains the digits 1 to 9 exactly once. First solve it correctly, then make the solver fast on puzzles built to defeat naive search, then count how many solutions a puzzle has. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 090                  # your code
npm run test:solution -- 090     # the reference solution
```

**Input:** `board` is an array of 9 rows, each an array of 9 one-character strings. Each cell is `'1'` to `'9'` (a given) or `'.'` (empty).

---

## L1 · Solve the board in place

```ts
export function solveSudoku(board: string[][]): boolean;
```

```ts
const board = [
  ['5','3','.','.','7','.','.','.','.'],
  ['6','.','.','1','9','5','.','.','.'],
  // ... 7 more rows
];
solveSudoku(board); // true, and every '.' in board is now a digit
```

- If the puzzle can be solved, fill every `'.'` with a digit so the grid is valid, keep every given as it is, and return `true`. If it has more than one solution, any one is fine.
- Return `false` and **leave the board exactly as it was** if:
  - the givens already clash (the same digit twice in a row, column or box), or
  - the givens are consistent but no solution exists.
- An already-complete valid grid returns `true` unchanged. An empty grid (all `'.'`) is solvable.
- Throw a `RangeError` if the board isn't 9 × 9, or a cell is anything other than `'1'` to `'9'` or `'.'`.

## L2 · Fast on hard puzzles

Same function, same behaviour, but it must solve puzzles designed to defeat naive search in well under 1.5 seconds each. The tests include:

- a puzzle designed against row-major brute force (its first row is empty and the search has to undo a huge number of early guesses),
- Arto Inkala's 2012 puzzle,
- an empty board, an unsolvable board, and 50 random puzzles with 55 empty cells.

Use both of these:

- **Bitmasks:** keep a 9-bit mask of used digits for each row, column and box. The candidates for a cell are `~(row | col | box) & 0x1ff`, which is O(1).
- **Most constrained cell first (MRV, "minimum remaining values"):** at each step, fill the empty cell with the fewest candidates. If some cell has zero, backtrack at once. If it has one, it's forced.

## L3 · Count solutions

```ts
export function countSolutions(board: string[][], limit?: number): number; // limit defaults to 2
```

- Return the number of solutions, but stop counting once it reaches `limit`. So the result is `min(real count, limit)`.
- The default `limit = 2` answers the question puzzle makers care about: "is the solution unique?" (`1` means yes, `2` means no, `0` means unsolvable).
- **Don't change `board`.**
- Clashing givens return `0`. Throw a `RangeError` if `limit` isn't an integer of at least 1, or if the board is malformed (same rules as L1).

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
