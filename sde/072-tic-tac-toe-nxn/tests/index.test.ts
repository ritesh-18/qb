import { describe, it, expect } from 'vitest';
import { TicTacToe, KInARowGame, bestMove, InvalidMoveError, type Cell } from '../src/index';

function play(game: { move(r: number, c: number): unknown }, moves: Array<[number, number]>) {
  for (const [r, c] of moves) game.move(r, c);
}

function parse(rows: string[]): Cell[][] {
  return rows.map((r) => [...r].map((ch) => (ch === 'X' || ch === 'O' ? ch : null)));
}

describe('L1 · N×N tic-tac-toe with O(1) moves', () => {
  it('X moves first, players alternate, and a row wins', () => {
    const g = new TicTacToe(3);
    expect(g.currentPlayer).toBe('X');
    expect(g.move(0, 0)).toBe('playing');
    expect(g.currentPlayer).toBe('O');
    play(g, [[1, 0], [0, 1], [1, 1]]);
    expect(g.move(0, 2)).toBe('X');
    expect(g.status).toBe('X');
    expect(g.get(0, 2)).toBe('X');
    expect(g.get(2, 2)).toBeNull();
  });

  it('detects column, diagonal and anti-diagonal wins', () => {
    const col = new TicTacToe(3);
    play(col, [[0, 0], [0, 1], [1, 0], [1, 1], [2, 2]]);
    expect(col.move(2, 1)).toBe('O');

    const diag = new TicTacToe(4);
    play(diag, [[0, 0], [0, 1], [1, 1], [0, 2], [2, 2], [0, 3]]);
    expect(diag.move(3, 3)).toBe('X');

    const anti = new TicTacToe(3);
    play(anti, [[0, 2], [0, 0], [1, 1], [0, 1]]);
    expect(anti.move(2, 0)).toBe('X');
  });

  it('reports a draw when the board fills with no winner', () => {
    const g = new TicTacToe(3);
    play(g, [[0, 0], [0, 1], [0, 2], [1, 1], [1, 0], [1, 2], [2, 1], [2, 0]]);
    expect(g.move(2, 2)).toBe('draw');
  });

  it('a 1×1 board is won by the first move', () => {
    expect(new TicTacToe(1).move(0, 0)).toBe('X');
  });

  it('rejects taken cells, off-board moves, moves after the game ends, and bad sizes', () => {
    const g = new TicTacToe(3);
    g.move(1, 1);
    expect(() => g.move(1, 1)).toThrow(InvalidMoveError);
    expect(() => g.move(3, 0)).toThrow(InvalidMoveError);
    expect(() => g.move(-1, 0)).toThrow(InvalidMoveError);
    expect(g.currentPlayer).toBe('O'); // failed moves do not change the turn
    play(g, [[0, 0], [1, 0], [0, 1], [1, 2]]);
    expect(g.status).toBe('X');
    expect(() => g.move(2, 2)).toThrow(/over/);
    expect(() => new TicTacToe(0)).toThrow(RangeError);
  });

  it('handles 200k moves across many 20×20 games quickly', () => {
    const start = performance.now();
    for (let game = 0; game < 500; game++) {
      const g = new TicTacToe(20);
      for (let r = 0; r < 20 && g.status === 'playing'; r++) {
        for (let c = 0; c < 20 && g.status === 'playing'; c++) g.move(r, (c + r) % 20);
      }
    }
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L2 · K in a row on an N×M board', () => {
  it('wins with K in a row horizontally on a wide board', () => {
    const g = new KInARowGame({ rows: 3, cols: 7, k: 4 });
    play(g, [[0, 2], [1, 0], [0, 3], [1, 1], [0, 4], [2, 6]]);
    expect(g.move(0, 5)).toBe('X');
  });

  it('counts both sides of the last move (a gap filled in the middle)', () => {
    const g = new KInARowGame({ rows: 6, cols: 6, k: 4 });
    // X on (0,0), (1,1), (3,3); then X fills (2,2) in the middle.
    play(g, [[0, 0], [5, 0], [1, 1], [5, 1], [3, 3], [5, 3]]);
    expect(g.move(2, 2)).toBe('X');
  });

  it('detects anti-diagonal wins and does not wrap around edges', () => {
    const g = new KInARowGame({ rows: 5, cols: 5, k: 3 });
    // X at (0,4) and (1,0) are not connected: no wrap-around.
    play(g, [[0, 4], [4, 4], [1, 0], [4, 3]]);
    expect(g.status).toBe('playing');
    play(g, [[2, 2], [3, 0]]);
    expect(g.move(1, 3)).toBe('X'); // (0,4) (1,3) (2,2)
  });

  it('K-1 in a row is not a win, and a full board is a draw', () => {
    const g = new KInARowGame({ rows: 2, cols: 2, k: 2 });
    expect(g.move(0, 0)).toBe('playing');
    expect(g.move(1, 1)).toBe('playing');
    expect(g.move(1, 0)).toBe('X');

    const d = new KInARowGame({ rows: 1, cols: 4, k: 3 });
    play(d, [[0, 0], [0, 1], [0, 2]]);
    expect(d.move(0, 3)).toBe('draw');
  });

  it('validates the options', () => {
    expect(() => new KInARowGame({ rows: 3, cols: 3, k: 4 })).toThrow(RangeError);
    expect(() => new KInARowGame({ rows: 0, cols: 3, k: 1 })).toThrow(RangeError);
    const g = new KInARowGame({ rows: 2, cols: 3, k: 2 });
    expect(() => g.move(2, 0)).toThrow(InvalidMoveError);
  });
});

describe('L3 · undo/redo and a minimax AI', () => {
  it('undo removes the last move and gives the turn back', () => {
    const g = new KInARowGame({ rows: 3, cols: 3, k: 3 });
    expect(g.undo()).toBe(false);
    play(g, [[0, 0], [1, 1]]);
    expect(g.undo()).toBe(true);
    expect(g.get(1, 1)).toBeNull();
    expect(g.currentPlayer).toBe('O');
    expect(g.redo()).toBe(true);
    expect(g.get(1, 1)).toBe('O');
    expect(g.redo()).toBe(false);
  });

  it('undoing a winning move reopens the game, and a new move clears redo', () => {
    const g = new KInARowGame({ rows: 3, cols: 3, k: 3 });
    play(g, [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]]);
    expect(g.status).toBe('X');
    g.undo();
    expect(g.status).toBe('playing');
    g.move(2, 2); // a different move: the redo history is gone
    expect(g.redo()).toBe(false);
    expect(g.get(0, 2)).toBeNull();
  });

  it('takes an immediate win and blocks an immediate loss', () => {
    const win = bestMove(parse(['XX.', 'OO.', '...']), 'X');
    expect([win.row, win.col]).toEqual([0, 2]);
    expect(win.score).toBeGreaterThan(0);

    // X threatens (1,2). Several empty cells come before it, so a random pick would fail.
    const block = bestMove(parse(['...', 'XX.', 'O..']), 'O');
    expect([block.row, block.col]).toEqual([1, 2]);
  });

  it('prefers the faster win when two moves both win', () => {
    // X wins now at (2,0). (1,0) and (1,2) come first in row-major order and also
    // win, but only later (they make a fork). The fast win must score higher.
    const m = bestMove(parse(['OOX', '.X.', '...']), 'X');
    expect([m.row, m.col]).toEqual([2, 0]);
    expect(m.score).toBeGreaterThan(0);
  });

  it('perfect play from an empty board is a draw, and alpha-beta prunes most of the tree', () => {
    const m = bestMove(parse(['...', '...', '...']), 'X');
    expect(m.score).toBe(0);
    expect(m.nodes).toBeGreaterThan(0);
    expect(m.nodes).toBeLessThan(549_946); // size of the full game tree
  });

  it('does not change the board it is given and rejects finished or wrong-sized boards', () => {
    const board = parse(['X..', '...', '...']);
    bestMove(board, 'O');
    expect(board).toEqual(parse(['X..', '...', '...']));
    expect(() => bestMove(parse(['XXX', 'OO.', '...']), 'O')).toThrow(InvalidMoveError);
    expect(() => bestMove(parse(['XOX', 'XOO', 'OXX']), 'O')).toThrow(InvalidMoveError);
    expect(() => bestMove(parse(['....', '....', '....', '....']), 'X')).toThrow(RangeError);
  });
});
