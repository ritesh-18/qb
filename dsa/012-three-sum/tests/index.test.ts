import { describe, it, expect } from 'vitest';
import { threeSum, threeSumClosest, kSum } from '../src/index';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomInts(rand: () => number, n: number, lo: number, hi: number): number[] {
  return Array.from({ length: n }, () => lo + Math.floor(rand() * (hi - lo + 1)));
}

// Sort groups so that any output order compares equal.
function normalise(groups: number[][]): number[][] {
  return groups
    .map((g) => [...g])
    .sort((x, y) => {
      for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i]! - y[i]!;
      return x.length - y.length;
    });
}

function expectEachSorted(groups: number[][]): void {
  for (const g of groups) for (let i = 1; i < g.length; i++) expect(g[i]!).toBeGreaterThanOrEqual(g[i - 1]!);
}

// Brute-force reference: try every combination of k positions.
function bruteKSum(nums: number[], k: number, target: number): number[][] {
  const seen = new Map<string, number[]>();
  const pick: number[] = [];
  const go = (start: number) => {
    if (pick.length === k) {
      if (pick.reduce((s, v) => s + v, 0) === target) {
        const g = [...pick].sort((x, y) => x - y);
        seen.set(g.join(','), g);
      }
      return;
    }
    for (let i = start; i < nums.length; i++) {
      pick.push(nums[i]!);
      go(i + 1);
      pick.pop();
    }
  };
  go(0);
  return [...seen.values()];
}

function bruteClosestDistance(nums: number[], target: number): { dist: number; sums: Set<number> } {
  let dist = Infinity;
  const sums = new Set<number>();
  for (let i = 0; i < nums.length; i++)
    for (let j = i + 1; j < nums.length; j++)
      for (let k = j + 1; k < nums.length; k++) {
        const s = nums[i]! + nums[j]! + nums[k]!;
        sums.add(s);
        dist = Math.min(dist, Math.abs(s - target));
      }
  return { dist, sums };
}

describe('L1 · unique zero-sum triplets', () => {
  it('finds the classic example', () => {
    const r = threeSum([-1, 0, 1, 2, -1, -4]);
    expectEachSorted(r);
    expect(normalise(r)).toEqual([
      [-1, -1, 2],
      [-1, 0, 1],
    ]);
  });

  it('returns [] when there is no answer or fewer than 3 numbers', () => {
    expect(threeSum([0, 1, 1])).toEqual([]);
    expect(threeSum([])).toEqual([]);
    expect(threeSum([0, 0])).toEqual([]);
  });

  it('reports each triplet once, even with many duplicates', () => {
    expect(threeSum([0, 0, 0, 0])).toEqual([[0, 0, 0]]);
    expect(normalise(threeSum([-2, 0, 0, 2, 2, -2, 1, 1, -1, -1]))).toEqual(
      normalise([
        [-2, 0, 2],
        [-2, 1, 1],
        [-1, -1, 2],
        [-1, 0, 1],
      ]),
    );
  });

  it('does not modify the input array', () => {
    const nums = [3, -1, -2, 0, 1];
    threeSum(nums);
    expect(nums).toEqual([3, -1, -2, 0, 1]);
  });

  it('matches a brute-force reference on random arrays', () => {
    const rand = mulberry32(12);
    for (let t = 0; t < 300; t++) {
      const nums = randomInts(rand, Math.floor(rand() * 16), -6, 6);
      const r = threeSum(nums);
      expectEachSorted(r);
      expect(normalise(r)).toEqual(normalise(bruteKSum(nums, 3, 0)));
    }
  });
});

describe('L2 · O(n²) and threeSumClosest', () => {
  it('threeSum handles 3,000 numbers in O(n²) time', () => {
    const rand = mulberry32(120);
    const nums = randomInts(rand, 3000, -100_000, 100_000);
    const start = performance.now();
    const r = threeSum(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    const keys = new Set(r.map((g) => g.join(',')));
    expect(keys.size).toBe(r.length);
    for (const g of r) expect(g[0]! + g[1]! + g[2]!).toBe(0);
    expect(r.length).toBeGreaterThan(0);
  });

  it('threeSumClosest handles the basic examples', () => {
    expect(threeSumClosest([-1, 2, 1, -4], 1)).toBe(2);
    expect(threeSumClosest([0, 0, 0], 1)).toBe(0);
    expect(threeSumClosest([1, 1, 1, 0], -100)).toBe(2);
    expect(threeSumClosest([4, 0, 5, -5, 3, 3, 0, -4, -5], -2)).toBe(-2);
  });

  it('threeSumClosest rejects fewer than 3 numbers', () => {
    expect(() => threeSumClosest([1, 2], 0)).toThrow(RangeError);
    expect(() => threeSumClosest([], 0)).toThrow(RangeError);
  });

  it('threeSumClosest matches a brute-force reference', () => {
    const rand = mulberry32(121);
    for (let t = 0; t < 300; t++) {
      const nums = randomInts(rand, 3 + Math.floor(rand() * 12), -50, 50);
      const target = Math.floor(rand() * 201) - 100;
      const got = threeSumClosest(nums, target);
      const { dist, sums } = bruteClosestDistance(nums, target);
      expect(sums.has(got)).toBe(true);
      expect(Math.abs(got - target)).toBe(dist);
    }
  });

  it('threeSumClosest handles 3,000 numbers in O(n²) time', () => {
    const rand = mulberry32(122);
    // Odd values only, so three of them never sum to the even target: no early exit.
    const nums = randomInts(rand, 3000, -50_000, 50_000).map((v) => v * 2 + 1);
    const start = performance.now();
    const got = threeSumClosest(nums, 10);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(Math.abs(got - 10)).toBe(1);
  });
});

describe('L3 · k-Sum', () => {
  it('solves the classic 4Sum example', () => {
    const r = kSum([1, 0, -1, 0, -2, 2], 4, 0);
    expectEachSorted(r);
    expect(normalise(r)).toEqual([
      [-2, -1, 1, 2],
      [-2, 0, 0, 2],
      [-1, 0, 0, 1],
    ]);
  });

  it('handles all-equal values and large values', () => {
    expect(kSum([2, 2, 2, 2, 2], 4, 8)).toEqual([[2, 2, 2, 2]]);
    expect(kSum([1e9, 1e9, 1e9, 1e9], 4, 4e9)).toEqual([[1e9, 1e9, 1e9, 1e9]]);
    expect(kSum([-1e9, -1e9, 1e9, 1e9, 0], 4, 0)).toEqual([[-1e9, -1e9, 1e9, 1e9]]);
  });

  it('works for k = 2 and k = 3, and returns [] when k > n', () => {
    expect(normalise(kSum([3, 1, 2, 2, 0, 4], 2, 4))).toEqual([
      [0, 4],
      [1, 3],
      [2, 2],
    ]);
    expect(normalise(kSum([-1, 0, 1, 2, -1, -4], 3, 0))).toEqual([
      [-1, -1, 2],
      [-1, 0, 1],
    ]);
    expect(kSum([1, 2, 3], 4, 6)).toEqual([]);
  });

  it('rejects k below 2 or a fractional k', () => {
    expect(() => kSum([1, 2, 3], 1, 1)).toThrow(RangeError);
    expect(() => kSum([1, 2, 3], 2.5, 1)).toThrow(RangeError);
  });

  it('matches a brute-force reference for k = 4 and k = 5', () => {
    const rand = mulberry32(123);
    for (let t = 0; t < 200; t++) {
      const nums = randomInts(rand, Math.floor(rand() * 13), -5, 5);
      const k = rand() < 0.5 ? 4 : 5;
      const target = Math.floor(rand() * 9) - 4;
      const r = kSum(nums, k, target);
      expectEachSorted(r);
      expect(normalise(r)).toEqual(normalise(bruteKSum(nums, k, target)));
    }
  });
});
