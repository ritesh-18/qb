import { describe, it, expect } from 'vitest';
import { countSubstrings, minPalindromeCuts } from '../src/index';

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

function randomString(r: () => number, n: number, alphabet: string): string {
  let s = '';
  for (let i = 0; i < n; i++) s += alphabet[Math.floor(r() * alphabet.length)];
  return s;
}

const isPal = (t: string) => t === [...t].reverse().join('');

// Brute force: check every substring.
function bruteCount(s: string): number {
  let count = 0;
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j <= s.length; j++) if (isPal(s.slice(i, j))) count++;
  }
  return count;
}

// Brute force: try every way to split the string (small n only).
function bruteCuts(s: string): number {
  if (s.length === 0 || isPal(s)) return 0;
  let best = Infinity;
  for (let k = 1; k < s.length; k++) {
    if (isPal(s.slice(0, k))) best = Math.min(best, 1 + bruteCuts(s.slice(k)));
  }
  return best;
}

describe('L1 · count palindromic substrings', () => {
  it('solves the examples', () => {
    expect(countSubstrings('abc')).toBe(3);
    expect(countSubstrings('aaa')).toBe(6);
    expect(countSubstrings('abba')).toBe(6);
  });

  it('handles empty and single-character strings', () => {
    expect(countSubstrings('')).toBe(0);
    expect(countSubstrings('q')).toBe(1);
  });

  it('counts by position, so repeated palindromes count each time', () => {
    // "aba" has a, b, a, aba: 4. The two "a"s are different substrings by position.
    expect(countSubstrings('aba')).toBe(4);
    expect(countSubstrings('abab')).toBe(6);
  });

  it('is case-sensitive', () => {
    expect(countSubstrings('aA')).toBe(2);
  });
});

describe('L2 · O(n^2) time, O(1) extra space', () => {
  it('matches brute force on random strings', () => {
    const r = rng(115);
    for (let i = 0; i < 300; i++) {
      const s = randomString(r, Math.floor(r() * 30), i % 2 ? 'ab' : 'abc');
      expect(countSubstrings(s)).toBe(bruteCount(s));
    }
  });

  it('5,000 equal characters: n(n+1)/2 palindromes, quickly', () => {
    const start = performance.now();
    expect(countSubstrings('z'.repeat(5000))).toBe((5000 * 5001) / 2);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('5,000 alternating characters finish quickly', () => {
    // Odd centres: a palindrome of every odd length that fits; even centres: none.
    const n = 5000;
    let expected = 0;
    for (let i = 0; i < n; i++) expected += Math.min(i, n - 1 - i) + 1;
    const start = performance.now();
    expect(countSubstrings('ab'.repeat(n / 2))).toBe(expected);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('distinct characters give exactly n', () => {
    const s = Array.from({ length: 2000 }, (_, i) => String.fromCharCode(0x4e00 + i)).join('');
    expect(countSubstrings(s)).toBe(2000);
  });
});

describe('L3 · fewest cuts into palindromes', () => {
  it('solves the examples', () => {
    expect(minPalindromeCuts('aab')).toBe(1); // aa | b
    expect(minPalindromeCuts('ab')).toBe(1);
    expect(minPalindromeCuts('abcde')).toBe(4);
  });

  it('needs no cuts for empty strings, single characters and palindromes', () => {
    expect(minPalindromeCuts('')).toBe(0);
    expect(minPalindromeCuts('a')).toBe(0);
    expect(minPalindromeCuts('racecar')).toBe(0);
  });

  it('greedily taking the longest prefix palindrome is not optimal', () => {
    // Greedy takes "aba" first, then bb | a | b: 3 cuts. The best is a | babbab: 1 cut.
    expect(minPalindromeCuts('ababbab')).toBe(1);
    expect(minPalindromeCuts('abaccdc')).toBe(2);
  });

  it('matches brute force on random strings', () => {
    const r = rng(15);
    for (let i = 0; i < 200; i++) {
      const s = randomString(r, Math.floor(r() * 11), 'abc');
      expect(minPalindromeCuts(s)).toBe(bruteCuts(s));
    }
  });

  it('2,000 characters finish quickly', () => {
    const r = rng(4);
    const s = randomString(r, 2000, 'ab');
    const start = performance.now();
    const cuts = minPalindromeCuts(s);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(cuts).toBeGreaterThan(0);
    expect(cuts).toBeLessThan(2000);
  });
});
