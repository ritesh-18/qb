import { describe, it, expect } from 'vitest';
import { maxSlidingWindow, SlidingWindowMax, longestSubarrayWithinLimit } from '../src/index';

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

// Brute-force references.
function bruteWindowMax(nums: number[], k: number): number[] {
  const out: number[] = [];
  for (let i = 0; i + k <= nums.length; i++) out.push(Math.max(...nums.slice(i, i + k)));
  return out;
}

function bruteLimit(nums: number[], limit: number): number {
  let best = 0;
  for (let i = 0; i < nums.length; i++) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let j = i; j < nums.length; j++) {
      lo = Math.min(lo, nums[j]!);
      hi = Math.max(hi, nums[j]!);
      if (hi - lo <= limit) best = Math.max(best, j - i + 1);
    }
  }
  return best;
}

describe('L1 · maximum of every window', () => {
  it('solves the classic example', () => {
    expect(maxSlidingWindow([1, 3, -1, -3, 5, 3, 6, 7], 3)).toEqual([3, 3, 5, 5, 6, 7]);
  });

  it('handles k = 1, k = n, and k > n', () => {
    expect(maxSlidingWindow([4, -2, 7], 1)).toEqual([4, -2, 7]);
    expect(maxSlidingWindow([4, -2, 7], 3)).toEqual([7]);
    expect(maxSlidingWindow([1, 2], 3)).toEqual([]);
    expect(maxSlidingWindow([], 1)).toEqual([]);
  });

  it('rejects k that is not a positive integer', () => {
    expect(() => maxSlidingWindow([1, 2, 3], 0)).toThrow(RangeError);
    expect(() => maxSlidingWindow([1, 2, 3], -2)).toThrow(RangeError);
    expect(() => maxSlidingWindow([1, 2, 3], 1.5)).toThrow(RangeError);
  });

  it('handles duplicates and all-negative values', () => {
    expect(maxSlidingWindow([2, 2, 2, 2], 2)).toEqual([2, 2, 2]);
    expect(maxSlidingWindow([5, 5, 1, 5, 1, 1], 2)).toEqual([5, 5, 5, 5, 1]);
    expect(maxSlidingWindow([-7, -3, -9, -1], 2)).toEqual([-3, -3, -1]);
  });

  it('matches a brute-force reference on random inputs', () => {
    const rand = mulberry32(19);
    for (let t = 0; t < 500; t++) {
      const nums = randomInts(rand, Math.floor(rand() * 25), -10, 10);
      const k = 1 + Math.floor(rand() * 8);
      expect(maxSlidingWindow(nums, k)).toEqual(bruteWindowMax(nums, k));
    }
  });
});

describe('L2 · O(n)', () => {
  const N = 200_000;

  it('random values, k = 100,000', () => {
    const nums = randomInts(mulberry32(190), N, -1_000_000, 1_000_000);
    const start = performance.now();
    const out = maxSlidingWindow(nums, 100_000);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out.length).toBe(N - 100_000 + 1);
    expect(out[0]).toBe(nums.slice(0, 100_000).reduce((a, b) => Math.max(a, b)));
  });

  it('strictly decreasing values (the deque grows to size k)', () => {
    const nums = Array.from({ length: N }, (_, i) => N - i);
    const start = performance.now();
    const out = maxSlidingWindow(nums, 100_000);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out[0]).toBe(N);
    expect(out[out.length - 1]).toBe(100_000);
  });

  it('strictly increasing values (every step empties the deque)', () => {
    const nums = Array.from({ length: N }, (_, i) => i);
    const start = performance.now();
    const out = maxSlidingWindow(nums, 100_000);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out[0]).toBe(99_999);
    expect(out[out.length - 1]).toBe(N - 1);
  });

  it('matches brute force on medium inputs with large k', () => {
    const rand = mulberry32(191);
    for (let t = 0; t < 20; t++) {
      const nums = randomInts(rand, 300, -5, 5);
      const k = 50 + Math.floor(rand() * 200);
      expect(maxSlidingWindow(nums, k)).toEqual(bruteWindowMax(nums, k));
    }
  });
});

describe('L3 · streaming window and the limit variant', () => {
  it('SlidingWindowMax follows the README example', () => {
    const w = new SlidingWindowMax(2);
    expect(w.max()).toBeUndefined();
    expect(w.push(1)).toBe(1);
    expect(w.push(3)).toBe(3);
    expect(w.push(2)).toBe(3);
    expect(w.push(1)).toBe(2);
    expect(w.max()).toBe(2);
  });

  it('SlidingWindowMax rejects a bad k', () => {
    expect(() => new SlidingWindowMax(0)).toThrow(RangeError);
    expect(() => new SlidingWindowMax(2.5)).toThrow(RangeError);
  });

  it('SlidingWindowMax matches brute force, including before the window is full', () => {
    const rand = mulberry32(192);
    for (let t = 0; t < 100; t++) {
      const k = 1 + Math.floor(rand() * 6);
      const w = new SlidingWindowMax(k);
      const seen: number[] = [];
      for (let i = 0; i < 30; i++) {
        const x = Math.floor(rand() * 21) - 10;
        seen.push(x);
        expect(w.push(x)).toBe(Math.max(...seen.slice(-k)));
      }
    }
  });

  it('SlidingWindowMax handles 1,000,000 pushes quickly', () => {
    const w = new SlidingWindowMax(1000);
    const rand = mulberry32(193);
    const start = performance.now();
    let last = 0;
    for (let i = 0; i < 1_000_000; i++) last = w.push(i % 5000 === 0 ? 1e9 : Math.floor(rand() * 1000));
    expect(performance.now() - start).toBeLessThan(1500);
    expect(last).toBeLessThan(1000);
  });

  it('longestSubarrayWithinLimit solves the examples and edge cases', () => {
    expect(longestSubarrayWithinLimit([8, 2, 4, 7], 4)).toBe(2);
    expect(longestSubarrayWithinLimit([10, 1, 2, 4, 7, 2], 5)).toBe(4);
    expect(longestSubarrayWithinLimit([4, 2, 2, 2, 4, 4, 2, 2], 0)).toBe(3);
    expect(longestSubarrayWithinLimit([], 3)).toBe(0);
    expect(() => longestSubarrayWithinLimit([1], -1)).toThrow(RangeError);
  });

  it('longestSubarrayWithinLimit matches brute force and runs in O(n)', () => {
    const rand = mulberry32(194);
    for (let t = 0; t < 300; t++) {
      const nums = randomInts(rand, Math.floor(rand() * 20), -8, 8);
      const limit = Math.floor(rand() * 8);
      expect(longestSubarrayWithinLimit(nums, limit)).toBe(bruteLimit(nums, limit));
    }
    const big = randomInts(rand, 200_000, 0, 1_000_000);
    const start = performance.now();
    longestSubarrayWithinLimit(big, 900_000);
    expect(longestSubarrayWithinLimit(big, 1_000_000)).toBe(200_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
