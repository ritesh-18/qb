import { describe, it, expect } from 'vitest';
import { subarraySum, longestSubarrayWithSum, countSubarraysDivisibleBy } from '../src/index';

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
const randArray = (rng: () => number, maxLen: number, lo: number, hi: number) =>
  Array.from({ length: randInt(rng, 0, maxLen) }, () => randInt(rng, lo, hi));

// Brute-force references: try every (i, j).
function bruteCount(nums: number[], pred: (sum: number) => boolean): number {
  let c = 0;
  for (let i = 0; i < nums.length; i++) {
    let s = 0;
    for (let j = i; j < nums.length; j++) {
      s += nums[j]!;
      if (pred(s)) c++;
    }
  }
  return c;
}
function bruteLongest(nums: number[], k: number): [number, number] | null {
  let best: [number, number] | null = null;
  for (let i = 0; i < nums.length; i++) {
    let s = 0;
    for (let j = i; j < nums.length; j++) {
      s += nums[j]!;
      if (s === k && (!best || j - i > best[1] - best[0])) best = [i, j];
    }
  }
  return best;
}

describe('L1 · count the subarrays', () => {
  it('solves the basic examples', () => {
    expect(subarraySum([1, 1, 1], 2)).toBe(2);
    expect(subarraySum([1, 2, 3], 3)).toBe(2);
  });

  it('works with negative numbers and zeros', () => {
    expect(subarraySum([1, -1, 0], 0)).toBe(3);
    expect(subarraySum([3, 4, 7, 2, -3, 1, 4, 2], 7)).toBe(4);
    expect(subarraySum([-1, -1, 1], 0)).toBe(1);
  });

  it('handles empty input, a single element and no match', () => {
    expect(subarraySum([], 0)).toBe(0);
    expect(subarraySum([5], 5)).toBe(1);
    expect(subarraySum([5], -5)).toBe(0);
    expect(subarraySum([1, 2, 3], 100)).toBe(0);
  });

  it('counts overlapping subarrays of equal values', () => {
    expect(subarraySum([2, 2, 2, 2], 4)).toBe(3);
    expect(subarraySum([0, 0, 0], 0)).toBe(6);
  });

  it('agrees with brute force on random arrays', () => {
    const rng = mulberry32(91);
    for (let t = 0; t < 300; t++) {
      const nums = randArray(rng, 20, -5, 5);
      const k = randInt(rng, -6, 6);
      expect(subarraySum(nums, k)).toBe(bruteCount(nums, (s) => s === k));
    }
  });
});

describe('L2 · O(n)', () => {
  it('handles 100k random values quickly (O(n²) would time out)', () => {
    const rng = mulberry32(92);
    const nums = Array.from({ length: 100_000 }, () => randInt(rng, -10_000, 10_000));
    const start = performance.now();
    const c = subarraySum(nums, 1234);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(Number.isInteger(c) && c >= 0).toBe(true);
  });

  it('returns counts above 2^31 exactly', () => {
    const nums = new Array<number>(100_000).fill(0);
    const start = performance.now();
    expect(subarraySum(nums, 0)).toBe(5_000_050_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('handles extreme values and a large k', () => {
    const nums = new Array<number>(1000).fill(10_000);
    expect(subarraySum(nums, 10_000_000)).toBe(1);
    expect(subarraySum([-10_000, -10_000], -20_000)).toBe(1);
    expect(subarraySum([10_000], 1_000_000_000)).toBe(0);
  });

  it('agrees with brute force on random wide-range arrays', () => {
    const rng = mulberry32(93);
    for (let t = 0; t < 100; t++) {
      const nums = randArray(rng, 60, -3, 3);
      const k = randInt(rng, -4, 4);
      expect(subarraySum(nums, k)).toBe(bruteCount(nums, (s) => s === k));
    }
  });
});

describe('L3 · longest subarray, and divisible sums', () => {
  it('longestSubarrayWithSum solves the examples', () => {
    expect(longestSubarrayWithSum([1, -1, 5, -2, 3], 3)).toEqual([0, 3]);
    expect(longestSubarrayWithSum([-2, -1, 2, 1], 1)).toEqual([1, 2]);
    expect(longestSubarrayWithSum([1, 2], 10)).toBeNull();
    expect(longestSubarrayWithSum([], 0)).toBeNull();
  });

  it('longestSubarrayWithSum breaks ties by the smallest start', () => {
    expect(longestSubarrayWithSum([2, 1, 3, 0], 3)).toEqual([0, 1]);
    expect(longestSubarrayWithSum([0, 0, 0], 0)).toEqual([0, 2]);
    const rng = mulberry32(94);
    for (let t = 0; t < 300; t++) {
      const nums = randArray(rng, 20, -4, 4);
      const k = randInt(rng, -5, 5);
      expect(longestSubarrayWithSum(nums, k)).toEqual(bruteLongest(nums, k));
    }
  });

  it('countSubarraysDivisibleBy handles negatives and validates k', () => {
    expect(countSubarraysDivisibleBy([4, 5, 0, -2, -3, 1], 5)).toBe(7);
    expect(countSubarraysDivisibleBy([5], 9)).toBe(0);
    expect(countSubarraysDivisibleBy([-1, 2, 9], 2)).toBe(2);
    expect(countSubarraysDivisibleBy([], 3)).toBe(0);
    expect(() => countSubarraysDivisibleBy([1], 0)).toThrow(RangeError);
    expect(() => countSubarraysDivisibleBy([1], -5)).toThrow(RangeError);
  });

  it('countSubarraysDivisibleBy agrees with brute force', () => {
    const rng = mulberry32(95);
    for (let t = 0; t < 300; t++) {
      const nums = randArray(rng, 20, -9, 9);
      const k = randInt(rng, 1, 7);
      expect(countSubarraysDivisibleBy(nums, k)).toBe(bruteCount(nums, (s) => s % k === 0));
    }
  });

  it('both variations handle 100k values quickly', () => {
    const rng = mulberry32(96);
    const nums = Array.from({ length: 100_000 }, () => randInt(rng, -10_000, 10_000));
    const start = performance.now();
    longestSubarrayWithSum(nums, 0);
    const c = countSubarraysDivisibleBy(nums, 7);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(c).toBeGreaterThan(0);
  });
});
