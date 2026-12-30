import { describe, it, expect } from 'vitest';
import { isAnagram, findAnagrams, isAnagramUnicode } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const randInt = (rng: () => number, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
const randWord = (rng: () => number, len: number, letters = 26) =>
  Array.from({ length: len }, () => String.fromCharCode(97 + randInt(rng, 0, letters - 1))).join('');
const shuffle = (rng: () => number, w: string) => {
  const a = [...w];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(rng, 0, i);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a.join('');
};

// Brute-force references: sort the characters
const sortKey = (w: string) => [...w].sort().join('');
function bruteFindAnagrams(s: string, p: string): number[] {
  if (p.length === 0) return [];
  const key = sortKey(p);
  const out: number[] = [];
  for (let i = 0; i + p.length <= s.length; i++) if (sortKey(s.slice(i, i + p.length)) === key) out.push(i);
  return out;
}

describe('L1 · are two words anagrams', () => {
  it('detects anagrams', () => {
    expect(isAnagram('anagram', 'nagaram')).toBe(true);
    expect(isAnagram('listen', 'silent')).toBe(true);
  });

  it('rejects non-anagrams, including same letters with different counts', () => {
    expect(isAnagram('rat', 'car')).toBe(false);
    expect(isAnagram('aab', 'abb')).toBe(false);
    expect(isAnagram('ab', 'abc')).toBe(false);
  });

  it('handles empty and single-letter strings', () => {
    expect(isAnagram('', '')).toBe(true);
    expect(isAnagram('a', 'a')).toBe(true);
    expect(isAnagram('a', 'b')).toBe(false);
    expect(isAnagram('', 'a')).toBe(false);
  });

  it('agrees with sorting on random words', () => {
    const rng = mulberry32(31);
    for (let t = 0; t < 300; t++) {
      const s = randWord(rng, randInt(rng, 0, 12), 4);
      const other = rng() < 0.5 ? shuffle(rng, s) : randWord(rng, randInt(rng, 0, 12), 4);
      expect(isAnagram(s, other)).toBe(sortKey(s) === sortKey(other));
    }
  });
});

describe('L2 · find every anagram window', () => {
  it('finds the examples, including overlapping windows', () => {
    expect(findAnagrams('cbaebabacd', 'abc')).toEqual([0, 6]);
    expect(findAnagrams('abab', 'ab')).toEqual([0, 1, 2]);
    expect(findAnagrams('aaaa', 'aa')).toEqual([0, 1, 2]);
  });

  it('returns [] when the pattern is empty, longer than the text, or absent', () => {
    expect(findAnagrams('a', 'ab')).toEqual([]);
    expect(findAnagrams('abc', '')).toEqual([]);
    expect(findAnagrams('', 'a')).toEqual([]);
    expect(findAnagrams('abcdef', 'zz')).toEqual([]);
  });

  it('agrees with brute force on random texts', () => {
    const rng = mulberry32(32);
    for (let t = 0; t < 300; t++) {
      const s = randWord(rng, randInt(rng, 0, 30), 3);
      const p = randWord(rng, randInt(rng, 1, 5), 3);
      expect(findAnagrams(s, p)).toEqual(bruteFindAnagrams(s, p));
    }
  });

  it('slides in O(n): text of 200k, pattern of 10k', () => {
    const rng = mulberry32(33);
    const p = randWord(rng, 10_000, 3);
    const s = randWord(rng, 95_000, 3) + shuffle(rng, p) + randWord(rng, 95_000, 3);
    const start = performance.now();
    const res = findAnagrams(s, p);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(res).toContain(95_000);
  });
});

describe('L3 · Unicode-aware anagrams', () => {
  it('treats an emoji as one character', () => {
    expect(isAnagramUnicode('😀a', 'a😀')).toBe(true);
    expect(isAnagramUnicode('😀😁', '😁😀')).toBe(true);
    expect(isAnagramUnicode('😀', '😁')).toBe(false);
  });

  it('compares code points, not UTF-16 code units', () => {
    // Same multiset of code units, different characters:
    // s = U+1F600 U+1D400, t = U+1F400 U+1D600 (high and low halves swapped between them)
    const s = '\uD83D\uDE00\uD835\uDC00';
    const t = '\uD83D\uDC00\uD835\uDE00';
    expect(isAnagramUnicode(s, t)).toBe(false);
  });

  it('normalises composed and decomposed accents', () => {
    expect(isAnagramUnicode('café', 'éfac')).toBe(true);
    expect(isAnagramUnicode('cafe\u0301', '\u00e9fac')).toBe(true);
    expect(isAnagramUnicode('cafe', 'éfac')).toBe(false);
  });

  it('works for other scripts, is case-sensitive, and handles empty strings', () => {
    expect(isAnagramUnicode('नमन', 'ननम')).toBe(true);
    expect(isAnagramUnicode('Listen', 'silent')).toBe(false);
    expect(isAnagramUnicode('', '')).toBe(true);
    expect(isAnagramUnicode('ab', 'abb')).toBe(false);
  });
});
