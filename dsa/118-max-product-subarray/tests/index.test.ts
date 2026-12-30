import { describe, it, expect } from 'vitest';
import { maxProduct, maxProductSubarray } from '../src/index';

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

function randomInts(r: () => number, n: number, lo: number, hi: number): number[] {
  return Array.from({ length: n }, () => lo + Math.floor(r() * (hi - lo + 1)));
}

// Brute force: the product of every subarray.
function bruteMax(nums: number[]): number {
  let best = -Infinity;
  for (let i = 0; i < nums.length; i++) {
    let p = 1;
    for (let j = i; j < nums.length; j++) {
      p *= nums[j]!;
      if (p > best) best = p;
    }
  }
  return best + 0;
}

const productOf = (nums: number[], start: number, end: number) =>
  nums.slice(start, end + 1).reduce((a, b) => a * b, 1) + 0;

describe('L1 · largest product of a contiguous subarray', () => {
  it('solves the examples', () => {
    expect(maxProduct([2, 3, -2, 4])).toBe(6);
    expect(maxProduct([-2, 0, -1])).toBe(0);
    expect(maxProduct([-2, 3, -4])).toBe(24);
  });

  it('handles a single element, including a negative one', () => {
    expect(maxProduct([5])).toBe(5);
    expect(maxProduct([-5])).toBe(-5);
    expect(maxProduct([0])).toBe(0);
  });

  it('handles all negatives and zeros that split the array', () => {
    expect(maxProduct([-1, -2, -3])).toBe(6);
    expect(maxProduct([-1, -1])).toBe(1);
    expect(maxProduct([2, -5, 0, -2, -3, 0, 4])).toBe(6);
    expect(maxProduct([-2, 0])).toBe(0);
  });

  it('rejects an empty array', () => {
    expect(() => maxProduct([])).toThrow(RangeError);
  });

  it('matches brute force on random small arrays', () => {
    const r = rng(118);
    for (let i = 0; i < 300; i++) {
      const nums = randomInts(r, 1 + Math.floor(r() * 20), -3, 3);
      expect(maxProduct(nums)).toBe(bruteMax(nums));
    }
  });
});

describe('L2 · linear time, constant space', () => {
  it('matches brute force on random arrays of 400 elements', () => {
    // Only -2..2, so every product is a power of two and stays exact.
    const r = rng(81);
    for (let i = 0; i < 30; i++) {
      const nums = randomInts(r, 400, -2, 2);
      expect(maxProduct(nums)).toBe(bruteMax(nums));
    }
  });

  it('200,000 elements finish quickly', () => {
    const r = rng(3);
    const nums = Array.from({ length: 200_000 }, () => {
      const v = r();
      if (v < 0.001) return 0;
      if (v < 0.002) return 2;
      if (v < 0.003) return -2;
      return v < 0.5 ? 1 : -1;
    });
    const start = performance.now();
    const ans = maxProduct(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(ans).toBeGreaterThanOrEqual(1);
  });

  it('a long run with one negative in the middle', () => {
    // The best is one side of the -1: 2^500. Powers of two stay exact in a double.
    const nums = Array<number>(1001).fill(2);
    nums[500] = -1;
    expect(maxProduct(nums)).toBe(2 ** 500);
    nums[700] = -1; // now two negatives: the whole array is positive
    expect(maxProduct(nums)).toBe(2 ** 999);
  });

  it('handles fractional values', () => {
    expect(maxProduct([0.5, 4, -1, 0.25])).toBe(4); // multiplying by 0.5 makes it smaller
    expect(maxProduct([0.5, 0.5])).toBe(0.5);
    expect(maxProduct([-0.5, 8, -0.5])).toBe(8);
  });
});

describe('L3 · where the best subarray is', () => {
  it('returns the range for the examples', () => {
    expect(maxProductSubarray([2, 3, -2, 4])).toEqual({ product: 6, start: 0, end: 1 });
    expect(maxProductSubarray([-2, 3, -4])).toEqual({ product: 24, start: 0, end: 2 });
  });

  it('handles single elements and zeros', () => {
    expect(maxProductSubarray([-7])).toEqual({ product: -7, start: 0, end: 0 });
    const r = maxProductSubarray([-2, 0, -1]);
    expect(r.product).toBe(0);
    expect(nums3Product(r)).toBe(0);
  });

  it('the range is valid and really has the best product, on random arrays', () => {
    const r = rng(19);
    for (let i = 0; i < 300; i++) {
      const nums = randomInts(r, 1 + Math.floor(r() * 25), -3, 3);
      const res = maxProductSubarray(nums);
      expect(res.start).toBeGreaterThanOrEqual(0);
      expect(res.end).toBeGreaterThanOrEqual(res.start);
      expect(res.end).toBeLessThan(nums.length);
      expect(res.product).toBe(bruteMax(nums));
      expect(productOf(nums, res.start, res.end)).toBe(res.product);
    }
  });

  it('finds a range far from the start in a large array', () => {
    const nums = Array<number>(100_000).fill(1);
    nums[70_000] = 3;
    nums[70_010] = 5;
    nums[60_000] = 0;
    nums[80_000] = 0;
    const res = maxProductSubarray(nums);
    expect(res.product).toBe(15);
    expect(res.start).toBeLessThanOrEqual(70_000);
    expect(res.end).toBeGreaterThanOrEqual(70_010);
    expect(productOf(nums, res.start, res.end)).toBe(15);
  });
});

function nums3Product(r: { start: number; end: number }): number {
  return productOf([-2, 0, -1], r.start, r.end);
}
