import { describe, it, expect } from 'vitest';
import { trap, trapRainWater2D } from '../src/index';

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

// Brute-force reference: for each bar, scan both sides for the tallest bar.
function bruteTrap(h: number[]): number {
  let water = 0;
  for (let i = 0; i < h.length; i++) {
    let left = 0;
    let right = 0;
    for (let k = 0; k <= i; k++) left = Math.max(left, h[k]!);
    for (let k = i; k < h.length; k++) right = Math.max(right, h[k]!);
    water += Math.min(left, right) - h[i]!;
  }
  return water;
}

// Brute-force 2D reference: start every inner cell at +Infinity and keep lowering
// each level to max(height, lowest neighbour level) until nothing changes.
function bruteTrap2D(g: number[][]): number {
  const R = g.length;
  const C = R ? g[0]!.length : 0;
  const level = g.map((row, r) => row.map((h, c) => (r === 0 || c === 0 || r === R - 1 || c === C - 1 ? h : Infinity)));
  let changed = true;
  while (changed) {
    changed = false;
    for (let r = 1; r < R - 1; r++)
      for (let c = 1; c < C - 1; c++) {
        const lowest = Math.min(level[r - 1]![c]!, level[r + 1]![c]!, level[r]![c - 1]!, level[r]![c + 1]!);
        const next = Math.max(g[r]![c]!, lowest);
        if (next < level[r]![c]!) {
          level[r]![c] = next;
          changed = true;
        }
      }
  }
  let water = 0;
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) water += level[r]![c]! - g[r]![c]!;
  return water;
}

describe('L1 · total trapped water', () => {
  it('solves the classic examples', () => {
    expect(trap([0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1])).toBe(6);
    expect(trap([4, 2, 0, 3, 2, 5])).toBe(9);
  });

  it('holds nothing with fewer than 3 bars, or a monotonic profile', () => {
    expect(trap([])).toBe(0);
    expect(trap([5])).toBe(0);
    expect(trap([5, 1])).toBe(0);
    expect(trap([3, 2, 1])).toBe(0);
    expect(trap([1, 2, 3, 4])).toBe(0);
  });

  it('handles flat tops, plateaus and all-equal heights', () => {
    expect(trap([2, 2, 2, 2])).toBe(0);
    expect(trap([3, 0, 0, 3])).toBe(6);
    expect(trap([5, 0, 5, 0, 5])).toBe(10);
    expect(trap([2, 0, 2, 2, 0, 1])).toBe(3);
  });

  it('matches a brute-force reference on random inputs', () => {
    const rand = mulberry32(14);
    for (let t = 0; t < 500; t++) {
      const h = randomInts(rand, Math.floor(rand() * 25), 0, 10);
      expect(trap(h)).toBe(bruteTrap(h));
    }
  });
});

describe('L2 · O(n) on 200,000 bars', () => {
  const N = 200_000;

  it('random heights', () => {
    const h = randomInts(mulberry32(140), N, 0, 1_000_000);
    const start = performance.now();
    const got = trap(h);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toBeGreaterThan(0);
  });

  it('a deep valley with large heights', () => {
    const h = new Array<number>(N).fill(0);
    h[0] = 1_000_000_000;
    h[N - 1] = 1_000_000_000;
    const start = performance.now();
    expect(trap(h)).toBe(1_000_000_000 * (N - 2));
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('a single mountain holds nothing', () => {
    const h = Array.from({ length: N }, (_, i) => Math.min(i, N - 1 - i));
    const start = performance.now();
    expect(trap(h)).toBe(0);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('a sawtooth with a known answer', () => {
    // Pattern 3,0,1,0 repeated, then a final 3: every 4-bar block holds 3 + 2 + 3 = 8.
    const h: number[] = [];
    for (let b = 0; b < N / 4; b++) h.push(3, 0, 1, 0);
    h.push(3);
    const start = performance.now();
    expect(trap(h)).toBe((N / 4) * 8);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · 2D height map', () => {
  it('solves the classic examples', () => {
    expect(
      trapRainWater2D([
        [1, 4, 3, 1, 3, 2],
        [3, 2, 1, 3, 2, 4],
        [2, 3, 3, 2, 3, 1],
      ]),
    ).toBe(4);
    expect(
      trapRainWater2D([
        [3, 3, 3, 3, 3],
        [3, 2, 2, 2, 3],
        [3, 2, 1, 2, 3],
        [3, 2, 2, 2, 3],
        [3, 3, 3, 3, 3],
      ]),
    ).toBe(10);
  });

  it('returns 0 for empty, thin or leaky grids', () => {
    expect(trapRainWater2D([])).toBe(0);
    expect(trapRainWater2D([[]])).toBe(0);
    expect(trapRainWater2D([[1, 0, 1]])).toBe(0);
    expect(
      trapRainWater2D([
        [5, 5, 5],
        [5, 0, 0],
        [5, 5, 5],
      ]),
    ).toBe(0);
  });

  it('rejects rows of different lengths', () => {
    expect(() => trapRainWater2D([[1, 2, 3], [1, 2]])).toThrow(RangeError);
  });

  it('matches a brute-force reference on random grids', () => {
    const rand = mulberry32(141);
    for (let t = 0; t < 200; t++) {
      const R = 1 + Math.floor(rand() * 7);
      const C = 1 + Math.floor(rand() * 7);
      const g = Array.from({ length: R }, () => randomInts(rand, C, 0, 9));
      expect(trapRainWater2D(g)).toBe(bruteTrap2D(g));
    }
  });

  it('handles a 300 × 300 grid quickly', () => {
    const rand = mulberry32(142);
    const g = Array.from({ length: 300 }, () => randomInts(rand, 300, 0, 1000));
    // A tall rim guarantees plenty of water.
    for (let i = 0; i < 300; i++) {
      g[0]![i] = g[299]![i] = g[i]![0] = g[i]![299] = 2000;
    }
    const start = performance.now();
    const got = trapRainWater2D(g);
    expect(performance.now() - start).toBeLessThan(1500);
    let inner = 0;
    for (let r = 1; r < 299; r++) for (let c = 1; c < 299; c++) inner += 2000 - g[r]![c]!;
    expect(got).toBe(inner);
  });
});
