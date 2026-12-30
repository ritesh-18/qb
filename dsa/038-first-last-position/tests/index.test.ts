import { describe, it, expect } from 'vitest';
import { searchRange, countInRange } from '../src/index';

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

// Brute-force references.
const bruteRange = (nums: number[], t: number): [number, number] => [nums.indexOf(t), nums.lastIndexOf(t)];
const bruteCount = (nums: number[], lo: number, hi: number) => nums.filter((x) => x >= lo && x <= hi).length;

describe('L1 · searchRange', () => {
  it('solves the classic examples', () => {
    expect(searchRange([5, 7, 7, 8, 8, 10], 8)).toEqual([3, 4]);
    expect(searchRange([5, 7, 7, 8, 8, 10], 6)).toEqual([-1, -1]);
    expect(searchRange([5, 7, 7, 8, 8, 10], 10)).toEqual([5, 5]);
    expect(searchRange([5, 7, 7, 8, 8, 10], 5)).toEqual([0, 0]);
  });

  it('handles empty, single-element and all-equal arrays', () => {
    expect(searchRange([], 0)).toEqual([-1, -1]);
    expect(searchRange([1], 1)).toEqual([0, 0]);
    expect(searchRange([1], 2)).toEqual([-1, -1]);
    expect(searchRange([2, 2, 2], 2)).toEqual([0, 2]);
  });

  it('returns [-1, -1] for targets below, above and between values', () => {
    const nums = [-10, -10, 0, 0, 0, 1_000_000_000];
    expect(searchRange(nums, -11)).toEqual([-1, -1]);
    expect(searchRange(nums, 2_000_000_000)).toEqual([-1, -1]);
    expect(searchRange(nums, -5)).toEqual([-1, -1]);
    expect(searchRange(nums, 0)).toEqual([2, 4]);
    expect(searchRange(nums, 1_000_000_000)).toEqual([5, 5]);
  });

  it('matches indexOf and lastIndexOf on 1,000 random arrays', () => {
    const r = rng(38);
    for (let round = 0; round < 1000; round++) {
      const nums = randomSorted(r, randInt(r, 0, 20), -5, 5);
      const t = randInt(r, -6, 6);
      expect(searchRange(nums, t)).toEqual(bruteRange(nums, t));
    }
  });
});

describe('L2 · O(log n) with long runs', () => {
  function bigArray(): number[] {
    // 50,000 values below, 100,000 copies of 7, then 50,000 values above.
    return [
      ...Array.from({ length: 50_000 }, (_, i) => i - 50_000),
      ...new Array<number>(100_000).fill(7),
      ...Array.from({ length: 50_000 }, (_, i) => 100 + i),
    ];
  }

  it('finds a run of 100,000 copies exactly', () => {
    expect(searchRange(bigArray(), 7)).toEqual([50_000, 149_999]);
  });

  it('runs 100,000 searches for the long run quickly', () => {
    const nums = bigArray();
    const start = performance.now();
    let total = 0;
    for (let q = 0; q < 100_000; q++) {
      const [a, b] = searchRange(nums, 7);
      total += b - a + 1;
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(total).toBe(100_000 * 100_000);
  });

  it('runs 100,000 mixed searches quickly', () => {
    const nums = bigArray();
    const start = performance.now();
    let found = 0;
    for (let q = 0; q < 100_000; q++) {
      const t = (q % 3 === 0) ? 7 : (q % 3 === 1 ? -1 - (q % 50_000) : 100 + (q % 60_000));
      if (searchRange(nums, t)[0] !== -1) found++;
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(found).toBeGreaterThan(80_000);
  });

  it('handles a whole array of one value', () => {
    const nums = new Array<number>(200_000).fill(-3);
    expect(searchRange(nums, -3)).toEqual([0, 199_999]);
    expect(searchRange(nums, -2)).toEqual([-1, -1]);
    expect(searchRange(nums, -4)).toEqual([-1, -1]);
  });
});

describe('L3 · countInRange', () => {
  it('solves the examples', () => {
    const nums = [1, 2, 2, 3, 5, 8, 8, 8];
    expect(countInRange(nums, 2, 5)).toBe(4);
    expect(countInRange(nums, 6, 7)).toBe(0);
    expect(countInRange(nums, 8, 8)).toBe(3);
    expect(countInRange(nums, -100, 100)).toBe(8);
  });

  it('handles empty arrays, ranges outside the data and the ends', () => {
    expect(countInRange([], 0, 10)).toBe(0);
    expect(countInRange([1, 2, 3], 4, 9)).toBe(0);
    expect(countInRange([1, 2, 3], -9, 0)).toBe(0);
    expect(countInRange([1, 2, 3], 1, 1)).toBe(1);
    expect(countInRange([1, 2, 3], 3, 3)).toBe(1);
  });

  it('rejects lo > hi', () => {
    expect(() => countInRange([1, 2, 3], 5, 4)).toThrow(RangeError);
  });

  it('matches a linear count on random arrays', () => {
    const r = rng(3800);
    for (let round = 0; round < 1000; round++) {
      const nums = randomSorted(r, randInt(r, 0, 25), -8, 8);
      const lo = randInt(r, -10, 10);
      const hi = randInt(r, lo, 10);
      expect(countInRange(nums, lo, hi)).toBe(bruteCount(nums, lo, hi));
    }
  });

  it('runs 100,000 range counts on 200,000 elements quickly', () => {
    const nums = Array.from({ length: 200_000 }, (_, i) => Math.floor(i / 2)); // 0 0 1 1 2 2 ...
    const start = performance.now();
    let total = 0;
    for (let q = 0; q < 100_000; q++) total += countInRange(nums, q % 1000, (q % 1000) + 49_999);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(total).toBe(100_000 * 100_000);
  });
});
