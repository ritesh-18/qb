import { describe, it, expect } from 'vitest';
import { findKthLargest, kthLargestDistinct, kLargest } from '../src/index';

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

// Brute-force references: sort a copy, largest first.
const sortedDesc = (nums: number[]) => [...nums].sort((a, b) => b - a);
const bruteKth = (nums: number[], k: number) => sortedDesc(nums)[k - 1]!;

function timed<T>(fn: () => T): { value: T; ms: number } {
  const start = performance.now();
  const value = fn();
  return { value, ms: performance.now() - start };
}

describe('L1 · the k-th largest value', () => {
  it('matches the worked examples', () => {
    expect(findKthLargest([3, 2, 1, 5, 6, 4], 2)).toBe(5);
    expect(findKthLargest([3, 2, 3, 1, 2, 4, 5, 5, 6], 4)).toBe(4);
  });

  it('handles a single element and the extremes of k', () => {
    expect(findKthLargest([7], 1)).toBe(7);
    expect(findKthLargest([4, 9, 1], 1)).toBe(9);
    expect(findKthLargest([4, 9, 1], 3)).toBe(1);
  });

  it('counts duplicates and handles negative numbers', () => {
    expect(findKthLargest([-1, -1, -2], 2)).toBe(-1);
    expect(findKthLargest([-1, -1, -2], 3)).toBe(-2);
    expect(findKthLargest([3, 3, 1], 2)).toBe(3);
  });

  it('rejects k outside 1..n, including an empty array', () => {
    expect(() => findKthLargest([], 1)).toThrow(RangeError);
    expect(() => findKthLargest([1, 2], 0)).toThrow(RangeError);
    expect(() => findKthLargest([1, 2], 3)).toThrow(RangeError);
    expect(() => findKthLargest([1, 2], 1.5)).toThrow(RangeError);
  });

  it('does not change the caller\'s array', () => {
    const nums = [5, 1, 4, 2, 3];
    findKthLargest(nums, 2);
    expect(nums).toEqual([5, 1, 4, 2, 3]);
  });
});

describe('L2 · average O(n) with no bad inputs', () => {
  it('matches a sort reference on random arrays with many duplicates', () => {
    const r = rng(74);
    for (let trial = 0; trial < 300; trial++) {
      const nums = Array.from({ length: randInt(r, 1, 30) }, () => randInt(r, -5, 5));
      const k = randInt(r, 1, nums.length);
      expect(findKthLargest(nums, k)).toBe(bruteKth(nums, k));
    }
  });

  it('200,000 random values with k = n/2 finish well under 1.5 s', () => {
    const r = rng(740);
    const nums = Array.from({ length: 200_000 }, () => randInt(r, -1e9, 1e9));
    const { value, ms } = timed(() => findKthLargest(nums, 100_000));
    expect(ms).toBeLessThan(1500);
    expect(value).toBe(bruteKth(nums, 100_000));
  });

  it('200,000 equal values finish well under 1.5 s', () => {
    const nums = new Array<number>(200_000).fill(42);
    const { value, ms } = timed(() => findKthLargest(nums, 123_456));
    expect(ms).toBeLessThan(1500);
    expect(value).toBe(42);
  });

  it('200,000 already-sorted values finish well under 1.5 s', () => {
    const asc = Array.from({ length: 200_000 }, (_, i) => i);
    const desc = [...asc].reverse();
    const { ms } = timed(() => {
      expect(findKthLargest(asc, 1)).toBe(199_999);
      expect(findKthLargest(asc, 200_000)).toBe(0);
      expect(findKthLargest(desc, 50_000)).toBe(150_000);
    });
    expect(ms).toBeLessThan(1500);
  });
});

describe('L3 · distinct k-th and the top k list', () => {
  it('kthLargestDistinct ignores repeats', () => {
    expect(kthLargestDistinct([5, 5, 4, 4, 3], 2)).toBe(4);
    expect(kthLargestDistinct([3, 3, 1], 2)).toBe(1);
    expect(kthLargestDistinct([2, 2, 2], 1)).toBe(2);
  });

  it('kthLargestDistinct returns undefined when there are too few distinct values', () => {
    expect(kthLargestDistinct([2, 2, 2], 2)).toBeUndefined();
    expect(kthLargestDistinct([], 1)).toBeUndefined();
    expect(() => kthLargestDistinct([1], 0)).toThrow(RangeError);
  });

  it('kLargest returns the top k, largest first, with duplicates', () => {
    expect(kLargest([1, 9, 3, 9, 4], 3)).toEqual([9, 9, 4]);
    expect(kLargest([1, 9, 3], 0)).toEqual([]);
    expect(kLargest([-3, -1, -2], 3)).toEqual([-1, -2, -3]);
    expect(() => kLargest([1, 2], 3)).toThrow(RangeError);
  });

  it('both match brute-force references on random arrays', () => {
    const r = rng(7400);
    for (let trial = 0; trial < 200; trial++) {
      const nums = Array.from({ length: randInt(r, 0, 25) }, () => randInt(r, -6, 6));
      const k = randInt(r, 0, nums.length);
      expect(kLargest(nums, k)).toEqual(sortedDesc(nums).slice(0, k));
      const distinct = sortedDesc([...new Set(nums)]);
      const kd = randInt(r, 1, 8);
      expect(kthLargestDistinct(nums, kd)).toBe(distinct[kd - 1]);
    }
  });

  it('kLargest does not change the caller\'s array', () => {
    const nums = [4, 8, 1, 8];
    kLargest(nums, 2);
    expect(nums).toEqual([4, 8, 1, 8]);
  });
});
