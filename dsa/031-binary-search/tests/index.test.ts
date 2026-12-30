import { describe, it, expect } from 'vitest';
import { binarySearch, searchInsert, searchUnknownSize, OUT_OF_BOUNDS, type ArrayReader } from '../src/index';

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

/** Sorted, duplicate-free random array. */
function sortedDistinct(r: () => number, n: number, lo: number, hi: number): number[] {
  const set = new Set<number>();
  while (set.size < n) set.add(randInt(r, lo, hi));
  return [...set].sort((a, b) => a - b);
}

// Brute-force references.
const bruteIndex = (nums: number[], t: number) => nums.indexOf(t);
const bruteLowerBound = (nums: number[], t: number) => {
  const i = nums.findIndex((v) => v >= t);
  return i === -1 ? nums.length : i;
};

function countingReader(hidden: number[]) {
  const reader = {
    calls: 0,
    get(i: number) {
      reader.calls++;
      if (i < 0) throw new RangeError('negative index');
      return i < hidden.length ? hidden[i]! : OUT_OF_BOUNDS;
    },
  };
  return reader;
}

describe('L1 · binarySearch', () => {
  it('finds a value in the middle, at the start and at the end', () => {
    const nums = [-4, -1, 0, 3, 5, 9, 12];
    expect(binarySearch(nums, 9)).toBe(5);
    expect(binarySearch(nums, -4)).toBe(0);
    expect(binarySearch(nums, 12)).toBe(6);
  });

  it('returns -1 for missing values, including ones outside the range', () => {
    const nums = [-4, -1, 0, 3, 5, 9, 12];
    expect(binarySearch(nums, 2)).toBe(-1);
    expect(binarySearch(nums, -100)).toBe(-1);
    expect(binarySearch(nums, 100)).toBe(-1);
  });

  it('handles an empty array and a single element', () => {
    expect(binarySearch([], 7)).toBe(-1);
    expect(binarySearch([7], 7)).toBe(0);
    expect(binarySearch([7], 8)).toBe(-1);
  });

  it('handles large and negative values and two-element arrays', () => {
    expect(binarySearch([-1_000_000_000, 1_000_000_000], 1_000_000_000)).toBe(1);
    expect(binarySearch([-1_000_000_000, 1_000_000_000], -1_000_000_000)).toBe(0);
    expect(binarySearch([1, 2], 0)).toBe(-1);
  });

  it('matches indexOf on 500 random arrays', () => {
    const r = rng(31);
    for (let round = 0; round < 500; round++) {
      const nums = sortedDistinct(r, randInt(r, 0, 30), -50, 50);
      const t = randInt(r, -55, 55);
      expect(binarySearch(nums, t)).toBe(bruteIndex(nums, t));
    }
  });
});

describe('L2 · O(log n) and searchInsert', () => {
  it('runs 200,000 searches on 200,000 elements quickly', () => {
    const nums = Array.from({ length: 200_000 }, (_, i) => i * 3);
    const start = performance.now();
    let found = 0;
    for (let q = 0; q < 200_000; q++) {
      if (binarySearch(nums, (q * 7919) % 600_000) !== -1) found++;
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(found).toBe(66_667);
  });

  it('searchInsert returns the insert position', () => {
    expect(searchInsert([1, 3, 5, 6], 5)).toBe(2);
    expect(searchInsert([1, 3, 5, 6], 2)).toBe(1);
    expect(searchInsert([1, 3, 5, 6], 7)).toBe(4);
    expect(searchInsert([1, 3, 5, 6], 0)).toBe(0);
    expect(searchInsert([], 3)).toBe(0);
  });

  it('searchInsert returns the first copy when there are duplicates', () => {
    expect(searchInsert([2, 2, 2, 4], 2)).toBe(0);
    expect(searchInsert([1, 2, 2, 2, 4], 2)).toBe(1);
    expect(searchInsert([1, 2, 2, 2, 4], 3)).toBe(4);
    expect(searchInsert([5, 5, 5], 5)).toBe(0);
  });

  it('searchInsert matches a linear lower bound on random arrays with duplicates', () => {
    const r = rng(310);
    for (let round = 0; round < 500; round++) {
      const nums = Array.from({ length: randInt(r, 0, 25) }, () => randInt(r, -10, 10)).sort((a, b) => a - b);
      const t = randInt(r, -12, 12);
      expect(searchInsert(nums, t)).toBe(bruteLowerBound(nums, t));
    }
  });

  it('searchInsert is O(log n) too', () => {
    const nums = Array.from({ length: 200_000 }, (_, i) => Math.floor(i / 4));
    const start = performance.now();
    let sum = 0;
    for (let q = 0; q < 200_000; q++) sum += searchInsert(nums, q % 50_000);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(sum).toBe(4 * 4 * (49_999 * 50_000) / 2);
  });
});

describe('L3 · searchUnknownSize', () => {
  it('finds values and reports missing ones', () => {
    const reader = countingReader([-1, 0, 3, 5, 9, 12]);
    expect(searchUnknownSize(reader, 9)).toBe(4);
    expect(searchUnknownSize(reader, -1)).toBe(0);
    expect(searchUnknownSize(reader, 12)).toBe(5);
    expect(searchUnknownSize(reader, 2)).toBe(-1);
    expect(searchUnknownSize(reader, 100)).toBe(-1);
  });

  it('handles an empty hidden array and a single element', () => {
    expect(searchUnknownSize(countingReader([]), 5)).toBe(-1);
    expect(searchUnknownSize(countingReader([5]), 5)).toBe(0);
    expect(searchUnknownSize(countingReader([5]), 4)).toBe(-1);
  });

  it('uses at most 60 reads on a hidden array of 1,000,000 elements', () => {
    const hidden = Array.from({ length: 1_000_000 }, (_, i) => i * 2);
    for (const t of [0, 2, 999_998, 1_999_998, 1_999_999, 5_000_000, -3]) {
      const reader = countingReader(hidden);
      const expected = t >= 0 && t % 2 === 0 && t < 2_000_000 ? t / 2 : -1;
      expect(searchUnknownSize(reader, t)).toBe(expected);
      expect(reader.calls).toBeLessThanOrEqual(60);
    }
  });

  it('matches indexOf on random hidden arrays', () => {
    const r = rng(3100);
    for (let round = 0; round < 300; round++) {
      const hidden = sortedDistinct(r, randInt(r, 0, 40), -100, 100);
      const t = randInt(r, -105, 105);
      expect(searchUnknownSize(countingReader(hidden) as ArrayReader, t)).toBe(bruteIndex(hidden, t));
    }
  });
});
