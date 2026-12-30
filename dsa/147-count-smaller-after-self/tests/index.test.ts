import { describe, it, expect } from 'vitest';
import { countSmaller, reversePairs } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const randInt = (rand: () => number, lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));

// Brute-force references: O(n^2) double loops.
function bruteCountSmaller(nums: number[]): number[] {
  return nums.map((x, i) => nums.slice(i + 1).filter((y) => y < x).length);
}

function bruteReversePairs(nums: number[]): number {
  let c = 0;
  for (let i = 0; i < nums.length; i++) for (let j = i + 1; j < nums.length; j++) if (nums[i]! > 2 * nums[j]!) c++;
  return c;
}

describe('L1 · count smaller elements to the right', () => {
  it('solves the classic example', () => {
    expect(countSmaller([5, 2, 6, 1])).toEqual([2, 1, 1, 0]);
  });

  it('handles empty, single and all-equal arrays', () => {
    expect(countSmaller([])).toEqual([]);
    expect(countSmaller([7])).toEqual([0]);
    expect(countSmaller([3, 3, 3, 3])).toEqual([0, 0, 0, 0]);
  });

  it('counts strictly smaller only, with duplicates and negatives', () => {
    expect(countSmaller([-1, -1])).toEqual([0, 0]);
    expect(countSmaller([2, 0, 1, 0, 2, -3])).toEqual([4, 1, 2, 1, 1, 0]);
  });

  it('sorted and reverse-sorted inputs', () => {
    expect(countSmaller([1, 2, 3, 4])).toEqual([0, 0, 0, 0]);
    expect(countSmaller([4, 3, 2, 1])).toEqual([3, 2, 1, 0]);
  });

  it('agrees with brute force on random arrays', () => {
    const rand = mulberry32(147);
    for (let trial = 0; trial < 100; trial++) {
      const n = randInt(rand, 0, 60);
      const range = trial % 2 ? 5 : 1000;
      const nums = Array.from({ length: n }, () => randInt(rand, -range, range));
      expect(countSmaller(nums)).toEqual(bruteCountSmaller(nums));
    }
  });
});

describe('L2 · O(n log n) with a Fenwick tree', () => {
  it('n = 100,000 with values up to ±1e9 finishes quickly', () => {
    const rand = mulberry32(2);
    const nums = Array.from({ length: 100_000 }, () => randInt(rand, -1e9, 1e9));
    const start = performance.now();
    const res = countSmaller(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(res.length).toBe(100_000);
    expect(res[100_000 - 1]).toBe(0);
    // Spot-check a few positions with a direct count.
    for (const i of [0, 1, 500, 99_000]) {
      let c = 0;
      for (let j = i + 1; j < nums.length; j++) if (nums[j]! < nums[i]!) c++;
      expect(res[i]).toBe(c);
    }
  });

  it('a strictly decreasing array of 100,000 gives n-1, n-2, ..., 0', () => {
    const n = 100_000;
    const nums = Array.from({ length: n }, (_, i) => n - i);
    const start = performance.now();
    const res = countSmaller(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(res[0]).toBe(n - 1);
    expect(res[n / 2]).toBe(n / 2 - 1);
    expect(res.reduce((a, b) => a + b, 0)).toBe((n * (n - 1)) / 2);
  });

  it('handles extreme values without overflow', () => {
    const big = Number.MAX_SAFE_INTEGER;
    expect(countSmaller([big, -big, 0, big - 1])).toEqual([3, 0, 0, 0]);
  });

  it('does not modify its input', () => {
    const nums = [5, 2, 6, 1];
    countSmaller(nums);
    expect(nums).toEqual([5, 2, 6, 1]);
  });
});

describe('L3 · reverse pairs (nums[i] > 2 * nums[j])', () => {
  it('solves the classic examples', () => {
    expect(reversePairs([1, 3, 2, 3, 1])).toBe(2);
    expect(reversePairs([2, 4, 3, 5, 1])).toBe(3);
  });

  it('uses strict comparison and handles negatives', () => {
    expect(reversePairs([2, 1])).toBe(0); // 2 > 2 is false
    expect(reversePairs([3, 1])).toBe(1);
    expect(reversePairs([-5, -3])).toBe(1); // 2 * -3 = -6, and -5 > -6
    expect(reversePairs([-3, -5])).toBe(1); // -3 > -10
    expect(reversePairs([-6, -3])).toBe(0); // -6 > -6 is false
  });

  it('edge cases: empty, single, all equal', () => {
    expect(reversePairs([])).toBe(0);
    expect(reversePairs([1])).toBe(0);
    expect(reversePairs([0, 0, 0])).toBe(0);
    expect(reversePairs([1, 1, 1])).toBe(0);
  });

  it('agrees with brute force on random arrays', () => {
    const rand = mulberry32(31);
    for (let trial = 0; trial < 100; trial++) {
      const n = randInt(rand, 0, 60);
      const nums = Array.from({ length: n }, () => randInt(rand, -50, 50));
      expect(reversePairs(nums)).toBe(bruteReversePairs(nums));
    }
  });

  it('n = 100,000 with large values finishes quickly', () => {
    const rand = mulberry32(8);
    const nums = Array.from({ length: 100_000 }, () => randInt(rand, -(2 ** 31), 2 ** 31 - 1));
    const start = performance.now();
    const res = reversePairs(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(res).toBeGreaterThan(0);
    const small = nums.slice(0, 2000);
    expect(reversePairs(small)).toBe(bruteReversePairs(small));
  });
});
