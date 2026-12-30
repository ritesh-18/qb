import { describe, it, expect } from 'vitest';
import { exist, findPath, type Cell } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomBoard(rand: () => number, rows: number, cols: number, alphabet: string): string[][] {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => alphabet[Math.floor(rand() * alphabet.length)]!),
  );
}

function randomWord(rand: () => number, len: number, alphabet: string): string {
  let s = '';
  for (let i = 0; i < len; i++) s += alphabet[Math.floor(rand() * alphabet.length)];
  return s;
}

/** Brute force: try every simple path from every cell, no pruning or tricks. */
function bruteExist(board: string[][], word: string): boolean {
  if (word.length === 0) return true;
  const rows = board.length;
  const cols = board[0]?.length ?? 0;
  const used = new Set<string>();
  const go = (r: number, c: number, i: number): boolean => {
    if (r < 0 || c < 0 || r >= rows || c >= cols) return false;
    const key = `${r},${c}`;
    if (used.has(key) || board[r]![c] !== word[i]) return false;
    if (i === word.length - 1) return true;
    used.add(key);
    const ok = go(r - 1, c, i + 1) || go(r + 1, c, i + 1) || go(r, c - 1, i + 1) || go(r, c + 1, i + 1);
    used.delete(key);
    return ok;
  };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (go(r, c, 0)) return true;
  return false;
}

function isValidPath(board: string[][], word: string, path: Cell[]): boolean {
  if (path.length !== word.length) return false;
  const seen = new Set<string>();
  for (let i = 0; i < path.length; i++) {
    const [r, c] = path[i]!;
    if (board[r]?.[c] !== word[i]) return false;
    const key = `${r},${c}`;
    if (seen.has(key)) return false;
    seen.add(key);
    if (i > 0) {
      const [pr, pc] = path[i - 1]!;
      if (Math.abs(pr - r) + Math.abs(pc - c) !== 1) return false;
    }
  }
  return true;
}

const CLASSIC = () => [
  ['A', 'B', 'C', 'E'],
  ['S', 'F', 'C', 'S'],
  ['A', 'D', 'E', 'E'],
];

describe('L1 · does the word exist on the board', () => {
  it('handles the classic examples', () => {
    expect(exist(CLASSIC(), 'ABCCED')).toBe(true);
    expect(exist(CLASSIC(), 'SEE')).toBe(true);
    expect(exist(CLASSIC(), 'ABCB')).toBe(false);
  });

  it('does not reuse a cell', () => {
    expect(exist([['a']], 'a')).toBe(true);
    expect(exist([['a']], 'aa')).toBe(false);
    expect(exist([['a', 'b']], 'aba')).toBe(false);
  });

  it('treats the empty word as found and an empty board as finding nothing else', () => {
    expect(exist([['x']], '')).toBe(true);
    expect(exist([], 'a')).toBe(false);
  });

  it('only moves up, down, left and right, never diagonally', () => {
    const board = [
      ['a', 'x'],
      ['y', 'b'],
    ];
    expect(exist(board, 'ab')).toBe(false);
    expect(exist(board, 'axb')).toBe(true);
    expect(exist(board, 'bya')).toBe(true);
  });

  it('matches a brute-force search on 400 random boards', () => {
    const rand = mulberry32(86);
    for (let t = 0; t < 400; t++) {
      const rows = 1 + Math.floor(rand() * 4);
      const cols = 1 + Math.floor(rand() * 4);
      const board = randomBoard(rand, rows, cols, 'abc');
      const word = randomWord(rand, 1 + Math.floor(rand() * 7), 'abc');
      expect(exist(board, word)).toBe(bruteExist(board, word));
    }
  });
});

describe('L2 · fast on adversarial boards', () => {
  it('rejects quickly when a letter is missing from the board', () => {
    const board = Array.from({ length: 12 }, () => Array<string>(12).fill('a'));
    const start = performance.now();
    expect(exist(board, 'a'.repeat(30) + 'b')).toBe(false);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('starts from the rarer end of the word', () => {
    const board = Array.from({ length: 12 }, () => Array<string>(12).fill('a'));
    board[11]![11] = 'b';
    const start = performance.now();
    expect(exist(board, 'a'.repeat(25) + 'b')).toBe(true);
    expect(exist(board, 'b' + 'a'.repeat(25))).toBe(true);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('rejects quickly when the word is longer than the board', () => {
    const board = Array.from({ length: 6 }, () => Array<string>(6).fill('a'));
    const start = performance.now();
    expect(exist(board, 'a'.repeat(37))).toBe(false);
    expect(exist(board, 'a'.repeat(36))).toBe(true);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('rejects quickly when the board has too few of a letter', () => {
    const board = Array.from({ length: 10 }, () => Array<string>(10).fill('a'));
    board[0]![0] = 'b';
    board[9]![9] = 'b';
    const start = performance.now();
    expect(exist(board, 'b' + 'a'.repeat(30) + 'b' + 'a' + 'b')).toBe(false);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('still matches brute force on random words that get reversed', () => {
    const rand = mulberry32(2086);
    for (let t = 0; t < 300; t++) {
      const board = randomBoard(rand, 4, 4, 'aaab');
      const word = randomWord(rand, 2 + Math.floor(rand() * 6), 'ab');
      expect(exist(board, word)).toBe(bruteExist(board, word));
    }
  });
});

describe('L3 · return the path', () => {
  it('returns the cells for the classic example', () => {
    expect(findPath(CLASSIC(), 'ABCCED')).toEqual([
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 2],
      [2, 2],
      [2, 1],
    ]);
  });

  it('returns null when the word is not there and [] for the empty word', () => {
    expect(findPath(CLASSIC(), 'ABCB')).toBeNull();
    expect(findPath(CLASSIC(), 'Z')).toBeNull();
    expect(findPath(CLASSIC(), '')).toEqual([]);
  });

  it('returns the lexicographically smallest path when there are several', () => {
    const board = [
      ['a', 'a'],
      ['a', 'a'],
    ];
    expect(findPath(board, 'aa')).toEqual([
      [0, 0],
      [0, 1],
    ]);
    expect(findPath(board, 'aaa')).toEqual([
      [0, 0],
      [0, 1],
      [1, 1],
    ]);
    const b2 = [
      ['x', 'a', 'x'],
      ['a', 'b', 'a'],
      ['x', 'a', 'x'],
    ];
    expect(findPath(b2, 'ba')).toEqual([
      [1, 1],
      [0, 1],
    ]);
  });

  it('returns a valid path exactly when brute force finds the word', () => {
    const rand = mulberry32(3086);
    for (let t = 0; t < 300; t++) {
      const board = randomBoard(rand, 1 + Math.floor(rand() * 4), 1 + Math.floor(rand() * 4), 'ab');
      const word = randomWord(rand, 1 + Math.floor(rand() * 6), 'ab');
      const path = findPath(board, word);
      if (bruteExist(board, word)) {
        expect(path).not.toBeNull();
        expect(isValidPath(board, word, path!)).toBe(true);
      } else {
        expect(path).toBeNull();
      }
    }
  });
});
