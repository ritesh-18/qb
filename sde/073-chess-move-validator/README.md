# 073 · Chess move validator

**Topic:** LLD, rule modelling, simulation, state machines · **Asked at:** Amazon, Microsoft, Google, Atlassian, chess.com-style product companies

Build the rules engine for chess: which moves each piece can make, check detection, and finally castling, en passant, promotion, checkmate and stalemate. There's no AI and no move notation, only "is this move allowed?". Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 073                  # your code
npm run test:solution -- 073     # the reference solution
```

**Board format.** The constructor takes 8 strings, from rank 8 (black's back rank) down to rank 1. Each string has 8 characters for files a to h. `.` is empty, uppercase is white, lowercase is black: `p n b r q k` are pawn, knight, bishop, rook, queen, king. Squares are written like `'e4'`. `START_POSITION` is exported.

---

## L1 · How each piece moves

```ts
const g = new Chess();                 // start position, white to move
g.pieceAt('e1');                       // { color: 'w', type: 'k' }
g.isValidPieceMove('b1', 'c3');        // true   knight jump
g.isValidPieceMove('a1', 'a5');        // false  the a2 pawn is in the way
g.isValidPieceMove('e2', 'e4');        // true   pawn double push
```

- `new Chess(rows?, options?)`. Throw `RangeError` unless `rows` is exactly 8 strings of exactly 8 characters from `.pnbrqkPNBRQK`. `options.turn` is `'w' | 'b'` (default `'w'`).
- `turn` getter. `pieceAt(square)` returns `{ color, type }` or `null`.
- `isValidPieceMove(from, to)` checks **only** the movement rules, using the pieces on the board. It ignores whose turn it is and ignores check. It returns `false` if `from` is empty, if `from === to`, or if `to` holds a piece of the same colour.
  - **Knight:** an L shape, jumps over pieces.
  - **King:** one square in any direction (castling is L3).
  - **Rook / bishop / queen:** straight / diagonal / either, any distance, and every square in between must be empty. They may capture the first enemy piece they reach.
  - **Pawn:** one square forward to an empty square, or two squares forward from its starting rank (rank 2 for white, rank 7 for black) if both squares are empty. Captures one square diagonally forward, only if an enemy piece is there. White moves up the board (towards rank 8), black moves down. (En passant is L3.)
- Any method given a square that isn't `a1`–`h8` throws `RangeError`.

## L2 · Check, and no moving into check

- `isAttacked(square, by)`: is the square attacked by any piece of colour `by`? Pawns attack diagonally forward (for their own colour), even if the square is empty.
- `isInCheck(color)`: is that colour's king attacked?
- `isLegalMove(from, to)`: the piece on `from` must belong to the side to move, the move must follow the L1 rules, and after the move the mover's own king must **not** be attacked. This covers pinned pieces, the king walking into an attack, and moves that fail to deal with an existing check.
- `legalMoves(from)`: every target square for which `isLegalMove` is true, sorted alphabetically. Empty array for an empty square or the other side's piece.
- Constructor option `turn` is how tests set up a position with black to move.

## L3 · Special moves and the end of the game

New constructor options:

- `castling?: string`: castling rights, any of `'KQkq'` (K = white king side, Q = white queen side, lowercase for black). `'-'` or `''` means none. **Default:** `'KQkq'` when `rows` is omitted (the start position), otherwise `''`.
- `enPassant?: string | null`: the square a pawn just skipped over with a double push. Default `null`.

New behaviour:

- `move(from, to, promotion = 'q')` plays a legal move, or throws `IllegalMoveError` (exported) and changes nothing. Throw `RangeError` if `promotion` isn't one of `'q' | 'r' | 'b' | 'n'`. After a move the turn switches.
- **Castling** is written as the king moving two squares (`e1→g1`, `e1→c1`, `e8→g8`, `e8→c8`); the rook jumps to the other side of the king. Allowed only if: the right still exists, king and rook are on their start squares, the squares between them are empty, and the king is not in check, does not pass through an attacked square, and does not land on one. (On the queen side, b1/b8 may be attacked: the king doesn't cross it.)
- Rights are lost for good when the king moves (both rights) or when a rook leaves its corner or is captured there.
- **En passant:** right after an enemy pawn's double push, a pawn beside it may capture it by moving diagonally onto the skipped square. The captured pawn is removed. The chance is gone after any other move. `isLegalMove` returns `true` for it, `isValidPieceMove` (L1) still returns `false`.
- **Promotion:** a pawn reaching the last rank becomes the `promotion` piece.
- `status()` for the side to move: `'checkmate'` (in check, no legal moves), `'stalemate'` (not in check, no legal moves), `'check'`, or `'ongoing'`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
