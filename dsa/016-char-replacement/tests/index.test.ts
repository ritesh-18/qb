import { describe, it, expect } from 'vitest';
import { characterReplacement, characterReplacementWindow } from '../src/index';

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

// Brute-force reference: the longest length first, then the smallest start.
function bruteWindow(s: string, k: number): { start: number; length: number; letter: string } | null {
  for (let len = s.length; len >= 1; len--) {
    for (let start = 0; start + len <= s.length; start++) {
      const counts = new Map<string, number>();
      for (const ch of s.slice(start, start + len)) counts.set(ch, (counts.get(ch) ?? 0) + 1);
      const top = Math.max(...counts.values());
      if (len - top <= k) {
        const letter = [...counts.entries()].filter(([, n]) => n === top).map(([ch]) => ch).sort()[0]!;
        return { start, length: len, letter };
      }
    }
  }
  return null;
}

function longestRun(s: string): number {
  let best = 0;
  let run = 0;
  for (let i = 0; i < s.length; i++) {
    run = i > 0 && s[i] === s[i - 1] ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

describe('L1 · the longest length', () => {
  it('solves the classic examples', () => {
    expect(characterReplacement('ABAB', 2)).toBe(4);
    expect(characterReplacement('AABABBA', 1)).toBe(4);
  });

  it('handles empty, single-letter and all-equal strings', () => {
    expect(characterReplacement('', 3)).toBe(0);
    expect(characterReplacement('Z', 0)).toBe(1);
    expect(characterReplacement('AAAA', 0)).toBe(4);
    expect(characterReplacement('AAAA', 2)).toBe(4);
  });

  it('never exceeds the string length, even when k is large', () => {
    expect(characterReplacement('ABCDE', 10)).toBe(5);
    expect(characterReplacement('ABCDE', 1)).toBe(2);
  });

  it('rejects a negative or fractional k', () => {
    expect(() => characterReplacement('AB', -1)).toThrow(RangeError);
    expect(() => characterReplacement('AB', 1.5)).toThrow(RangeError);
  });

  it('matches a brute-force reference on random strings', () => {
    const rand = mulberry32(16);
    for (let t = 0; t < 600; t++) {
      const s = randomString(rand, 'ABC', Math.floor(rand() * 18));
      const k = Math.floor(rand() * 5);
      expect(characterReplacement(s, k)).toBe(bruteWindow(s, k)?.length ?? 0);
    }
  });
});

describe('L2 · O(n)', () => {
  it('with k = 0 the answer is the longest run', () => {
    const rand = mulberry32(160);
    for (let t = 0; t < 200; t++) {
      const s = randomString(rand, 'AB', Math.floor(rand() * 30));
      expect(characterReplacement(s, 0)).toBe(longestRun(s));
    }
  });

  it('matches brute force on a 26-letter alphabet', () => {
    const rand = mulberry32(161);
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (let t = 0; t < 200; t++) {
      const s = randomString(rand, alphabet, Math.floor(rand() * 25));
      const k = Math.floor(rand() * 6);
      expect(characterReplacement(s, k)).toBe(bruteWindow(s, k)?.length ?? 0);
    }
  });

  it('handles 200,000 random characters quickly', () => {
    const s = randomString(mulberry32(162), 'ABCD', 200_000);
    const start = performance.now();
    const got = characterReplacement(s, 1000);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toBeGreaterThan(1000);
    expect(got).toBeLessThan(200_000);
  });

  it('handles 200,000 characters with a known answer', () => {
    // 'AB' repeated: a window of length L needs floor(L / 2) replacements.
    const s = 'AB'.repeat(100_000);
    const start = performance.now();
    expect(characterReplacement(s, 5000)).toBe(10_001);
    expect(characterReplacement(s, 200_000)).toBe(200_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · which window, and which letter', () => {
  it('returns the window and letter for the examples', () => {
    expect(characterReplacementWindow('AABABBA', 1)).toEqual({ start: 0, length: 4, letter: 'A' });
    expect(characterReplacementWindow('ABAB', 2)).toEqual({ start: 0, length: 4, letter: 'A' });
    expect(characterReplacementWindow('BCCD', 0)).toEqual({ start: 1, length: 2, letter: 'C' });
  });

  it('returns null for an empty string and validates k', () => {
    expect(characterReplacementWindow('', 2)).toBeNull();
    expect(() => characterReplacementWindow('AB', -2)).toThrow(RangeError);
  });

  it('prefers the leftmost window, then the alphabetically smallest letter', () => {
    expect(characterReplacementWindow('ZZXYY', 0)).toEqual({ start: 0, length: 2, letter: 'Z' });
    expect(characterReplacementWindow('QPPQ', 1)).toEqual({ start: 0, length: 3, letter: 'P' });
    expect(characterReplacementWindow('DCBA', 5)).toEqual({ start: 0, length: 4, letter: 'A' });
  });

  it('matches a brute-force reference on random strings', () => {
    const rand = mulberry32(163);
    for (let t = 0; t < 400; t++) {
      const s = randomString(rand, 'ABCD', Math.floor(rand() * 16));
      const k = Math.floor(rand() * 4);
      expect(characterReplacementWindow(s, k)).toEqual(bruteWindow(s, k));
    }
  });

  it('handles 200,000 characters quickly', () => {
    const s = 'AB'.repeat(50_000) + 'C'.repeat(1000) + 'AB'.repeat(49_500);
    const start = performance.now();
    const w = characterReplacementWindow(s, 10);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(w).toEqual({ start: 99_990, length: 1010, letter: 'C' });
  });
});
