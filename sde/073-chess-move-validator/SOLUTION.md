# 073 · Chess move validator: Solution and analysis

## Why interviewers ask this

- **It's the classic "design a game" LLD question.** Everyone knows the rules, so the interviewer can spend the whole hour on design: how you represent the board, where each rule lives, and how you add new rules without rewriting old ones.
- **It tests layered rules.** Chess has three layers that people mix up: *how a piece moves*, *whether the move leaves your king safe*, and *special moves with history* (castling rights, en passant). Keeping them in separate functions is the main design skill being tested. The same layering shows up in real systems: a payment can be valid in shape, then rejected by fraud rules, then rejected again because of account history.
- **It rewards the simple, correct approach.** The cleanest way to decide "does this leave my king in check?" is to try the move on a copy and look. Candidates who try to reason about pins directly usually get lost.

**At SDE-2 level, they expect you to:** design the board and piece model quickly, get L1 and L2 working, and either code or clearly describe castling, en passant and checkmate detection, including their edge cases.

## The key idea

### Three layers, three functions

```
 isValidPieceMove(from, to)    L1  geometry + blocking + "not my own piece"
          │
 isLegalMove(from, to)         L2  my turn? L1 ok (or a special move)? king safe afterwards?
          │
 move(from, to)                L3  apply, then update turn, castling rights, en-passant square
```

Each layer calls the one above it and adds one concern. Nothing in L1 knows about check, and nothing in L2 knows about castling rights.

### "Make the move and look"

To check whether a move is legal, copy the board, apply the move to the copy, find your king, and ask "is this square attacked by the opponent?":

```
  . . . . r . . .     black rook on e8
  . . . . . . . .
  . . . . . . . .
  . . . . . . . .      White bishop e2 → d3?
  . . . . . . . .      On the copy, e2 becomes empty,
  . . . B . . . .      and the rook now sees e1.
  . . . . . . . .      → illegal (the bishop was pinned)
  . . . . K . . .
```

This one check handles pins, moving the king into an attack, ignoring an existing check, and the rare en-passant case where removing two pawns from a rank exposes the king. You don't need separate pin logic.

### Attack detection from the target square

To ask "is e1 attacked by black?", don't loop over every black piece. Look **outwards** from e1: is there a black knight a knight's jump away? A black pawn on the two squares that would attack it? A black king next to it? Walk the 4 straight lines until you hit a piece: is it a rook or queen? Walk the 4 diagonals: bishop or queen? That's at most a few dozen squares.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Piece movement | A flat 64-element array, `index = rank * 8 + file`. One `switch` on piece type. A shared `pathClear` for sliding pieces. |
| L2 | Check, legal moves | `attacked(board, square, by)` that looks outwards from the square. Legality = "apply on a copy, then is my king attacked?". |
| L3 | Castling, en passant, promotion, mate | Store **history as state**: a set of castling rights and the en-passant square. `applyTo` handles every side effect, so the legality check and the real move share one code path. |

### Why castling and en passant need extra state

Looking at the board alone, you can't tell if the king has moved and come back, or if the pawn beside you arrived by a double push on the last move. So the game keeps two small pieces of state: `castling` (a set like `{'K', 'q'}`) and `ep` (the skipped square or `null`). This is exactly what the FEN format stores, and it's why the constructor accepts them as options.

### Why `applyTo` is shared

`legal()` calls `applyTo` on a copy, and `move()` calls it on the real board. If the side effects (removing the en-passant pawn, moving the castling rook, promoting) lived only in `move()`, the legality check would simulate a different board from the one that actually gets played. That's how bugs like "en passant that exposes your own king" slip through.

### Castling is checked separately

Castling isn't a normal king move, and it has its own conditions: the king can't be in check, can't pass through an attacked square, and can't land on one. So `legal()` sends castling to `canCastle()` instead of the usual path. Note that on the queen side the rook passes b1, but the king doesn't, so b1 being attacked doesn't matter. The tests check this.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
private legal(from: number, to: number): boolean {
  const piece = this.board[from];
  if (!piece || piece.color !== this._turn) return false;
  if (this.isCastle(from, to)) return this.canCastle(from, to);
  if (!this.pieceMove(this.board, from, to) && !this.isEnPassant(from, to)) return false;
  const after = this.applyTo([...this.board], from, to, 'q');      // try it on a copy
  const king = after.findIndex((p) => p?.type === 'k' && p.color === piece.color);
  return king < 0 || !this.attacked(after, king, opp(piece.color));
}
```

```ts
private applyTo(b: Board, from: number, to: number, promotion: Promotion): Board {
  const piece = b[from]!;
  if (this.isEnPassant(from, to)) b[idx(fileOf(to), rankOf(from))] = null;   // pawn beside us
  if (this.isCastle(from, to)) { /* move the rook to the other side of the king */ }
  b[to] = piece;
  b[from] = null;
  if (piece.type === 'p' && rankOf(to) === (piece.color === 'w' ? 7 : 0)) b[to] = { color: piece.color, type: promotion };
  return b;
}
```

```ts
// After a move: rights are lost when the king moves or a rook leaves/is captured on its corner.
const corners: Record<number, string> = { 0: 'Q', 7: 'K', 56: 'q', 63: 'k' };
for (const sq of [from, to]) { const r = corners[sq]; if (r) this.castling.delete(r); }
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `isValidPieceMove` | O(8) | At most 7 squares on a sliding path. |
| `isAttacked` | O(1) in practice | At most 8 knight squares, 8 king squares, 2 pawn squares, and 8 rays of up to 7 squares. |
| `isLegalMove` | O(64) | Copying the board plus one attack check. |
| `legalMoves(from)` | O(64 × 64) worst case | Tries every target square. A real engine generates moves per piece instead. |
| `status()` | O(64 × 64 × 64) worst case | Stops at the first legal move found, so usually much faster. |
| Space | O(64) | Plus a copy per legality check. |

These numbers are tiny, so clarity wins here. Real engines use bitboards (64-bit integers, one per piece type) to do the same work with a few CPU instructions.

## Common mistakes

1. **Letting a sliding piece jump.** Forgetting to check the squares in between, or including the destination in the "must be empty" check (which forbids captures).
2. **Pawn direction and pawn captures.** White goes up, black goes down. A pawn can't capture straight ahead and can't move diagonally to an empty square (except en passant).
3. **Double push through a piece.** `e2→e4` must check that e3 is empty too.
4. **Writing separate pin-detection logic** instead of "apply on a copy and check the king". It's much more code and misses discovered checks.
5. **Allowing castling through check**, or forgetting that castling out of check is illegal. Also: checking b1 for attacks on the queen side, which wrongly forbids a legal castle.
6. **Never removing castling rights when a rook is captured** on its corner. The other side later "castles" with a rook that no longer exists.
7. **Keeping the en-passant square for more than one move**, or forgetting to remove the captured pawn (it's not on the destination square).
8. **Confusing stalemate with checkmate.** Both mean "no legal moves". The only difference is whether the king is currently in check.
9. **Mutating the real board during the legality check** and forgetting to undo it.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| start position, knights and pawns | Parsing the board and the basic rules. |
| sliding pieces | Blocking, capturing the first enemy, not going past it, wrong directions (mistake 1). |
| pawns | Direction, capture-only diagonals, blocked double push (mistakes 2 and 3). |
| kings, empty squares, null moves | Edge cases, and L1 ignores whose turn it is. |
| bad squares and boards | Input validation with `RangeError`. |
| attacks and check | Pawn attack direction, blocked lines. |
| pinned pieces | Legality by simulation (mistake 4). A rook pinned on a file can still move along it. |
| king into attack / next to the other king | The king's own moves are checked too. |
| moves that ignore a check | Only blocking, capturing or stepping away is legal. |
| only the side to move | Turn handling. |
| castling both sides | The rook moves too, the turn switches. |
| castling restrictions | No right, through check, out of check, blocked, and the b1 detail (mistake 5). |
| rights lost after king or rook moves | Rights are history, not board state (mistake 6). |
| en passant | Legal only right after the double push, and removes the right pawn (mistake 7). |
| promotion | Default queen, chosen piece, invalid choice. |
| check, checkmate, stalemate | Fool's mate and a classic queen stalemate (mistake 8). |
| illegal move throws | `IllegalMoveError`, and the game is unchanged. |

## How to test

```bash
cd practice/sde
npm test -- 073
npx vitest 073                  # watch mode
npx vitest run 073 -t "L2"      # one level
npm run test:solution -- 073
```

## Follow-up questions to expect

- **"How would you add threefold repetition and the 50-move rule?"** Keep a counter of moves since the last capture or pawn move (reset it on those, draw at 100 half-moves). For repetition, keep a map from a position key (board + turn + castling rights + en-passant square) to a count. Zobrist hashing gives a cheap 64-bit key that you can update incrementally with XOR on each move.
- **"How would you make move generation fast enough for an engine?"** Generate moves per piece instead of testing all 64 targets, and use bitboards: one 64-bit number per piece type, with precomputed attack tables for knights and kings and "magic bitboards" for sliding pieces. Stockfish works this way.
- **"How would you model this in an OO design?"** A `Piece` interface with a `canMove(board, from, to)` method per subclass is the textbook answer, and fine for an interview. Mention the trade-off: rules like castling and en passant involve two pieces and game history, so they belong in a `Game` or `Rules` class, not inside one piece.
- **"How would you run online games on a server?"** The server is the source of truth and validates every move with this engine. Clients send a move plus the move number, so a duplicate request is ignored. Store the move list, which lets you replay, audit and reconstruct any position, and push updates to both players over WebSockets.
- **"How would you undo a move?"** Either store snapshots (simple, more memory) or store, for each move, what it changed: the captured piece, the old castling rights and the old en-passant square. Undo puts those back. Engines use the second approach because they make and unmake millions of moves.
