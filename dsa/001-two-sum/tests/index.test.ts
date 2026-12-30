import { describe, it, expect } from 'vitest';
import { twoSum, twoSumSorted, twoSumAllPairs, TwoSumStream } from '../src/index';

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

/** Brute-force reference: does any valid pair exist? */
function bruteHasPair(nums: number[], target: number): boolean {
  for (let i = 0; i < nums.length; i++)
    for (let j = i + 1; j < nums.length; j++) if (nums[i]! + nums[j]! === target) return true;
  return false;
}

function bruteAllPairs(nums: number[], target: number): [number, number][] {
  const seen = new Set<string>();
  const out: [number, number][] = [];
  for (let i = 0; i < nums.length; i++)
    for (let j = i + 1; j < nums.length; j++) {
      if (nums[i]! + nums[j]! !== target) continue;
      const a = Math.min(nums[i]!, nums[j]!);
      const b = Math.max(nums[i]!, nums[j]!);
      const key = `${a},${b}`;
      if (!seen.has(key)) { seen.add(key); out.push([a, b]); }
    }
  return out.sort((p, q) => p[0] - q[0]);
}

function expectValid(nums: number[], target: number, res: [number, number] | null) {
  expect(res).not.toBeNull();
  const [i, j] = res!;
  expect(Number.isInteger(i) && Number.isInteger(j)).toBe(true);
  expect(i).toBeGreaterThanOrEqual(0);
  expect(i).toBeLessThan(j);
  expect(j).toBeLessThan(nums.length);
  expect(nums[i]! + nums[j]!).toBe(target);
}

describe('L1 · find one pair', () => {
  it('solves the basic examples', () => {
    expect(twoSum([2, 7, 11, 15], 9)).toEqual([0, 1]);
    expect(twoSum([3, 2, 4], 6)).toEqual([1, 2]);
  });

  it('allows the same value at two different indices', () => {
    expect(twoSum([3, 3], 6)).toEqual([0, 1]);
    expectValid([5, 1, 5], 10, twoSum([5, 1, 5], 10));
  });

  it('never uses one index twice', () => {
    expect(twoSum([3], 6)).toBeNull();
    expect(twoSum([3, 4], 6)).toBeNull();
  });

  it('returns null for empty input or when no pair exists', () => {
    expect(twoSum([], 0)).toBeNull();
    expect(twoSum([1, 2, 3], 100)).toBeNull();
  });

  it('handles negatives, zero and large values', () => {
    expectValid([-1_000_000_000, 5, 0, 1_000_000_000], 0, twoSum([-1_000_000_000, 5, 0, 1_000_000_000], 0));
    expectValid([-3, 4, 3, 90], 0, twoSum([-3, 4, 3, 90], 0));
    expectValid([0, 4, 0], 0, twoSum([0, 4, 0], 0));
  });

  it('agrees with brute force on 300 random arrays', () => {
    const rng = mulberry32(1);
    for (let t = 0; t < 300; t++) {
      const nums = Array.from({ length: randInt(rng, 0, 15) }, () => randInt(rng, -10, 10));
      const target = randInt(rng, -20, 20);
      const res = twoSum(nums, target);
      if (bruteHasPair(nums, target)) expectValid(nums, target, res);
      else expect(res).toBeNull();
    }
  });
});

describe('L2 · O(n), and two pointers on sorted input', () => {
  it('handles 100k numbers with no answer quickly (O(n²) would time out)', () => {
    const nums = Array.from({ length: 100_000 }, (_, i) => i * 2); // all even
    const start = performance.now();
    expect(twoSum(nums, 1)).toBeNull(); // odd target can't be reached
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('handles 100k numbers where the only pair is at the very end', () => {
    const n = 100_000;
    const nums = Array.from({ length: n }, (_, i) => i * 2);
    nums[n - 1] = 1; // 0 + 1 = 1 is the only pair
    const start = performance.now();
    expect(twoSum(nums, 1)).toEqual([0, n - 1]);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('twoSumSorted finds pairs with negatives and duplicates', () => {
    expectValid([-3, 1, 1, 4, 9], 2, twoSumSorted([-3, 1, 1, 4, 9], 2));
    expectValid([-3, 1, 1, 4, 9], 6, twoSumSorted([-3, 1, 1, 4, 9], 6));
    expect(twoSumSorted([2, 7, 11, 15], 9)).toEqual([0, 1]);
  });

  it('twoSumSorted returns null when there is no pair', () => {
    expect(twoSumSorted([], 5)).toBeNull();
    expect(twoSumSorted([5], 10)).toBeNull();
    expect(twoSumSorted([1, 2, 3, 4], 100)).toBeNull();
  });

  it('twoSumSorted agrees with brute force on random sorted arrays', () => {
    const rng = mulberry32(2);
    for (let t = 0; t < 300; t++) {
      const nums = Array.from({ length: randInt(rng, 0, 15) }, () => randInt(rng, -10, 10)).sort((a, b) => a - b);
      const target = randInt(rng, -20, 20);
      const res = twoSumSorted(nums, target);
      if (bruteHasPair(nums, target)) expectValid(nums, target, res);
      else expect(res).toBeNull();
    }
  });

  it('twoSumSorted is linear on 100k sorted numbers', () => {
    const nums = Array.from({ length: 100_000 }, (_, i) => i * 2);
    const start = performance.now();
    expect(twoSumSorted(nums, 1)).toBeNull();
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · all pairs and streaming', () => {
  it('twoSumAllPairs lists each value pair once, sorted', () => {
    expect(twoSumAllPairs([1, 5, 3, 3, 5, 1, 4], 6)).toEqual([[1, 5], [3, 3]]);
  });

  it('twoSumAllPairs only uses [a, a] when a appears twice', () => {
    expect(twoSumAllPairs([3], 6)).toEqual([]);
    expect(twoSumAllPairs([3, 3, 3], 6)).toEqual([[3, 3]]);
    expect(twoSumAllPairs([], 6)).toEqual([]);
  });

  it('twoSumAllPairs agrees with brute force on random arrays', () => {
    const rng = mulberry32(3);
    for (let t = 0; t < 200; t++) {
      const nums = Array.from({ length: randInt(rng, 0, 20) }, () => randInt(rng, -8, 8));
      const target = randInt(rng, -10, 10);
      expect(twoSumAllPairs(nums, target)).toEqual(bruteAllPairs(nums, target));
    }
  });

  it('TwoSumStream answers as numbers arrive', () => {
    const s = new TwoSumStream();
    expect(s.find(0)).toBe(false);
    s.add(1);
    s.add(3);
    s.add(5);
    expect(s.find(4)).toBe(true);
    expect(s.find(8)).toBe(true);
    expect(s.find(7)).toBe(false);
    s.add(2);
    expect(s.find(7)).toBe(true);
  });

  it('TwoSumStream needs a value twice to pair it with itself', () => {
    const s = new TwoSumStream();
    s.add(5);
    expect(s.find(10)).toBe(false);
    s.add(5);
    expect(s.find(10)).toBe(true);
    s.add(-5);
    expect(s.find(0)).toBe(true);
  });
});
