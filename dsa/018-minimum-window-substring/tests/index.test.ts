import { describe, it, expect } from 'vitest';
import { minWindow, minWindowSubsequence } from '../src/index';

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

function counts(s: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const ch of s) m.set(ch, (m.get(ch) ?? 0) + 1);
  return m;
}

function covers(w: string, t: string): boolean {
  const have = counts(w);
  for (const [ch, n] of counts(t)) if ((have.get(ch) ?? 0) < n) return false;
  return true;
}

function isSubsequence(t: string, w: string): boolean {
  let j = 0;
  for (let i = 0; i < w.length && j < t.length; i++) if (w[i] === t[j]) j++;
  return j === t.length;
}

// Brute-force reference: shortest length first, then leftmost start.
function bruteWindow(s: string, t: string, ok: (w: string, t: string) => boolean): string {
  if (t.length === 0) return '';
  for (let len = t.length; len <= s.length; len++)
    for (let start = 0; start + len <= s.length; start++) {
      const w = s.slice(start, start + len);
      if (ok(w, t)) return w;
    }
  return '';
}

describe('L1 · the smallest covering window', () => {
  it('solves the classic example', () => {
    expect(minWindow('ADOBECODEBANC', 'ABC')).toBe('BANC');
  });

  it('handles tiny and impossible inputs', () => {
    expect(minWindow('a', 'a')).toBe('a');
    expect(minWindow('a', 'aa')).toBe('');
    expect(minWindow('a', 'b')).toBe('');
    expect(minWindow('', 'a')).toBe('');
    expect(minWindow('abc', '')).toBe('');
  });

  it('counts duplicate characters in t', () => {
    expect(minWindow('aaflslflsldkalskaaa', 'aaa')).toBe('aaa');
    expect(minWindow('abcabdebac', 'aab')).toBe('abca');
    expect(minWindow('baab', 'ab')).toBe('ba');
    expect(minWindow('xAyAzB', 'AAB')).toBe('AyAzB');
  });

  it('is case-sensitive and returns the leftmost of equal windows', () => {
    expect(minWindow('aAbB', 'AB')).toBe('AbB');
    expect(minWindow('abab', 'ab')).toBe('ab');
    expect(minWindow('cabwefgewcwaefgcf', 'cae')).toBe('cwae');
  });

  it('matches a brute-force reference on random strings', () => {
    const rand = mulberry32(18);
    for (let t = 0; t < 600; t++) {
      const s = randomString(rand, 'abc', Math.floor(rand() * 16));
      const tt = randomString(rand, 'abc', Math.floor(rand() * 5));
      expect(minWindow(s, tt)).toBe(bruteWindow(s, tt, covers));
    }
  });
});

describe('L2 · O(|s| + |t|)', () => {
  it('finds a tiny window in the middle of 200,000 characters', () => {
    const s = 'a'.repeat(100_000) + 'b' + 'a'.repeat(99_999);
    const start = performance.now();
    expect(minWindow(s, 'ab')).toBe('ab');
    expect(minWindow(s, 'bb')).toBe('');
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('handles a large t over a large alphabet', () => {
    const rand = mulberry32(180);
    const alphabet = Array.from({ length: 5000 }, (_, i) => String.fromCharCode(0x100 + i)).join('');
    const s = randomString(rand, alphabet, 200_000);
    const t = s.slice(120_000, 170_000); // a window of s itself, so an answer exists
    const begin = performance.now();
    const w = minWindow(s, t);
    expect(performance.now() - begin).toBeLessThan(1500);
    expect(w).toBe(t);
  });

  it('returns a valid window on large random input', () => {
    const rand = mulberry32(181);
    const s = randomString(rand, 'abcdefghijklmnopqrstuvwxyz', 200_000);
    const t = randomString(rand, 'abcdefghij', 2000);
    const begin = performance.now();
    const w = minWindow(s, t);
    expect(performance.now() - begin).toBeLessThan(1500);
    expect(w.length).toBeGreaterThan(0);
    expect(covers(w, t)).toBe(true);
    expect(covers(w.slice(1), t)).toBe(false);
    expect(covers(w.slice(0, -1), t)).toBe(false);
  });

  it('matches brute force when t is longer than most windows', () => {
    const rand = mulberry32(182);
    for (let k = 0; k < 300; k++) {
      const s = randomString(rand, 'ab', Math.floor(rand() * 14));
      const tt = randomString(rand, 'ab', Math.floor(rand() * 9));
      expect(minWindow(s, tt)).toBe(bruteWindow(s, tt, covers));
    }
  });
});

describe('L3 · minimum window subsequence', () => {
  it('solves the classic examples', () => {
    expect(minWindowSubsequence('abcdebdde', 'bde')).toBe('bcde');
    expect(minWindowSubsequence('abc', 'ac')).toBe('abc');
  });

  it('respects order and handles impossible or empty inputs', () => {
    expect(minWindowSubsequence('abc', 'ca')).toBe('');
    expect(minWindowSubsequence('', 'a')).toBe('');
    expect(minWindowSubsequence('abc', '')).toBe('');
    expect(minWindowSubsequence('aaa', 'aaaa')).toBe('');
  });

  it('handles repeated characters in t', () => {
    expect(minWindowSubsequence('aabaa', 'aa')).toBe('aa');
    expect(minWindowSubsequence('abab', 'aab')).toBe('abab');
    expect(minWindowSubsequence('abba', 'aab')).toBe('');
    expect(minWindowSubsequence('abaab', 'aab')).toBe('aab');
  });

  it('matches a brute-force reference on random strings', () => {
    const rand = mulberry32(183);
    for (let k = 0; k < 500; k++) {
      const s = randomString(rand, 'abc', Math.floor(rand() * 16));
      const tt = randomString(rand, 'abc', Math.floor(rand() * 4));
      expect(minWindowSubsequence(s, tt)).toBe(bruteWindow(s, tt, (w, t) => isSubsequence(t, w)));
    }
  });

  it('handles |s| = 20,000 and |t| = 100 quickly', () => {
    const rand = mulberry32(184);
    const s = randomString(rand, 'abcd', 20_000);
    const t = randomString(rand, 'abcd', 100);
    const begin = performance.now();
    const w = minWindowSubsequence(s, t);
    expect(performance.now() - begin).toBeLessThan(1500);
    expect(isSubsequence(t, w)).toBe(true);
    expect(isSubsequence(t, w.slice(1))).toBe(false);
    expect(isSubsequence(t, w.slice(0, -1))).toBe(false);
  });
});
