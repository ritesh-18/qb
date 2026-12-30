import { describe, it, expect } from 'vitest';
import { longestPalindrome, longestPalindromicSubsequence } from '../src/index';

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

// Brute force: check every substring, keep the first longest one found.
function bruteSubstring(s: string): string {
  let best = '';
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j <= s.length; j++) {
      const t = s.slice(i, j);
      if (t.length > best.length && isPal(t)) best = t;
    }
  }
  return best;
}

// Brute force: try every subsequence (small n only).
function bruteSubsequenceLength(s: string): number {
  let best = 0;
  for (let mask = 0; mask < 1 << s.length; mask++) {
    let t = '';
    for (let i = 0; i < s.length; i++) if (mask & (1 << i)) t += s[i];
    if (t.length > best && isPal(t)) best = t.length;
  }
  return best;
}

function isSubsequence(t: string, s: string): boolean {
  let k = 0;
  for (let i = 0; i < s.length && k < t.length; i++) if (s[i] === t[k]) k++;
  return k === t.length;
}

describe('L1 · longest palindromic substring', () => {
  it('solves the examples, returning the leftmost on ties', () => {
    expect(longestPalindrome('babad')).toBe('bab');
    expect(longestPalindrome('cbbd')).toBe('bb');
    expect(longestPalindrome('forgeeksskeegfor')).toBe('geeksskeeg');
  });

  it('handles empty and one-character strings', () => {
    expect(longestPalindrome('')).toBe('');
    expect(longestPalindrome('x')).toBe('x');
  });

  it('with no repeated letters, returns the first character', () => {
    expect(longestPalindrome('abcde')).toBe('a');
  });

  it('handles all-equal strings and whole-string palindromes', () => {
    expect(longestPalindrome('aaaa')).toBe('aaaa');
    expect(longestPalindrome('racecar')).toBe('racecar');
    expect(longestPalindrome('abccbaXY')).toBe('abccba');
  });
});

describe('L2 · O(n^2) time, O(1) extra space', () => {
  it('matches brute force on random strings', () => {
    const r = rng(114);
    for (let i = 0; i < 300; i++) {
      const s = randomString(r, Math.floor(r() * 25), i % 2 ? 'ab' : 'abc');
      expect(longestPalindrome(s)).toBe(bruteSubstring(s));
    }
  });

  it('5,000 equal characters finish quickly', () => {
    const s = 'a'.repeat(5000);
    const start = performance.now();
    expect(longestPalindrome(s)).toBe(s);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('5,000 alternating characters finish quickly', () => {
    const s = 'ab'.repeat(2500);
    const start = performance.now();
    expect(longestPalindrome(s)).toBe(s.slice(0, 4999));
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('finds a planted palindrome in a long random string', () => {
    const r = rng(9);
    const planted = 'xyzzyxwvutsrqqrstuvwxyzzyx';
    const s = randomString(r, 3000, 'abcd') + 'P' + planted + 'Q' + randomString(r, 3000, 'abcd');
    expect(longestPalindrome(s)).toBe(planted);
  });
});

describe('L3 · longest palindromic subsequence', () => {
  it('solves the examples', () => {
    expect(longestPalindromicSubsequence('bbbab')).toBe('bbbb');
    expect(longestPalindromicSubsequence('cbbd')).toBe('bb');
    expect(longestPalindromicSubsequence('character').length).toBe(5); // e.g. "carac"
  });

  it('handles empty, single and all-different strings', () => {
    expect(longestPalindromicSubsequence('')).toBe('');
    expect(longestPalindromicSubsequence('z')).toBe('z');
    expect(longestPalindromicSubsequence('abc').length).toBe(1);
  });

  it('returns a real palindromic subsequence of maximum length on random strings', () => {
    const r = rng(77);
    for (let i = 0; i < 150; i++) {
      const s = randomString(r, Math.floor(r() * 13), 'abc');
      const t = longestPalindromicSubsequence(s);
      expect(isPal(t)).toBe(true);
      expect(isSubsequence(t, s)).toBe(true);
      expect(t.length).toBe(bruteSubsequenceLength(s));
    }
  });

  it('a 2,000-character string finishes quickly', () => {
    const r = rng(3);
    const half = randomString(r, 1000, 'abcdefgh');
    const s = half + [...half].reverse().join('');
    const start = performance.now();
    const t = longestPalindromicSubsequence(s);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(t).toBe(s);
  });
});
