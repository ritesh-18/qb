import { describe, it, expect } from 'vitest';
import { checkInclusion, findAnagrams } from '../src/index';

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

function shuffle(rand: () => number, s: string): string {
  const a = s.split('');
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a.join('');
}

// Brute-force reference: sort every window and compare.
function sorted(s: string): string {
  return s.split('').sort().join('');
}

function bruteAnagrams(s: string, p: string): number[] {
  const out: number[] = [];
  const key = sorted(p);
  for (let i = 0; i + p.length <= s.length; i++) if (sorted(s.slice(i, i + p.length)) === key) out.push(i);
  return out;
}

// An alphabet of `size` distinct non-surrogate code units.
function bigAlphabet(size: number): string {
  return Array.from({ length: size }, (_, i) => String.fromCharCode(0x100 + i)).join('');
}

describe('L1 · is there a permutation inside', () => {
  it('solves the classic examples', () => {
    expect(checkInclusion('ab', 'eidbaooo')).toBe(true);
    expect(checkInclusion('ab', 'eidboaoo')).toBe(false);
    expect(checkInclusion('adc', 'dcda')).toBe(true);
  });

  it('handles empty and longer-than-s2 inputs', () => {
    expect(checkInclusion('', 'abc')).toBe(true);
    expect(checkInclusion('', '')).toBe(true);
    expect(checkInclusion('abcd', 'abc')).toBe(false);
    expect(checkInclusion('a', '')).toBe(false);
  });

  it('respects counts, not just which letters appear', () => {
    expect(checkInclusion('aab', 'abbab')).toBe(false);
    expect(checkInclusion('aab', 'abaab')).toBe(true);
    expect(checkInclusion('aaa', 'aaaa')).toBe(true);
  });

  it('finds matches at the very start and the very end', () => {
    expect(checkInclusion('xyz', 'zyxaaaa')).toBe(true);
    expect(checkInclusion('xyz', 'aaaazxy')).toBe(true);
    expect(checkInclusion('abc', 'abc')).toBe(true);
  });

  it('matches a brute-force reference on random strings', () => {
    const rand = mulberry32(17);
    for (let t = 0; t < 800; t++) {
      const s2 = randomString(rand, 'abc', Math.floor(rand() * 14));
      const s1 = randomString(rand, 'abc', Math.floor(rand() * 5));
      expect(checkInclusion(s1, s2)).toBe(bruteAnagrams(s2, s1).length > 0);
    }
  });
});

describe('L2 · O(n + m) for any characters', () => {
  it('is case-sensitive and accepts any characters', () => {
    expect(checkInclusion('Ab', 'xbAx')).toBe(true);
    expect(checkInclusion('Ab', 'xbax')).toBe(false);
    expect(checkInclusion('1 !', 'ab! 1cd')).toBe(true);
    expect(checkInclusion('日本', 'ab本日c')).toBe(true);
  });

  it('matches brute force over a mixed alphabet', () => {
    const rand = mulberry32(170);
    for (let t = 0; t < 400; t++) {
      const s2 = randomString(rand, 'aA1 #', Math.floor(rand() * 14));
      const s1 = randomString(rand, 'aA1 #', Math.floor(rand() * 4));
      expect(checkInclusion(s1, s2)).toBe(bruteAnagrams(s2, s1).length > 0);
    }
  });

  it('handles a 50,000-character pattern in 200,000 characters (match at the end)', () => {
    const rand = mulberry32(171);
    const alphabet = bigAlphabet(20_000);
    const s1 = randomString(rand, alphabet, 50_000);
    // The filler uses characters that never appear in s1.
    const filler = 'ab'.repeat(75_000);
    const s2 = filler + shuffle(rand, s1);
    const start = performance.now();
    expect(checkInclusion(s1, s2)).toBe(true);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('handles a large input with no match', () => {
    const rand = mulberry32(172);
    const alphabet = bigAlphabet(20_000);
    const s2 = randomString(rand, alphabet, 200_000);
    const s1 = randomString(rand, alphabet, 50_000) + 'z'; // 'z' never appears in s2
    const start = performance.now();
    expect(checkInclusion(s1, s2)).toBe(false);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · all the starting positions', () => {
  it('solves the classic examples', () => {
    expect(findAnagrams('cbaebabacd', 'abc')).toEqual([0, 6]);
    expect(findAnagrams('abab', 'ab')).toEqual([0, 1, 2]);
  });

  it('handles empty and too-long patterns', () => {
    expect(findAnagrams('ab', '')).toEqual([0, 1, 2]);
    expect(findAnagrams('', '')).toEqual([0]);
    expect(findAnagrams('ab', 'abc')).toEqual([]);
    expect(findAnagrams('', 'a')).toEqual([]);
  });

  it('reports overlapping matches on all-equal strings', () => {
    expect(findAnagrams('aaaaa', 'aa')).toEqual([0, 1, 2, 3]);
    expect(findAnagrams('aaaaa', 'ab')).toEqual([]);
  });

  it('matches a brute-force reference on random strings', () => {
    const rand = mulberry32(173);
    for (let t = 0; t < 500; t++) {
      const s = randomString(rand, 'abC', Math.floor(rand() * 16));
      const p = randomString(rand, 'abC', 1 + Math.floor(rand() * 4));
      expect(findAnagrams(s, p)).toEqual(bruteAnagrams(s, p));
    }
  });

  it('finds every match in 200,000 characters quickly', () => {
    const s = 'abc'.repeat(66_667); // 200,001 characters
    const start = performance.now();
    const got = findAnagrams(s, 'cab');
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got.length).toBe(s.length - 2);
    expect(got[0]).toBe(0);
    expect(got[got.length - 1]).toBe(s.length - 3);
  });
});
