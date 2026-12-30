import { describe, it, expect } from 'vitest';
import { largestRectangleArea, maximalRectangle } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute force: try every left edge, extend right while tracking the minimum height. O(n²).
function bruteHistogram(h: number[]): number {
  let best = 0;
  for (let i = 0; i < h.length; i++) {
    let min = Infinity;
    for (let j = i; j < h.length; j++) {
      min = Math.min(min, h[j]!);
      best = Math.max(best, min * (j - i + 1));
    }
  }
  return best;
}

// Brute force for grids: check every rectangle with a 2D prefix sum. O(r²c²).
function bruteGrid(g: number[][]): number {
  const r = g.length;
  const c = r === 0 ? 0 : g[0]!.length;
  const pre = Array.from({ length: r + 1 }, () => new Array<number>(c + 1).fill(0));
  for (let i = 0; i < r; i++)
    for (let j = 0; j < c; j++) pre[i + 1]![j + 1] = g[i]![j]! + pre[i]![j + 1]! + pre[i + 1]![j]! - pre[i]![j]!;
  let best = 0;
  for (let a = 0; a < r; a++)
    for (let b = a; b < r; b++)
      for (let x = 0; x < c; x++)
        for (let y = x; y < c; y++) {
          const area = (b - a + 1) * (y - x + 1);
          const ones = pre[b + 1]![y + 1]! - pre[a]![y + 1]! - pre[b + 1]![x]! + pre[a]![x]!;
          if (ones === area) best = Math.max(best, area);
        }
  return best;
}

describe('L1 · largest rectangle', () => {
  it('solves the standard examples', () => {
    expect(largestRectangleArea([2, 1, 5, 6, 2, 3])).toBe(10);
    expect(largestRectangleArea([2, 4])).toBe(4);
  });

  it('handles empty input, one bar and zeros', () => {
    expect(largestRectangleArea([])).toBe(0);
    expect(largestRectangleArea([7])).toBe(7);
    expect(largestRectangleArea([0, 0, 0])).toBe(0);
    expect(largestRectangleArea([0, 3, 0])).toBe(3);
  });

  it('handles all-equal, increasing and decreasing bars', () => {
    expect(largestRectangleArea([4, 4, 4, 4])).toBe(16);
    expect(largestRectangleArea([1, 2, 3, 4, 5])).toBe(9);
    expect(largestRectangleArea([5, 4, 3, 2, 1])).toBe(9);
  });

  it('matches a brute-force reference on 400 random histograms', () => {
    const rnd = mulberry32(26);
    for (let t = 0; t < 400; t++) {
      const n = Math.floor(rnd() * 30);
      const h = Array.from({ length: n }, () => Math.floor(rnd() * 8));
      expect(largestRectangleArea(h)).toBe(bruteHistogram(h));
    }
  });
});

describe('L2 · O(n) with a monotonic stack', () => {
  it('200,000 equal bars run quickly', () => {
    const h = new Array<number>(200_000).fill(3);
    const start = performance.now();
    expect(largestRectangleArea(h)).toBe(600_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('200,000 increasing bars run quickly', () => {
    const n = 200_000;
    const h = Array.from({ length: n }, (_, i) => i + 1);
    const start = performance.now();
    // Best is height k with width n - k + 1, maximised at k = (n + 1) / 2.
    expect(largestRectangleArea(h)).toBe(100_000 * 100_001);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('200,000 random bars run quickly, and the area is at least the tallest bar', () => {
    const rnd = mulberry32(2602);
    const h = Array.from({ length: 200_000 }, () => Math.floor(rnd() * 1e6));
    const start = performance.now();
    const area = largestRectangleArea(h);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(area).toBeGreaterThanOrEqual(h.reduce((a, b) => Math.max(a, b), 0));
  });

  it('handles very tall bars without losing precision', () => {
    expect(largestRectangleArea([1e9, 1e9, 1e9])).toBe(3e9);
  });
});

describe('L3 · maximal rectangle of 1s in a grid', () => {
  it('solves the standard example', () => {
    const g = [
      [1, 0, 1, 0, 0],
      [1, 0, 1, 1, 1],
      [1, 1, 1, 1, 1],
      [1, 0, 0, 1, 0],
    ];
    expect(maximalRectangle(g)).toBe(6);
  });

  it('handles empty, all-zero and all-one grids', () => {
    expect(maximalRectangle([])).toBe(0);
    expect(maximalRectangle([[0, 0], [0, 0]])).toBe(0);
    expect(maximalRectangle([[1, 1, 1], [1, 1, 1]])).toBe(6);
    expect(maximalRectangle([[1]])).toBe(1);
  });

  it('throws RangeError for ragged grids', () => {
    expect(() => maximalRectangle([[1, 1], [1]])).toThrow(RangeError);
  });

  it('matches a brute-force reference on 200 random grids', () => {
    const rnd = mulberry32(2603);
    for (let t = 0; t < 200; t++) {
      const r = 1 + Math.floor(rnd() * 7);
      const c = 1 + Math.floor(rnd() * 7);
      const g = Array.from({ length: r }, () => Array.from({ length: c }, () => (rnd() < 0.65 ? 1 : 0)));
      expect(maximalRectangle(g)).toBe(bruteGrid(g));
    }
  });

  it('a 400 x 400 grid runs quickly', () => {
    const rnd = mulberry32(2604);
    const g = Array.from({ length: 400 }, () => Array.from({ length: 400 }, () => (rnd() < 0.9 ? 1 : 0)));
    const start = performance.now();
    expect(maximalRectangle(g)).toBeGreaterThan(0);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
