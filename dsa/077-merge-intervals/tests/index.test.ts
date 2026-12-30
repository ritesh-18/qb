import { describe, it, expect } from 'vitest';
import { merge, intervalIntersection, type Interval } from '../src/index';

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
function randIntervals(r: () => number, n: number, maxStart: number, maxLen: number): Interval[] {
  return Array.from({ length: n }, () => {
    const s = randInt(r, -maxStart, maxStart);
    return [s, s + randInt(r, 0, maxLen)] as Interval;
  });
}

// Brute-force reference for L1: keep merging any overlapping pair until none is left.
function bruteMerge(intervals: Interval[]): Interval[] {
  const list = intervals.map(([s, e]) => [s, e] as Interval);
  let changed = true;
  while (changed) {
    changed = false;
    outer: for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]!;
        const b = list[j]!;
        if (a[0] <= b[1] && b[0] <= a[1]) {
          list[i] = [Math.min(a[0], b[0]), Math.max(a[1], b[1])];
          list.splice(j, 1);
          changed = true;
          break outer;
        }
      }
    }
  }
  return list.sort((x, y) => x[0] - y[0]);
}

// Brute-force reference for L3: intersect every pair.
function bruteIntersect(a: Interval[], b: Interval[]): Interval[] {
  const out: Interval[] = [];
  for (const x of a) {
    for (const y of b) {
      const lo = Math.max(x[0], y[0]);
      const hi = Math.min(x[1], y[1]);
      if (lo <= hi) out.push([lo, hi]);
    }
  }
  return out.sort((x, y) => x[0] - y[0]);
}

describe('L1 · merge overlapping intervals', () => {
  it('matches the worked example', () => {
    expect(merge([[1, 3], [8, 10], [2, 6], [15, 18]])).toEqual([[1, 6], [8, 10], [15, 18]]);
  });

  it('merges touching intervals and swallows contained ones', () => {
    expect(merge([[1, 4], [4, 5]])).toEqual([[1, 5]]);
    expect(merge([[1, 10], [2, 3], [4, 5]])).toEqual([[1, 10]]);
  });

  it('handles empty input, a single interval and single points', () => {
    expect(merge([])).toEqual([]);
    expect(merge([[5, 5]])).toEqual([[5, 5]]);
    expect(merge([[3, 3], [3, 3], [1, 2]])).toEqual([[1, 2], [3, 3]]);
  });

  it('sorts unsorted input and handles negative values', () => {
    expect(merge([[4, 7], [-5, -1], [-2, 0], [9, 9]])).toEqual([[-5, 0], [4, 7], [9, 9]]);
  });

  it('rejects an interval whose start is after its end', () => {
    expect(() => merge([[1, 2], [5, 3]])).toThrow(RangeError);
  });

  it('does not change the caller\'s array or its intervals', () => {
    const input: Interval[] = [[2, 6], [1, 3]];
    const out = merge(input);
    expect(input).toEqual([[2, 6], [1, 3]]);
    out[0]![1] = 999;
    expect(input).toEqual([[2, 6], [1, 3]]);
  });
});

describe('L2 · O(n log n)', () => {
  it('matches a repeated-pairwise-merge reference on random inputs', () => {
    const r = rng(77);
    for (let trial = 0; trial < 200; trial++) {
      const input = randIntervals(r, randInt(r, 0, 25), 30, 6);
      expect(merge(input)).toEqual(bruteMerge(input));
    }
  });

  it('a long chain of touching intervals becomes one', () => {
    const input = Array.from({ length: 1000 }, (_, i) => [i, i + 1] as Interval).reverse();
    expect(merge(input)).toEqual([[0, 1000]]);
  });

  it('200,000 random intervals finish well under 1.5 s', () => {
    const r = rng(770);
    const input = randIntervals(r, 200_000, 1e9, 5_000);
    const start = performance.now();
    const out = merge(input);
    expect(performance.now() - start).toBeLessThan(1500);
    // The result must be sorted with gaps between neighbours...
    let gaps = 0;
    for (let i = 1; i < out.length; i++) if (out[i]![0] > out[i - 1]![1]) gaps++;
    expect(gaps).toBe(out.length - 1);
    // ...every input interval must sit inside one output interval (found by binary search)...
    let uncovered = 0;
    for (const [s, e] of input) {
      let lo = 0;
      let hi = out.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (out[mid]![0] <= s) lo = mid;
        else hi = mid - 1;
      }
      if (!(out[lo]![0] <= s && e <= out[lo]![1])) uncovered++;
    }
    expect(uncovered).toBe(0);
    // ...and every output interval must start and end at some input endpoint.
    const starts = new Set(input.map((x) => x[0]));
    const ends = new Set(input.map((x) => x[1]));
    expect(out.every(([s, e]) => starts.has(s) && ends.has(e))).toBe(true);
  });

  it('200,000 disjoint intervals stay separate and fast', () => {
    const input = Array.from({ length: 200_000 }, (_, i) => [3 * i, 3 * i + 1] as Interval);
    const start = performance.now();
    const out = merge(input);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out).toHaveLength(200_000);
    expect(out[199_999]).toEqual([599_997, 599_998]);
  });
});

describe('L3 · interval list intersections', () => {
  it('matches the worked example', () => {
    expect(
      intervalIntersection(
        [[0, 2], [5, 10], [13, 23], [24, 25]],
        [[1, 5], [8, 12], [15, 24], [25, 26]],
      ),
    ).toEqual([[1, 2], [5, 5], [8, 10], [15, 23], [24, 24], [25, 25]]);
  });

  it('returns an empty list when either side is empty or nothing overlaps', () => {
    expect(intervalIntersection([], [[1, 2]])).toEqual([]);
    expect(intervalIntersection([[1, 2]], [])).toEqual([]);
    expect(intervalIntersection([[1, 2], [6, 7]], [[3, 5], [8, 9]])).toEqual([]);
  });

  it('one long interval against many short ones', () => {
    expect(intervalIntersection([[0, 100]], [[-5, 1], [10, 20], [99, 120]])).toEqual([
      [0, 1],
      [10, 20],
      [99, 100],
    ]);
  });

  it('identical lists intersect to themselves', () => {
    const a: Interval[] = [[1, 3], [5, 5], [7, 9]];
    expect(intervalIntersection(a, a)).toEqual(a);
  });

  it('matches an all-pairs reference on random merged lists', () => {
    const r = rng(7700);
    const sorted = (n: number) => {
      // Build a sorted, disjoint list with gaps of at least 1.
      const out: Interval[] = [];
      let at = randInt(r, -20, 0);
      for (let i = 0; i < n; i++) {
        const s = at + randInt(r, 1, 5);
        const e = s + randInt(r, 0, 6);
        out.push([s, e]);
        at = e + 1;
      }
      return out;
    };
    for (let trial = 0; trial < 200; trial++) {
      const a = sorted(randInt(r, 0, 10));
      const b = sorted(randInt(r, 0, 10));
      expect(intervalIntersection(a, b)).toEqual(bruteIntersect(a, b));
    }
  });
});
