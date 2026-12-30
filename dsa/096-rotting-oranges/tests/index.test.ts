import { describe, it, expect } from 'vitest';
import { orangesRotting, rotTimeline } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomGrid(rand: () => number, rows: number, cols: number): number[][] {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => {
      const x = rand();
      return x < 0.2 ? 0 : x < 0.9 ? 1 : 2;
    }),
  );
}

// Brute-force reference: simulate minute by minute, scanning the whole grid each minute.
function bruteSimulate(grid: number[][], diagonal = false): { minutes: number; time: number[][] } {
  const g = grid.map((r) => [...r]);
  const time: number[][] = g.map((row) => row.map((v) => (v === 2 ? 0 : -1)));
  const dirs = diagonal
    ? [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]
    : [[-1, 0], [1, 0], [0, -1], [0, 1]];
  let minute = 0;
  for (;;) {
    const toRot: [number, number][] = [];
    for (let r = 0; r < g.length; r++) {
      for (let c = 0; c < g[r]!.length; c++) {
        if (g[r]![c] !== 1) continue;
        if (dirs.some(([dr, dc]) => g[r + dr!]?.[c + dc!] === 2)) toRot.push([r, c]);
      }
    }
    if (toRot.length === 0) break;
    minute++;
    for (const [r, c] of toRot) {
      g[r]![c] = 2;
      time[r]![c] = minute;
    }
  }
  const fresh = g.some((row) => row.includes(1));
  return { minutes: fresh ? -1 : minute, time };
}

describe('L1 · minutes until every orange is rotten', () => {
  it('solves the example', () => {
    expect(orangesRotting([[2, 1, 1], [1, 1, 0], [0, 1, 1]])).toBe(4);
  });

  it('returns -1 when an orange can never rot', () => {
    expect(orangesRotting([[2, 1, 1], [0, 1, 1], [1, 0, 1]])).toBe(-1);
    expect(orangesRotting([[1]])).toBe(-1);
  });

  it('returns 0 when there are no fresh oranges', () => {
    expect(orangesRotting([[0, 2]])).toBe(0);
    expect(orangesRotting([[0, 0]])).toBe(0);
    expect(orangesRotting([])).toBe(0);
  });

  it('rot spreads from several rotten oranges at the same time', () => {
    // Rotten at both ends: the middle rots after 2 minutes, not 4.
    expect(orangesRotting([[2, 1, 1, 1, 2]])).toBe(2);
  });

  it('does not change the input grid', () => {
    const grid = [[2, 1], [1, 1]];
    orangesRotting(grid);
    expect(grid).toEqual([[2, 1], [1, 1]]);
  });

  it('matches a minute-by-minute simulation on 300 random grids', () => {
    const rand = mulberry32(96);
    for (let t = 0; t < 300; t++) {
      const grid = randomGrid(rand, 1 + Math.floor(rand() * 10), 1 + Math.floor(rand() * 10));
      expect(orangesRotting(grid)).toBe(bruteSimulate(grid).minutes);
    }
  });
});

describe('L2 · linear time, even when rotting takes thousands of minutes', () => {
  it('one rotten corner in a 1000 x 1000 grid of fresh oranges takes 1998 minutes', () => {
    const grid = Array.from({ length: 1000 }, () => new Array<number>(1000).fill(1));
    grid[0]![0] = 2;
    const start = performance.now();
    expect(orangesRotting(grid)).toBe(1998);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('a long snake of oranges rots one cell per minute', () => {
    const n = 500;
    const grid = Array.from({ length: n }, (_, r) => {
      if (r % 2 === 0) return new Array<number>(n).fill(1);
      const row = new Array<number>(n).fill(0);
      row[r % 4 === 1 ? n - 1 : 0] = 1;
      return row;
    });
    grid[0]![0] = 2;
    const start = performance.now();
    expect(orangesRotting(grid)).toBe(250 * n + 250 - 1);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('finds an unreachable orange at the far end of a big grid', () => {
    const grid = Array.from({ length: 800 }, () => new Array<number>(800).fill(1));
    grid[0]![0] = 2;
    grid[798]![799] = 0;
    grid[799]![798] = 0;
    expect(orangesRotting(grid)).toBe(-1);
  });

  it('matches the simulation on medium random grids', () => {
    const rand = mulberry32(2096);
    for (let t = 0; t < 5; t++) {
      const grid = randomGrid(rand, 40, 40);
      expect(orangesRotting(grid)).toBe(bruteSimulate(grid).minutes);
    }
  });
});

describe('L3 · when does each cell rot?', () => {
  it('gives the minute for every cell in the example', () => {
    expect(rotTimeline([[2, 1, 1], [1, 1, 0], [0, 1, 1]])).toEqual([
      [0, 1, 2],
      [1, 2, -1],
      [-1, 3, 4],
    ]);
  });

  it('marks empty cells and oranges that never rot with -1', () => {
    expect(rotTimeline([[2, 0, 1], [0, 0, 1]])).toEqual([
      [0, -1, -1],
      [-1, -1, -1],
    ]);
  });

  it('diagonal spreading reaches oranges that straight spreading cannot', () => {
    const grid = [[2, 0], [0, 1]];
    expect(rotTimeline(grid)).toEqual([[0, -1], [-1, -1]]);
    expect(rotTimeline(grid, { diagonal: true })).toEqual([[0, -1], [-1, 1]]);
  });

  it('returns [] for an empty grid and does not change the input', () => {
    expect(rotTimeline([])).toEqual([]);
    const grid = [[1, 2]];
    expect(rotTimeline(grid)).toEqual([[1, 0]]);
    expect(grid).toEqual([[1, 2]]);
  });

  it('matches the simulation, with and without diagonals, on random grids', () => {
    const rand = mulberry32(3096);
    for (let t = 0; t < 200; t++) {
      const grid = randomGrid(rand, 1 + Math.floor(rand() * 9), 1 + Math.floor(rand() * 9));
      const diagonal = rand() < 0.5;
      expect(rotTimeline(grid, { diagonal })).toEqual(bruteSimulate(grid, diagonal).time);
    }
  });
});
