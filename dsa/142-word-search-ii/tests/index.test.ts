import { describe, it, expect } from 'vitest';
import { findWords, findWordsWithPaths, type Cell } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const grid = (...rows: string[]) => rows.map((r) => r.split(''));

// Brute-force reference: one independent DFS per word.
function bruteFindWords(board: string[][], words: string[]): string[] {
  const R = board.length;
  const C = R ? board[0]!.length : 0;
  const out: string[] = [];
  for (const w of new Set(words)) {
    if (!w) continue;
    const seen = board.map((r) => r.map(() => false));
    const dfs = (r: number, c: number, i: number): boolean => {
      if (r < 0 || c < 0 || r >= R || c >= C || seen[r]![c] || board[r]![c] !== w[i]) return false;
      if (i === w.length - 1) return true;
      seen[r]![c] = true;
      const ok = dfs(r + 1, c, i + 1) || dfs(r - 1, c, i + 1) || dfs(r, c + 1, i + 1) || dfs(r, c - 1, i + 1);
      seen[r]![c] = false;
      return ok;
    };
    let ok = false;
    for (let r = 0; r < R && !ok; r++) for (let c = 0; c < C && !ok; c++) ok = dfs(r, c, 0);
    if (ok) out.push(w);
  }
  return out.sort();
}

function randomBoard(rand: () => number, R: number, C: number, alphabet: string): string[][] {
  return Array.from({ length: R }, () => Array.from({ length: C }, () => alphabet[Math.floor(rand() * alphabet.length)]!));
}

function randomWord(rand: () => number, alphabet: string, maxLen: number): string {
  const len = 1 + Math.floor(rand() * maxLen);
  let s = '';
  for (let i = 0; i < len; i++) s += alphabet[Math.floor(rand() * alphabet.length)];
  return s;
}

function expectValidPath(board: string[][], word: string, path: Cell[]) {
  expect(path.length).toBe(word.length);
  const seen = new Set<string>();
  path.forEach(([r, c], i) => {
    expect(board[r]![c]).toBe(word[i]);
    const key = `${r},${c}`;
    expect(seen.has(key)).toBe(false);
    seen.add(key);
    if (i > 0) {
      const [pr, pc] = path[i - 1]!;
      expect(Math.abs(pr - r) + Math.abs(pc - c)).toBe(1);
    }
  });
}

describe('L1 · find every word on the board', () => {
  it('finds the classic example', () => {
    const board = grid('oaan', 'etae', 'ihkr', 'iflv');
    expect(findWords(board, ['oath', 'pea', 'eat', 'rain'])).toEqual(['eat', 'oath']);
  });

  it('does not reuse a cell within one word', () => {
    const board = grid('ab', 'cd');
    expect(findWords(board, ['abcb', 'abdc', 'aba'])).toEqual(['abdc']);
  });

  it('returns each word once, sorted, even if listed twice or found many times', () => {
    const board = grid('aa', 'aa');
    expect(findWords(board, ['aa', 'a', 'aa', 'aaaaa', 'aaaa'])).toEqual(['a', 'aa', 'aaaa']);
  });

  it('handles a single cell, an empty board and an empty word list', () => {
    expect(findWords(grid('a'), ['a', 'b', 'ab'])).toEqual(['a']);
    expect(findWords([], ['a'])).toEqual([]);
    expect(findWords(grid('ab'), [])).toEqual([]);
  });

  it('leaves the board unchanged', () => {
    const board = grid('oaan', 'etae', 'ihkr', 'iflv');
    const copy = board.map((r) => [...r]);
    findWords(board, ['oath', 'eat', 'zzz']);
    expect(board).toEqual(copy);
  });

  it('agrees with a per-word brute force on random boards', () => {
    const rand = mulberry32(142);
    for (let trial = 0; trial < 60; trial++) {
      const R = 1 + Math.floor(rand() * 4);
      const C = 1 + Math.floor(rand() * 4);
      const board = randomBoard(rand, R, C, 'abc');
      const words = Array.from({ length: 30 }, () => randomWord(rand, 'abc', 6));
      expect(findWords(board.map((r) => [...r]), words)).toEqual(bruteFindWords(board, words));
    }
  });
});

describe('L2 · one search for all words (trie + pruning)', () => {
  it('shares work across words with a common prefix: worst-case board is fast', () => {
    // Every path of 'a's is explored. A per-word search repeats that for each of the 350 words.
    const board = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => 'a'));
    const words: string[] = ['aaaa'];
    for (let k = 1; k <= 14; k++) for (const ch of 'bcdefghijklmnopqrstuvwxyz') words.push('a'.repeat(k) + ch);
    const start = performance.now();
    const found = findWords(board, words);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(found).toEqual(['aaaa']);
  });

  it('handles a long word that snakes through the whole board', () => {
    const board = grid('abc', 'fed', 'ghi');
    expect(findWords(board, ['abcdefghi', 'abcdefghij', 'ihgfedcba', 'adg'])).toEqual(['abcdefghi', 'ihgfedcba']);
  });

  it('handles many words on a larger random board', () => {
    const rand = mulberry32(5);
    const board = randomBoard(rand, 12, 12, 'abcde');
    const words = Array.from({ length: 3000 }, () => randomWord(rand, 'abcde', 7));
    const start = performance.now();
    const found = findWords(board.map((r) => [...r]), words);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(found).toEqual(bruteFindWords(board, words));
  });

  it('a word that is a prefix of another is still reported', () => {
    const board = grid('abc');
    expect(findWords(board, ['ab', 'abc', 'abcd'])).toEqual(['ab', 'abc']);
  });
});

describe('L3 · return the path for each word', () => {
  it('returns a valid path for every found word', () => {
    const board = grid('oaan', 'etae', 'ihkr', 'iflv');
    const result = findWordsWithPaths(board, ['oath', 'pea', 'eat', 'rain']);
    expect([...result.keys()].sort()).toEqual(['eat', 'oath']);
    expect(result.get('oath')).toEqual([[0, 0], [0, 1], [1, 1], [2, 1]]);
    expectValidPath(board, 'eat', result.get('eat')!);
  });

  it('paths are independent copies (not one shared array)', () => {
    const board = grid('abc');
    const result = findWordsWithPaths(board, ['a', 'ab', 'abc']);
    expect(result.get('a')).toEqual([[0, 0]]);
    expect(result.get('ab')).toEqual([[0, 0], [0, 1]]);
    expect(result.get('abc')).toEqual([[0, 0], [0, 1], [0, 2]]);
  });

  it('missing words are absent from the map', () => {
    const result = findWordsWithPaths(grid('ab', 'cd'), ['abcd', 'acdb']);
    expect(result.has('abcd')).toBe(false);
    expectValidPath(grid('ab', 'cd'), 'acdb', result.get('acdb')!);
    expect(findWordsWithPaths([], ['a']).size).toBe(0);
  });

  it('paths are valid on random boards and the key set matches the brute force', () => {
    const rand = mulberry32(77);
    for (let trial = 0; trial < 30; trial++) {
      const board = randomBoard(rand, 3, 4, 'ab');
      const words = Array.from({ length: 20 }, () => randomWord(rand, 'ab', 7));
      const result = findWordsWithPaths(board.map((r) => [...r]), words);
      expect([...result.keys()].sort()).toEqual(bruteFindWords(board, words));
      for (const [w, path] of result) expectValidPath(board, w, path);
    }
  });
});
