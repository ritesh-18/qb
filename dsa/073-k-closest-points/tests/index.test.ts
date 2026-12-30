import { describe, it, expect } from 'vitest';
import { kClosest, KClosestTracker, type Point } from '../src/index';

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
const randPoints = (r: () => number, n: number, range: number): Point[] =>
  Array.from({ length: n }, () => [randInt(r, -range, range), randInt(r, -range, range)] as Point);

// Brute-force reference: stable sort by squared distance, take the first k.
function bruteClosest(points: Point[], k: number, origin: Point = [0, 0]): Point[] {
  const d = (p: Point) => (p[0] - origin[0]) ** 2 + (p[1] - origin[1]) ** 2;
  return points
    .map((p, i) => ({ p, i }))
    .sort((a, b) => d(a.p) - d(b.p) || a.i - b.i)
    .slice(0, k)
    .map((x) => x.p);
}

describe('L1 · the k nearest points', () => {
  it('matches the worked example', () => {
    expect(kClosest([[1, 3], [-2, 2], [5, 8], [0, 1]], 2)).toEqual([[0, 1], [-2, 2]]);
  });

  it('returns points nearest first', () => {
    expect(kClosest([[3, 3], [5, -1], [-2, 4]], 3)).toEqual([[3, 3], [-2, 4], [5, -1]]);
  });

  it('breaks ties by original position', () => {
    expect(kClosest([[1, 0], [0, 1], [-1, 0]], 2)).toEqual([[1, 0], [0, 1]]);
    expect(kClosest([[5, 5], [0, -1], [5, 5], [1, 0]], 3)).toEqual([[0, -1], [1, 0], [5, 5]]);
  });

  it('k = 0 returns an empty list, and k = n returns every point', () => {
    expect(kClosest([[1, 1]], 0)).toEqual([]);
    expect(kClosest([], 0)).toEqual([]);
    expect(kClosest([[2, 2], [1, 1]], 2)).toEqual([[1, 1], [2, 2]]);
  });

  it('rejects a k outside 0..n', () => {
    expect(() => kClosest([[1, 1]], 2)).toThrow(RangeError);
    expect(() => kClosest([[1, 1]], -1)).toThrow(RangeError);
    expect(() => kClosest([[1, 1]], 0.5)).toThrow(RangeError);
  });

  it('does not change the caller\'s array', () => {
    const pts: Point[] = [[4, 4], [1, 1], [2, 2]];
    kClosest(pts, 2);
    expect(pts).toEqual([[4, 4], [1, 1], [2, 2]]);
  });
});

describe('L2 · O(n log k)', () => {
  it('matches a sort-everything reference on random inputs with many ties', () => {
    const r = rng(73);
    for (let trial = 0; trial < 150; trial++) {
      const pts = randPoints(r, randInt(r, 0, 40), 4);
      const k = randInt(r, 0, pts.length);
      expect(kClosest(pts, k)).toEqual(bruteClosest(pts, k));
    }
  });

  it('handles coordinates up to 1e6 in absolute value', () => {
    const pts: Point[] = [[1e6, 1e6], [-1e6, -999_999], [1e6, -1e6]];
    expect(kClosest(pts, 2)).toEqual([[-1e6, -999_999], [1e6, 1e6]]);
  });

  it('200,000 points with k = 100 finish well under 1.5 s', () => {
    const r = rng(730);
    const pts = randPoints(r, 200_000, 1e6);
    const start = performance.now();
    const got = kClosest(pts, 100);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toEqual(bruteClosest(pts, 100));
  });

  it('100,000 points with k = 50,000 finish well under 1.5 s', () => {
    const r = rng(731);
    const pts = randPoints(r, 100_000, 1e6);
    const start = performance.now();
    const got = kClosest(pts, 50_000);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toEqual(bruteClosest(pts, 50_000));
  });
});

describe('L3 · a stream of points', () => {
  it('matches the worked example with a custom origin', () => {
    const t = new KClosestTracker(2, [10, 10]);
    t.add([0, 0]);
    t.add([11, 10]);
    t.add([10, 12]);
    expect(t.closest()).toEqual([[11, 10], [10, 12]]);
  });

  it('returns fewer than k points while fewer have arrived', () => {
    const t = new KClosestTracker(3);
    expect(t.closest()).toEqual([]);
    t.add([2, 0]);
    t.add([1, 0]);
    expect(t.closest()).toEqual([[1, 0], [2, 0]]);
  });

  it('ties go to the earlier arrival, and closest() has no side effects', () => {
    const t = new KClosestTracker(1);
    t.add([0, 3]);
    t.add([3, 0]);
    expect(t.closest()).toEqual([[0, 3]]);
    expect(t.closest()).toEqual([[0, 3]]);
    t.add([0, 1]);
    expect(t.closest()).toEqual([[0, 1]]);
  });

  it('k = 0 keeps nothing, and a bad k is rejected', () => {
    const t = new KClosestTracker(0);
    t.add([0, 0]);
    expect(t.closest()).toEqual([]);
    expect(() => new KClosestTracker(-1)).toThrow(RangeError);
  });

  it('matches the brute-force reference after every add on a random stream', () => {
    const r = rng(7300);
    const origin: Point = [3, -2];
    const t = new KClosestTracker(5, origin);
    const seen: Point[] = [];
    for (let i = 0; i < 300; i++) {
      const p: Point = [randInt(r, -6, 6), randInt(r, -6, 6)];
      t.add(p);
      seen.push(p);
      expect(t.closest()).toEqual(bruteClosest(seen, 5, origin));
    }
  });
});
