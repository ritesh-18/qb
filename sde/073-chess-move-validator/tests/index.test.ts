import { describe, it, expect } from 'vitest';
import { Chess, IllegalMoveError, type ChessOptions } from '../src/index';

/** Build a position from a map like { e1: 'K', e8: 'k' }. Uppercase is white. */
function position(pieces: Record<string, string>, options: ChessOptions = {}): Chess {
  const grid = Array.from({ length: 8 }, () => Array<string>(8).fill('.'));
  for (const [sq, ch] of Object.entries(pieces)) {
    const file = sq.charCodeAt(0) - 97;
    const rank = Number(sq[1]);
    grid[8 - rank]![file] = ch;
  }
  return new Chess(grid.map((r) => r.join('')), options);
}

function play(game: Chess, moves: string[]) {
  for (const m of moves) game.move(m.slice(0, 2), m.slice(2, 4));
}

describe('L1 · piece movement rules', () => {
  it('reads the start position and moves knights and pawns', () => {
    const g = new Chess();
    expect(g.pieceAt('e1')).toEqual({ color: 'w', type: 'k' });
    expect(g.pieceAt('d8')).toEqual({ color: 'b', type: 'q' });
    expect(g.pieceAt('e4')).toBeNull();
    expect(g.isValidPieceMove('b1', 'c3')).toBe(true);
    expect(g.isValidPieceMove('b1', 'a3')).toBe(true);
    expect(g.isValidPieceMove('b1', 'd2')).toBe(false); // own pawn there
    expect(g.isValidPieceMove('e2', 'e3')).toBe(true);
    expect(g.isValidPieceMove('e2', 'e4')).toBe(true);
    expect(g.isValidPieceMove('e2', 'e5')).toBe(false);
    expect(g.isValidPieceMove('a1', 'a5')).toBe(false); // rook blocked by its pawn
  });

  it('rooks, bishops and queens slide until blocked, and may capture the first enemy', () => {
    const g = position({ d4: 'R', d6: 'P', b4: 'p', f6: 'B', h8: 'n', a1: 'Q', a2: 'p' });
    expect(g.isValidPieceMove('d4', 'd5')).toBe(true);
    expect(g.isValidPieceMove('d4', 'd6')).toBe(false); // own piece
    expect(g.isValidPieceMove('d4', 'd8')).toBe(false); // jumps over d6
    expect(g.isValidPieceMove('d4', 'h4')).toBe(true);
    expect(g.isValidPieceMove('d4', 'b4')).toBe(true); // capture
    expect(g.isValidPieceMove('d4', 'a4')).toBe(false); // behind the captured piece
    expect(g.isValidPieceMove('d4', 'e5')).toBe(false); // rooks don't go diagonally
    expect(g.isValidPieceMove('f6', 'h8')).toBe(true);
    expect(g.isValidPieceMove('f6', 'f7')).toBe(false);
    expect(g.isValidPieceMove('a1', 'h8')).toBe(false); // f6 blocks the long diagonal
    expect(g.isValidPieceMove('a1', 'c3')).toBe(true);
    expect(g.isValidPieceMove('a1', 'e5')).toBe(false); // the rook on d4 is in the way
    expect(g.isValidPieceMove('a1', 'a2')).toBe(true);
    expect(g.isValidPieceMove('a1', 'a3')).toBe(false);
    expect(g.isValidPieceMove('a1', 'b3')).toBe(false); // not a line
  });

  it('pawns push straight, capture diagonally, and move in their own direction', () => {
    const g = position({ e4: 'P', d5: 'p', e2: 'P', e3: 'n', d7: 'p', c6: 'P', h7: 'p' });
    expect(g.isValidPieceMove('e4', 'e5')).toBe(true);
    expect(g.isValidPieceMove('e4', 'd5')).toBe(true);
    expect(g.isValidPieceMove('e4', 'f5')).toBe(false); // nothing to capture
    expect(g.isValidPieceMove('e4', 'e3')).toBe(false); // backwards
    expect(g.isValidPieceMove('e2', 'e4')).toBe(false); // blocked on e3
    expect(g.isValidPieceMove('e2', 'e3')).toBe(false); // can't capture straight ahead
    expect(g.isValidPieceMove('h7', 'h5')).toBe(true); // black double push goes down
    expect(g.isValidPieceMove('d7', 'd5')).toBe(false); // its own pawn is on d5
    expect(g.isValidPieceMove('d7', 'c6')).toBe(true);
    expect(g.isValidPieceMove('d7', 'd8')).toBe(false);
    expect(g.isValidPieceMove('e4', 'e6')).toBe(false); // double push only from the start rank
  });

  it('kings move one square; empty squares and null moves are false', () => {
    const g = position({ e1: 'K', e8: 'k' });
    expect(g.isValidPieceMove('e1', 'f2')).toBe(true);
    expect(g.isValidPieceMove('e1', 'e3')).toBe(false);
    expect(g.isValidPieceMove('e8', 'd7')).toBe(true); // ignores whose turn it is
    expect(g.isValidPieceMove('a4', 'a5')).toBe(false);
    expect(g.isValidPieceMove('e1', 'e1')).toBe(false);
  });

  it('rejects bad squares and bad board strings', () => {
    const g = new Chess();
    expect(() => g.isValidPieceMove('i9', 'a1')).toThrow(RangeError);
    expect(() => g.pieceAt('e')).toThrow(RangeError);
    expect(() => new Chess(['........'])).toThrow(RangeError);
    expect(() => new Chess(Array(8).fill('.......x'))).toThrow(RangeError);
  });
});

describe('L2 · check and legal moves', () => {
  it('detects attacks and check, and pieces in between block them', () => {
    const g = position({ e1: 'K', e8: 'r', a8: 'k', e4: 'p' });
    expect(g.isAttacked('d3', 'b')).toBe(true); // black pawn on e4 attacks downwards
    expect(g.isAttacked('d5', 'b')).toBe(false);
    expect(g.isInCheck('w')).toBe(false); // e4 pawn blocks the rook
    const open = position({ e1: 'K', e8: 'r', a8: 'k' });
    expect(open.isInCheck('w')).toBe(true);
    expect(open.isInCheck('b')).toBe(false);
  });

  it('a pinned piece cannot move off the pin line', () => {
    const g = position({ e1: 'K', e2: 'B', e8: 'r', a8: 'k' });
    expect(g.isValidPieceMove('e2', 'd3')).toBe(true); // geometry is fine
    expect(g.isLegalMove('e2', 'd3')).toBe(false); // but it exposes the king
    expect(g.legalMoves('e2')).toEqual([]);
    const rookPin = position({ e1: 'K', e3: 'R', e8: 'r', a8: 'k' });
    expect(rookPin.legalMoves('e3')).toEqual(['e2', 'e4', 'e5', 'e6', 'e7', 'e8']);
  });

  it('the king cannot step into an attacked square or next to the other king', () => {
    const g = position({ e1: 'K', a2: 'r', h8: 'k' });
    expect(g.legalMoves('e1')).toEqual(['d1', 'f1']);
    const kings = position({ e4: 'K', e6: 'k' });
    expect(kings.isLegalMove('e4', 'e5')).toBe(false);
    expect(kings.isLegalMove('e4', 'e3')).toBe(true);
  });

  it('when in check, only moves that end the check are legal', () => {
    const g = position({ e1: 'K', e8: 'r', a5: 'R', h8: 'k' });
    expect(g.isLegalMove('a5', 'e5')).toBe(true); // block
    expect(g.isLegalMove('a5', 'a6')).toBe(false); // ignores the check
    expect(g.isLegalMove('e1', 'e2')).toBe(false); // still on the e-file
    expect(g.isLegalMove('e1', 'd2')).toBe(true);
  });

  it('only the side to move has legal moves', () => {
    const g = new Chess();
    expect(g.turn).toBe('w');
    expect(g.isLegalMove('e7', 'e5')).toBe(false);
    expect(g.legalMoves('g8')).toEqual([]);
    expect(g.legalMoves('g1')).toEqual(['f3', 'h3']);
    const black = new Chess(undefined, { turn: 'b' });
    expect(black.isLegalMove('e7', 'e5')).toBe(true);
  });
});

describe('L3 · special moves and game end', () => {
  it('castles on both sides and moves the rook', () => {
    const k = position({ e1: 'K', h1: 'R', a1: 'R', e8: 'k' }, { castling: 'KQ' });
    expect(k.legalMoves('e1')).toContain('g1');
    expect(k.legalMoves('e1')).toContain('c1');
    k.move('e1', 'g1');
    expect(k.pieceAt('g1')).toEqual({ color: 'w', type: 'k' });
    expect(k.pieceAt('f1')).toEqual({ color: 'w', type: 'r' });
    expect(k.pieceAt('h1')).toBeNull();
    expect(k.turn).toBe('b');

    const q = position({ e8: 'k', a8: 'r', e1: 'K' }, { castling: 'q', turn: 'b' });
    q.move('e8', 'c8');
    expect(q.pieceAt('c8')?.type).toBe('k');
    expect(q.pieceAt('d8')?.type).toBe('r');
  });

  it('cannot castle without the right, through check, out of check, or with pieces in the way', () => {
    const noRight = position({ e1: 'K', h1: 'R', e8: 'k' });
    expect(noRight.isLegalMove('e1', 'g1')).toBe(false);
    const through = position({ e1: 'K', h1: 'R', f8: 'r', a8: 'k' }, { castling: 'K' });
    expect(through.isLegalMove('e1', 'g1')).toBe(false);
    const inCheck = position({ e1: 'K', h1: 'R', e8: 'r', a8: 'k' }, { castling: 'K' });
    expect(inCheck.isLegalMove('e1', 'g1')).toBe(false);
    const blocked = new Chess(); // pieces between king and rook
    expect(blocked.isLegalMove('e1', 'g1')).toBe(false);
    // b1 may be attacked on the queen side: the king never crosses it.
    const qs = position({ e1: 'K', a1: 'R', b8: 'r', h8: 'k' }, { castling: 'Q' });
    expect(qs.isLegalMove('e1', 'c1')).toBe(true);
  });

  it('loses castling rights when the king or rook moves', () => {
    const g = position({ e1: 'K', h1: 'R', a1: 'R', d8: 'k' }, { castling: 'KQ' });
    play(g, ['h1h2', 'd8d7', 'h2h1', 'd7d8']);
    expect(g.isLegalMove('e1', 'g1')).toBe(false); // rook moved
    expect(g.isLegalMove('e1', 'c1')).toBe(true);
    play(g, ['e1d1', 'd8d7', 'd1e1', 'd7d8']);
    expect(g.isLegalMove('e1', 'c1')).toBe(false); // king moved
  });

  it('captures en passant only on the very next move', () => {
    const g = new Chess();
    play(g, ['e2e4', 'a7a6', 'e4e5', 'd7d5']);
    expect(g.isValidPieceMove('e5', 'd6')).toBe(false); // plain movement rules say no
    expect(g.isLegalMove('e5', 'd6')).toBe(true);
    g.move('e5', 'd6');
    expect(g.pieceAt('d5')).toBeNull(); // the captured pawn is removed
    expect(g.pieceAt('d6')).toEqual({ color: 'w', type: 'p' });

    const late = new Chess();
    play(late, ['e2e4', 'a7a6', 'e4e5', 'd7d5', 'h2h3', 'h7h6']);
    expect(late.isLegalMove('e5', 'd6')).toBe(false);
  });

  it('promotes to a queen by default or to the chosen piece', () => {
    const g = position({ a7: 'P', b7: 'P', e1: 'K', h8: 'k' });
    g.move('a7', 'a8');
    expect(g.pieceAt('a8')).toEqual({ color: 'w', type: 'q' });
    g.move('h8', 'h7');
    g.move('b7', 'b8', 'n');
    expect(g.pieceAt('b8')).toEqual({ color: 'w', type: 'n' });
    expect(() => g.move('h7', 'g7', 'k' as never)).toThrow(RangeError);
  });

  it("detects check, checkmate (fool's mate) and stalemate", () => {
    const g = new Chess();
    expect(g.status()).toBe('ongoing');
    play(g, ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect(g.status()).toBe('checkmate');

    const check = position({ e1: 'K', e8: 'r', a8: 'k' });
    expect(check.status()).toBe('check');

    const stale = position({ a8: 'k', b6: 'Q', h1: 'K' }, { turn: 'b' });
    expect(stale.status()).toBe('stalemate');
  });

  it('rejects illegal moves with IllegalMoveError and leaves the game unchanged', () => {
    const g = new Chess();
    expect(() => g.move('e2', 'e5')).toThrow(IllegalMoveError);
    expect(() => g.move('e7', 'e5')).toThrow(IllegalMoveError); // not black's turn
    expect(g.turn).toBe('w');
    expect(g.pieceAt('e2')?.type).toBe('p');
  });
});
