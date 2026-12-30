import { describe, it, expect } from 'vitest';
import { findMedianSortedArrays, kthOfTwoSorted } from '../src/index';

// Seeded random number generator (mulberry32), so every run sees the same inputs.
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const randInt = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const randomSorted = (r: () => number, n: number, lo: number, hi: number) =>
  Array.from({ length: n }, () => randInt(r, lo, hi)).sort((x, y) => x - y);

// Brute-force references: merge by sorting.
function bruteMedian(a: number[], b: number[]): number {
  const all = [...a, ...b].sort((x, y) => x - y);
  const mid = all.length >> 1;
  return all.length % 2 ? all[mid]! : (all[mid - 1]! + all[mid]!) / 2;
}
const bruteKth = (a: number[], b: number[], k: number) => [...a, ...b].sort((x, y) => x - y)[k - 1]!;

describe('L1 · findMedianSortedArrays', () => {
  it('solves the classic examples', () => {
    expect(findMedianSortedArrays([1, 3], [2])).toBe(2);
    expect(findMedianSortedArrays([1, 2], [3, 4])).toBe(2.5);
  });

  it('handles one empty array', () => {
    expect(findMedianSortedArrays([], [7])).toBe(7);
    expect(findMedianSortedArrays([2], [])).toBe(2);
    expect(findMedianSortedArrays([], [1, 2, 3, 4])).toBe(2.5);
    expect(findMedianSortedArrays([1, 5, 9], [])).toBe(5);
  });

  it('handles duplicates, all-equal values and negatives', () => {
    expect(findMedianSortedArrays([0, 0], [0, 0])).toBe(0);
    expect(findMedianSortedArrays([1, 1, 1], [1, 1, 2])).toBe(1);
    expect(findMedianSortedArrays([-5, -3, -1], [-4, -2])).toBe(-3);
    expect(findMedianSortedArrays([-1_000_000], [1_000_000])).toBe(0);
  });

  it('handles arrays that do not overlap at all', () => {
    expect(findMedianSortedArrays([1, 2, 3], [10, 11, 12, 13])).toBe(10);
    expect(findMedianSortedArrays([10, 11, 12, 13], [1, 2, 3])).toBe(10);
    expect(findMedianSortedArrays([1, 2], [100, 200])).toBe(51);
  });

  it('throws when both arrays are empty', () => {
    expect(() => findMedianSortedArrays([], [])).toThrow(RangeError);
  });

  it('matches brute force on 1,000 random pairs', () => {
    const r = rng(37);
    for (let round = 0; round < 1000; round++) {
      const a = randomSorted(r, randInt(r, 0, 10), -20, 20);
      const b = randomSorted(r, randInt(r, a.length ? 0 : 1, 10), -20, 20);
      expect(findMedianSortedArrays(a, b)).toBe(bruteMedian(a, b));
    }
  });
});

describe('L2 · O(log(min(m, n)))', () => {
  it('answers 10,000 queries on two arrays of 500,000 elements quickly', () => {
    const a = Array.from({ length: 500_000 }, (_, i) => i * 2); // evens
    const b = Array.from({ length: 500_000 }, (_, i) => i * 2 + 1); // odds
    const c = Array.from({ length: 499_999 }, (_, i) => i * 4);
    const start = performance.now();
    let sum = 0;
    for (let q = 0; q < 5000; q++) {
      sum += findMedianSortedArrays(a, b);
      sum += findMedianSortedArrays(c, a);
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(findMedianSortedArrays(a, b)).toBe(499_999.5);
    expect(sum).toBe(5000 * (499_999.5 + findMedianSortedArrays(c, a)));
  });

  it('handles a tiny array against a huge one', () => {
    const big = Array.from({ length: 1_000_000 }, (_, i) => i);
    expect(findMedianSortedArrays([-5], big)).toBe(499_999);
    expect(findMedianSortedArrays(big, [2_000_000])).toBe(500_000);
    expect(findMedianSortedArrays([499_999], big)).toBe(499_999);
  });

  it('handles long runs of duplicates spanning both arrays', () => {
    const a = new Array<number>(300_000).fill(7);
    const b = [...new Array<number>(100_000).fill(3), ...new Array<number>(100_000).fill(9)];
    expect(findMedianSortedArrays(a, b)).toBe(7);
    expect(findMedianSortedArrays([1, ...a], [...b, 10])).toBe(7);
  });

  it('matches brute force on random pairs of very different sizes', () => {
    const r = rng(370);
    for (let round = 0; round < 200; round++) {
      const a = randomSorted(r, randInt(r, 0, 3), -1000, 1000);
      const b = randomSorted(r, randInt(r, 1, 300), -1000, 1000);
      expect(findMedianSortedArrays(a, b)).toBe(bruteMedian(a, b));
      expect(findMedianSortedArrays(b, a)).toBe(bruteMedian(a, b));
    }
  });
});

describe('L3 · kthOfTwoSorted', () => {
  it('solves the examples', () => {
    expect(kthOfTwoSorted([2, 3, 6, 7, 9], [1, 4, 8, 10], 5)).toBe(6);
    expect(kthOfTwoSorted([1, 2], [3, 4], 1)).toBe(1);
    expect(kthOfTwoSorted([1, 2], [3, 4], 4)).toBe(4);
  });

  it('works when one array is empty and with duplicates', () => {
    expect(kthOfTwoSorted([], [5, 6, 7], 2)).toBe(6);
    expect(kthOfTwoSorted([5, 6, 7], [], 3)).toBe(7);
    expect(kthOfTwoSorted([1, 1, 1], [1, 1], 5)).toBe(1);
    expect(kthOfTwoSorted([-3, 0, 0], [0, 2], 4)).toBe(0);
  });

  it('rejects an invalid k', () => {
    expect(() => kthOfTwoSorted([1], [2], 0)).toThrow(RangeError);
    expect(() => kthOfTwoSorted([1], [2], 3)).toThrow(RangeError);
    expect(() => kthOfTwoSorted([1], [2], 1.5)).toThrow(RangeError);
    expect(() => kthOfTwoSorted([], [], 1)).toThrow(RangeError);
  });

  it('matches brute force for every k on random pairs', () => {
    const r = rng(3700);
    for (let round = 0; round < 200; round++) {
      const a = randomSorted(r, randInt(r, 0, 8), -10, 10);
      const b = randomSorted(r, randInt(r, 0, 8), -10, 10);
      for (let k = 1; k <= a.length + b.length; k++) expect(kthOfTwoSorted(a, b, k)).toBe(bruteKth(a, b, k));
    }
  });

  it('answers 100,000 queries on two arrays of 200,000 elements quickly', () => {
    const a = Array.from({ length: 200_000 }, (_, i) => i * 2);
    const b = Array.from({ length: 200_000 }, (_, i) => i * 2 + 1);
    const start = performance.now();
    let ok = 0;
    for (let q = 0; q < 100_000; q++) {
      const k = 1 + ((q * 7919) % 400_000);
      if (kthOfTwoSorted(a, b, k) === k - 1) ok++; // a and b together are 0, 1, 2, ...
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(ok).toBe(100_000);
  });
});
