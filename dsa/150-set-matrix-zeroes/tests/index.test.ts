import { describe, it, expect } from 'vitest';
import { setZeroes, gameOfLife } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute-force references, both building a fresh result from an untouched copy.
function bruteZeroes(m: number[][]): number[][] {
  const zr = new Set<number>();
  const zc = new Set<number>();
  m.forEach((row, r) => row.forEach((v, c) => { if (v === 0) { zr.add(r); zc.add(c); } }));
  return m.map((row, r) => row.map((v, c) => (zr.has(r) || zc.has(c) ? 0 : v)));
}

function bruteLife(b: number[][]): number[][] {
  return b.map((row, r) =>
    row.map((v, c) => {
      let n = 0;
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) if ((dr || dc) && b[r + dr]?.[c + dc] === 1) n++;
      return (v === 1 && (n === 2 || n === 3)) || (v === 0 && n === 3) ? 1 : 0;
    }),
  );
}

const copy = (m: number[][]) => m.map((r) => [...r]);

describe('L1 · zero out rows and columns', () => {
  it('solves the classic examples', () => {
    const a = [[1, 1, 1], [1, 0, 1], [1, 1, 1]];
    setZeroes(a);
    expect(a).toEqual([[1, 0, 1], [0, 0, 0], [1, 0, 1]]);
    const b = [[0, 1, 2, 0], [3, 4, 5, 2], [1, 3, 1, 5]];
    setZeroes(b);
    expect(b).toEqual([[0, 0, 0, 0], [0, 4, 5, 0], [0, 3, 1, 0]]);
  });

  it('only zeros caused by ORIGINAL zeros spread (no chain reaction)', () => {
    const m = [[1, 2, 3], [4, 0, 6], [7, 8, 9]];
    setZeroes(m);
    expect(m[0]).toEqual([1, 0, 3]);
    expect(m[2]).toEqual([7, 0, 9]);
  });

  it('handles empty, single cell, single row and single column', () => {
    const empty: number[][] = [];
    setZeroes(empty);
    expect(empty).toEqual([]);
    const one = [[0]];
    setZeroes(one);
    expect(one).toEqual([[0]]);
    const row = [[1, 0, 2]];
    setZeroes(row);
    expect(row).toEqual([[0, 0, 0]]);
    const col = [[1], [0], [2]];
    setZeroes(col);
    expect(col).toEqual([[0], [0], [0]]);
  });

  it('leaves a matrix with no zeros unchanged, including negatives', () => {
    const m = [[-1, 2], [3, -4]];
    setZeroes(m);
    expect(m).toEqual([[-1, 2], [3, -4]]);
    expect(() => setZeroes([[1, 2], [3]])).toThrow(RangeError);
  });

  it('agrees with brute force on random matrices', () => {
    const rand = mulberry32(150);
    for (let trial = 0; trial < 100; trial++) {
      const rows = 1 + Math.floor(rand() * 7);
      const cols = 1 + Math.floor(rand() * 7);
      const m = Array.from({ length: rows }, () => Array.from({ length: cols }, () => (rand() < 0.15 ? 0 : Math.floor(rand() * 9) + 1)));
      const expected = bruteZeroes(m);
      setZeroes(m);
      expect(m).toEqual(expected);
    }
  });
});

describe('L2 · O(1) extra space with first-row and first-column markers', () => {
  it('a zero in the first row only clears the first row and its column', () => {
    const m = [[1, 0, 3], [4, 5, 6], [7, 8, 9]];
    setZeroes(m);
    expect(m).toEqual([[0, 0, 0], [4, 0, 6], [7, 0, 9]]);
  });

  it('a zero in the first column only clears the first column and its row', () => {
    const m = [[1, 2, 3], [0, 5, 6], [7, 8, 9]];
    setZeroes(m);
    expect(m).toEqual([[0, 2, 3], [0, 0, 0], [0, 8, 9]]);
  });

  it('a zero at [0][0] clears both the first row and the first column', () => {
    const m = [[0, 2, 3], [4, 5, 6], [7, 8, 9]];
    setZeroes(m);
    expect(m).toEqual([[0, 0, 0], [0, 5, 6], [0, 8, 9]]);
  });

  it('works in place: same outer array and same row arrays', () => {
    const m = [[1, 2], [0, 4]];
    const rows = [...m];
    setZeroes(m);
    m.forEach((row, i) => expect(row).toBe(rows[i]));
    expect(m).toEqual([[0, 2], [0, 0]]);
  });

  it('random matrices where zeros often sit in the first row or column', () => {
    const rand = mulberry32(12);
    for (let trial = 0; trial < 200; trial++) {
      const rows = 1 + Math.floor(rand() * 5);
      const cols = 1 + Math.floor(rand() * 5);
      const m = Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => ((r === 0 || c === 0) && rand() < 0.3) || rand() < 0.05 ? 0 : 7),
      );
      const expected = bruteZeroes(m);
      setZeroes(m);
      expect(m).toEqual(expected);
    }
  });

  it('a 2000 x 2000 matrix with 200,000 zeros finishes quickly', () => {
    const rand = mulberry32(7);
    const n = 2000;
    const m = Array.from({ length: n }, () => new Array<number>(n).fill(1));
    // Keep zeros out of the last row and last column, so those cells show what survived.
    for (let k = 0; k < 200_000; k++) m[Math.floor(rand() * (n - 1))]![Math.floor(rand() * (n - 1))] = 0;
    const zr = new Set<number>();
    const zc = new Set<number>();
    m.forEach((row, r) => row.forEach((v, c) => { if (v === 0) { zr.add(r); zc.add(c); } }));
    const start = performance.now();
    setZeroes(m);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(m[n - 1]![n - 1]).toBe(1);
    for (const r of [0, 500, 1998]) expect(m[r]!.every((v) => v === 0)).toBe(zr.has(r));
  });
});

describe('L3 · Game of Life, one step in place', () => {
  it('a blinker flips between horizontal and vertical', () => {
    const b = [[0, 0, 0], [1, 1, 1], [0, 0, 0]];
    gameOfLife(b);
    expect(b).toEqual([[0, 1, 0], [0, 1, 0], [0, 1, 0]]);
    gameOfLife(b);
    expect(b).toEqual([[0, 0, 0], [1, 1, 1], [0, 0, 0]]);
  });

  it('solves the classic example and a still life', () => {
    const b = [[0, 1, 0], [0, 0, 1], [1, 1, 1], [0, 0, 0]];
    gameOfLife(b);
    expect(b).toEqual([[0, 0, 0], [1, 0, 1], [0, 1, 1], [0, 1, 0]]);
    const block = [[1, 1], [1, 1]];
    gameOfLife(block);
    expect(block).toEqual([[1, 1], [1, 1]]);
  });

  it('edge cases: empty board, single cell, keeps row identity, rejects bad cells', () => {
    const empty: number[][] = [];
    gameOfLife(empty);
    expect(empty).toEqual([]);
    const one = [[1]];
    const row0 = one[0];
    gameOfLife(one);
    expect(one).toEqual([[0]]);
    expect(one[0]).toBe(row0);
    expect(() => gameOfLife([[0, 2]])).toThrow(RangeError);
  });

  it('agrees with a copy-based brute force on random boards over several steps', () => {
    const rand = mulberry32(3);
    for (let trial = 0; trial < 40; trial++) {
      const rows = 1 + Math.floor(rand() * 10);
      const cols = 1 + Math.floor(rand() * 10);
      let expected: number[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => (rand() < 0.4 ? 1 : 0)));
      const b = copy(expected);
      for (let step = 0; step < 4; step++) {
        expected = bruteLife(expected);
        gameOfLife(b);
        expect(b).toEqual(expected);
      }
    }
  });
});
