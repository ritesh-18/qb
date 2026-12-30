import { describe, it, expect } from 'vitest';
import { partition, minCut, minChangesKPalindromes } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomString(rand: () => number, len: number, alphabet: string): string {
  let s = '';
  for (let i = 0; i < len; i++) s += alphabet[Math.floor(rand() * alphabet.length)];
  return s;
}

const isPal = (t: string) => t === [...t].reverse().join('');

/** Brute force: every way to cut a string is a bitmask over the n-1 gaps. */
function allSplits(s: string): string[][] {
  if (s.length === 0) return [[]];
  const out: string[][] = [];
  for (let mask = 0; mask < 1 << (s.length - 1); mask++) {
    const parts: string[] = [];
    let start = 0;
    for (let gap = 0; gap < s.length - 1; gap++) {
      if (mask & (1 << gap)) {
        parts.push(s.slice(start, gap + 1));
        start = gap + 1;
      }
    }
    parts.push(s.slice(start));
    out.push(parts);
  }
  return out;
}

const brutePartition = (s: string) => allSplits(s).filter((p) => p.every(isPal));
const changesFor = (t: string) => {
  let c = 0;
  for (let i = 0, j = t.length - 1; i < j; i++, j--) if (t[i] !== t[j]) c++;
  return c;
};
const canonical = (ps: string[][]) => ps.map((p) => p.join('|')).sort();

describe('L1 · all palindrome partitions', () => {
  it('lists partitions of "aab" in the required order', () => {
    expect(partition('aab')).toEqual([
      ['a', 'a', 'b'],
      ['aa', 'b'],
    ]);
  });

  it('handles a single character and the empty string', () => {
    expect(partition('z')).toEqual([['z']]);
    expect(partition('')).toEqual([[]]);
  });

  it('orders by the shortest first piece, recursively', () => {
    expect(partition('aaa')).toEqual([['a', 'a', 'a'], ['a', 'aa'], ['aa', 'a'], ['aaa']]);
    expect(partition('aba')).toEqual([['a', 'b', 'a'], ['aba']]);
  });

  it('produces 2^(n-1) partitions when every character is the same', () => {
    expect(partition('aaaaaaaaaa')).toHaveLength(512);
  });

  it('matches brute force on 200 random strings', () => {
    const rand = mulberry32(87);
    for (let t = 0; t < 200; t++) {
      const s = randomString(rand, Math.floor(rand() * 11), 'ab');
      expect(canonical(partition(s))).toEqual(canonical(brutePartition(s)));
    }
  });
});

describe('L2 · minimum cuts', () => {
  it('handles the small classic cases', () => {
    expect(minCut('aab')).toBe(1);
    expect(minCut('a')).toBe(0);
    expect(minCut('ab')).toBe(1);
    expect(minCut('')).toBe(0);
    expect(minCut('racecar')).toBe(0);
  });

  it('matches brute force on 300 random strings', () => {
    const rand = mulberry32(1087);
    for (let t = 0; t < 300; t++) {
      const s = randomString(rand, 1 + Math.floor(rand() * 12), 'abc');
      const best = Math.min(...brutePartition(s).map((p) => p.length - 1));
      expect(minCut(s)).toBe(best);
    }
  });

  it('runs in O(n²): n = 2000 strings finish quickly', () => {
    const rand = mulberry32(2087);
    const start = performance.now();
    expect(minCut('a'.repeat(2000))).toBe(0);
    expect(minCut('ab'.repeat(1000))).toBe(1);
    expect(minCut('abcdefghij'.repeat(200))).toBe(1999);
    const r = randomString(rand, 2000, 'ab');
    const c = minCut(r);
    expect(c).toBeGreaterThan(0);
    expect(c).toBeLessThan(2000);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('prefers one long palindrome over greedy short ones', () => {
    // Taking the longest palindrome first is not always optimal; the DP must compare every option.
    expect(minCut('ababbbabbaba')).toBe(3);
    expect(minCut('abacdcaba')).toBe(0);
  });
});

describe('L3 · exactly k parts with fewest character changes', () => {
  it('handles the classic examples', () => {
    expect(minChangesKPalindromes('abc', 2)).toBe(1);
    expect(minChangesKPalindromes('aabbc', 3)).toBe(0);
    expect(minChangesKPalindromes('leetcode', 8)).toBe(0);
  });

  it('k = 1 means making the whole string a palindrome', () => {
    expect(minChangesKPalindromes('abcd', 1)).toBe(2);
    expect(minChangesKPalindromes('racecar', 1)).toBe(0);
  });

  it('rejects k outside 1..n', () => {
    expect(() => minChangesKPalindromes('abc', 0)).toThrow(RangeError);
    expect(() => minChangesKPalindromes('abc', 4)).toThrow(RangeError);
    expect(() => minChangesKPalindromes('abc', 1.5)).toThrow(RangeError);
  });

  it('matches brute force on 200 random cases', () => {
    const rand = mulberry32(3087);
    for (let t = 0; t < 200; t++) {
      const s = randomString(rand, 1 + Math.floor(rand() * 9), 'abc');
      const k = 1 + Math.floor(rand() * s.length);
      const best = Math.min(
        ...allSplits(s)
          .filter((p) => p.length === k)
          .map((p) => p.reduce((sum, part) => sum + changesFor(part), 0)),
      );
      expect(minChangesKPalindromes(s, k)).toBe(best);
    }
  });
});
