import { describe, it, expect } from 'vitest';
import { longestIncreasingPath, longestIncreasingPathCells, type Cell } from '../src/index';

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

function randomGrid(rand: () => number, m: number, n: number, lo: number, hi: number): number[][] {
  return Array.from({ length: m }, () => Array.from({ length: n }, () => lo + Math.floor(rand() * (hi - lo + 1))));
}

// Brute force: plain DFS from every cell, no memo (small grids only).
function brute(matrix: number[][]): number {
  const m = matrix.length;
  const n = m ? matrix[0]!.length : 0;
  const dfs = (r: number, c: number): number => {
    let best = 1;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < m && nc >= 0 && nc < n && matrix[nr]![nc]! > matrix[r]![c]!) best = Math.max(best, 1 + dfs(nr, nc));
    }
    return best;
  };
  let best = 0;
  for (let r = 0; r < m; r++) for (let c = 0; c < n; c++) best = Math.max(best, dfs(r, c));
  return best;
}

// A grid whose values follow a snake (boustrophedon) order: one path through every cell.
function snake(m: number, n: number): number[][] {
  return Array.from({ length: m }, (_, r) =>
    Array.from({ length: n }, (_, c) => r * n + (r % 2 === 0 ? c : n - 1 - c)),
  );
}

function isValidPath(matrix: number[][], path: Cell[]): boolean {
  for (let k = 0; k < path.length; k++) {
    const [r, c] = path[k]!;
    if (matrix[r]?.[c] === undefined) return false;
    if (k > 0) {
      const [pr, pc] = path[k - 1]!;
      if (Math.abs(pr - r) + Math.abs(pc - c) !== 1) return false;
      if (!(matrix[r]![c]! > matrix[pr]![pc]!)) return false;
    }
  }
  return true;
}

describe('L1 · length of the longest increasing path', () => {
  it('solves the classic examples', () => {
    expect(longestIncreasingPath([[9, 9, 4], [6, 6, 8], [2, 1, 1]])).toBe(4); // 1 → 2 → 6 → 9
    expect(longestIncreasingPath([[3, 4, 5], [3, 2, 6], [2, 2, 1]])).toBe(4); // 3 → 4 → 5 → 6
  });

  it('empty grid gives 0, a single cell gives 1', () => {
    expect(longestIncreasingPath([])).toBe(0);
    expect(longestIncreasingPath([[]])).toBe(0);
    expect(longestIncreasingPath([[7]])).toBe(1);
  });

  it('equal values do not count as increasing', () => {
    expect(longestIncreasingPath([[5, 5], [5, 5]])).toBe(1);
    expect(longestIncreasingPath([[1, 2, 2, 3]])).toBe(2);
  });

  it('handles negative and very large values', () => {
    expect(longestIncreasingPath([[-3, -2, -1], [1e12, -5, 0]])).toBe(4); // -3 → -2 → -1 → 0
    expect(longestIncreasingPath([[-1e15, 1e15]])).toBe(2);
  });

  it('matches brute force on random small grids', () => {
    const rand = rng(127);
    for (let i = 0; i < 150; i++) {
      const m = 1 + Math.floor(rand() * 4);
      const n = 1 + Math.floor(rand() * 5);
      const grid = randomGrid(rand, m, n, -5, 9);
      expect(longestIncreasingPath(grid)).toBe(brute(grid));
    }
  });
});

describe('L2 · big grids, deep paths', () => {
  it('a 500 x 500 snake has one path through all 250,000 cells (no stack overflow)', () => {
    const start = performance.now();
    expect(longestIncreasingPath(snake(500, 500))).toBe(250_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('a 700 x 700 random grid in well under 1.5 s', () => {
    const grid = randomGrid(rng(1), 700, 700, 0, 1_000_000);
    const start = performance.now();
    const ans = longestIncreasingPath(grid);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(ans).toBeGreaterThan(5);
  });

  it('a constant 1000 x 1000 grid gives 1', () => {
    const grid = Array.from({ length: 1000 }, () => new Array<number>(1000).fill(3));
    expect(longestIncreasingPath(grid)).toBe(1);
  });

  it('one long row and one long column', () => {
    const row = [Array.from({ length: 100_000 }, (_, i) => i)];
    expect(longestIncreasingPath(row)).toBe(100_000);
    const col = Array.from({ length: 100_000 }, (_, i) => [100_000 - i]);
    expect(longestIncreasingPath(col)).toBe(100_000);
  });
});

describe('L3 · return the path itself', () => {
  it('returns the only longest path when it is unique', () => {
    expect(longestIncreasingPathCells([[9, 9, 4], [6, 6, 8], [2, 1, 1]])).toEqual([
      [2, 1],
      [2, 0],
      [1, 0],
      [0, 0],
    ]);
  });

  it('empty grid gives [], a single cell gives that cell', () => {
    expect(longestIncreasingPathCells([])).toEqual([]);
    expect(longestIncreasingPathCells([[5]])).toEqual([[0, 0]]);
  });

  it('random grids: the path is valid and as long as possible', () => {
    const rand = rng(33);
    for (let i = 0; i < 150; i++) {
      const m = 1 + Math.floor(rand() * 4);
      const n = 1 + Math.floor(rand() * 5);
      const grid = randomGrid(rand, m, n, 0, 6);
      const path = longestIncreasingPathCells(grid);
      expect(isValidPath(grid, path)).toBe(true);
      expect(path.length).toBe(brute(grid));
    }
  });

  it('reconstructs the 250,000-cell snake quickly', () => {
    const grid = snake(500, 500);
    const start = performance.now();
    const path = longestIncreasingPathCells(grid);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(path).toHaveLength(250_000);
    expect(path[0]).toEqual([0, 0]);
    expect(path[path.length - 1]).toEqual([499, 0]);
    expect(isValidPath(grid, path)).toBe(true);
  });
});
