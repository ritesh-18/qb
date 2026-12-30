import { describe, it, expect } from 'vitest';
import { uniquePaths, uniquePathsWithObstacles, minPathSum, MOD } from '../src/index';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute force: walk every path. Only usable on tiny grids.
function bruteCount(grid: number[][]): number {
  const m = grid.length;
  const n = m ? grid[0]!.length : 0;
  if (!m || !n) return 0;
  const go = (r: number, c: number): number => {
    if (r >= m || c >= n || grid[r]![c] === 1) return 0;
    if (r === m - 1 && c === n - 1) return 1;
    return go(r + 1, c) + go(r, c + 1);
  };
  return go(0, 0);
}

// Brute force: every path's sum and move string; keep the best (smallest sum, then smallest string).
function bruteMin(grid: number[][]): { sum: number; path: string } {
  const m = grid.length;
  const n = grid[0]!.length;
  let best: { sum: number; path: string } | null = null;
  const go = (r: number, c: number, sum: number, path: string) => {
    sum += grid[r]![c]!;
    if (r === m - 1 && c === n - 1) {
      if (!best || sum < best.sum || (sum === best.sum && path < best.path)) best = { sum, path };
      return;
    }
    if (r + 1 < m) go(r + 1, c, sum, path + 'D');
    if (c + 1 < n) go(r, c + 1, sum, path + 'R');
  };
  go(0, 0, 0, '');
  return best!;
}

function binomMod(n: number, k: number): number {
  const p = BigInt(MOD);
  let num = 1n;
  let den = 1n;
  for (let i = 0; i < k; i++) {
    num = (num * BigInt(n - i)) % p;
    den = (den * BigInt(i + 1)) % p;
  }
  let inv = 1n;
  let base = den;
  let e = p - 2n;
  while (e > 0n) {
    if (e & 1n) inv = (inv * base) % p;
    base = (base * base) % p;
    e >>= 1n;
  }
  return Number((num * inv) % p);
}

describe('L1 · count paths in an empty grid', () => {
  it('handles the small textbook cases', () => {
    expect(uniquePaths(3, 7)).toBe(28);
    expect(uniquePaths(3, 2)).toBe(3);
    expect(uniquePaths(2, 2)).toBe(2);
  });

  it('a single row or column has exactly one path', () => {
    expect(uniquePaths(1, 1)).toBe(1);
    expect(uniquePaths(1, 50)).toBe(1);
    expect(uniquePaths(80, 1)).toBe(1);
  });

  it('is symmetric and matches brute force on random small grids', () => {
    const rand = rng(121);
    for (let i = 0; i < 40; i++) {
      const m = 1 + Math.floor(rand() * 9);
      const n = 1 + Math.floor(rand() * 9);
      const empty = Array.from({ length: m }, () => new Array<number>(n).fill(0));
      expect(uniquePaths(m, n)).toBe(bruteCount(empty));
      expect(uniquePaths(n, m)).toBe(uniquePaths(m, n));
    }
  });

  it('handles the largest answer that still fits the constraint', () => {
    expect(uniquePaths(17, 18)).toBe(1166803110); // C(33, 16)
    expect(uniquePaths(10, 10)).toBe(48620);
  });

  it('rejects sizes below 1 and non-integers', () => {
    expect(() => uniquePaths(0, 5)).toThrow(RangeError);
    expect(() => uniquePaths(3, -1)).toThrow(RangeError);
    expect(() => uniquePaths(2.5, 3)).toThrow(RangeError);
  });
});

describe('L2 · obstacles, modulo, O(columns) space', () => {
  it('routes around a single obstacle', () => {
    expect(
      uniquePathsWithObstacles([
        [0, 0, 0],
        [0, 1, 0],
        [0, 0, 0],
      ]),
    ).toBe(2);
    expect(uniquePathsWithObstacles([[0, 1], [0, 0]])).toBe(1);
  });

  it('returns 0 when the start or the end is blocked, or the grid is empty', () => {
    expect(uniquePathsWithObstacles([[1, 0], [0, 0]])).toBe(0);
    expect(uniquePathsWithObstacles([[0, 0], [0, 1]])).toBe(0);
    expect(uniquePathsWithObstacles([[1]])).toBe(0);
    expect(uniquePathsWithObstacles([[0]])).toBe(1);
    expect(uniquePathsWithObstacles([])).toBe(0);
    expect(uniquePathsWithObstacles([[]])).toBe(0);
  });

  it('a wall in the first row blocks everything to its right', () => {
    expect(uniquePathsWithObstacles([[0, 1, 0, 0]])).toBe(0);
    expect(uniquePathsWithObstacles([[0, 0, 1, 0], [0, 0, 0, 0]])).toBe(2);
  });

  it('matches brute force on random small grids', () => {
    const rand = rng(7);
    for (let i = 0; i < 150; i++) {
      const m = 1 + Math.floor(rand() * 7);
      const n = 1 + Math.floor(rand() * 7);
      const grid = Array.from({ length: m }, () => Array.from({ length: n }, () => (rand() < 0.2 ? 1 : 0)));
      expect(uniquePathsWithObstacles(grid)).toBe(bruteCount(grid));
    }
  });

  it('1000 x 1000 open grid equals C(1998, 999) mod 1e9+7, quickly', () => {
    const grid = Array.from({ length: 1000 }, () => new Array<number>(1000).fill(0));
    const start = performance.now();
    const got = uniquePathsWithObstacles(grid);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toBe(binomMod(1998, 999));
  });
});

describe('L3 · cheapest path with the moves', () => {
  it('finds the classic minimum path', () => {
    const res = minPathSum([
      [1, 3, 1],
      [1, 5, 1],
      [4, 2, 1],
    ]);
    expect(res.sum).toBe(7);
    expect(res.path).toBe('RRDD');
  });

  it('a 1 x 1 grid has an empty path', () => {
    expect(minPathSum([[42]])).toEqual({ sum: 42, path: '' });
    expect(minPathSum([[1, 2, 3]])).toEqual({ sum: 6, path: 'RR' });
    expect(minPathSum([[1], [2], [3]])).toEqual({ sum: 6, path: 'DD' });
  });

  it('breaks ties by preferring D over R', () => {
    const zeros = Array.from({ length: 3 }, () => [0, 0, 0]);
    expect(minPathSum(zeros)).toEqual({ sum: 0, path: 'DDRR' });
  });

  it('handles negative values', () => {
    expect(minPathSum([[0, -5], [-1, 0]])).toEqual({ sum: -5, path: 'RD' });
  });

  it('matches brute force on random grids, including negatives', () => {
    const rand = rng(99);
    for (let i = 0; i < 120; i++) {
      const m = 1 + Math.floor(rand() * 6);
      const n = 1 + Math.floor(rand() * 6);
      const grid = Array.from({ length: m }, () => Array.from({ length: n }, () => Math.floor(rand() * 7) - 2));
      expect(minPathSum(grid)).toEqual(bruteMin(grid));
    }
  });

  it('rejects an empty grid', () => {
    expect(() => minPathSum([])).toThrow(RangeError);
    expect(() => minPathSum([[]])).toThrow(RangeError);
  });
});
