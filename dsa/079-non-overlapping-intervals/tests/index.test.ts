import { describe, it, expect } from 'vitest';
import { eraseOverlapIntervals, maxNonOverlappingSet, findMinArrowShots, type Interval } from '../src/index';

// Seeded random number generator (mulberry32), so every run is the same.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const randInt = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
function randIntervals(r: () => number, n: number, maxStart: number, maxLen: number, minLen = 1): Interval[] {
  return Array.from({ length: n }, () => {
    const s = randInt(r, 0, maxStart);
    return [s, s + randInt(r, minLen, maxLen)] as Interval;
  });
}

const overlapsHalfOpen = (a: Interval, b: Interval) => a[0] < b[1] && b[0] < a[1];

// Brute-force reference: try every subset, keep the largest one with no overlaps.
function bruteMaxKeep(intervals: Interval[]): number {
  const n = intervals.length;
  let best = 0;
  for (let mask = 0; mask < 1 << n; mask++) {
    const chosen = intervals.filter((_, i) => mask & (1 << i));
    if (chosen.length <= best) continue;
    let ok = true;
    for (let i = 0; i < chosen.length && ok; i++) {
      for (let j = i + 1; j < chosen.length && ok; j++) if (overlapsHalfOpen(chosen[i]!, chosen[j]!)) ok = false;
    }
    if (ok) best = chosen.length;
  }
  return best;
}

// Brute-force reference for arrows: some best answer shoots only at balloon ends,
// so try every subset of end positions.
function bruteArrows(points: Interval[]): number {
  const ends = [...new Set(points.map((p) => p[1]))];
  let best = Infinity;
  for (let mask = 0; mask < 1 << ends.length; mask++) {
    const xs = ends.filter((_, i) => mask & (1 << i));
    if (xs.length >= best) continue;
    if (points.every(([s, e]) => xs.some((x) => s <= x && x <= e))) best = xs.length;
  }
  return points.length === 0 ? 0 : best;
}

describe('L1 · fewest removals', () => {
  it('matches the worked examples', () => {
    expect(eraseOverlapIntervals([[1, 2], [2, 3], [3, 4], [1, 3]])).toBe(1);
    expect(eraseOverlapIntervals([[1, 2], [1, 2], [1, 2]])).toBe(2);
    expect(eraseOverlapIntervals([[1, 2], [2, 3]])).toBe(0);
  });

  it('handles empty input and a single interval', () => {
    expect(eraseOverlapIntervals([])).toBe(0);
    expect(eraseOverlapIntervals([[5, 9]])).toBe(0);
  });

  it('removes one long interval instead of many short ones', () => {
    // Keeping [0, 100] would cost three removals; removing it costs one.
    expect(eraseOverlapIntervals([[0, 100], [1, 2], [3, 4], [5, 6]])).toBe(1);
  });

  it('handles unsorted input and negative values', () => {
    expect(eraseOverlapIntervals([[5, 8], [-3, -1], [-2, 6], [0, 5]])).toBe(1);
  });

  it('rejects intervals whose start is not before their end', () => {
    expect(() => eraseOverlapIntervals([[1, 1]])).toThrow(RangeError);
    expect(() => eraseOverlapIntervals([[1, 2], [4, 3]])).toThrow(RangeError);
  });

  it('does not change the caller\'s array', () => {
    const input: Interval[] = [[3, 4], [1, 3], [2, 5]];
    eraseOverlapIntervals(input);
    expect(input).toEqual([[3, 4], [1, 3], [2, 5]]);
  });
});

describe('L2 · O(n log n)', () => {
  it('matches a try-every-subset reference on random inputs', () => {
    const r = rng(79);
    for (let trial = 0; trial < 200; trial++) {
      const input = randIntervals(r, randInt(r, 0, 11), 12, 5);
      expect(eraseOverlapIntervals(input)).toBe(input.length - bruteMaxKeep(input));
    }
  });

  it('all identical intervals keep exactly one', () => {
    expect(eraseOverlapIntervals(Array.from({ length: 1000 }, () => [7, 9] as Interval))).toBe(999);
  });

  it('200,000 random intervals finish well under 1.5 s', () => {
    const r = rng(790);
    const input = randIntervals(r, 200_000, 1e9, 1e5);
    const start = performance.now();
    const removed = eraseOverlapIntervals(input);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(removed).toBeGreaterThan(0);
    expect(removed).toBeLessThan(200_000);
  });

  it('200,000 nested intervals give a known answer quickly', () => {
    // [i, 400,000 - i] are all nested inside each other: only one can stay.
    const input = Array.from({ length: 200_000 }, (_, i) => [i, 400_000 - i] as Interval);
    const start = performance.now();
    expect(eraseOverlapIntervals(input)).toBe(199_999);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · show the kept set, and burst the balloons', () => {
  it('maxNonOverlappingSet returns indexes of a valid largest set', () => {
    expect(maxNonOverlappingSet([[1, 2], [2, 3], [3, 4], [1, 3]])).toEqual([0, 1, 2]);
    expect(maxNonOverlappingSet([])).toEqual([]);
    expect(() => maxNonOverlappingSet([[2, 2]])).toThrow(RangeError);
  });

  it('maxNonOverlappingSet is valid and maximal on random inputs', () => {
    const r = rng(7900);
    for (let trial = 0; trial < 150; trial++) {
      const input = randIntervals(r, randInt(r, 0, 11), 12, 5);
      const idx = maxNonOverlappingSet(input);
      expect(idx).toEqual([...new Set(idx)].sort((a, b) => a - b));
      expect(idx.every((i) => Number.isInteger(i) && i >= 0 && i < input.length)).toBe(true);
      for (let a = 0; a < idx.length; a++) {
        for (let b = a + 1; b < idx.length; b++) {
          expect(overlapsHalfOpen(input[idx[a]!]!, input[idx[b]!]!)).toBe(false);
        }
      }
      expect(idx.length).toBe(bruteMaxKeep(input));
    }
  });

  it('findMinArrowShots matches the worked examples', () => {
    expect(findMinArrowShots([[10, 16], [2, 8], [1, 6], [7, 12]])).toBe(2);
    expect(findMinArrowShots([[1, 2], [2, 3], [3, 4], [4, 5]])).toBe(2);
    expect(findMinArrowShots([[1, 2], [3, 4], [5, 6], [7, 8]])).toBe(4);
  });

  it('findMinArrowShots handles empty input, points and invalid balloons', () => {
    expect(findMinArrowShots([])).toBe(0);
    expect(findMinArrowShots([[3, 3], [3, 3], [1, 5]])).toBe(1);
    expect(() => findMinArrowShots([[4, 1]])).toThrow(RangeError);
  });

  it('findMinArrowShots matches a try-every-position reference on random inputs', () => {
    const r = rng(7901);
    for (let trial = 0; trial < 200; trial++) {
      const input = randIntervals(r, randInt(r, 0, 10), 15, 6, 0);
      expect(findMinArrowShots(input)).toBe(bruteArrows(input));
    }
  });
});
