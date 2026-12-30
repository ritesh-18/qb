import { describe, it, expect } from 'vitest';
import { solveSudoku, countSolutions } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fromString = (s: string): string[][] =>
  Array.from({ length: 9 }, (_, r) => [...s.slice(r * 9, r * 9 + 9)].map((ch) => (ch === '0' ? '.' : ch)));
const clone = (b: string[][]) => b.map((row) => [...row]);

function isSolvedGrid(b: string[][]): boolean {
  const ok = (cells: string[]) => cells.slice().sort().join('') === '123456789';
  for (let i = 0; i < 9; i++) {
    if (!ok(b[i]!)) return false;
    if (!ok(b.map((row) => row[i]!))) return false;
    const br = Math.floor(i / 3) * 3;
    const bc = (i % 3) * 3;
    const box: string[] = [];
    for (let r = br; r < br + 3; r++) for (let c = bc; c < bc + 3; c++) box.push(b[r]![c]!);
    if (!ok(box)) return false;
  }
  return true;
}

function keepsGivens(original: string[][], solved: string[][]): boolean {
  return original.every((row, r) => row.every((ch, c) => ch === '.' || solved[r]![c] === ch));
}

/** A random full grid: the standard pattern grid with its digits relabelled. */
function randomSolvedGrid(rand: () => number): string[][] {
  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  for (let i = 8; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [digits[i], digits[j]] = [digits[j]!, digits[i]!];
  }
  return Array.from({ length: 9 }, (_, r) =>
    Array.from({ length: 9 }, (_, c) => digits[(r * 3 + Math.floor(r / 3) + c) % 9]!),
  );
}

function blankCells(rand: () => number, grid: string[][], count: number): string[][] {
  const b = clone(grid);
  const cells = Array.from({ length: 81 }, (_, i) => i);
  for (let i = 80; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [cells[i], cells[j]] = [cells[j]!, cells[i]!];
  }
  for (const i of cells.slice(0, count)) b[Math.floor(i / 9)]![i % 9] = '.';
  return b;
}

/** Brute force: plain row-major backtracking, counting solutions up to a limit. */
function bruteCount(board: string[][], limit: number): number {
  const b = clone(board);
  const fits = (r: number, c: number, ch: string) => {
    for (let i = 0; i < 9; i++) {
      if (i !== c && b[r]![i] === ch) return false;
      if (i !== r && b[i]![c] === ch) return false;
      const rr = Math.floor(r / 3) * 3 + Math.floor(i / 3);
      const cc = Math.floor(c / 3) * 3 + (i % 3);
      if ((rr !== r || cc !== c) && b[rr]![cc] === ch) return false;
    }
    return true;
  };
  for (let r = 0; r < 9; r++)
    for (let c = 0; c < 9; c++) if (b[r]![c] !== '.' && !fits(r, c, b[r]![c]!)) return 0;
  let count = 0;
  const go = (i: number): boolean => {
    if (i === 81) return ++count >= limit;
    const r = Math.floor(i / 9);
    const c = i % 9;
    if (b[r]![c] !== '.') return go(i + 1);
    for (const ch of '123456789') {
      if (!fits(r, c, ch)) continue;
      b[r]![c] = ch;
      if (go(i + 1)) return true;
      b[r]![c] = '.';
    }
    return false;
  };
  go(0);
  return count;
}

const CLASSIC =
  '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
// Designed so that plain row-major backtracking needs a huge number of steps.
const ANTI_BRUTE =
  '..............3.85..1.2.......5.7.....4...1...9.......5......73..2.1........4...9';
// Arto Inkala's 2012 puzzle, often called the hardest Sudoku.
const INKALA =
  '8..........36......7..9.2...5...7.......457.....1...3...1....68..85...1..9....4..';
// Valid givens (no repeats) but no solution: cells (0,0) and (0,1) can both only be 2.
const UNSOLVABLE =
  '..3456781' + '.........' + '.........' + '9........' + '.........' + '.........' + '.9.......' + '.........' + '.........';

describe('L1 · solve in place', () => {
  it('solves the classic puzzle and keeps the givens', () => {
    const board = fromString(CLASSIC);
    const original = clone(board);
    expect(solveSudoku(board)).toBe(true);
    expect(isSolvedGrid(board)).toBe(true);
    expect(keepsGivens(original, board)).toBe(true);
    expect(board[0]!.join('')).toBe('534678912');
  });

  it('returns true for an already solved grid and leaves it unchanged', () => {
    const grid = randomSolvedGrid(mulberry32(1));
    const board = clone(grid);
    expect(solveSudoku(board)).toBe(true);
    expect(board).toEqual(grid);
  });

  it('returns false and leaves the board unchanged when givens clash', () => {
    const board = fromString(CLASSIC);
    board[0]![2] = '5'; // a second 5 in row 0
    const before = clone(board);
    expect(solveSudoku(board)).toBe(false);
    expect(board).toEqual(before);
  });

  it('returns false and leaves the board unchanged when there is no solution', () => {
    const board = fromString(UNSOLVABLE);
    const before = clone(board);
    expect(solveSudoku(board)).toBe(false);
    expect(board).toEqual(before);
  });

  it('rejects malformed boards', () => {
    expect(() => solveSudoku([['.']])).toThrow(RangeError);
    const bad = fromString(CLASSIC);
    bad[4]![4] = '0';
    expect(() => solveSudoku(bad)).toThrow(RangeError);
    const short = fromString(CLASSIC);
    short[2]!.pop();
    expect(() => solveSudoku(short)).toThrow(RangeError);
  });

  it('agrees with a brute-force solver on 40 random puzzles, some broken', () => {
    const rand = mulberry32(90);
    for (let t = 0; t < 40; t++) {
      const board = blankCells(rand, randomSolvedGrid(rand), 30 + Math.floor(rand() * 15));
      if (t % 2 === 1) {
        // change one given; the puzzle may become invalid, unsolvable or stay solvable
        const filled = [];
        for (let i = 0; i < 81; i++) if (board[Math.floor(i / 9)]![i % 9] !== '.') filled.push(i);
        const i = filled[Math.floor(rand() * filled.length)]!;
        board[Math.floor(i / 9)]![i % 9] = String(1 + Math.floor(rand() * 9));
      }
      const original = clone(board);
      const expected = bruteCount(board, 1) > 0;
      expect(solveSudoku(board)).toBe(expected);
      if (expected) {
        expect(isSolvedGrid(board)).toBe(true);
        expect(keepsGivens(original, board)).toBe(true);
      } else {
        expect(board).toEqual(original);
      }
    }
  });
});

describe('L2 · fast on hard puzzles', () => {
  const solveTimed = (puzzle: string) => {
    const board = fromString(puzzle);
    const original = clone(board);
    const start = performance.now();
    const ok = solveSudoku(board);
    const ms = performance.now() - start;
    return { ok, ms, board, original };
  };

  it('solves the anti-brute-force puzzle quickly', () => {
    const { ok, ms, board, original } = solveTimed(ANTI_BRUTE);
    expect(ok).toBe(true);
    expect(isSolvedGrid(board) && keepsGivens(original, board)).toBe(true);
    expect(ms).toBeLessThan(1500);
  });

  it("solves Arto Inkala's puzzle quickly", () => {
    const { ok, ms, board, original } = solveTimed(INKALA);
    expect(ok).toBe(true);
    expect(isSolvedGrid(board) && keepsGivens(original, board)).toBe(true);
    expect(ms).toBeLessThan(1500);
  });

  it('fills an empty board quickly', () => {
    const { ok, ms, board } = solveTimed('.'.repeat(81));
    expect(ok).toBe(true);
    expect(isSolvedGrid(board)).toBe(true);
    expect(ms).toBeLessThan(1500);
  });

  it('proves an unsolvable puzzle with few givens has no answer, quickly', () => {
    const { ok, ms, board, original } = solveTimed(UNSOLVABLE);
    expect(ok).toBe(false);
    expect(board).toEqual(original);
    expect(ms).toBeLessThan(1500);
  });

  it('solves 50 random 55-blank puzzles quickly', () => {
    const rand = mulberry32(2090);
    const start = performance.now();
    for (let t = 0; t < 50; t++) {
      const board = blankCells(rand, randomSolvedGrid(rand), 55);
      expect(solveSudoku(board)).toBe(true);
      expect(isSolvedGrid(board)).toBe(true);
    }
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · count solutions', () => {
  it('finds exactly one solution for well-made puzzles', () => {
    expect(countSolutions(fromString(CLASSIC))).toBe(1);
    expect(countSolutions(fromString(INKALA))).toBe(1);
  });

  it('stops at the limit, with a default limit of 2', () => {
    const empty = fromString('.'.repeat(81));
    expect(countSolutions(empty)).toBe(2);
    expect(countSolutions(empty, 1)).toBe(1);
    expect(countSolutions(empty, 25)).toBe(25);
  });

  it('returns 0 for clashing givens or no solution, and never changes the board', () => {
    const clash = fromString(CLASSIC);
    clash[8]![0] = '9'; // a second 9 in row 8
    const before = clone(clash);
    expect(countSolutions(clash)).toBe(0);
    expect(clash).toEqual(before);
    const unsolvable = fromString(UNSOLVABLE);
    expect(countSolutions(unsolvable, 10)).toBe(0);
    const classic = fromString(CLASSIC);
    countSolutions(classic);
    expect(classic).toEqual(fromString(CLASSIC));
  });

  it('rejects a bad limit or a malformed board', () => {
    expect(() => countSolutions(fromString(CLASSIC), 0)).toThrow(RangeError);
    expect(() => countSolutions(fromString(CLASSIC), 1.5)).toThrow(RangeError);
    expect(() => countSolutions([['1', '2']])).toThrow(RangeError);
  });

  it('matches a brute-force counter on random puzzles', () => {
    const rand = mulberry32(3090);
    for (let t = 0; t < 25; t++) {
      const board = blankCells(rand, randomSolvedGrid(rand), 35 + Math.floor(rand() * 15));
      expect(countSolutions(board, 50)).toBe(bruteCount(board, 50));
    }
  });
});
