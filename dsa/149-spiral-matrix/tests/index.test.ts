import { describe, it, expect } from 'vitest';
import { spiralOrder, spiralCellAt, generateSpiral, type Cell } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute-force reference: walk with a visited grid, turning right when blocked.
function bruteSpiralCells(rows: number, cols: number): Cell[] {
  const seen = Array.from({ length: rows }, () => new Array<boolean>(cols).fill(false));
  const dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  const out: Cell[] = [];
  let r = 0, c = 0, d = 0;
  for (let i = 0; i < rows * cols; i++) {
    out.push([r, c]);
    seen[r]![c] = true;
    let [dr, dc] = dirs[d]!;
    if (r + dr! < 0 || r + dr! >= rows || c + dc! < 0 || c + dc! >= cols || seen[r + dr!]![c + dc!]) {
      d = (d + 1) % 4;
      [dr, dc] = dirs[d]!;
    }
    r += dr!;
    c += dc!;
  }
  return out;
}

const numbered = (rows: number, cols: number) =>
  Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => r * cols + c));

describe('L1 · spiral order', () => {
  it('walks a 3 x 3 matrix', () => {
    expect(spiralOrder([[1, 2, 3], [4, 5, 6], [7, 8, 9]])).toEqual([1, 2, 3, 6, 9, 8, 7, 4, 5]);
  });

  it('walks a 3 x 4 matrix', () => {
    expect(spiralOrder([[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]])).toEqual([1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7]);
  });

  it('single row, single column, single cell, empty', () => {
    expect(spiralOrder([[1, 2, 3]])).toEqual([1, 2, 3]);
    expect(spiralOrder([[1], [2], [3]])).toEqual([1, 2, 3]);
    expect(spiralOrder([[7]])).toEqual([7]);
    expect(spiralOrder([])).toEqual([]);
    expect(spiralOrder([[]])).toEqual([]);
  });

  it('does not repeat the middle row or column of odd-shaped matrices', () => {
    expect(spiralOrder([[1, 2, 3], [4, 5, 6]])).toEqual([1, 2, 3, 6, 5, 4]);
    expect(spiralOrder([[1, 2], [3, 4], [5, 6]])).toEqual([1, 2, 4, 6, 5, 3]);
    expect(spiralOrder(numbered(5, 3))).toHaveLength(15);
  });

  it('rejects ragged rows', () => {
    expect(() => spiralOrder([[1, 2], [3]])).toThrow(RangeError);
  });

  it('agrees with a visited-grid walk on every shape up to 9 x 9', () => {
    for (let rows = 1; rows <= 9; rows++) {
      for (let cols = 1; cols <= 9; cols++) {
        const m = numbered(rows, cols);
        expect(spiralOrder(m)).toEqual(bruteSpiralCells(rows, cols).map(([r, c]) => m[r]![c]));
      }
    }
  });
});

describe('L2 · jump straight to the k-th cell', () => {
  it('matches the walk for every k on many small shapes', () => {
    for (let rows = 1; rows <= 8; rows++) {
      for (let cols = 1; cols <= 8; cols++) {
        const cells = bruteSpiralCells(rows, cols);
        cells.forEach((cell, k) => expect(spiralCellAt(rows, cols, k)).toEqual(cell));
      }
    }
  });

  it('known positions on a 3 x 4 grid', () => {
    expect(spiralCellAt(3, 4, 0)).toEqual([0, 0]);
    expect(spiralCellAt(3, 4, 4)).toEqual([1, 3]);
    expect(spiralCellAt(3, 4, 8)).toEqual([2, 0]);
    expect(spiralCellAt(3, 4, 11)).toEqual([1, 2]);
  });

  it('rejects bad k and bad dimensions with RangeError', () => {
    expect(() => spiralCellAt(3, 4, 12)).toThrow(RangeError);
    expect(() => spiralCellAt(3, 4, -1)).toThrow(RangeError);
    expect(() => spiralCellAt(3, 4, 1.5)).toThrow(RangeError);
    expect(() => spiralCellAt(0, 4, 0)).toThrow(RangeError);
    expect(() => spiralCellAt(3, -2, 0)).toThrow(RangeError);
  });

  it('answers 100,000 queries on a 10,000,000 x 9,000,000 grid quickly', () => {
    const rand = mulberry32(149);
    const rows = 10_000_000;
    const cols = 9_000_000;
    const total = rows * cols;
    const start = performance.now();
    let last: Cell = [0, 0];
    for (let i = 0; i < 100_000; i++) last = spiralCellAt(rows, cols, Math.floor(rand() * total));
    expect(performance.now() - start).toBeLessThan(1500);
    expect(last[0]).toBeGreaterThanOrEqual(0);
    expect(last[0]).toBeLessThan(rows);
    // Exact checks at ring boundaries.
    expect(spiralCellAt(rows, cols, cols - 1)).toEqual([0, cols - 1]);
    expect(spiralCellAt(rows, cols, cols + rows - 2)).toEqual([rows - 1, cols - 1]);
    expect(spiralCellAt(rows, cols, 2 * cols + 2 * rows - 4)).toEqual([1, 1]); // first cell of ring 1
    expect(spiralCellAt(rows, cols, total - 1)).toEqual([4_500_000, 4_499_999]); // the centre-most cell
  });

  it('consecutive k values are always neighbours in the grid', () => {
    const rand = mulberry32(4);
    for (let t = 0; t < 2000; t++) {
      const rows = 1 + Math.floor(rand() * 1000);
      const cols = 1 + Math.floor(rand() * 1000);
      const k = Math.floor(rand() * (rows * cols - 1));
      const [r1, c1] = spiralCellAt(rows, cols, k);
      const [r2, c2] = spiralCellAt(rows, cols, k + 1);
      expect(Math.abs(r1 - r2) + Math.abs(c1 - c2)).toBe(1);
    }
  });
});

describe('L3 · generate a spiral matrix', () => {
  it('fills a 3 x 3 matrix with 1..9', () => {
    expect(generateSpiral(3, 3)).toEqual([[1, 2, 3], [8, 9, 4], [7, 6, 5]]);
  });

  it('fills rectangles and thin shapes', () => {
    expect(generateSpiral(2, 3)).toEqual([[1, 2, 3], [6, 5, 4]]);
    expect(generateSpiral(3, 1)).toEqual([[1], [2], [3]]);
    expect(generateSpiral(1, 4)).toEqual([[1, 2, 3, 4]]);
    expect(generateSpiral(1, 1)).toEqual([[1]]);
  });

  it('returns [] for zero size and rejects negative or fractional sizes', () => {
    expect(generateSpiral(0, 0)).toEqual([]);
    expect(generateSpiral(0, 5)).toEqual([]);
    expect(() => generateSpiral(-1, 2)).toThrow(RangeError);
    expect(() => generateSpiral(2, 2.5)).toThrow(RangeError);
  });

  it('reading the generated matrix in spiral order gives 1, 2, 3, ... (all shapes up to 10 x 10)', () => {
    for (let rows = 1; rows <= 10; rows++) {
      for (let cols = 1; cols <= 10; cols++) {
        const g = generateSpiral(rows, cols);
        expect(g).toHaveLength(rows);
        const order = bruteSpiralCells(rows, cols).map(([r, c]) => g[r]![c]);
        expect(order).toEqual(Array.from({ length: rows * cols }, (_, i) => i + 1));
      }
    }
  });
});
