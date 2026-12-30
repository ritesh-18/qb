import { describe, it, expect } from 'vitest';
import { subsetsWithDup, subsetsWithDupOfSize } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Brute force: all 2^n index subsets, sort each, dedupe by string key. */
function bruteDistinct(nums: number[]): number[][] {
  const seen = new Map<string, number[]>();
  for (let mask = 0; mask < 1 << nums.length; mask++) {
    const s = nums.filter((_, j) => (mask >> j) & 1).sort((a, b) => a - b);
    seen.set(s.join(','), s);
  }
  return [...seen.values()];
}

const key = (s: number[]) => s.join(',');
const norm = (list: number[][]) => list.map(key).sort();

function expectEachSorted(list: number[][]): void {
  for (const s of list) for (let i = 1; i < s.length; i++) expect(s[i]!).toBeGreaterThanOrEqual(s[i - 1]!);
}

function randomWithDups(rand: () => number, n: number): number[] {
  const pool = 1 + Math.floor(rand() * 4); // few distinct values, so many duplicates
  return Array.from({ length: n }, () => Math.floor(rand() * pool) * (rand() < 0.3 ? -1 : 1));
}

describe('L1 · distinct subsets', () => {
  it('[1, 2, 2] has 6 distinct subsets', () => {
    const got = subsetsWithDup([1, 2, 2]);
    expect(norm(got)).toEqual(norm([[], [1], [1, 2], [1, 2, 2], [2], [2, 2]]));
  });

  it('unsorted input with negatives: each subset comes back sorted', () => {
    const got = subsetsWithDup([2, -1, 2, -1]);
    expectEachSorted(got);
    expect(norm(got)).toEqual(norm(bruteDistinct([2, -1, 2, -1])));
    expect(got.length).toBe(9); // 3 choices for the -1s × 3 for the 2s
  });

  it('edge cases: empty, single element, all equal', () => {
    expect(subsetsWithDup([])).toEqual([[]]);
    expect(norm(subsetsWithDup([0]))).toEqual(norm([[], [0]]));
    expect(norm(subsetsWithDup([5, 5, 5]))).toEqual(norm([[], [5], [5, 5], [5, 5, 5]]));
  });

  it('matches brute force on random inputs with many duplicates', () => {
    const rand = mulberry32(84);
    for (let round = 0; round < 40; round++) {
      const nums = randomWithDups(rand, Math.floor(rand() * 11));
      const got = subsetsWithDup(nums);
      expectEachSorted(got);
      expect(new Set(got.map(key)).size).toBe(got.length); // no repeats
      expect(norm(got)).toEqual(norm(bruteDistinct(nums)));
    }
  });

  it('distinct input behaves like plain subsets: 2^n results', () => {
    expect(subsetsWithDup([3, 1, 4, 5, 9]).length).toBe(32);
  });
});

describe('L2 · work proportional to the answer', () => {
  it('60 numbers with 3 values (20 copies each) give 21^3 = 9,261 subsets, fast', () => {
    const nums: number[] = [];
    for (let i = 0; i < 20; i++) nums.push(7, -3, 0);
    const start = performance.now();
    const got = subsetsWithDup(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got.length).toBe(9261);
    expect(new Set(got.map(key)).size).toBe(9261);
  });

  it('1,000 copies of one value give exactly 1,001 subsets', () => {
    const got = subsetsWithDup(Array<number>(1000).fill(42));
    expect(got.length).toBe(1001);
    expect(got.map((s) => s.length).sort((a, b) => a - b)).toEqual(Array.from({ length: 1001 }, (_, i) => i));
  });

  it('the count is the product of (copies + 1) over the distinct values', () => {
    const rand = mulberry32(8402);
    for (let round = 0; round < 10; round++) {
      const counts = new Map<number, number>();
      const nums: number[] = [];
      const distinct = 1 + Math.floor(rand() * 5);
      for (let v = 0; v < distinct; v++) {
        const c = 1 + Math.floor(rand() * 6);
        counts.set(v * 10 - 20, c);
        for (let j = 0; j < c; j++) nums.push(v * 10 - 20);
      }
      const expected = [...counts.values()].reduce((p, c) => p * (c + 1), 1);
      expect(subsetsWithDup(nums).length).toBe(expected);
    }
  });

  it('does not change the input array', () => {
    const nums = [3, 1, 3, 2];
    subsetsWithDup(nums);
    expect(nums).toEqual([3, 1, 3, 2]);
  });
});

describe('L3 · distinct subsets of size k', () => {
  it('[1, 2, 2, 3] with k = 2', () => {
    expect(norm(subsetsWithDupOfSize([1, 2, 2, 3], 2))).toEqual(norm([[1, 2], [1, 3], [2, 2], [2, 3]]));
  });

  it('k = 0 gives [[]]; k > n gives []; k = n gives the whole sorted array', () => {
    expect(subsetsWithDupOfSize([4, 4], 0)).toEqual([[]]);
    expect(subsetsWithDupOfSize([4, 4], 3)).toEqual([]);
    expect(subsetsWithDupOfSize([3, 1, 3], 3)).toEqual([[1, 3, 3]]);
  });

  it('matches brute force filtered by size on random inputs', () => {
    const rand = mulberry32(8403);
    for (let round = 0; round < 40; round++) {
      const nums = randomWithDups(rand, Math.floor(rand() * 10));
      const k = Math.floor(rand() * (nums.length + 2));
      const got = subsetsWithDupOfSize(nums, k);
      expectEachSorted(got);
      expect(norm(got)).toEqual(norm(bruteDistinct(nums).filter((s) => s.length === k)));
    }
  });

  it('rejects a negative or fractional k with a RangeError', () => {
    expect(() => subsetsWithDupOfSize([1, 2], -1)).toThrow(RangeError);
    expect(() => subsetsWithDupOfSize([1, 2], 1.5)).toThrow(RangeError);
  });

  it('size 3 out of 200 numbers with 10 values is fast', () => {
    const nums = Array.from({ length: 200 }, (_, i) => i % 10);
    const start = performance.now();
    const got = subsetsWithDupOfSize(nums, 3);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got.length).toBe(220); // multisets of size 3 from 10 values: C(12, 3)
  });
});
