import { describe, it, expect } from 'vitest';
import { swimInWater, minimumEffortPath } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomGrid(rand: () => number, rows: number, cols: number, maxValue: number): number[][] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => Math.floor(rand() * (maxValue + 1))));
}

// BFS from (0,0) using only moves allowed by `ok`. Returns whether the last cell is reachable.
function reachable(rows: number, cols: number, startOk: boolean, ok: (r: number, c: number, nr: number, nc: number) => boolean): boolean {
  if (!startOk) return false;
  const seen = new Set<number>([0]);
  const queue = [0];
  for (let qi = 0; qi < queue.length; qi++) {
    const cell = queue[qi]!;
    const r = Math.floor(cell / cols), c = cell % cols;
    if (cell === rows * cols - 1) return true;
    for (const [nr, nc] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]] as const) {
      const id = nr * cols + nc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !seen.has(id) && ok(r, c, nr, nc)) {
        seen.add(id);
        queue.push(id);
      }
    }
  }
  return false;
}

// Brute force: try every candidate answer in increasing order, BFS each time.
function bruteSwim(grid: number[][]): number {
  const rows = grid.length, cols = grid[0]!.length;
  const candidates = [...new Set(grid.flat())].sort((a, b) => a - b);
  for (const t of candidates) {
    if (reachable(rows, cols, grid[0]![0]! <= t, (_r, _c, nr, nc) => grid[nr]![nc]! <= t)) return t;
  }
  throw new Error('unreachable');
}
function bruteEffort(h: number[][]): number {
  const rows = h.length, cols = h[0]!.length;
  const candidates = [0];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (c + 1 < cols) candidates.push(Math.abs(h[r]![c]! - h[r]![c + 1]!));
    if (r + 1 < rows) candidates.push(Math.abs(h[r]![c]! - h[r + 1]![c]!));
  }
  candidates.sort((a, b) => a - b);
  for (const e of candidates) {
    if (reachable(rows, cols, true, (r, c, nr, nc) => Math.abs(h[r]![c]! - h[nr]![nc]!) <= e)) return e;
  }
  throw new Error('unreachable');
}

describe('L1 · swim in rising water', () => {
  it('solves the two classic examples', () => {
    expect(swimInWater([[0, 2], [1, 3]])).toBe(3);
    expect(swimInWater([
      [0, 1, 2, 3, 4],
      [24, 23, 22, 21, 5],
      [12, 13, 14, 15, 16],
      [11, 17, 18, 19, 20],
      [10, 9, 8, 7, 6],
    ])).toBe(16);
  });

  it('a single cell is its own answer; the start and end cells always count', () => {
    expect(swimInWater([[7]])).toBe(7);
    expect(swimInWater([[9, 0], [0, 0]])).toBe(9);
    expect(swimInWater([[0, 0], [0, 9]])).toBe(9);
  });

  it('handles rectangular grids, equal values and a forced detour', () => {
    expect(swimInWater([[1, 1, 1, 1]])).toBe(1);
    expect(swimInWater([[0], [5], [2]])).toBe(5);
    // The direct route crosses 50; going round the wall only needs 3.
    expect(swimInWater([
      [0, 50, 0],
      [1, 50, 2],
      [1, 3, 2],
    ])).toBe(3);
  });

  it('throws RangeError for an empty or ragged grid or a non-finite value', () => {
    expect(() => swimInWater([])).toThrow(RangeError);
    expect(() => swimInWater([[]])).toThrow(RangeError);
    expect(() => swimInWater([[1, 2], [3]])).toThrow(RangeError);
    expect(() => swimInWater([[1, NaN]])).toThrow(RangeError);
  });

  it('matches brute force on 300 random grids', () => {
    const rand = mulberry32(107);
    for (let t = 0; t < 300; t++) {
      const g = randomGrid(rand, 1 + Math.floor(rand() * 7), 1 + Math.floor(rand() * 7), 30);
      expect(swimInWater(g)).toBe(bruteSwim(g));
    }
  });
});

describe('L2 · O(n² log n) on a 300 × 300 grid', () => {
  it('a random 300 × 300 grid finishes quickly (re-running BFS for every t would not)', () => {
    const rand = mulberry32(300);
    const n = 300;
    // A permutation of 0..n²-1, like the original problem.
    const values = Array.from({ length: n * n }, (_, i) => i);
    for (let i = values.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [values[i], values[j]] = [values[j]!, values[i]!];
    }
    const grid = Array.from({ length: n }, (_, r) => values.slice(r * n, (r + 1) * n));
    const start = performance.now();
    const got = swimInWater(grid);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toBe(72_812);
  });

  it('a 301 × 300 snake-shaped maze has one long route', () => {
    // Even rows are open (value 1); odd rows are walls (100) except one gap (2) at alternating ends.
    const n = 300;
    const grid = Array.from({ length: n + 1 }, (_, r) =>
      Array.from({ length: n }, (_, c) => (r % 2 === 0 ? 1 : c === (r % 4 === 1 ? n - 1 : 0) ? 2 : 100)),
    );
    expect(swimInWater(grid)).toBe(2);
  });

  it('an all-equal 300 × 300 grid returns that value', () => {
    const grid = Array.from({ length: 300 }, () => new Array<number>(300).fill(4));
    expect(swimInWater(grid)).toBe(4);
  });

  it('matches brute force on 20 medium grids (25 × 25)', () => {
    const rand = mulberry32(25);
    for (let t = 0; t < 20; t++) {
      const g = randomGrid(rand, 25, 25, 1000);
      expect(swimInWater(g)).toBe(bruteSwim(g));
    }
  });
});

describe('L3 · path with minimum effort', () => {
  it('solves the classic examples', () => {
    expect(minimumEffortPath([[1, 2, 2], [3, 8, 2], [5, 3, 5]])).toBe(2);
    expect(minimumEffortPath([[1, 2, 3], [3, 8, 4], [5, 3, 5]])).toBe(1);
    expect(minimumEffortPath([
      [1, 2, 1, 1, 1],
      [1, 2, 1, 2, 1],
      [1, 2, 1, 2, 1],
      [1, 2, 1, 2, 1],
      [1, 1, 1, 2, 1],
    ])).toBe(0);
  });

  it('a single cell needs no effort; a single row is the largest step', () => {
    expect(minimumEffortPath([[42]])).toBe(0);
    expect(minimumEffortPath([[1, 10, 4, 6]])).toBe(9);
  });

  it('handles negative heights and throws RangeError for a bad grid', () => {
    expect(minimumEffortPath([[-5, 5], [-4, -3]])).toBe(1);
    expect(() => minimumEffortPath([])).toThrow(RangeError);
    expect(() => minimumEffortPath([[1], [2, 3]])).toThrow(RangeError);
  });

  it('matches brute force on 300 random grids', () => {
    const rand = mulberry32(1070);
    for (let t = 0; t < 300; t++) {
      const g = randomGrid(rand, 1 + Math.floor(rand() * 6), 1 + Math.floor(rand() * 6), 20);
      expect(minimumEffortPath(g)).toBe(bruteEffort(g));
    }
  });

  it('a 200 × 200 grid finishes quickly', () => {
    const rand = mulberry32(200);
    const g = randomGrid(rand, 200, 200, 1_000_000);
    const start = performance.now();
    const got = minimumEffortPath(g);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toBe(572_477);
  });
});
