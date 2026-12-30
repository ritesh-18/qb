# 086 · Word Search

**Topic:** backtracking, grid DFS · **Asked at:** Amazon, Microsoft, Meta, Bloomberg, Uber

You get a grid of letters and a word. Decide whether the word can be traced through the grid by stepping between cells that share an edge (up, down, left or right), using each cell at most once. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 086                  # your code
npm run test:solution -- 086     # the reference solution
```

**Input:** `board` is an array of rows, every row the same length, each cell a one-character string. Letters are case-sensitive. `word` is a string.
**Constraints:** up to 12 × 12 cells, words up to about 150 characters.

---

## L1 · Does the word exist?

```ts
export function exist(board: string[][], word: string): boolean;
```

```ts
const board = [
  ['A', 'B', 'C', 'E'],
  ['S', 'F', 'C', 'S'],
  ['A', 'D', 'E', 'E'],
];
exist(board, 'ABCCED'); // true
exist(board, 'SEE');    // true
exist(board, 'ABCB');   // false: it would need the B cell twice
```

- Moves are horizontal or vertical only. Diagonal steps don't count.
- A cell can appear at most once in one path.
- The empty word always exists (`true`). An empty board (`[]`) contains no non-empty word.

## L2 · Fast on adversarial boards

Same function, same answers, but it must stay fast where a plain DFS explodes. The tests use 12 × 12 boards of nearly all `'a'` and give each call well under 1.5 seconds.

- **Letter-count check:** if the board has fewer copies of some letter than the word needs, or the word is longer than the number of cells, return `false` without searching.
- **Start from the rarer end:** if the word's last letter appears on the board fewer times than its first letter, search for the reversed word instead. A path for the reversed word is the same path walked backwards, so the answer doesn't change.

## L3 · Return the path

```ts
export type Cell = [number, number]; // [row, col]
export function findPath(board: string[][], word: string): Cell[] | null;
```

- Return the cells of a path that spells `word`, in order, or `null` if there is none. The empty word returns `[]`.
- If several paths exist, return the **lexicographically smallest** one: compare the paths cell by cell, and compare cells by row first, then column. (Hint: try start cells in row-major order and neighbours in the order up, left, right, down. The first path the DFS finds is then the smallest.)
- Use the L2 letter-count check, but don't reverse the word here, because that would change which path counts as smallest.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
