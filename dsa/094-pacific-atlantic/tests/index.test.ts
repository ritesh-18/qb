import { describe, it, expect } from 'vitest';
import { pacificAtlantic, drainsToAll, type Edge } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomHeights(rand: () => number, rows: number, cols: number, maxH: number): number[][] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => Math.floor(rand() * (maxH + 1))));
}

// Brute-force reference: from every cell, search DOWNHILL and record which edges the water touches.
function bruteDrains(heights: number[][], oceans: Edge[][]): [number, number][] {
  const rows = heights.length;
  const cols = rows === 0 ? 0 : heights[0]!.length;
  const result: [number, number][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const touched = new Set<Edge>();
      const seen = new Set<number>([r * cols + c]);
      const stack: [number, number][] = [[r, c]];
      while (stack.length) {
        const [cr, cc] = stack.pop()!;
        if (cr === 0) touched.add('top');
        if (cr === rows - 1) touched.add('bottom');
        if (cc === 0) touched.add('left');
        if (cc === cols - 1) touched.add('right');
        for (const [nr, nc] of [[cr + 1, cc], [cr - 1, cc], [cr, cc + 1], [cr, cc - 1]] as const) {
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || seen.has(nr * cols + nc)) continue;
          if (heights[nr]![nc]! <= heights[cr]![cc]!) {
            seen.add(nr * cols + nc);
            stack.push([nr, nc]);
          }
        }
      }
      if (oceans.every((ocean) => ocean.some((e) => touched.has(e)))) result.push([r, c]);
    }
  }
  return result;
}

const PA: Edge[][] = [['top', 'left'], ['bottom', 'right']];

const EXAMPLE = [
  [1, 2, 2, 3, 5],
  [3, 2, 3, 4, 4],
  [2, 4, 5, 3, 1],
  [6, 7, 1, 4, 5],
  [5, 1, 1, 2, 4],
];

describe('L1 · cells that reach both oceans', () => {
  it('solves the example', () => {
    expect(pacificAtlantic(EXAMPLE)).toEqual([[0, 4], [1, 3], [1, 4], [2, 2], [3, 0], [3, 1], [4, 0]]);
  });

  it('returns [] for an empty grid', () => {
    expect(pacificAtlantic([])).toEqual([]);
    expect(pacificAtlantic([[]])).toEqual([]);
  });

  it('a single cell, row or column touches both oceans everywhere', () => {
    expect(pacificAtlantic([[7]])).toEqual([[0, 0]]);
    expect(pacificAtlantic([[3, 1, 2]])).toEqual([[0, 0], [0, 1], [0, 2]]);
    expect(pacificAtlantic([[1], [5], [2]])).toEqual([[0, 0], [1, 0], [2, 0]]);
  });

  it('water flows across equal heights', () => {
    expect(pacificAtlantic([[4, 4], [4, 4]])).toEqual([[0, 0], [0, 1], [1, 0], [1, 1]]);
  });

  it('a pit in the middle reaches neither ocean', () => {
    const grid = [
      [1, 1, 1],
      [1, 0, 1],
      [1, 1, 1],
    ];
    expect(pacificAtlantic(grid)).toEqual([[0, 0], [0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1], [2, 2]]);
  });

  it('matches a brute-force downhill search on 200 random grids', () => {
    const rand = mulberry32(94);
    for (let t = 0; t < 200; t++) {
      const grid = randomHeights(rand, 1 + Math.floor(rand() * 9), 1 + Math.floor(rand() * 9), Math.floor(rand() * 6));
      expect(pacificAtlantic(grid)).toEqual(bruteDrains(grid, PA));
    }
  });
});

describe('L2 · linear time on large grids', () => {
  it('a flat 500 x 500 grid returns every cell quickly', () => {
    const grid = Array.from({ length: 500 }, () => new Array<number>(500).fill(3));
    const start = performance.now();
    const cells = pacificAtlantic(grid);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(cells.length).toBe(250_000);
  });

  it('a 500 x 500 ramp rising to the bottom-right corner', () => {
    const grid = Array.from({ length: 500 }, (_, r) => Array.from({ length: 500 }, (_, c) => r + c));
    const start = performance.now();
    const cells = pacificAtlantic(grid);
    expect(performance.now() - start).toBeLessThan(1500);
    // Only cells on the bottom row or right column touch the Atlantic, and from there water can roll down to the Pacific.
    expect(cells.length).toBe(999);
    expect(cells[0]).toEqual([0, 499]);
  });

  it('handles large and negative heights', () => {
    const grid = [
      [-5, 1e9],
      [-1e9, 0],
    ];
    expect(pacificAtlantic(grid)).toEqual(bruteDrains(grid, PA));
  });

  it('matches the brute force on medium random grids', () => {
    const rand = mulberry32(2094);
    for (let t = 0; t < 4; t++) {
      const grid = randomHeights(rand, 30, 30, 10);
      expect(pacificAtlantic(grid)).toEqual(bruteDrains(grid, PA));
    }
  });
});

describe('L3 · any set of oceans', () => {
  it('reproduces pacificAtlantic with two oceans', () => {
    expect(drainsToAll(EXAMPLE, PA)).toEqual(pacificAtlantic(EXAMPLE));
  });

  it('one ocean on the left edge only', () => {
    const grid = [
      [1, 2, 3],
      [3, 2, 1],
    ];
    // (1, 2) is a pit next to the right edge: both of its neighbours are higher.
    expect(drainsToAll(grid, [['left']])).toEqual([[0, 0], [0, 1], [0, 2], [1, 0], [1, 1]]);
  });

  it('four oceans, one per edge', () => {
    const grid = [
      [1, 2, 1],
      [2, 3, 2],
      [1, 2, 1],
    ];
    // Only the central peak can run down to all four edges.
    expect(drainsToAll(grid, [['top'], ['bottom'], ['left'], ['right']])).toEqual([[1, 1]]);
  });

  it('rejects an empty list of oceans or an ocean with no edges', () => {
    expect(() => drainsToAll(EXAMPLE, [])).toThrow(RangeError);
    expect(() => drainsToAll(EXAMPLE, [['top'], []])).toThrow(RangeError);
  });

  it('matches the brute force for random oceans', () => {
    const rand = mulberry32(3094);
    const all: Edge[] = ['top', 'bottom', 'left', 'right'];
    for (let t = 0; t < 150; t++) {
      const grid = randomHeights(rand, 1 + Math.floor(rand() * 8), 1 + Math.floor(rand() * 8), 5);
      const oceans: Edge[][] = Array.from({ length: 1 + Math.floor(rand() * 4) }, () => {
        const ocean = all.filter(() => rand() < 0.4);
        return ocean.length ? ocean : [all[Math.floor(rand() * 4)]!];
      });
      expect(drainsToAll(grid, oceans)).toEqual(bruteDrains(grid, oceans));
    }
  });
});
