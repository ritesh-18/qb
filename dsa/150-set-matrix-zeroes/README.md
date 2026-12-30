# 150 · Set Matrix Zeroes

**Topic:** matrix · **Asked at:** Microsoft, Amazon, Meta, Oracle, Bloomberg

If a cell of a matrix is 0, set its whole row and whole column to 0. Do it **in place**, and then with only **O(1) extra memory** by storing your notes inside the matrix itself. The same "keep state inside the input" trick then solves one step of Conway's Game of Life. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 150                  # your code
npm run test:solution -- 150     # the reference solution
```

**Input:** a rectangular matrix of numbers (rows of equal length). Rows of different lengths throw a `RangeError`.

**Constraints:** up to 2,000 × 2,000 cells.

---

## L1 · Zero out rows and columns

```ts
const m = [
  [0, 1, 2, 0],
  [3, 4, 5, 2],
  [1, 3, 1, 5],
];
setZeroes(m);
// [0, 0, 0, 0],
// [0, 4, 5, 0],
// [0, 3, 1, 0]
```

```ts
export function setZeroes(matrix: number[][]): void;
```

- Only zeros that were in the matrix **at the start** spread. A cell you set to 0 must not cause more rows or columns to be cleared. Example: in `[[1, 2, 3], [4, 0, 6], [7, 8, 9]]`, only row 1 and column 1 become 0.
- Change the matrix you were given; return nothing. Empty matrices are left alone.

## L2 · O(1) extra space

Same function, with stricter rules:

- **O(1) extra memory.** No copy of the matrix, and no sets or arrays of the zero rows and columns. (Two sets would be O(m + n) extra memory, which is a good first answer but not this level's answer.) The tests can't measure your memory, so this one is on your honour; they do check that every row array keeps its identity, and they hammer the tricky cases below.
- Hint: use row 0 and column 0 as the marker arrays. Before overwriting them, remember in two booleans whether row 0 and column 0 themselves contained a zero.
- The tricky cases: a zero in the first row only, a zero in the first column only, and a zero at `[0][0]`.
- A 2,000 × 2,000 matrix with about 200,000 zeros must finish well within 1.5 seconds. Clearing a full row and column for every zero as you find it is O(zeros × (m + n)) and also breaks the "original zeros only" rule.

## L3 · Game of Life, one step in place

```ts
export function gameOfLife(board: number[][]): void;

const b = [[0, 0, 0],
           [1, 1, 1],
           [0, 0, 0]];
gameOfLife(b);   // [[0, 1, 0], [0, 1, 0], [0, 1, 0]]
```

Each cell is `1` (alive) or `0` (dead) and has up to 8 neighbours (including diagonals). All cells update **at the same time**:

- A live cell with 2 or 3 live neighbours stays alive; otherwise it dies.
- A dead cell with exactly 3 live neighbours becomes alive.
- Cells outside the board count as dead.

Rules for this level:

- Update `board` in place, with O(1) extra memory and the same row arrays. Every cell's next state must be computed from the **old** states of its neighbours, even though you're overwriting the board as you go.
- Any cell value other than 0 or 1 throws a `RangeError`. An empty board is left alone.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
