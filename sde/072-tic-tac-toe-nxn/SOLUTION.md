# 072 · Tic-tac-toe N×N: Solution and analysis

## Why interviewers ask this

- **It looks easy, so the details decide the result.** Everyone can write a 3×3 game. The interviewer is watching whether you find the O(1) win check, whether you model the game state cleanly (board, turn, status), and whether invalid moves leave the state untouched.
- **It's a classic LLD (low-level design) warm-up.** Questions like this show how you split responsibilities: who validates a move, who owns the turn, where the win rule lives. The same skills apply to booking systems and payment flows later in this track.
- **The follow-ups go deep quickly.** "Make it K in a row" (that's Gomoku / Connect-style games), "add undo", "build a computer player". The last one is a real algorithm: minimax with alpha-beta pruning, the same idea behind classic chess engines.

**At SDE-2 level, they expect you to:** reach the counter trick for L1 without hints (or with one small hint), write clean and well-validated code, explain why L2 needs a different approach, and discuss minimax clearly even if you don't finish coding it.

## The key idea

### L1: one counter per line

Give X the value +1 and O the value -1. Keep a running sum for each row, each column and the two diagonals.

```
 n = 3      cols:  [ +1, 0, -1 ]
                    X  .  O        rows: [  0 ]
                    .  X  .              [ +1 ]
                    .  .  .              [  0 ]
            diag = +2   anti = 0
```

A line is full of X exactly when its sum is `+n`, and full of O when it's `-n`. A move touches at most four counters (its row, its column, and possibly the two diagonals), so checking for a win is O(1). The trick only works because a line must be **completely** filled, so a mixed line can never reach ±n.

A cell is on the main diagonal when `row === col`, and on the anti-diagonal when `row + col === n - 1`. The centre of an odd board is on both.

### L2: count outwards from the last move

With K in a row on a bigger board, a winning line can start anywhere, so the counter trick breaks down. (You'd need a counter for every window of length k.) But the only line that can be *new* after a move is one that passes through that move. So walk outwards from the new mark in four directions and add both sides:

```
 k = 4, X just played at *

   X X * X      left: 2   right: 1   total: 2 + 1 + 1 = 4  → win
```

Each direction stops after at most k steps, so a move costs O(k).

### L3: minimax with alpha-beta

Minimax explores the game tree: on your turn you pick the child with the highest score, on the opponent's turn they pick the lowest. **Alpha-beta pruning** skips branches that can't change the result:

- `alpha` is the best score the maximising side is already guaranteed.
- `beta` is the best (lowest) score the minimising side is already guaranteed.
- When `alpha >= beta`, the opponent would never let the game reach this position, so stop searching it.

The answer is the same as plain minimax. Only the work changes.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | N×N, win check | Row, column and diagonal counters with ±1. O(1) per move, O(n) memory. |
| L2 | N×M board, K in a row | Count outwards from the last move in 4 directions. O(k) per move. |
| L3 | Undo/redo, AI | A history stack and a redo stack. Minimax with alpha-beta and depth-adjusted scores. |

### Why validate everything before changing anything

`move` checks game-over, bounds and occupancy *before* it writes to the board. If it wrote first and then threw, the board would hold a mark that the turn counter doesn't know about. This "validate, then mutate" order is the same rule you'll use in every state machine in this track (payments, orders, bookings).

### Undo: why the status simply goes back to `'playing'`

The game was in progress before the undone move. If it hadn't been, that move would have been rejected. So undo never needs to recompute the winner. That's a small proof that saves code. In L2 the turn isn't stored at all: it's derived from `history.length % 2`, so undo and redo can't get it wrong.

A new move must clear the redo stack. Otherwise "redo" would replay a move into a position it was never made from. Text editors follow the same rule (see question 083).

### Why the score depends on depth

If every win scores +1, the AI can't tell "win now" from "win in three moves", and in practice it may play the slow one. With `10 - depth` for a win, the immediate win scores 9 and a later win scores 7, so it always takes the fast one. Losses use `depth - 10`, so when it's lost it delays the loss as long as possible, which is what a sensible player does.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// L1: O(1) per move
const d = p === 'X' ? 1 : -1;
this.rows[row]! += d;
this.cols[col]! += d;
if (row === col) this.diag += d;
if (row + col === n - 1) this.anti += d;
const target = d * n;
if (this.rows[row] === target || this.cols[col] === target || this.diag === target || this.anti === target) {
  this._status = p;
} else if (this.moves === n * n) {
  this._status = 'draw';
}
```

```ts
// L2: count both sides of the new mark
for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
  const count = 1 + this.countFrom(row, col, dr, dc, p) + this.countFrom(row, col, -dr, -dc, p);
  if (count >= this.k) return (this._status = p);
}
```

```ts
// L3: alpha-beta, scored from `player`'s view
const search = (toMove: Player, depth: number, alpha: number, beta: number): number => {
  nodes++;
  const w = winnerOf(b);
  if (w) return w === player ? 10 - depth : depth - 10;
  const maximizing = toMove === player;
  let best = maximizing ? -Infinity : Infinity;
  let any = false;
  for (each empty cell) {
    any = true;
    place(toMove); const s = search(other(toMove), depth + 1, alpha, beta); unplace();
    if (maximizing) { best = Math.max(best, s); alpha = Math.max(alpha, s); }
    else            { best = Math.min(best, s); beta  = Math.min(beta, s); }
    if (alpha >= beta) return best;   // prune
  }
  return any ? best : 0;               // full board: draw
};
```

At the root, a move replaces the current best only when its score is **strictly** greater. That keeps the first best move in row-major order, and it's also what makes alpha-beta safe at the root: a pruned child only returns an upper bound, but that bound is never greater than the best score found so far, so it can't be picked by mistake.

## Complexity

| Operation | Time | Space |
| --- | --- | --- |
| L1 `move`, `get` | O(1) | O(n²) for the board, O(n) for the counters |
| L2 `move` | O(k) | O(rows × cols) |
| L3 `undo`, `redo` | O(1) undo, O(k) redo (it replays the move) | O(moves) for the stacks |
| `bestMove` | At most O(9!) positions. Alpha-beta visits far fewer. | O(9) recursion depth |

If you don't need the board for display, L1 can drop the n×n board and keep only a `Set` of taken cells. The counters alone decide the winner.

## Common mistakes

1. **Scanning the whole row and column after each move.** That's O(n), and the question asked for O(1). It's correct but misses the point of L1.
2. **Forgetting the anti-diagonal condition** `row + col === n - 1`, or checking diagonals for every cell instead of only cells on them.
3. **Only counting in one direction in L2.** Filling the gap in `X X _ X` is a win, but a one-directional count sees only 2 or 1.
4. **Letting a line wrap around the edge**, for example treating `(0, 4)` and `(1, 0)` as neighbours on a 5-wide board because of flat-index arithmetic.
5. **Changing the turn or board before validation**, so a rejected move still costs the player their turn.
6. **Not clearing redo on a new move.** Redo then replays a move into a different position.
7. **Scoring every win as +1 in minimax.** The AI may "win slowly" and miss an immediate win.
8. **Mutating the caller's board in `bestMove`** and forgetting to undo a trial move on some return path. Copy the board once, then place and remove marks in pairs.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| X moves first, players alternate, a row wins | The basic contract and the shape of `status`. |
| column, diagonal and anti-diagonal wins | Every counter is used, including on a 4×4 board. |
| draw when the board fills | Draw only when full **and** no winner. |
| 1×1 board | Edge case: the first move fills every line. |
| rejects bad moves; turn unchanged | Validation happens before any change (mistake 5). |
| 200k moves on 20×20 boards | A rough check that `move` doesn't scan. |
| K in a row on a wide board | The rectangular board and `k < n`. |
| filling a gap in the middle | Counting both directions (mistake 3). |
| anti-diagonal and no wrap-around | Mistake 4. |
| K-1 is not a win; full board is a draw | Off-by-one in the count, and the L2 draw rule. |
| undo/redo basics | Turn and board restored. |
| undo a winning move, new move clears redo | Status reopens; redo history is dropped (mistake 6). |
| immediate win and block | The AI basics, with the answer not first in row-major order. |
| prefers the faster win | Depth-adjusted scoring (mistake 7). Two earlier moves also win, but later. |
| empty board is a draw; nodes below the full tree | Perfect play is a draw, and pruning actually happens. |
| board unchanged; bad input rejected | Mistake 8 and input validation. |

## How to test

```bash
cd practice/sde
npm test -- 072
npx vitest 072                  # watch mode
npx vitest run 072 -t "L2"      # one level
npm run test:solution -- 072
```

## Follow-up questions to expect

- **"Can you do L2 in O(1) per move too?"** Not with simple counters, because a line of length k can start at many positions. You could keep, for each cell and direction, the length of the run ending there (like union-find on runs), but the update still touches up to k cells when runs merge. O(k) is the honest answer, and k is small in practice.
- **"How would minimax work on a 15×15 Gomoku board?"** The tree is far too big. You limit the search depth, score non-final positions with a heuristic (open threes, open fours), order moves so the best ones are tried first (which makes alpha-beta prune much more), and only consider cells near existing stones. Real engines also cache positions they've already scored in a transposition table.
- **"Speed up the 3×3 AI."** Cache results by board state (there are at most 3⁹ = 19,683 boards), and use symmetry: the 8 rotations and reflections of a board have the same value.
- **"Make it multiplayer over the network."** The server owns the game state and validates every move. Clients send `move(row, col)` with a game id and a move number, so a duplicate or out-of-order request is rejected. Store the move list, not just the board, so you can replay or audit a game.
- **"How would you support more than two players or different win rules?"** Pull the win rule out behind an interface (`WinRule.check(board, lastMove)`) and keep the player list as an array with a turn index. That's the strategy pattern, and it keeps the game class from growing a new `if` for every variant.
