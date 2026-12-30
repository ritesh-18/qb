# 072 · Tic-tac-toe N×N

**Topic:** LLD, game design, counting tricks, game-tree search · **Asked at:** Microsoft, Amazon, Flipkart, Swiggy, many startup LLD rounds

Design a tic-tac-toe game that works on any board size and checks for a winner in O(1) per move. Then generalise it to "K in a row" on a rectangular board, and finish with undo/redo and an unbeatable 3×3 AI. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 072                  # your code
npm run test:solution -- 072     # the reference solution
```

---

## L1 · N×N board, O(1) win check

```ts
const g = new TicTacToe(3);
g.currentPlayer;   // 'X'  (X always moves first)
g.move(0, 0);      // 'playing'
g.move(1, 0);      // 'playing'   (O)
g.move(0, 1);      // 'playing'
g.move(1, 1);      // 'playing'
g.move(0, 2);      // 'X'         X filled row 0
g.status;          // 'X'
```

- Types: `Player = 'X' | 'O'`, `Status = 'playing' | 'X' | 'O' | 'draw'`, `Cell = Player | null`.
- `new TicTacToe(n)`: an n×n board. `n` must be an integer ≥ 1, or throw `RangeError`.
- `move(row, col)` places the current player's mark, switches the turn, and returns the new `status`. A player wins by filling a **whole** row, column, the main diagonal or the anti-diagonal. If the board is full and nobody has won, the status is `'draw'`.
- `get(row, col)` returns the cell's `Cell` value.
- `status` and `currentPlayer` are read-only getters.
- Throw `InvalidMoveError` (exported) when the cell is off the board, already taken, or the game is already over (the message must contain `over` in that case). A failed move changes nothing, not even the turn.
- **Each `move` must be O(1).** Don't scan the row or column.

## L2 · K in a row on an N×M board

- `new KInARowGame({ rows, cols, k })`. A player wins with `k` of their marks in a straight line: horizontal, vertical, diagonal or anti-diagonal. Lines don't wrap around the edges.
- All three values must be integers ≥ 1, and `k` must not be larger than `max(rows, cols)`. Otherwise throw `RangeError`.
- Same API as L1: `move`, `get`, `status`, `currentPlayer`, same `InvalidMoveError` rules, same draw rule (board full, no winner).
- A move can complete a line from the middle (for example, `X X _ X` and X fills the gap), so count in **both** directions from the new mark.
- Aim for O(k) per move.

## L3 · Undo, redo and a minimax AI

On `KInARowGame`:

- `undo(): boolean` takes back the last move. Returns `false` if there's nothing to undo. The turn goes back to whoever made that move, and if the undone move had ended the game, the status goes back to `'playing'`.
- `redo(): boolean` replays the last undone move. Returns `false` if there's nothing to redo. Making a **new** move clears the redo history.

A standalone function:

- `bestMove(board: Cell[][], player: Player): BestMove` returns `{ row, col, score, nodes }` for a 3×3 board.
  - Use **minimax with alpha-beta pruning**, assuming both sides play perfectly.
  - `score` is from `player`'s point of view: positive means `player` can force a win, `0` a draw, negative a loss. **A faster win must score higher than a slower win** (and a slower loss higher than a faster one). The reference uses `10 - depth` for a win and `depth - 10` for a loss.
  - If several moves have the best score, return the first one in row-major order (row 0 left to right, then row 1, …).
  - `nodes` is the number of positions your search visited. With pruning it must be well below 549,946, the size of the full tic-tac-toe game tree.
  - Don't modify the board you're given.
  - Throw `RangeError` if the board isn't 3×3, and `InvalidMoveError` if someone has already won or the board is full.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
