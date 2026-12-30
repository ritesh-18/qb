import { describe, it, expect } from 'vitest';
import { maxAreaOfIsland, largestIslandWithOneFlip } from '../src/index';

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

// Brute-force reference: recursive flood fill on a copy.
function bruteMaxArea(grid: number[][]): number {
  const g = grid.map((row) => [...row]);
  const fill = (r: number, c: number): number => {
    if (r < 0 || r >= g.length || c < 0 || c >= g[0]!.length || g[r]![c] !== 1) return 0;
    g[r]![c] = 0;
    return 1 + fill(r + 1, c) + fill(r - 1, c) + fill(r, c + 1) + fill(r, c - 1);
  };
  let best = 0;
  for (let r = 0; r < g.length; r++) for (let c = 0; c < g[r]!.length; c++) best = Math.max(best, fill(r, c));
  return best;
}

// Brute-force reference for L3: try every flip and recompute.
function bruteOneFlip(grid: number[][]): number {
  let best = bruteMaxArea(grid);
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r]!.length; c++) {
      if (grid[r]![c] === 1) continue;
      const g = grid.map((row) => [...row]);
      g[r]![c] = 1;
      best = Math.max(best, bruteMaxArea(g));
    }
  }
  return best;
}

const EXAMPLE = [
  [0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0],
  [0, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0],
  [0, 1, 0, 0, 1, 1, 0, 0, 1, 1, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
];

describe('L1 · largest island', () => {
  it('finds the largest island in the example', () => {
    expect(maxAreaOfIsland(EXAMPLE)).toBe(6);
  });

  it('returns 0 when there is no land', () => {
    expect(maxAreaOfIsland([])).toBe(0);
    expect(maxAreaOfIsland([[]])).toBe(0);
    expect(maxAreaOfIsland([[0, 0, 0]])).toBe(0);
  });

  it('handles a single cell and all-land grids', () => {
    expect(maxAreaOfIsland([[1]])).toBe(1);
    expect(maxAreaOfIsland([[1, 1], [1, 1], [1, 1]])).toBe(6);
  });

  it('does not join diagonal cells', () => {
    expect(maxAreaOfIsland([[1, 0], [0, 1]])).toBe(1);
  });

  it('does not change the input grid', () => {
    const grid = EXAMPLE.map((r) => [...r]);
    maxAreaOfIsland(grid);
    expect(grid).toEqual(EXAMPLE);
  });

  it('matches a brute-force flood fill on 300 random grids', () => {
    const rand = mulberry32(93);
    for (let t = 0; t < 300; t++) {
      const grid = randomGrid(rand, 1 + Math.floor(rand() * 12), 1 + Math.floor(rand() * 12), rand());
      expect(maxAreaOfIsland(grid)).toBe(bruteMaxArea(grid));
    }
  });
});

describe('L2 · big maps without a stack overflow', () => {
  it('a 1000 x 1000 grid of land has area 1,000,000', () => {
    const grid = Array.from({ length: 1000 }, () => new Array<number>(1000).fill(1));
    const start = performance.now();
    expect(maxAreaOfIsland(grid)).toBe(1_000_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('measures a deep snake-shaped island', () => {
    const n = 1000;
    const grid = Array.from({ length: n }, (_, r) => {
      if (r % 2 === 0) return new Array<number>(n).fill(1);
      const row = new Array<number>(n).fill(0);
      row[r % 4 === 1 ? n - 1 : 0] = 1;
      return row;
    });
    const start = performance.now();
    expect(maxAreaOfIsland(grid)).toBe(500 * n + 500);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('a checkerboard has largest area 1', () => {
    const grid = Array.from({ length: 800 }, (_, r) => Array.from({ length: 800 }, (_, c) => (r + c) % 2));
    expect(maxAreaOfIsland(grid)).toBe(1);
  });

  it('matches the brute force on medium random grids', () => {
    const rand = mulberry32(2093);
    for (let t = 0; t < 5; t++) {
      const grid = randomGrid(rand, 60, 60, 0.55);
      expect(maxAreaOfIsland(grid)).toBe(bruteMaxArea(grid));
    }
  });
});

describe('L3 · flip at most one water cell', () => {
  it('joins two islands through one water cell', () => {
    expect(largestIslandWithOneFlip([[1, 0], [0, 1]])).toBe(3);
    expect(largestIslandWithOneFlip([[1, 1, 0, 1, 1]])).toBe(5);
  });

  it('returns the full size when the grid is all land, and 1 when it is all water', () => {
    expect(largestIslandWithOneFlip([[1, 1], [1, 1]])).toBe(4);
    expect(largestIslandWithOneFlip([[0, 0], [0, 0]])).toBe(1);
    expect(largestIslandWithOneFlip([])).toBe(0);
  });

  it('counts an island once when it touches the water cell from two sides', () => {
    const grid = [
      [1, 1, 1],
      [1, 0, 1],
      [0, 0, 0],
    ];
    expect(largestIslandWithOneFlip(grid)).toBe(6);
  });

  it('joins up to four islands', () => {
    const grid = [
      [0, 1, 0],
      [1, 0, 1],
      [0, 1, 0],
    ];
    expect(largestIslandWithOneFlip(grid)).toBe(5);
  });

  it('matches trying every flip on random grids', () => {
    const rand = mulberry32(3093);
    for (let t = 0; t < 150; t++) {
      const grid = randomGrid(rand, 1 + Math.floor(rand() * 8), 1 + Math.floor(rand() * 8), rand());
      expect(largestIslandWithOneFlip(grid)).toBe(bruteOneFlip(grid));
    }
  });

  it('runs in linear time on a 700 x 700 grid', () => {
    const rand = mulberry32(4093);
    const grid = randomGrid(rand, 700, 700, 0.5);
    const start = performance.now();
    const best = largestIslandWithOneFlip(grid);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(best).toBeGreaterThan(maxAreaOfIsland(grid));
  });
});
