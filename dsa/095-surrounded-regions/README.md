# 095 · Surrounded Regions

**Topic:** graphs (grid BFS/DFS from the border) · **Asked at:** Google, Amazon, Microsoft, Bloomberg, Adobe

A board holds `'X'` and `'O'` cells. A region of `'O'` cells (joined up, down, left or right) is **captured** if none of its cells is on the border of the board. Captured regions turn into `'X'`. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 095                  # your code
npm run test:solution -- 095     # the reference solution
```

---

## L1 · Capture surrounded regions

```ts
export function solve(board: string[][]): void;
```

- `board` is a rectangle of `'X'` and `'O'` strings.
- Change `board` **in place**: keep the same row arrays and replace captured `'O'` cells with `'X'`. Return nothing.
- A region survives if **any** of its cells is on the border (first or last row, first or last column), even if the path from the border is long and winding.
- Diagonal neighbours do not connect regions.
- An empty board stays empty.

```ts
const board = [
  ['X', 'X', 'X', 'X'],
  ['X', 'O', 'O', 'X'],
  ['X', 'X', 'O', 'X'],
  ['X', 'O', 'X', 'X'],
];
solve(board);
// [['X','X','X','X'],
//  ['X','X','X','X'],
//  ['X','X','X','X'],
//  ['X','O','X','X']]   the bottom 'O' is on the border, so it stays
```

## L2 · Large boards in place

Same function, but it must handle **1,000 × 1,000** boards in well under 1.5 seconds, including a board that is one giant surrounded region and a snake-shaped region that touches the border and winds through every row. Recursive flood fills overflow the stack here. Keep it O(rows × cols).

## L3 · Count closed regions without changing the board

```ts
export function countClosedRegions(board: readonly (readonly string[])[]): number;
```

- Return the number of `'O'` regions that `solve` would capture (regions with no cell on the border).
- **Don't change `board`.**
- An empty board returns `0`.

```ts
countClosedRegions([
  ['X', 'X', 'X', 'X', 'X', 'X', 'X'],
  ['X', 'O', 'X', 'O', 'X', 'O', 'X'],
  ['X', 'X', 'X', 'X', 'X', 'X', 'X'],
  ['X', 'O', 'O', 'X', 'X', 'O', 'O'],
]); // 3
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
