import { describe, it, expect } from 'vitest';
import { lengthOfLongestSubstring, longestUniqueSubstring, longestWithAtMostKDistinct } from '../src/index';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomString(rand: () => number, alphabet: string, len: number): string {
  let out = '';
  for (let i = 0; i < len; i++) out += alphabet[Math.floor(rand() * alphabet.length)];
  return out;
}

// Brute-force references: try every start, extend while the rule holds.
function bruteLongestUnique(s: string): string {
  let best = '';
  for (let i = 0; i < s.length; i++) {
    const seen = new Set<string>();
    let j = i;
    while (j < s.length && !seen.has(s[j]!)) seen.add(s[j++]!);
    if (j - i > best.length) best = s.slice(i, j);
  }
  return best;
}

function bruteKDistinct(s: string, k: number): number {
  let best = 0;
  for (let i = 0; i < s.length; i++)
    for (let j = i; j < s.length; j++) if (new Set(s.slice(i, j + 1)).size <= k) best = Math.max(best, j - i + 1);
  return best;
}

// 200,000 characters made of a block of `distinct` different code units, repeated.
function bigAlphabetString(distinct: number, total: number): string {
  const block = Array.from({ length: distinct }, (_, i) => String.fromCharCode(0x100 + i)).join('');
  return block.repeat(Math.ceil(total / distinct)).slice(0, total);
}

describe('L1 · the length', () => {
  it('solves the classic examples', () => {
    expect(lengthOfLongestSubstring('abcabcbb')).toBe(3);
    expect(lengthOfLongestSubstring('bbbbb')).toBe(1);
    expect(lengthOfLongestSubstring('pwwkew')).toBe(3);
  });

  it('handles empty, single-character and all-distinct strings', () => {
    expect(lengthOfLongestSubstring('')).toBe(0);
    expect(lengthOfLongestSubstring('x')).toBe(1);
    expect(lengthOfLongestSubstring('abcdef')).toBe(6);
  });

  it('counts spaces, symbols and case as characters', () => {
    expect(lengthOfLongestSubstring(' ')).toBe(1);
    expect(lengthOfLongestSubstring('a b c')).toBe(3);
    expect(lengthOfLongestSubstring('aA!aA')).toBe(3);
  });

  it('does not move the left edge backwards (the "abba" trap)', () => {
    expect(lengthOfLongestSubstring('abba')).toBe(2);
    expect(lengthOfLongestSubstring('tmmzuxt')).toBe(5);
    expect(lengthOfLongestSubstring('dvdf')).toBe(3);
  });

  it('matches a brute-force reference on random strings', () => {
    const rand = mulberry32(15);
    for (let t = 0; t < 1000; t++) {
      const s = randomString(rand, 'abcde', Math.floor(rand() * 20));
      expect(lengthOfLongestSubstring(s)).toBe(bruteLongestUnique(s).length);
    }
  });
});

describe('L2 · O(n) and the substring itself', () => {
  it('returns the leftmost longest substring', () => {
    expect(longestUniqueSubstring('abcabcbb')).toBe('abc');
    expect(longestUniqueSubstring('pwwkew')).toBe('wke');
    expect(longestUniqueSubstring('abba')).toBe('ab');
    expect(longestUniqueSubstring('')).toBe('');
  });

  it('matches a brute-force reference, including the leftmost tie-break', () => {
    const rand = mulberry32(150);
    for (let t = 0; t < 1000; t++) {
      const s = randomString(rand, 'abcd', Math.floor(rand() * 18));
      expect(longestUniqueSubstring(s)).toBe(bruteLongestUnique(s));
    }
  });

  it('is O(n) with a huge alphabet: 200,000 characters, 50,000 distinct', () => {
    const s = bigAlphabetString(50_000, 200_000);
    const start = performance.now();
    expect(lengthOfLongestSubstring(s)).toBe(50_000);
    expect(longestUniqueSubstring(s).length).toBe(50_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('is O(n) on random text over 2,000 characters', () => {
    const alphabet = Array.from({ length: 2000 }, (_, i) => String.fromCharCode(0x3000 + i)).join('');
    const s = randomString(mulberry32(151), alphabet, 200_000);
    const start = performance.now();
    const got = longestUniqueSubstring(s);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(new Set(got).size).toBe(got.length);
    expect(lengthOfLongestSubstring(s)).toBe(got.length);
  });
});

describe('L3 · at most k distinct characters', () => {
  it('solves the classic examples', () => {
    expect(longestWithAtMostKDistinct('eceba', 2)).toBe(3);
    expect(longestWithAtMostKDistinct('aa', 1)).toBe(2);
    expect(longestWithAtMostKDistinct('ccaabbb', 2)).toBe(5);
  });

  it('handles k = 0, k larger than the alphabet, and empty strings', () => {
    expect(longestWithAtMostKDistinct('abc', 0)).toBe(0);
    expect(longestWithAtMostKDistinct('abc', 10)).toBe(3);
    expect(longestWithAtMostKDistinct('', 3)).toBe(0);
  });

  it('rejects a negative or fractional k', () => {
    expect(() => longestWithAtMostKDistinct('abc', -1)).toThrow(RangeError);
    expect(() => longestWithAtMostKDistinct('abc', 0.5)).toThrow(RangeError);
  });

  it('matches a brute-force reference on random strings', () => {
    const rand = mulberry32(152);
    for (let t = 0; t < 400; t++) {
      const s = randomString(rand, 'abcd', Math.floor(rand() * 16));
      const k = Math.floor(rand() * 5);
      expect(longestWithAtMostKDistinct(s, k)).toBe(bruteKDistinct(s, k));
    }
  });

  it('is O(n) on 200,000 characters', () => {
    const s = bigAlphabetString(1000, 200_000);
    const start = performance.now();
    expect(longestWithAtMostKDistinct(s, 500)).toBe(500);
    expect(longestWithAtMostKDistinct(s, 1000)).toBe(200_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
