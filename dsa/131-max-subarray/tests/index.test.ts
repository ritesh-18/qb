import { describe, it, expect } from 'vitest';
import { maxSubarray, maxSubarrayRange, maxCircularSubarray } from '../src/index';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomArray(rand: () => number, n: number, lo: number, hi: number): number[] {
  return Array.from({ length: n }, () => lo + Math.floor(rand() * (hi - lo + 1)));
}

// Brute-force references: try every (start, end) pair.
function bruteRange(nums: number[]): { sum: number; start: number; end: number } {
  let best = { sum: -Infinity, start: -1, end: -1 };
  for (let s = 0; s < nums.length; s++) {
    let sum = 0;
    for (let e = s; e < nums.length; e++) {
      sum += nums[e]!;
      if (sum > best.sum) best = { sum, start: s, end: e }; // strict: keeps smallest start, then smallest end
    }
  }
  return best;
}

function bruteCircular(nums: number[]): number {
  const n = nums.length;
  let best = -Infinity;
  for (let s = 0; s < n; s++) {
    let sum = 0;
    for (let len = 1; len <= n; len++) {
      sum += nums[(s + len - 1) % n]!;
      best = Math.max(best, sum);
    }
  }
  return best;
}

describe('L1 · the largest sum', () => {
  it('finds the classic example', () => {
    expect(maxSubarray([-2, 1, -3, 4, -1, 2, 1, -5, 4])).toBe(6);
    expect(maxSubarray([5, 4, -1, 7, 8])).toBe(23);
  });

  it('handles a single element, including a negative one', () => {
    expect(maxSubarray([7])).toBe(7);
    expect(maxSubarray([-7])).toBe(-7);
  });

  it('returns the largest element when everything is negative', () => {
    expect(maxSubarray([-3, -1, -2])).toBe(-1);
    expect(maxSubarray([-5, -5, -5])).toBe(-5);
  });

  it('handles zeros and large values', () => {
    expect(maxSubarray([0, 0, 0])).toBe(0);
    expect(maxSubarray([1e9, -1, 1e9])).toBe(2e9 - 1);
  });

  it('throws a RangeError on empty input', () => {
    expect(() => maxSubarray([])).toThrow(RangeError);
  });

  it('matches brute force on 300 random arrays', () => {
    const rand = mulberry32(131);
    for (let t = 0; t < 300; t++) {
      const nums = randomArray(rand, 1 + Math.floor(rand() * 30), -20, 20);
      expect(maxSubarray(nums)).toBe(bruteRange(nums).sum);
    }
  });
});

describe('L2 · linear time with indices', () => {
  it('returns the sum and the inclusive indices', () => {
    expect(maxSubarrayRange([-2, 1, -3, 4, -1, 2, 1, -5, 4])).toEqual({ sum: 6, start: 3, end: 6 });
  });

  it('prefers the smallest start, then the smallest end', () => {
    expect(maxSubarrayRange([0, 0, 3])).toEqual({ sum: 3, start: 0, end: 2 });
    expect(maxSubarrayRange([3, -3, 3])).toEqual({ sum: 3, start: 0, end: 0 });
    expect(maxSubarrayRange([2, 0, 0])).toEqual({ sum: 2, start: 0, end: 0 });
  });

  it('points at the largest element when everything is negative', () => {
    expect(maxSubarrayRange([-4, -2, -9, -2])).toEqual({ sum: -2, start: 1, end: 1 });
  });

  it('throws a RangeError on empty input', () => {
    expect(() => maxSubarrayRange([])).toThrow(RangeError);
  });

  it('matches brute force (including the tie-break) on 400 random arrays', () => {
    const rand = mulberry32(2131);
    for (let t = 0; t < 400; t++) {
      // A small value range makes ties common.
      const nums = randomArray(rand, 1 + Math.floor(rand() * 25), -3, 3);
      expect(maxSubarrayRange(nums)).toEqual(bruteRange(nums));
    }
  });

  it('runs in linear time on 200,000 elements', () => {
    const rand = mulberry32(99);
    const nums = randomArray(rand, 200_000, -1000, 1000);
    const start = performance.now();
    const r = maxSubarrayRange(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    let check = 0;
    for (let i = r.start; i <= r.end; i++) check += nums[i]!;
    expect(check).toBe(r.sum);
    expect(r.sum).toBe(maxSubarray(nums));
  });
});

describe('L3 · circular array', () => {
  it('uses the wrap-around when it helps', () => {
    expect(maxCircularSubarray([5, -3, 5])).toBe(10);
    expect(maxCircularSubarray([3, -1, 2, -1])).toBe(4);
  });

  it('falls back to a normal subarray when wrapping does not help', () => {
    expect(maxCircularSubarray([1, -2, 3, -2])).toBe(3);
  });

  it('does not return the empty subarray when everything is negative', () => {
    expect(maxCircularSubarray([-3, -2, -3])).toBe(-2);
    expect(maxCircularSubarray([-1])).toBe(-1);
  });

  it('can take the whole array, but each position only once', () => {
    expect(maxCircularSubarray([2, 2, 2])).toBe(6);
  });

  it('throws a RangeError on empty input', () => {
    expect(() => maxCircularSubarray([])).toThrow(RangeError);
  });

  it('matches brute force on 300 random arrays', () => {
    const rand = mulberry32(3131);
    for (let t = 0; t < 300; t++) {
      const nums = randomArray(rand, 1 + Math.floor(rand() * 20), -10, 10);
      expect(maxCircularSubarray(nums)).toBe(bruteCircular(nums));
    }
  });
});
