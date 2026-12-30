import { describe, it, expect } from 'vitest';
import { splitArray, splitArrayParts } from '../src/index';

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
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Brute-force reference: DP over (first i elements, j parts). O(k * n^2). */
function bruteSplit(nums: number[], k: number): number {
  const n = nums.length;
  const prefix = [0];
  for (const x of nums) prefix.push(prefix[prefix.length - 1]! + x);
  // dp[j][i] = best largest sum for the first i elements in exactly j parts
  const dp = Array.from({ length: k + 1 }, () => new Array<number>(n + 1).fill(Infinity));
  dp[0]![0] = 0;
  for (let j = 1; j <= k; j++) {
    for (let i = j; i <= n; i++) {
      for (let p = j - 1; p < i; p++) {
        const cand = Math.max(dp[j - 1]![p]!, prefix[i]! - prefix[p]!);
        if (cand < dp[j]![i]!) dp[j]![i] = cand;
      }
    }
  }
  return dp[k]![n]!;
}

/** Fewest parts with every sum <= cap, written independently of the solution. */
function minParts(nums: number[], cap: number): number {
  let parts = 0;
  let i = 0;
  while (i < nums.length) {
    if (nums[i]! > cap) return Infinity;
    let s = 0;
    while (i < nums.length && s + nums[i]! <= cap) s += nums[i++]!;
    parts++;
  }
  return parts;
}

function expectValidParts(nums: number[], k: number, parts: number[][], best: number) {
  expect(parts.length).toBe(k);
  expect(parts.every((p) => p.length > 0)).toBe(true);
  expect(parts.flat()).toEqual(nums);
  expect(Math.max(...parts.map(sum))).toBe(best);
}

describe('L1 · splitArray', () => {
  it('solves the classic examples', () => {
    expect(splitArray([7, 2, 5, 10, 8], 2)).toBe(18);
    expect(splitArray([1, 2, 3, 4, 5], 2)).toBe(9);
    expect(splitArray([1, 4, 4], 3)).toBe(4);
  });

  it('k = 1 gives the total and k = n gives the largest element', () => {
    expect(splitArray([3, 1, 4, 1, 5], 1)).toBe(14);
    expect(splitArray([3, 1, 4, 1, 5], 5)).toBe(5);
    expect(splitArray([9], 1)).toBe(9);
  });

  it('handles zeros and all-equal values', () => {
    expect(splitArray([0, 0, 0], 2)).toBe(0);
    expect(splitArray([0, 5, 0, 0, 5], 2)).toBe(5);
    expect(splitArray([2, 2, 2, 2, 2, 2], 3)).toBe(4);
    expect(splitArray([2, 2, 2, 2, 2, 2], 4)).toBe(4);
  });

  it('rejects an invalid k', () => {
    expect(() => splitArray([], 1)).toThrow(RangeError);
    expect(() => splitArray([1, 2], 0)).toThrow(RangeError);
    expect(() => splitArray([1, 2], 3)).toThrow(RangeError);
    expect(() => splitArray([1, 2], 1.5)).toThrow(RangeError);
  });

  it('matches the brute-force DP on 400 random small cases', () => {
    const r = rng(40);
    for (let round = 0; round < 400; round++) {
      const nums = Array.from({ length: randInt(r, 1, 10) }, () => randInt(r, 0, 25));
      const k = randInt(r, 1, nums.length);
      expect(splitArray(nums, k)).toBe(bruteSplit(nums, k));
    }
  });
});

describe('L2 · O(n log(sum))', () => {
  it('finds the exact boundary for several k on 100,000 elements quickly', () => {
    const r = rng(400);
    const nums = Array.from({ length: 100_000 }, () => randInt(r, 0, 1_000_000));
    const start = performance.now();
    for (const k of [1, 2, 50, 3_000, 100_000]) {
      const best = splitArray(nums, k);
      expect(minParts(nums, best)).toBeLessThanOrEqual(k);
      expect(minParts(nums, best - 1)).toBeGreaterThan(k);
    }
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('handles sums up to 10^11 exactly', () => {
    const nums = new Array<number>(100_000).fill(1_000_000);
    expect(splitArray(nums, 1)).toBe(100_000_000_000);
    expect(splitArray(nums, 7)).toBe(14_286_000_000);
  });

  it('a single heavy element sets the answer', () => {
    const nums = [...new Array<number>(50_000).fill(1), 900_000, ...new Array<number>(50_000).fill(1)];
    expect(splitArray(nums, 3)).toBe(900_000);
    expect(splitArray(nums, 2)).toBe(950_000);
  });

  it('matches the brute-force DP on medium random cases', () => {
    const r = rng(401);
    for (let round = 0; round < 20; round++) {
      const nums = Array.from({ length: randInt(r, 20, 40) }, () => randInt(r, 0, 1_000_000));
      const k = randInt(r, 1, 10);
      expect(splitArray(nums, k)).toBe(bruteSplit(nums, k));
    }
  });
});

describe('L3 · splitArrayParts', () => {
  it('returns optimal parts for the examples', () => {
    const a = [7, 2, 5, 10, 8];
    expectValidParts(a, 2, splitArrayParts(a, 2), 18);
    expect(splitArrayParts([1, 2, 3], 3)).toEqual([[1], [2], [3]]);
  });

  it('returns exactly k parts even when fewer would fit under the cap', () => {
    const nums = [1, 1, 1, 1, 10];
    // The optimal largest sum is 10, and greedy alone would use only 2 parts.
    expectValidParts(nums, 4, splitArrayParts(nums, 4), 10);
    expectValidParts([0, 0, 0, 0], 3, splitArrayParts([0, 0, 0, 0], 3), 0);
    expectValidParts([5, 0, 0], 3, splitArrayParts([5, 0, 0], 3), 5);
  });

  it('rejects an invalid k', () => {
    expect(() => splitArrayParts([1, 2], 3)).toThrow(RangeError);
    expect(() => splitArrayParts([], 1)).toThrow(RangeError);
  });

  it('produces valid optimal parts on random cases', () => {
    const r = rng(4000);
    for (let round = 0; round < 400; round++) {
      const nums = Array.from({ length: randInt(r, 1, 10) }, () => randInt(r, 0, 20));
      const k = randInt(r, 1, nums.length);
      expectValidParts(nums, k, splitArrayParts(nums, k), bruteSplit(nums, k));
    }
  });

  it('splits 100,000 elements into 1,000 parts quickly', () => {
    const r = rng(4001);
    const nums = Array.from({ length: 100_000 }, () => randInt(r, 0, 1000));
    const start = performance.now();
    const parts = splitArrayParts(nums, 1000);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(parts.length).toBe(1000);
    expect(parts.reduce((n, p) => n + p.length, 0)).toBe(100_000);
    expect(Math.max(...parts.map(sum))).toBe(splitArray(nums, 1000));
  });
});
