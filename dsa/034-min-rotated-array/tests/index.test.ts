import { describe, it, expect } from 'vitest';
import { findMin, findRotationCount, findMinWithDuplicates } from '../src/index';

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

function sortedDistinct(r: () => number, n: number): number[] {
  const set = new Set<number>();
  while (set.size < n) set.add(randInt(r, -1000, 1000));
  return [...set].sort((a, b) => a - b);
}

// Brute-force reference.
const bruteMin = (nums: number[]) => nums.reduce((a, b) => Math.min(a, b));

describe('L1 · findMin', () => {
  it('solves the classic examples', () => {
    expect(findMin([3, 4, 5, 1, 2])).toBe(1);
    expect(findMin([4, 5, 6, 7, 0, 1, 2])).toBe(0);
    expect(findMin([11, 13, 15, 17])).toBe(11);
  });

  it('handles one and two elements', () => {
    expect(findMin([5])).toBe(5);
    expect(findMin([1, 2])).toBe(1);
    expect(findMin([2, 1])).toBe(1);
  });

  it('handles the minimum at the very end and negative values', () => {
    expect(findMin([2, 3, 4, 5, 1])).toBe(1);
    expect(findMin([-3, -1, 0, -1_000_000_000, -7])).toBe(-1_000_000_000);
    expect(findMin([1_000_000_000, -1_000_000_000])).toBe(-1_000_000_000);
  });

  it('throws on an empty array', () => {
    expect(() => findMin([])).toThrow(RangeError);
  });

  it('matches brute force for every rotation of 200 random arrays', () => {
    const r = rng(34);
    for (let round = 0; round < 200; round++) {
      const sorted = sortedDistinct(r, randInt(r, 1, 12));
      for (let k = 0; k < sorted.length; k++) {
        const nums = rotate(sorted, k);
        expect(findMin(nums)).toBe(bruteMin(nums));
      }
    }
  });
});

describe('L2 · O(log n) and findRotationCount', () => {
  it('returns the index of the minimum', () => {
    expect(findRotationCount([4, 5, 6, 7, 0, 1, 2])).toBe(4);
    expect(findRotationCount([1, 2, 3])).toBe(0);
    expect(findRotationCount([3, 1, 2])).toBe(1);
    expect(findRotationCount([2, 3, 1])).toBe(2);
    expect(findRotationCount([9])).toBe(0);
  });

  it('throws on an empty array', () => {
    expect(() => findRotationCount([])).toThrow(RangeError);
  });

  it('recovers the rotation count for every rotation of random arrays', () => {
    const r = rng(340);
    for (let round = 0; round < 100; round++) {
      const sorted = sortedDistinct(r, randInt(r, 1, 15));
      for (let k = 0; k < sorted.length; k++) {
        // Moving k elements from the front to the back = rotating right (n - k) % n times.
        expect(findRotationCount(rotate(sorted, k))).toBe((sorted.length - k) % sorted.length);
      }
    }
  });

  it('runs 100,000 queries on 200,000 elements quickly', () => {
    const sorted = Array.from({ length: 200_000 }, (_, i) => i * 2 - 150_000);
    const a = rotate(sorted, 123_457);
    const b = rotate(sorted, 199_999);
    const start = performance.now();
    let sum = 0;
    for (let q = 0; q < 50_000; q++) {
      sum += findMin(q % 2 ? a : b);
      sum += findRotationCount(q % 2 ? b : a);
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(sum).toBe(50_000 * -150_000 + 25_000 * ((200_000 - 123_457) + (200_000 - 199_999)));
  });
});

describe('L3 · findMinWithDuplicates', () => {
  it('solves the classic examples', () => {
    expect(findMinWithDuplicates([2, 2, 2, 0, 1])).toBe(0);
    expect(findMinWithDuplicates([1, 3, 3])).toBe(1);
    expect(findMinWithDuplicates([3, 1, 3])).toBe(1);
    expect(findMinWithDuplicates([10, 1, 10, 10, 10])).toBe(1);
  });

  it('handles all-equal arrays and a single element', () => {
    expect(findMinWithDuplicates([4, 4, 4, 4])).toBe(4);
    expect(findMinWithDuplicates([7])).toBe(7);
    expect(() => findMinWithDuplicates([])).toThrow(RangeError);
  });

  it('finds a single smaller value hidden among copies', () => {
    expect(findMinWithDuplicates([1, 1, 1, 1, 1, 0, 1, 1])).toBe(0);
    expect(findMinWithDuplicates([1, 1, 0, 1, 1, 1, 1, 1])).toBe(0);
    expect(findMinWithDuplicates([2, 2, 2, 3, 2])).toBe(2);
  });

  it('matches brute force for every rotation of random arrays with many duplicates', () => {
    const r = rng(3400);
    for (let round = 0; round < 300; round++) {
      const sorted = Array.from({ length: randInt(r, 1, 12) }, () => randInt(r, -3, 3)).sort((a, b) => a - b);
      for (let k = 0; k < sorted.length; k++) {
        const nums = rotate(sorted, k);
        expect(findMinWithDuplicates(nums)).toBe(bruteMin(nums));
      }
    }
  });

  it('is still fast when duplicates are rare', () => {
    const sorted = Array.from({ length: 200_000 }, (_, i) => Math.floor(i / 2));
    const a = rotate(sorted, 77_777);
    const start = performance.now();
    let sum = 0;
    for (let q = 0; q < 50_000; q++) sum += findMinWithDuplicates(a);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(sum).toBe(0);
  });
});
