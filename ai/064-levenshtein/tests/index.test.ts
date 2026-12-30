import { describe, it, expect } from 'vitest';
import { levenshtein, damerauLevenshtein, similarity, boundedLevenshtein, fuzzyMatch } from '../src/index';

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
function randomWord(r: () => number, len: number, alphabet = 'abcde') {
  let s = '';
  for (let i = 0; i < len; i++) s += alphabet[Math.floor(r() * alphabet.length)];
  return s;
}

describe('L1 · Levenshtein distance', () => {
  it('classic examples', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('flaw', 'lawn')).toBe(2);
    expect(levenshtein('same', 'same')).toBe(0);
  });

  it('empty strings', () => {
    expect(levenshtein('', '')).toBe(0);
    expect(levenshtein('', 'abc')).toBe(3);
    expect(levenshtein('abcd', '')).toBe(4);
  });

  it('is symmetric and case-sensitive', () => {
    expect(levenshtein('Delhi', 'delhi')).toBe(1);
    expect(levenshtein('sunday', 'saturday')).toBe(levenshtein('saturday', 'sunday'));
    expect(levenshtein('sunday', 'saturday')).toBe(3);
  });

  it('counts code points, so an emoji is one edit', () => {
    expect(levenshtein('hi👋', 'hi')).toBe(1);
    expect(levenshtein('👋', '🙏')).toBe(1);
  });
});

describe('L2 · Damerau and normalised similarity', () => {
  it('an adjacent swap costs 1 with Damerau, 2 without', () => {
    expect(levenshtein('ca', 'ac')).toBe(2);
    expect(damerauLevenshtein('ca', 'ac')).toBe(1);
    expect(damerauLevenshtein('recieve', 'receive')).toBe(1);
  });

  it('is the optimal-string-alignment variant (no edits inside a swapped pair)', () => {
    // true Damerau gives 2 here; OSA gives 3
    expect(damerauLevenshtein('ca', 'abc')).toBe(3);
    expect(damerauLevenshtein('', 'ab')).toBe(2);
  });

  it('similarity is 1 - distance / longer length', () => {
    expect(similarity('kitten', 'sitting')).toBeCloseTo(1 - 3 / 7);
    expect(similarity('', '')).toBe(1);
    expect(similarity('abc', '')).toBe(0);
    expect(similarity('form', 'from')).toBeCloseTo(0.5);
    expect(similarity('form', 'from', { damerau: true })).toBeCloseTo(0.75);
  });

  it('caseInsensitive lowercases both sides', () => {
    expect(similarity('MUMBAI', 'mumbai')).toBeLessThan(1);
    expect(similarity('MUMBAI', 'mumbai', { caseInsensitive: true })).toBe(1);
  });
});

describe('L3 · bounded distance and fuzzy matching', () => {
  it('boundedLevenshtein returns the distance when within the bound, else null', () => {
    expect(boundedLevenshtein('kitten', 'sitting', 3)).toBe(3);
    expect(boundedLevenshtein('kitten', 'sitting', 2)).toBeNull();
    expect(boundedLevenshtein('abc', 'abcdef', 2)).toBeNull(); // length gap alone is 3
    expect(boundedLevenshtein('', 'ab', 2)).toBe(2);
    expect(boundedLevenshtein('same', 'same', 0)).toBe(0);
  });

  it('agrees with levenshtein on random pairs', () => {
    const r = mulberry32(11);
    for (let t = 0; t < 300; t++) {
      const a = randomWord(r, Math.floor(r() * 8));
      const b = randomWord(r, Math.floor(r() * 8));
      const k = Math.floor(r() * 5);
      const full = levenshtein(a, b);
      expect(boundedLevenshtein(a, b, k)).toBe(full <= k ? full : null);
    }
  });

  it('rejects a negative or fractional bound', () => {
    expect(() => boundedLevenshtein('a', 'b', -1)).toThrow(RangeError);
    expect(() => fuzzyMatch('a', ['b'], { maxDistance: 1.5 })).toThrow(RangeError);
  });

  it('fuzzyMatch returns matches sorted by distance, then original index, with a limit', () => {
    const cities = ['Bengaluru', 'Bangalore', 'Mangaluru', 'Bengaluru', 'Chennai', 'Bengalurue'];
    expect(fuzzyMatch('Bengaluru', cities, { maxDistance: 2 })).toEqual([
      { candidate: 'Bengaluru', index: 0, distance: 0 },
      { candidate: 'Bengaluru', index: 3, distance: 0 },
      { candidate: 'Bengalurue', index: 5, distance: 1 },
      { candidate: 'Mangaluru', index: 2, distance: 2 },
    ]);
    expect(fuzzyMatch('Bengaluru', cities, { maxDistance: 2, limit: 1 })).toHaveLength(1);
    expect(fuzzyMatch('xyz', [], { maxDistance: 3 })).toEqual([]);
  });

  it('fuzzyMatch can ignore case', () => {
    expect(fuzzyMatch('PUNE', ['pune', 'Pune', 'Puna'], { maxDistance: 0, caseInsensitive: true }).map((m) => m.index)).toEqual([0, 1]);
  });

  it('is fast on a large list thanks to banding and the length filter', () => {
    const r = mulberry32(5);
    const list = Array.from({ length: 50_000 }, () => randomWord(r, 8 + Math.floor(r() * 30), 'abcdefghijklmnopqrstuvwxyz'));
    list[40_000] = 'assistant';
    const start = performance.now();
    const res = fuzzyMatch('asistant', list, { maxDistance: 1 });
    expect(performance.now() - start).toBeLessThan(1500);
    expect(res.map((m) => m.index)).toContain(40_000);
  });
});
