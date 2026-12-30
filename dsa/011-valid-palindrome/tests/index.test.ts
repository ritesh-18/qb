import { describe, it, expect } from 'vitest';
import {
  isPalindrome,
  validPalindromeWithOneDeletion,
  minDeletionsToPalindrome,
  isKPalindrome,
} from '../src/index';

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

// Brute-force references, written as simply as possible.
function bruteIsPalindrome(s: string): boolean {
  const clean = s.replace(/[^A-Za-z0-9]/g, '').toLowerCase();
  return clean === [...clean].reverse().join('');
}

function isPal(s: string): boolean {
  return s === s.split('').reverse().join('');
}

function bruteOneDeletion(s: string): boolean {
  if (isPal(s)) return true;
  for (let i = 0; i < s.length; i++) if (isPal(s.slice(0, i) + s.slice(i + 1))) return true;
  return false;
}

// Try every subset of kept characters (fine for n <= 12).
function bruteMinDeletions(s: string): number {
  const n = s.length;
  let bestKept = 0;
  for (let mask = 0; mask < 1 << n; mask++) {
    let kept = '';
    for (let i = 0; i < n; i++) if (mask & (1 << i)) kept += s[i];
    if (kept.length > bestKept && isPal(kept)) bestKept = kept.length;
  }
  return n - bestKept;
}

describe('L1 · palindrome ignoring punctuation and case', () => {
  it('handles the classic examples', () => {
    expect(isPalindrome('A man, a plan, a canal: Panama')).toBe(true);
    expect(isPalindrome('race a car')).toBe(false);
    expect(isPalindrome('No lemon, no melon')).toBe(true);
  });

  it('treats empty and punctuation-only strings as palindromes', () => {
    expect(isPalindrome('')).toBe(true);
    expect(isPalindrome(' .,!')).toBe(true);
    expect(isPalindrome('a')).toBe(true);
  });

  it('compares digits as themselves and skips non-ASCII characters', () => {
    expect(isPalindrome('0P')).toBe(false);
    expect(isPalindrome('1a2-2A1')).toBe(true);
    expect(isPalindrome('ab😀é ba')).toBe(true);
    expect(isPalindrome('Ab😀bA9')).toBe(false);
  });

  it('matches a brute-force reference on 2,000 random strings', () => {
    const rand = mulberry32(11);
    for (let t = 0; t < 2000; t++) {
      const s = randomString(rand, 'aAbB1 ,.', Math.floor(rand() * 9));
      expect(isPalindrome(s)).toBe(bruteIsPalindrome(s));
    }
  });
});

describe('L2 · at most one deletion', () => {
  it('handles the basic cases', () => {
    expect(validPalindromeWithOneDeletion('aba')).toBe(true);
    expect(validPalindromeWithOneDeletion('abca')).toBe(true);
    expect(validPalindromeWithOneDeletion('abc')).toBe(false);
    expect(validPalindromeWithOneDeletion('')).toBe(true);
    expect(validPalindromeWithOneDeletion('ab')).toBe(true);
  });

  it('is case-sensitive and counts every character', () => {
    expect(validPalindromeWithOneDeletion('Aba')).toBe(false);
    expect(validPalindromeWithOneDeletion('a, a')).toBe(true);
    expect(validPalindromeWithOneDeletion('a,b a')).toBe(false);
  });

  it('tries both sides at the first mismatch', () => {
    // Skipping the left character fails here, but skipping the right one works.
    expect(validPalindromeWithOneDeletion('ebcbbececabbacecbbcbe')).toBe(true);
    expect(validPalindromeWithOneDeletion('cbbcc')).toBe(true);
    expect(validPalindromeWithOneDeletion('eeccccbebaeeabebccceea')).toBe(false);
  });

  it('matches a brute-force reference on random strings', () => {
    const rand = mulberry32(22);
    for (let t = 0; t < 2000; t++) {
      const base = randomString(rand, 'ab', Math.floor(rand() * 7));
      // Half the time build a near-palindrome, so "true" answers are common.
      const s = rand() < 0.5 ? base + randomString(rand, 'abc', 1) + [...base].reverse().join('') : base;
      expect(validPalindromeWithOneDeletion(s)).toBe(bruteOneDeletion(s));
    }
  });

  it('runs in O(n): 200,000-character strings finish quickly', () => {
    const rand = mulberry32(23);
    const half = randomString(rand, 'ab', 100_000);
    const pal = half + [...half].reverse().join('');
    const withExtra = pal.slice(0, 70_000) + 'z' + pal.slice(70_000);
    const twoExtra = withExtra.slice(0, 150_000) + 'y' + withExtra.slice(150_000);
    const start = performance.now();
    expect(validPalindromeWithOneDeletion(withExtra)).toBe(true);
    expect(validPalindromeWithOneDeletion(twoExtra)).toBe(false);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · at most k deletions', () => {
  it('computes the minimum number of deletions', () => {
    expect(minDeletionsToPalindrome('abcdeca')).toBe(2);
    expect(minDeletionsToPalindrome('')).toBe(0);
    expect(minDeletionsToPalindrome('aaaa')).toBe(0);
    expect(minDeletionsToPalindrome('abcd')).toBe(3);
    expect(minDeletionsToPalindrome('Aa')).toBe(1);
  });

  it('answers isKPalindrome at the boundary', () => {
    expect(isKPalindrome('abcdeca', 2)).toBe(true);
    expect(isKPalindrome('abcdeca', 1)).toBe(false);
    expect(isKPalindrome('abbababa', 1)).toBe(true);
    expect(isKPalindrome('', 0)).toBe(true);
  });

  it('rejects a negative or fractional k', () => {
    expect(() => isKPalindrome('abc', -1)).toThrow(RangeError);
    expect(() => isKPalindrome('abc', 1.5)).toThrow(RangeError);
  });

  it('matches a brute-force reference on random strings', () => {
    const rand = mulberry32(33);
    for (let t = 0; t < 300; t++) {
      const s = randomString(rand, 'abc', Math.floor(rand() * 11));
      const expected = bruteMinDeletions(s);
      expect(minDeletionsToPalindrome(s)).toBe(expected);
      expect(isKPalindrome(s, expected)).toBe(true);
      if (expected > 0) expect(isKPalindrome(s, expected - 1)).toBe(false);
    }
  });

  it('handles a 2,000-character string in O(n²) time', () => {
    const rand = mulberry32(34);
    const s = randomString(rand, 'abcd', 2000);
    const start = performance.now();
    const d = minDeletionsToPalindrome(s);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(d).toBeGreaterThan(0);
    expect(d).toBeLessThan(2000);
    expect(minDeletionsToPalindrome(s + [...s].reverse().join(''))).toBe(0);
  });
});
