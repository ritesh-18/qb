import { describe, it, expect } from 'vitest';
import { searchMatrix, locate, searchMatrixII, kthSmallest } from '../src/index';

// Seeded random number generator (mulberry32), so every run sees the same inputs.
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const randInt = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

// Brute-force references.
function bruteLocate(matrix: number[][], t: number): [number, number] | null {
  for (let r = 0; r < matrix.length; r++) {
    const c = matrix[r]!.indexOf(t);
    if (c !== -1) return [r, c];
  }
  return null;
}
const bruteKth = (matrix: number[][], k: number) => matrix.flat().sort((a, b) => a - b)[k - 1];

/** Random m x n matrix that reads as one strictly increasing list. */
function randomFlatSorted(r: () => number, m: number, n: number): number[][] {
  let v = randInt(r, -30, 0);
  return Array.from({ length: m }, () => Array.from({ length: n }, () => (v += randInt(r, 1, 4))));
}

/** Random matrix sorted along rows and columns (not globally). Values may repeat. */
function randomRowColSorted(r: () => number, m: number, n: number): number[][] {
  const g: number[][] = [];
  for (let i = 0; i < m; i++) {
    const row: number[] = [];
    for (let j = 0; j < n; j++) {
      const up = i > 0 ? g[i - 1]![j]! : -20;
      const left = j > 0 ? row[j - 1]! : -20;
      row.push(Math.max(up, left) + randInt(r, 0, 3));
    }
    g.push(row);
  }
  return g;
}

const example = () => [
  [1, 3, 5, 7],
  [10, 11, 16, 20],
  [23, 30, 34, 60],
];

describe('L1 · searchMatrix', () => {
  it('finds values in the example', () => {
    const m = example();
    expect(searchMatrix(m, 3)).toBe(true);
    expect(searchMatrix(m, 60)).toBe(true);
    expect(searchMatrix(m, 1)).toBe(true);
    expect(searchMatrix(m, 13)).toBe(false);
  });

  it('returns false for values outside the range and for gaps between rows', () => {
    const m = example();
    expect(searchMatrix(m, 0)).toBe(false);
    expect(searchMatrix(m, 61)).toBe(false);
    expect(searchMatrix(m, 8)).toBe(false); // between the end of row 0 and the start of row 1
    expect(searchMatrix(m, 21)).toBe(false);
  });

  it('handles empty matrices, empty rows and a single cell', () => {
    expect(searchMatrix([], 1)).toBe(false);
    expect(searchMatrix([[]], 1)).toBe(false);
    expect(searchMatrix([[5]], 5)).toBe(true);
    expect(searchMatrix([[5]], -5)).toBe(false);
  });

  it('handles one row, one column and negative values', () => {
    expect(searchMatrix([[-9, -4, 0, 8]], -4)).toBe(true);
    expect(searchMatrix([[-9], [-4], [0], [8]], 0)).toBe(true);
    expect(searchMatrix([[-9], [-4], [0], [8]], 1)).toBe(false);
  });

  it('matches a brute-force scan on 400 random matrices', () => {
    const r = rng(32);
    for (let round = 0; round < 400; round++) {
      const m = randomFlatSorted(r, randInt(r, 1, 6), randInt(r, 1, 6));
      const t = randInt(r, -35, 80);
      expect(searchMatrix(m, t)).toBe(bruteLocate(m, t) !== null);
    }
  });
});

describe('L2 · O(log(m·n)) and locate', () => {
  it('locate returns the row and column', () => {
    const m = example();
    expect(locate(m, 16)).toEqual([1, 2]);
    expect(locate(m, 1)).toEqual([0, 0]);
    expect(locate(m, 60)).toEqual([2, 3]);
    expect(locate(m, 13)).toBeNull();
  });

  it('locate handles empty input and a single column', () => {
    expect(locate([], 4)).toBeNull();
    expect(locate([[]], 4)).toBeNull();
    expect(locate([[1], [4], [9]], 9)).toEqual([2, 0]);
  });

  it('locate matches a brute-force scan on random matrices', () => {
    const r = rng(320);
    for (let round = 0; round < 400; round++) {
      const m = randomFlatSorted(r, randInt(r, 1, 7), randInt(r, 1, 7));
      const t = randInt(r, -35, 100);
      expect(locate(m, t)).toEqual(bruteLocate(m, t));
    }
  });

  it('runs 100,000 searches on a 1000 x 1000 matrix quickly', () => {
    const m = Array.from({ length: 1000 }, (_, i) => Array.from({ length: 1000 }, (_, j) => (i * 1000 + j) * 2));
    const start = performance.now();
    let hits = 0;
    for (let q = 0; q < 100_000; q++) {
      const t = (q * 7919) % 2_000_000; // even (present) exactly when q is even
      if (searchMatrix(m, t)) hits++;
      locate(m, t);
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(hits).toBe(50_000);
    expect(locate(m, 1_999_998)).toEqual([999, 999]);
  });
});

describe('L3 · rows and columns sorted separately', () => {
  it('searchMatrixII finds values in the example grid', () => {
    const g = [
      [1, 4, 7, 11],
      [2, 5, 8, 12],
      [3, 6, 9, 16],
    ];
    expect(searchMatrixII(g, 5)).toBe(true);
    expect(searchMatrixII(g, 3)).toBe(true);
    expect(searchMatrixII(g, 16)).toBe(true);
    expect(searchMatrixII(g, 10)).toBe(false);
    expect(searchMatrixII(g, 0)).toBe(false);
    expect(searchMatrixII([], 1)).toBe(false);
  });

  it('searchMatrixII and kthSmallest match brute force on random grids with duplicates', () => {
    const r = rng(3200);
    for (let round = 0; round < 300; round++) {
      const g = randomRowColSorted(r, randInt(r, 1, 7), randInt(r, 1, 7));
      const t = randInt(r, -22, 40);
      expect(searchMatrixII(g, t)).toBe(bruteLocate(g, t) !== null);
      const k = randInt(r, 1, g.length * g[0]!.length);
      expect(kthSmallest(g, k)).toBe(bruteKth(g, k));
    }
  });

  it('kthSmallest handles the example, duplicates and a single cell', () => {
    const g = [
      [1, 4, 7, 11],
      [2, 5, 8, 12],
      [3, 6, 9, 16],
    ];
    expect(kthSmallest(g, 4)).toBe(4);
    expect(kthSmallest(g, 1)).toBe(1);
    expect(kthSmallest(g, 12)).toBe(16);
    expect(kthSmallest([[1, 2], [1, 3]], 2)).toBe(1);
    expect(kthSmallest([[-7]], 1)).toBe(-7);
  });

  it('kthSmallest rejects an out-of-range k', () => {
    const g = [[1, 2], [3, 4]];
    expect(() => kthSmallest(g, 0)).toThrow(RangeError);
    expect(() => kthSmallest(g, 5)).toThrow(RangeError);
  });

  it('is fast on a 1000 x 1000 grid', () => {
    const g = Array.from({ length: 1000 }, (_, i) => Array.from({ length: 1000 }, (_, j) => i * 3 + j * 2));
    const start = performance.now();
    let found = 0;
    for (let q = 0; q < 5000; q++) if (searchMatrixII(g, -1 - q)) found++; // never present: full walk
    let total = 0;
    for (let q = 1; q <= 50; q++) total += kthSmallest(g, q * 20_000);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(found).toBe(0);
    expect(searchMatrixII(g, 3 * 500 + 2 * 999)).toBe(true);
    expect(kthSmallest(g, 1_000_000)).toBe(4995);
    expect(total).toBeGreaterThan(0);
  });
});
