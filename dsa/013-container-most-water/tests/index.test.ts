import { describe, it, expect } from 'vitest';
import { maxArea, maxAreaPair, maxAreaPositioned } from '../src/index';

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

// Brute-force reference: check every pair. `xs` defaults to 0, 1, 2, ...
function bruteMaxArea(heights: number[], xs: number[] = heights.map((_, i) => i)): number {
  let best = 0;
  for (let i = 0; i < heights.length; i++)
    for (let j = i + 1; j < heights.length; j++)
      best = Math.max(best, Math.min(heights[i]!, heights[j]!) * (xs[j]! - xs[i]!));
  return best;
}

describe('L1 · the largest area', () => {
  it('solves the classic example', () => {
    expect(maxArea([1, 8, 6, 2, 5, 4, 8, 3, 7])).toBe(49);
  });

  it('returns 0 for fewer than 2 lines, and handles 2 lines', () => {
    expect(maxArea([])).toBe(0);
    expect(maxArea([5])).toBe(0);
    expect(maxArea([1, 1])).toBe(1);
    expect(maxArea([0, 9])).toBe(0);
  });

  it('handles all-equal and monotonic heights', () => {
    expect(maxArea([4, 4, 4, 4])).toBe(12);
    expect(maxArea([1, 2, 3, 4, 5])).toBe(6); // 2 × 3 or 3 × 2
    expect(maxArea([5, 4, 3, 2, 1])).toBe(6);
  });

  it('ignores tall lines in the middle', () => {
    expect(maxArea([2, 100, 100, 2])).toBe(100);
    expect(maxArea([3, 1, 1, 1, 1, 3])).toBe(15);
  });

  it('matches a brute-force reference on random inputs', () => {
    const rand = mulberry32(13);
    for (let t = 0; t < 500; t++) {
      const h = randomInts(rand, Math.floor(rand() * 20), 0, 15);
      expect(maxArea(h)).toBe(bruteMaxArea(h));
    }
  });
});

describe('L2 · O(n) on 200,000 lines', () => {
  const N = 200_000;

  it('random heights', () => {
    const h = randomInts(mulberry32(130), N, 0, 1_000_000);
    const start = performance.now();
    const got = maxArea(h);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toBeGreaterThan(0);
  });

  it('strictly increasing heights', () => {
    const h = Array.from({ length: N }, (_, i) => i + 1);
    const start = performance.now();
    // min(h[i], h[j]) * (j - i) = (i + 1)(j - i) is largest with j = N - 1, i ≈ N / 2.
    const got = maxArea(h);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toBe(10_000_000_000);
  });

  it('all-equal heights', () => {
    const h = new Array<number>(N).fill(7);
    const start = performance.now();
    expect(maxArea(h)).toBe(7 * (N - 1));
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('a valley: tall walls at both ends', () => {
    const h = Array.from({ length: N }, (_, i) => Math.abs(N / 2 - i));
    const start = performance.now();
    expect(maxArea(h)).toBe((N / 2 - 1) * (N - 1));
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · the pair, and uneven spacing', () => {
  it('maxAreaPair returns a valid optimal pair', () => {
    expect(maxAreaPair([1, 8, 6, 2, 5, 4, 8, 3, 7])).toEqual([1, 8]);
    expect(maxAreaPair([1])).toBeNull();
    expect(maxAreaPair([])).toBeNull();
    expect(maxAreaPair([0, 0])).toEqual([0, 1]);
  });

  it('maxAreaPair matches the brute-force area on random inputs', () => {
    const rand = mulberry32(131);
    for (let t = 0; t < 300; t++) {
      const h = randomInts(rand, 2 + Math.floor(rand() * 15), 0, 12);
      const pair = maxAreaPair(h);
      expect(pair).not.toBeNull();
      const [i, j] = pair!;
      expect(i).toBeLessThan(j);
      expect(Math.min(h[i]!, h[j]!) * (j - i)).toBe(bruteMaxArea(h));
    }
  });

  it('maxAreaPositioned uses x-coordinates for the width', () => {
    expect(maxAreaPositioned([0, 1, 10], [5, 5, 1])).toBe(10);
    expect(maxAreaPositioned([0, 1, 10], [5, 5, 5])).toBe(50);
    expect(maxAreaPositioned([3], [9])).toBe(0);
    expect(maxAreaPositioned([], [])).toBe(0);
  });

  it('maxAreaPositioned validates its input', () => {
    expect(() => maxAreaPositioned([0, 1], [1])).toThrow(RangeError);
    expect(() => maxAreaPositioned([0, 2, 2], [1, 1, 1])).toThrow(RangeError);
    expect(() => maxAreaPositioned([5, 3], [1, 1])).toThrow(RangeError);
  });

  it('maxAreaPositioned matches a brute-force reference', () => {
    const rand = mulberry32(132);
    for (let t = 0; t < 300; t++) {
      const n = Math.floor(rand() * 15);
      const xs: number[] = [];
      let x = -20;
      for (let i = 0; i < n; i++) xs.push((x += 1 + Math.floor(rand() * 10)));
      const h = randomInts(rand, n, 0, 20);
      expect(maxAreaPositioned(xs, h)).toBe(bruteMaxArea(h, xs));
    }
  });
});
