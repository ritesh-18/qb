import { describe, it, expect } from 'vitest';
import {
  KEYPAD,
  letterCombinations,
  countLetterCombinations,
  letterCombinationAt,
  validWords,
} from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomDigits(rand: () => number, len: number): string {
  let s = '';
  for (let i = 0; i < len; i++) s += String(2 + Math.floor(rand() * 8));
  return s;
}

/** Brute force: iterative cartesian product, then sort. */
function bruteCombinations(digits: string): string[] {
  if (digits.length === 0) return [];
  let acc = [''];
  for (const d of digits) acc = acc.flatMap((p) => [...KEYPAD[d]!].map((ch) => p + ch));
  return acc.sort();
}

/** Brute force for L3: encode every word to digits and compare. */
function encode(word: string): string | null {
  let out = '';
  for (const ch of word) {
    const d = Object.keys(KEYPAD).find((k) => KEYPAD[k]!.includes(ch));
    if (d === undefined) return null;
    out += d;
  }
  return out;
}
const bruteWords = (digits: string, dict: string[]) =>
  digits.length === 0 ? [] : [...new Set(dict.filter((w) => encode(w) === digits))].sort();

describe('L1 · all letter combinations', () => {
  it('handles the classic "23"', () => {
    expect(letterCombinations('23')).toEqual(['ad', 'ae', 'af', 'bd', 'be', 'bf', 'cd', 'ce', 'cf']);
  });

  it('returns [] for empty input and the letters for one digit', () => {
    expect(letterCombinations('')).toEqual([]);
    expect(letterCombinations('7')).toEqual(['p', 'q', 'r', 's']);
  });

  it('rejects characters that are not 2-9', () => {
    expect(() => letterCombinations('21')).toThrow(RangeError);
    expect(() => letterCombinations('0')).toThrow(RangeError);
    expect(() => letterCombinations('2a')).toThrow(RangeError);
  });

  it('handles repeated digits', () => {
    expect(letterCombinations('22')).toEqual(['aa', 'ab', 'ac', 'ba', 'bb', 'bc', 'ca', 'cb', 'cc']);
  });

  it('matches brute force on 100 random inputs, in sorted order', () => {
    const rand = mulberry32(88);
    for (let t = 0; t < 100; t++) {
      const digits = randomDigits(rand, Math.floor(rand() * 6));
      expect(letterCombinations(digits)).toEqual(bruteCombinations(digits));
    }
  });
});

describe('L2 · count and k-th combination without generating them', () => {
  it('counts combinations', () => {
    expect(countLetterCombinations('23')).toBe(9);
    expect(countLetterCombinations('79')).toBe(16);
    expect(countLetterCombinations('')).toBe(0);
    expect(countLetterCombinations('9'.repeat(25))).toBe(4 ** 25);
  });

  it('agrees with the L1 order for every k on random small inputs', () => {
    const rand = mulberry32(1088);
    for (let t = 0; t < 30; t++) {
      const digits = randomDigits(rand, 1 + Math.floor(rand() * 5));
      const all = bruteCombinations(digits);
      for (let k = 0; k < all.length; k++) expect(letterCombinationAt(digits, k)).toBe(all[k]);
    }
  });

  it('handles 25 digits without listing them', () => {
    const digits = '7'.repeat(25);
    const total = 4 ** 25;
    const start = performance.now();
    expect(letterCombinationAt(digits, 0)).toBe('p'.repeat(25));
    expect(letterCombinationAt(digits, total - 1)).toBe('s'.repeat(25));
    expect(letterCombinationAt(digits, 1)).toBe('p'.repeat(24) + 'q');
    expect(letterCombinationAt(digits, 4)).toBe('p'.repeat(23) + 'qp');
    expect(letterCombinationAt('29' + '2'.repeat(23), 3 ** 23 * 4)).toBe('b' + 'w' + 'a'.repeat(23));
    for (let i = 0; i < 50_000; i++) letterCombinationAt(digits, i * 12345);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('rejects k out of range or not an integer, and bad digits', () => {
    expect(() => letterCombinationAt('23', 9)).toThrow(RangeError);
    expect(() => letterCombinationAt('23', -1)).toThrow(RangeError);
    expect(() => letterCombinationAt('23', 1.5)).toThrow(RangeError);
    expect(() => letterCombinationAt('', 0)).toThrow(RangeError);
    expect(() => letterCombinationAt('13', 0)).toThrow(RangeError);
  });
});

describe('L3 · dictionary words for a number', () => {
  it('finds the words for 4663', () => {
    const dict = ['good', 'home', 'gone', 'hood', 'hoof', 'in', 'inns', 'goof'];
    expect(validWords('4663', dict)).toEqual(['gone', 'good', 'goof', 'home', 'hood', 'hoof']);
  });

  it('returns sorted unique results and ignores words of other lengths or characters', () => {
    const dict = ['cat', 'act', 'bat', 'cat', 'cats', 'ca', 'Cat', 'c-t'];
    expect(validWords('228', dict)).toEqual(['act', 'bat', 'cat']);
    expect(validWords('', dict)).toEqual([]);
    expect(validWords('999', dict)).toEqual([]);
  });

  it('rejects invalid digits', () => {
    expect(() => validWords('2015', ['a'])).toThrow(RangeError);
  });

  it('matches brute force on random dictionaries', () => {
    const rand = mulberry32(3088);
    for (let t = 0; t < 50; t++) {
      const digits = randomDigits(rand, 1 + Math.floor(rand() * 4));
      const dict: string[] = [];
      for (let i = 0; i < 200; i++) {
        const len = 1 + Math.floor(rand() * 4);
        let w = '';
        for (let j = 0; j < len; j++) w += 'abcdefghijklmnopqrstuvwxyz'[Math.floor(rand() * 26)];
        dict.push(w);
      }
      expect(validWords(digits, dict)).toEqual(bruteWords(digits, dict));
    }
  });

  it('is fast for 12 digits and a few thousand words (no listing of 16 million combinations)', () => {
    const rand = mulberry32(4088);
    const digits = '79'.repeat(6); // 4^12 ≈ 16.7 million combinations
    const dict: string[] = [];
    for (let i = 0; i < 5000; i++) {
      let w = '';
      for (let j = 0; j < 12; j++) {
        const letters = KEYPAD[digits[j]!]!;
        // most words match on a long prefix and then fail; some match fully
        w += j < 11 || i % 50 === 0 ? letters[Math.floor(rand() * letters.length)] : 'a';
      }
      dict.push(w);
    }
    const start = performance.now();
    const got = validWords(digits, dict);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toEqual(bruteWords(digits, dict));
    expect(got.length).toBe(100);
  });
});
