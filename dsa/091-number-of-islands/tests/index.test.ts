import { describe, it, expect } from 'vitest';
import { numIslands, numIslandsII } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomGrid(rand: () => number, rows: number, cols: number, landChance: number): number[][] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => (rand() < landChance ? 1 : 0)));
}

// Brute-force reference: simple recursive flood fill on a copy. Fine for small grids.
function bruteCount(grid: number[][]): number {
  const g = grid.map((row) => [...row]);
  const fill = (r: number, c: number): void => {
    if (r < 0 || r >= g.length || c < 0 || c >= g[0]!.length || g[r]![c] !== 1) return;
    g[r]![c] = 0;
    fill(r + 1, c);
    fill(r - 1, c);
    fill(r, c + 1);
    fill(r, c - 1);
  };
  let n = 0;
  for (let r = 0; r < g.length; r++) {
    for (let c = 0; c < g[r]!.length; c++) {
      if (g[r]![c] === 1) {
        n++;
        fill(r, c);
      }
    }
  }
  return n;
}

describe('L1 · count the islands', () => {
  it('counts the islands in the example', () => {
    const grid = [
      [1, 1, 0, 0, 0],
      [1, 1, 0, 0, 0],
      [0, 0, 1, 0, 0],
      [0, 0, 0, 1, 1],
    ];
    expect(numIslands(grid)).toBe(3);
  });

  it('returns 0 for empty grids and all-water grids', () => {
    expect(numIslands([])).toBe(0);
    expect(numIslands([[]])).toBe(0);
    expect(numIslands([[0, 0], [0, 0]])).toBe(0);
  });

  it('handles a single cell, a single row and a single column', () => {
    expect(numIslands([[1]])).toBe(1);
    expect(numIslands([[1, 0, 1, 1, 0, 1]])).toBe(3);
    expect(numIslands([[1], [1], [0], [1]])).toBe(2);
  });

  it('does not join diagonal neighbours', () => {
    expect(numIslands([[1, 0, 1], [0, 1, 0], [1, 0, 1]])).toBe(5);
  });

  it('finds U-shaped islands that a row-by-row scan meets twice', () => {
    const grid = [
      [1, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
    ];
    expect(numIslands(grid)).toBe(1);
  });

  it('does not change the input grid', () => {
    const grid = [[1, 1, 0], [0, 1, 0], [1, 0, 1]];
    const copy = grid.map((r) => [...r]);
    numIslands(grid);
    expect(grid).toEqual(copy);
  });

  it('matches a brute-force flood fill on 300 random grids', () => {
    const rand = mulberry32(91);
    for (let t = 0; t < 300; t++) {
      const grid = randomGrid(rand, 1 + Math.floor(rand() * 12), 1 + Math.floor(rand() * 12), rand());
      expect(numIslands(grid)).toBe(bruteCount(grid));
    }
  });
});

describe('L2 · big maps without a stack overflow', () => {
  it('a 1000 x 1000 grid of land is one island', () => {
    const grid = Array.from({ length: 1000 }, () => new Array<number>(1000).fill(1));
    const start = performance.now();
    expect(numIslands(grid)).toBe(1);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('a snake that winds through every row is one island (deep search)', () => {
    const n = 1000;
    const grid = Array.from({ length: n }, (_, r) => {
      if (r % 2 === 0) return new Array<number>(n).fill(1);
      const row = new Array<number>(n).fill(0);
      row[r % 4 === 1 ? n - 1 : 0] = 1;
      return row;
    });
    const start = performance.now();
    expect(numIslands(grid)).toBe(1);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('a 1000 x 1000 checkerboard has 500,000 islands', () => {
    const grid = Array.from({ length: 1000 }, (_, r) => Array.from({ length: 1000 }, (_, c) => ((r + c) % 2 === 0 ? 1 : 0)));
    const start = performance.now();
    expect(numIslands(grid)).toBe(500_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('matches the brute force on medium random grids', () => {
    const rand = mulberry32(2091);
    for (let t = 0; t < 5; t++) {
      const grid = randomGrid(rand, 60, 60, 0.45);
      expect(numIslands(grid)).toBe(bruteCount(grid));
    }
  });
});

describe('L3 · islands appear one at a time', () => {
  it('tracks merges in the example', () => {
    expect(numIslandsII(3, 3, [[0, 0], [0, 1], [1, 2], [2, 1], [1, 1]])).toEqual([1, 1, 2, 3, 1]);
  });

  it('ignores a cell that is already land', () => {
    expect(numIslandsII(2, 2, [[0, 0], [0, 0], [1, 1], [1, 1]])).toEqual([1, 1, 2, 2]);
  });

  it('one cell can merge four islands', () => {
    expect(numIslandsII(3, 3, [[0, 1], [1, 0], [1, 2], [2, 1], [1, 1]])).toEqual([1, 2, 3, 4, 1]);
  });

  it('returns an empty list for no positions and rejects cells outside the grid', () => {
    expect(numIslandsII(5, 5, [])).toEqual([]);
    expect(() => numIslandsII(2, 3, [[2, 0]])).toThrow(RangeError);
    expect(() => numIslandsII(2, 3, [[0, -1]])).toThrow(RangeError);
  });

  it('matches recounting the grid after every addition', () => {
    const rand = mulberry32(3091);
    for (let t = 0; t < 60; t++) {
      const rows = 1 + Math.floor(rand() * 7);
      const cols = 1 + Math.floor(rand() * 7);
      const positions: [number, number][] = Array.from({ length: Math.floor(rand() * 40) }, () => [
        Math.floor(rand() * rows),
        Math.floor(rand() * cols),
      ]);
      const grid = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
      const expected = positions.map(([r, c]) => {
        grid[r]![c] = 1;
        return bruteCount(grid);
      });
      expect(numIslandsII(rows, cols, positions)).toEqual(expected);
    }
  });

  it('handles 90,000 additions on a 300 x 300 grid quickly', () => {
    const rand = mulberry32(4091);
    const positions: [number, number][] = [];
    for (let r = 0; r < 300; r++) for (let c = 0; c < 300; c++) positions.push([r, c]);
    for (let i = positions.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [positions[i], positions[j]] = [positions[j]!, positions[i]!];
    }
    const start = performance.now();
    const counts = numIslandsII(300, 300, positions);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(counts.length).toBe(90_000);
    expect(counts[counts.length - 1]).toBe(1);
  });
});
