import { describe, it, expect } from 'vitest';
import { wordBreak, wordBreakAll } from '../src/index';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomFrom(r: () => number, n: number, alphabet: string): string {
  let s = '';
  for (let i = 0; i < n; i++) s += alphabet[Math.floor(r() * alphabet.length)];
  return s;
}

// Brute force: try every first word, recurse, no memo. Also lists every sentence.
function bruteAll(s: string, words: string[]): string[] {
  if (s.length === 0) return [''];
  const out: string[] = [];
  for (const w of new Set(words)) {
    if (w.length > 0 && s.startsWith(w)) {
      for (const rest of bruteAll(s.slice(w.length), words)) out.push(rest === '' ? w : `${w} ${rest}`);
    }
  }
  return out.sort();
}

describe('L1 · can the string be split into words?', () => {
  it('solves the examples', () => {
    expect(wordBreak('leetcode', ['leet', 'code'])).toBe(true);
    expect(wordBreak('applepenapple', ['apple', 'pen'])).toBe(true);
    expect(wordBreak('catsandog', ['cats', 'dog', 'sand', 'and', 'cat'])).toBe(false);
  });

  it('handles empty strings and empty dictionaries', () => {
    expect(wordBreak('', ['a'])).toBe(true);
    expect(wordBreak('', [])).toBe(true);
    expect(wordBreak('a', [])).toBe(false);
    expect(wordBreak('a', [''])).toBe(false);
  });

  it('needs backtracking: the longest first word is not always right', () => {
    expect(wordBreak('aaaaaaa', ['aaaa', 'aaa'])).toBe(true); // 4 + 3, or 3 + 4
    expect(wordBreak('goalspecial', ['go', 'goal', 'goals', 'special'])).toBe(true);
    expect(wordBreak('cars', ['car', 'ca', 'rs'])).toBe(true);
  });

  it('is case-sensitive and needs the whole string', () => {
    expect(wordBreak('Apple', ['apple'])).toBe(false);
    expect(wordBreak('applex', ['apple'])).toBe(false);
  });

  it('matches brute force on random inputs', () => {
    const r = rng(119);
    for (let i = 0; i < 200; i++) {
      const words = Array.from({ length: 1 + Math.floor(r() * 4) }, () => randomFrom(r, 1 + Math.floor(r() * 3), 'ab'));
      const s = randomFrom(r, Math.floor(r() * 14), 'ab');
      expect(wordBreak(s, words)).toBe(bruteAll(s, words).length > 0);
    }
  });
});

describe('L2 · O(n × L) on long strings', () => {
  it('the classic exponential trap returns false quickly', () => {
    const words = Array.from({ length: 10 }, (_, i) => 'a'.repeat(i + 1));
    const s = 'a'.repeat(30_000) + 'b';
    const start = performance.now();
    expect(wordBreak(s, words)).toBe(false);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('a 50,000-character sentence from a 1,000-word dictionary', () => {
    const r = rng(42);
    const dict = Array.from({ length: 1000 }, () => randomFrom(r, 3 + Math.floor(r() * 10), 'abcdefghij'));
    let s = '';
    while (s.length < 50_000) s += dict[Math.floor(r() * dict.length)];
    const start = performance.now();
    expect(wordBreak(s, dict)).toBe(true);
    expect(wordBreak(s + 'z', dict)).toBe(false);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('long alternating strings, with and without a valid split', () => {
    // Every word has length 3 and 10,000 is not a multiple of 3, so no split exists.
    expect(wordBreak('ab'.repeat(5000), ['aba', 'bab'])).toBe(false);
    expect(wordBreak('ab'.repeat(4998) + 'a', ['aba', 'bab'])).toBe(false);
    expect(wordBreak('ab'.repeat(5001), ['ab', 'aba', 'bab'])).toBe(true);
    expect(wordBreak('ab'.repeat(5000), ['a', 'b'])).toBe(true);
  });

  it('a very long word in the dictionary still works', () => {
    const long = 'x'.repeat(5000);
    expect(wordBreak(long + 'y' + long, [long, 'y'])).toBe(true);
  });
});

describe('L3 · every way to split', () => {
  it('lists all sentences, sorted', () => {
    expect(wordBreakAll('catsanddog', ['cat', 'cats', 'and', 'sand', 'dog'])).toEqual([
      'cat sand dog',
      'cats and dog',
    ]);
    expect(wordBreakAll('pineapplepenapple', ['apple', 'pen', 'applepen', 'pine', 'pineapple'])).toEqual([
      'pine apple pen apple',
      'pine applepen apple',
      'pineapple pen apple',
    ]);
  });

  it('returns [] when no split exists, and [""] for the empty string', () => {
    expect(wordBreakAll('catsandog', ['cats', 'dog', 'sand', 'and', 'cat'])).toEqual([]);
    expect(wordBreakAll('', ['a'])).toEqual(['']);
  });

  it('matches brute force on random inputs', () => {
    const r = rng(9);
    for (let i = 0; i < 150; i++) {
      const words = Array.from({ length: 1 + Math.floor(r() * 4) }, () => randomFrom(r, 1 + Math.floor(r() * 3), 'ab'));
      const s = randomFrom(r, Math.floor(r() * 12), 'ab');
      expect(wordBreakAll(s, words)).toEqual(bruteAll(s, words));
    }
  });

  it('prunes dead ends: no split exists, and it still finishes quickly', () => {
    const words = Array.from({ length: 10 }, (_, i) => 'a'.repeat(i + 1));
    const start = performance.now();
    expect(wordBreakAll('a'.repeat(150) + 'b', words)).toEqual([]);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('counts every split of a run of letters', () => {
    // Splitting "aaaaaaaaaa" (10) into pieces of length 1 or 2: Fibonacci(11) = 89 ways.
    expect(wordBreakAll('a'.repeat(10), ['a', 'aa'])).toHaveLength(89);
  });
});
