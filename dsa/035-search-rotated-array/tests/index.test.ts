import { describe, it, expect } from 'vitest';
import { searchRotated, searchRotatedWithDuplicates } from '../src/index';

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

/** Move the first k elements to the back. */
const rotate = (sorted: number[], k: number) => [...sorted.slice(k), ...sorted.slice(0, k)];

function sortedDistinct(r: () => number, n: number, lo: number, hi: number): number[] {
  const set = new Set<number>();
  while (set.size < n) set.add(randInt(r, lo, hi));
  return [...set].sort((a, b) => a - b);
}

describe('L1 · searchRotated', () => {
  it('solves the classic examples', () => {
    expect(searchRotated([4, 5, 6, 7, 0, 1, 2], 0)).toBe(4);
    expect(searchRotated([4, 5, 6, 7, 0, 1, 2], 3)).toBe(-1);
    expect(searchRotated([4, 5, 6, 7, 0, 1, 2], 4)).toBe(0);
    expect(searchRotated([4, 5, 6, 7, 0, 1, 2], 2)).toBe(6);
  });

  it('handles empty, one and two elements', () => {
    expect(searchRotated([], 5)).toBe(-1);
    expect(searchRotated([1], 0)).toBe(-1);
    expect(searchRotated([1], 1)).toBe(0);
    expect(searchRotated([3, 1], 1)).toBe(1);
    expect(searchRotated([3, 1], 3)).toBe(0);
    expect(searchRotated([1, 3], 3)).toBe(1);
  });

  it('works on unrotated arrays and with negative values', () => {
    expect(searchRotated([1, 2, 3, 4, 5], 4)).toBe(3);
    expect(searchRotated([-5, -2, 9, -100, -50], -50)).toBe(4);
    expect(searchRotated([-5, -2, 9, -100, -50], -3)).toBe(-1);
  });

  it('finds every element of every rotation', () => {
    const sorted = [-7, -3, 0, 2, 9, 14, 20, 21];
    for (let k = 0; k < sorted.length; k++) {
      const nums = rotate(sorted, k);
      for (let i = 0; i < nums.length; i++) expect(searchRotated(nums, nums[i]!)).toBe(i);
      for (const missing of [-8, -1, 3, 22]) expect(searchRotated(nums, missing)).toBe(-1);
    }
  });

  it('matches indexOf on random rotated arrays', () => {
    const r = rng(35);
    for (let round = 0; round < 500; round++) {
      const nums = sortedDistinct(r, randInt(r, 0, 15), -40, 40);
      const rotated = rotate(nums, nums.length ? randInt(r, 0, nums.length - 1) : 0);
      const t = randInt(r, -42, 42);
      expect(searchRotated(rotated, t)).toBe(rotated.indexOf(t));
    }
  });
});

describe('L2 · O(log n)', () => {
  it('runs 200,000 searches on 200,000 elements quickly', () => {
    const sorted = Array.from({ length: 200_000 }, (_, i) => i * 2);
    const nums = rotate(sorted, 64_321);
    const start = performance.now();
    let found = 0;
    for (let q = 0; q < 200_000; q++) if (searchRotated(nums, (q * 7919) % 400_000) !== -1) found++;
    expect(performance.now() - start).toBeLessThan(1500);
    expect(found).toBe(100_000);
  });

  it('returns exact indices on a large rotated array', () => {
    const sorted = Array.from({ length: 200_000 }, (_, i) => i * 2);
    const nums = rotate(sorted, 64_321);
    expect(searchRotated(nums, 64_321 * 2)).toBe(0);
    expect(searchRotated(nums, 0)).toBe(200_000 - 64_321);
    expect(searchRotated(nums, 64_320 * 2)).toBe(199_999);
    expect(searchRotated(nums, 1)).toBe(-1);
  });

  it('is fast with the pivot at either extreme', () => {
    const sorted = Array.from({ length: 200_000 }, (_, i) => i - 100_000);
    const a = rotate(sorted, 1);
    const b = rotate(sorted, 199_999);
    const start = performance.now();
    let sum = 0;
    for (let q = 0; q < 100_000; q++) {
      sum += searchRotated(a, -100_000); // last index
      sum += searchRotated(b, 99_999); // first index
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(sum).toBe(100_000 * 199_999);
  });

  it('handles values at the ±10^9 limits', () => {
    const nums = [999_999_999, 1_000_000_000, -1_000_000_000, -1, 0];
    expect(searchRotated(nums, -1_000_000_000)).toBe(2);
    expect(searchRotated(nums, 1_000_000_000)).toBe(1);
    expect(searchRotated(nums, 999_999_998)).toBe(-1);
  });
});

describe('L3 · searchRotatedWithDuplicates', () => {
  it('solves the classic examples', () => {
    expect(searchRotatedWithDuplicates([2, 5, 6, 0, 0, 1, 2], 0)).toBe(true);
    expect(searchRotatedWithDuplicates([2, 5, 6, 0, 0, 1, 2], 3)).toBe(false);
    expect(searchRotatedWithDuplicates([1, 0, 1, 1, 1], 0)).toBe(true);
  });

  it('handles the case where ends and middle are all equal', () => {
    expect(searchRotatedWithDuplicates([1, 1, 1, 1, 1, 2, 1, 1, 1], 2)).toBe(true);
    expect(searchRotatedWithDuplicates([1, 1, 1, 2, 1, 1, 1, 1, 1], 2)).toBe(true);
    expect(searchRotatedWithDuplicates([1, 1, 1, 1, 1, 1], 2)).toBe(false);
    expect(searchRotatedWithDuplicates([3, 1, 1], 3)).toBe(true);
  });

  it('handles empty and single-element arrays', () => {
    expect(searchRotatedWithDuplicates([], 1)).toBe(false);
    expect(searchRotatedWithDuplicates([5], 5)).toBe(true);
    expect(searchRotatedWithDuplicates([5], 4)).toBe(false);
  });

  it('matches includes on random rotated arrays with many duplicates', () => {
    const r = rng(3500);
    for (let round = 0; round < 400; round++) {
      const sorted = Array.from({ length: randInt(r, 0, 14) }, () => randInt(r, -3, 3)).sort((a, b) => a - b);
      for (let k = 0; k < Math.max(1, sorted.length); k++) {
        const nums = rotate(sorted, k);
        const t = randInt(r, -4, 4);
        expect(searchRotatedWithDuplicates(nums, t)).toBe(nums.includes(t));
      }
    }
  });

  it('is still fast when duplicates are rare', () => {
    const sorted = Array.from({ length: 200_000 }, (_, i) => Math.floor(i / 2));
    const nums = rotate(sorted, 33_333);
    const start = performance.now();
    let found = 0;
    for (let q = 0; q < 100_000; q++) if (searchRotatedWithDuplicates(nums, q)) found++;
    expect(performance.now() - start).toBeLessThan(1500);
    expect(found).toBe(100_000);
  });
});
