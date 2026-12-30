import { describe, it, expect } from 'vitest';
import { solve, countClosedRegions } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const parse = (rows: string[]): string[][] => rows.map((r) => r.split(''));
const show = (board: string[][]): string[] => board.map((r) => r.join(''));

function randomBoard(rand: () => number, rows: number, cols: number, oChance: number): string[][] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => (rand() < oChance ? 'O' : 'X')));
}

// Brute-force reference: flood each 'O' region recursively; capture it if no cell is on the border.
// Returns the captured board and the number of captured regions.
function bruteSolve(board: string[][]): { board: string[][]; closed: number } {
  const rows = board.length;
  const cols = rows === 0 ? 0 : board[0]!.length;
  const out = board.map((r) => [...r]);
  const seen = new Set<number>();
  let closed = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (out[r]![c] !== 'O' || seen.has(r * cols + c)) continue;
      const region: [number, number][] = [];
      const flood = (rr: number, cc: number): void => {
        if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) return;
        if (out[rr]![cc] !== 'O' || seen.has(rr * cols + cc)) return;
        seen.add(rr * cols + cc);
        region.push([rr, cc]);
        flood(rr + 1, cc);
        flood(rr - 1, cc);
        flood(rr, cc + 1);
        flood(rr, cc - 1);
      };
      flood(r, c);
      if (region.every(([rr, cc]) => rr > 0 && cc > 0 && rr < rows - 1 && cc < cols - 1)) {
        closed++;
        for (const [rr, cc] of region) out[rr]![cc] = 'X';
      }
    }
  }
  return { board: out, closed };
}

describe('L1 · capture surrounded regions', () => {
  it('captures the inner region and keeps the one touching the border', () => {
    const board = parse(['XXXX', 'XOOX', 'XXOX', 'XOXX']);
    solve(board);
    expect(show(board)).toEqual(['XXXX', 'XXXX', 'XXXX', 'XOXX']);
  });

  it('returns nothing and changes the board in place', () => {
    const board = parse(['XXX', 'XOX', 'XXX']);
    const sameRows = board[1];
    expect(solve(board)).toBeUndefined();
    expect(board[1]).toBe(sameRows);
    expect(show(board)).toEqual(['XXX', 'XXX', 'XXX']);
  });

  it('keeps an inner region that reaches the border through a winding path', () => {
    const board = parse(['XXXXX', 'XOOOX', 'XXXOX', 'XOOOX', 'XOXXX']);
    solve(board);
    expect(show(board)).toEqual(['XXXXX', 'XOOOX', 'XXXOX', 'XOOOX', 'XOXXX']);
  });

  it('handles empty boards, a single cell, and boards with no inside', () => {
    const empty: string[][] = [];
    solve(empty);
    expect(empty).toEqual([]);
    const one = parse(['O']);
    solve(one);
    expect(show(one)).toEqual(['O']);
    const thin = parse(['OXO', 'XOX']);
    solve(thin);
    expect(show(thin)).toEqual(['OXO', 'XOX']);
  });

  it('a diagonal link to the border does not protect a region', () => {
    const board = parse(['OXXX', 'XOXX', 'XXXX']);
    solve(board);
    expect(show(board)).toEqual(['OXXX', 'XXXX', 'XXXX']);
  });

  it('matches a brute-force flood fill on 300 random boards', () => {
    const rand = mulberry32(95);
    for (let t = 0; t < 300; t++) {
      const board = randomBoard(rand, 1 + Math.floor(rand() * 10), 1 + Math.floor(rand() * 10), rand());
      const expected = bruteSolve(board).board;
      solve(board);
      expect(board).toEqual(expected);
    }
  });
});

describe('L2 · large boards in place', () => {
  it('a 1000 x 1000 board of O framed by one X ring inside is captured quickly', () => {
    const n = 1000;
    // Border cells are X, everything inside is O: one huge surrounded region.
    const board = Array.from({ length: n }, (_, r) =>
      Array.from({ length: n }, (_, c) => (r === 0 || c === 0 || r === n - 1 || c === n - 1 ? 'X' : 'O')),
    );
    const start = performance.now();
    solve(board);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(board.every((row) => row.every((v) => v === 'X'))).toBe(true);
  });

  it('a snake region connected to the border survives (deep search)', () => {
    const n = 1000;
    const board = Array.from({ length: n }, (_, r) => {
      if (r % 2 === 0) return new Array<string>(n).fill('O');
      const row = new Array<string>(n).fill('X');
      row[r % 4 === 1 ? n - 1 : 0] = 'O';
      return row;
    });
    const before = board.map((r) => r.join(''));
    const start = performance.now();
    solve(board);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(board.map((r) => r.join(''))).toEqual(before);
  });

  it('all-O boards are left alone', () => {
    const board = Array.from({ length: 300 }, () => new Array<string>(300).fill('O'));
    solve(board);
    expect(board.every((row) => row.every((v) => v === 'O'))).toBe(true);
  });

  it('matches the brute force on medium random boards', () => {
    const rand = mulberry32(2095);
    for (let t = 0; t < 5; t++) {
      const board = randomBoard(rand, 50, 50, 0.6);
      const expected = bruteSolve(board).board;
      solve(board);
      expect(board).toEqual(expected);
    }
  });
});

describe('L3 · count closed regions without changing the board', () => {
  it('counts the captured regions in the example', () => {
    expect(countClosedRegions(parse(['XXXX', 'XOOX', 'XXOX', 'XOXX']))).toBe(1);
  });

  it('counts several separate closed regions', () => {
    const board = parse(['XXXXXXX', 'XOXOXOX', 'XXXXXXX', 'XOOXXOO']);
    expect(countClosedRegions(board)).toBe(3);
  });

  it('does not change the board', () => {
    const board = parse(['XXX', 'XOX', 'XXX']);
    countClosedRegions(board);
    expect(show(board)).toEqual(['XXX', 'XOX', 'XXX']);
  });

  it('returns 0 for empty boards and boards without closed regions', () => {
    expect(countClosedRegions([])).toBe(0);
    expect(countClosedRegions(parse(['OOO', 'OXO', 'OOO']))).toBe(0);
  });

  it('does not count a region twice when part of it is explored first', () => {
    // An L-shaped closed region: scanning row by row meets it at (1,1) and (2,1)...(2,3).
    const board = parse(['XXXXX', 'XOXXX', 'XOOOX', 'XXXXX']);
    expect(countClosedRegions(board)).toBe(1);
  });

  it('matches the brute force on random boards', () => {
    const rand = mulberry32(3095);
    for (let t = 0; t < 200; t++) {
      const board = randomBoard(rand, 1 + Math.floor(rand() * 10), 1 + Math.floor(rand() * 10), rand());
      expect(countClosedRegions(board)).toBe(bruteSolve(board).closed);
    }
  });
});
