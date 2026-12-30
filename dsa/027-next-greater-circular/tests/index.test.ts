import { describe, it, expect } from 'vitest';
import { nextGreaterCircular, secondGreater } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute force: from each index, walk up to n - 1 steps around the circle. O(n²).
function bruteCircular(nums: number[]): number[] {
  const n = nums.length;
  return nums.map((x, i) => {
    for (let d = 1; d < n; d++) {
      const y = nums[(i + d) % n]!;
      if (y > x) return y;
    }
    return -1;
  });
}

function bruteSecond(nums: number[]): number[] {
  return nums.map((x, i) => {
    let seen = 0;
    for (let j = i + 1; j < nums.length; j++) {
      if (nums[j]! > x && ++seen === 2) return nums[j]!;
    }
    return -1;
  });
}

function randomArray(rnd: () => number, n: number, lo: number, hi: number): number[] {
  return Array.from({ length: n }, () => lo + Math.floor(rnd() * (hi - lo + 1)));
}

describe('L1 · next greater element, circular', () => {
  it('solves the standard examples', () => {
    expect(nextGreaterCircular([1, 2, 1])).toEqual([2, -1, 2]);
    expect(nextGreaterCircular([1, 2, 3, 4, 3])).toEqual([2, 3, 4, -1, 4]);
  });

  it('wraps around to find a greater value at the start', () => {
    expect(nextGreaterCircular([5, 4, 3, 2, 1])).toEqual([-1, 5, 5, 5, 5]);
    expect(nextGreaterCircular([3, 1, 2])).toEqual([-1, 2, 3]);
  });

  it('handles empty input, one element and all-equal values', () => {
    expect(nextGreaterCircular([])).toEqual([]);
    expect(nextGreaterCircular([7])).toEqual([-1]);
    expect(nextGreaterCircular([2, 2, 2])).toEqual([-1, -1, -1]);
  });

  it('handles negative values (where -1 is also a real value)', () => {
    // The first two answers are the real value -1; the last one means "none".
    expect(nextGreaterCircular([-3, -5, -1])).toEqual([-1, -1, -1]);
    expect(nextGreaterCircular([-3, -5, -2])).toEqual([-2, -2, -1]);
  });
});

describe('L2 · O(n) with a monotonic stack', () => {
  it('matches a brute-force reference on 400 random arrays', () => {
    const rnd = mulberry32(27);
    for (let t = 0; t < 400; t++) {
      const nums = randomArray(rnd, Math.floor(rnd() * 25), -5, 5);
      expect(nextGreaterCircular(nums)).toEqual(bruteCircular(nums));
    }
  });

  it('200,000 equal values run quickly', () => {
    const nums = new Array<number>(200_000).fill(4);
    const start = performance.now();
    const out = nextGreaterCircular(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out.every((x) => x === -1)).toBe(true);
  });

  it('200,000 decreasing values run quickly and all wrap to the start', () => {
    const n = 200_000;
    const nums = Array.from({ length: n }, (_, i) => n - i);
    const start = performance.now();
    const out = nextGreaterCircular(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out[0]).toBe(-1);
    expect(out[1]).toBe(n);
    expect(out[n - 1]).toBe(n);
  });

  it('handles very large values', () => {
    expect(nextGreaterCircular([1e15, -1e15, 2e15])).toEqual([2e15, 2e15, -1]);
  });
});

describe('L3 · second greater element', () => {
  it('solves the standard example', () => {
    expect(secondGreater([2, 4, 0, 9, 6])).toEqual([9, 6, 6, -1, -1]);
  });

  it('needs two strictly greater values', () => {
    expect(secondGreater([3, 3])).toEqual([-1, -1]);
    expect(secondGreater([1, 2, 2])).toEqual([2, -1, -1]);
    expect(secondGreater([1, 5, 3])).toEqual([3, -1, -1]);
  });

  it('handles empty, one and two elements', () => {
    expect(secondGreater([])).toEqual([]);
    expect(secondGreater([1])).toEqual([-1]);
    expect(secondGreater([1, 2])).toEqual([-1, -1]);
  });

  it('matches a brute-force reference on 400 random arrays', () => {
    const rnd = mulberry32(2703);
    for (let t = 0; t < 400; t++) {
      const nums = randomArray(rnd, Math.floor(rnd() * 25), 0, 8);
      expect(secondGreater(nums)).toEqual(bruteSecond(nums));
    }
  });

  it('200,000 values run quickly', () => {
    const rnd = mulberry32(2704);
    const n = 200_000;
    // A long decreasing run followed by random values keeps both stacks busy.
    const nums = [...Array.from({ length: n / 2 }, (_, i) => n - i), ...randomArray(rnd, n / 2, 0, 2 * n)];
    const start = performance.now();
    const out = secondGreater(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out).toHaveLength(n);
  });
});
