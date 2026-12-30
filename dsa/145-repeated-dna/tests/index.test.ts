import { describe, it, expect } from 'vitest';
import { findRepeatedDnaSequences, findRepeatedSubstrings, longestDupSubstring } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomString(rand: () => number, alphabet: string, len: number): string {
  const parts: string[] = [];
  for (let i = 0; i < len; i++) parts.push(alphabet[Math.floor(rand() * alphabet.length)]!);
  return parts.join('');
}

// Brute-force references.
function bruteRepeated(s: string, k: number): string[] {
  const counts = new Map<string, number>();
  for (let i = 0; i + k <= s.length; i++) {
    const sub = s.slice(i, i + k);
    counts.set(sub, (counts.get(sub) ?? 0) + 1);
  }
  return [...counts].filter(([, c]) => c > 1).map(([w]) => w).sort();
}

function bruteLongestLength(s: string): number {
  let best = 0;
  for (let i = 0; i < s.length; i++)
    for (let j = i + 1; j < s.length; j++) {
      let l = 0;
      while (j + l < s.length && s[i + l] === s[j + l]) l++;
      best = Math.max(best, l);
    }
  return best;
}

function occurrences(s: string, sub: string): number {
  let n = 0;
  for (let i = s.indexOf(sub); i !== -1; i = s.indexOf(sub, i + 1)) n++;
  return n;
}

describe('L1 · repeated 10-letter DNA sequences', () => {
  it('finds the classic example', () => {
    expect(findRepeatedDnaSequences('AAAAACCCCCAAAAACCCCCCAAAAAGGGTTT')).toEqual(['AAAAACCCCC', 'CCCCCAAAAA']);
  });

  it('counts overlapping occurrences and reports each sequence once', () => {
    expect(findRepeatedDnaSequences('AAAAAAAAAAAAA')).toEqual(['AAAAAAAAAA']);
    expect(findRepeatedDnaSequences('AAAAAAAAAAA')).toEqual(['AAAAAAAAAA']); // 11 A-s: two overlapping windows
  });

  it('returns [] for short strings and strings with no repeats', () => {
    expect(findRepeatedDnaSequences('')).toEqual([]);
    expect(findRepeatedDnaSequences('ACGTACGTA')).toEqual([]);
    expect(findRepeatedDnaSequences('AAAAAAAAAA')).toEqual([]); // exactly one window
    expect(findRepeatedDnaSequences('ACGTACGTACGT')).toEqual([]);
  });

  it('agrees with brute force on random DNA', () => {
    const rand = mulberry32(145);
    for (let trial = 0; trial < 40; trial++) {
      const s = randomString(rand, trial % 2 ? 'AC' : 'ACGT', Math.floor(rand() * 300));
      expect(findRepeatedDnaSequences(s)).toEqual(bruteRepeated(s, 10));
    }
  });
});

describe('L2 · any window length k with a rolling hash', () => {
  it('works for several k and validates k', () => {
    expect(findRepeatedSubstrings('banana', 2)).toEqual(['an', 'na']);
    expect(findRepeatedSubstrings('banana', 3)).toEqual(['ana']);
    expect(findRepeatedSubstrings('banana', 1)).toEqual(['a', 'n']);
    expect(findRepeatedSubstrings('banana', 7)).toEqual([]);
    expect(() => findRepeatedSubstrings('banana', 0)).toThrow(RangeError);
    expect(() => findRepeatedSubstrings('banana', 1.5)).toThrow(RangeError);
  });

  it('agrees with brute force for random k and alphabets', () => {
    const rand = mulberry32(8);
    for (let trial = 0; trial < 80; trial++) {
      const s = randomString(rand, 'abc'.slice(0, 1 + (trial % 3)), Math.floor(rand() * 120));
      const k = 1 + Math.floor(rand() * 12);
      expect(findRepeatedSubstrings(s, k)).toEqual(bruteRepeated(s, k));
    }
  });

  it('long windows: n = 200,000 and k = 20,000 finish quickly', () => {
    const rand = mulberry32(2);
    const base = randomString(rand, 'ACGT', 200_000);
    const k = 20_000;
    // Plant a copy of base[1000 .. 1000 + k + 2) at position 150,000: exactly 3 repeated windows (X and Y stop the copy from extending).
    const s = base.slice(0, 150_000) + 'X' + base.slice(1000, 1000 + k + 2) + 'Y' + base.slice(150_000 + k + 2);
    const start = performance.now();
    const res = findRepeatedSubstrings(s, k);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(res).toEqual([0, 1, 2].map((d) => base.slice(1000 + d, 1000 + d + k)).sort());
  });

  it('a long run of one letter is fast (every window has the same hash)', () => {
    const s = 'A'.repeat(200_000);
    const start = performance.now();
    expect(findRepeatedSubstrings(s, 50_000)).toEqual(['A'.repeat(50_000)]);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('handles non-DNA characters, including unicode code units', () => {
    expect(findRepeatedSubstrings('x-y-x-y-', 3)).toEqual(['-y-', 'x-y']);
    expect(findRepeatedSubstrings('ééé', 2)).toEqual(['éé']);
  });
});

describe('L3 · longest duplicated substring', () => {
  it('finds the classic examples', () => {
    expect(longestDupSubstring('banana')).toBe('ana');
    expect(longestDupSubstring('abcd')).toBe('');
  });

  it('handles tiny and uniform strings', () => {
    expect(longestDupSubstring('')).toBe('');
    expect(longestDupSubstring('a')).toBe('');
    expect(longestDupSubstring('aa')).toBe('a');
    expect(longestDupSubstring('aaaaa')).toBe('aaaa');
  });

  it('returns a substring of maximum length that occurs at least twice (random)', () => {
    const rand = mulberry32(44);
    for (let trial = 0; trial < 60; trial++) {
      const s = randomString(rand, 'ab', 1 + Math.floor(rand() * 60));
      const got = longestDupSubstring(s);
      expect(got.length).toBe(bruteLongestLength(s));
      if (got.length > 0) expect(occurrences(s, got)).toBeGreaterThanOrEqual(2);
    }
  });

  it('n = 50,000 with a planted repeat of length 3,000 finishes quickly', () => {
    const rand = mulberry32(12);
    const base = randomString(rand, 'ACGT', 50_000);
    const planted = base.slice(5000, 8000);
    const s = base.slice(0, 30_000) + planted + base.slice(33_000);
    const start = performance.now();
    const got = longestDupSubstring(s);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got.length).toBeGreaterThanOrEqual(3000);
    expect(got.length).toBeLessThan(3040); // random flanks can extend it by a few letters at most
    expect(occurrences(s, got)).toBeGreaterThanOrEqual(2);
  });
});
