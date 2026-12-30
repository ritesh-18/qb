import { describe, it, expect } from 'vitest';
import { rotate, rotateTimes, rotateRect } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomMatrix(rand: () => number, rows: number, cols: number): number[][] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => Math.floor(rand() * 2001) - 1000));
}

// Brute-force reference: build a new matrix using the formula out[c][rows-1-r] = in[r][c].
function bruteRotate(m: number[][]): number[][] {
  const rows = m.length;
  const cols = rows ? m[0]!.length : 0;
  const out = Array.from({ length: cols }, () => new Array<number>(rows).fill(0));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out[c]![rows - 1 - r] = m[r]![c]!;
  return out;
}

const copy = (m: number[][]) => m.map((r) => [...r]);

describe('L1 · rotate 90 degrees clockwise in place', () => {
  it('rotates a 3 x 3 matrix', () => {
    const m = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
    rotate(m);
    expect(m).toEqual([[7, 4, 1], [8, 5, 2], [9, 6, 3]]);
  });

  it('rotates a 4 x 4 matrix (even size, two layers)', () => {
    const m = [[5, 1, 9, 11], [2, 4, 8, 10], [13, 3, 6, 7], [15, 14, 12, 16]];
    rotate(m);
    expect(m).toEqual([[15, 13, 2, 5], [14, 3, 4, 1], [12, 6, 8, 9], [16, 7, 10, 11]]);
  });

  it('handles empty, 1 x 1 and 2 x 2', () => {
    const empty: number[][] = [];
    rotate(empty);
    expect(empty).toEqual([]);
    const one = [[42]];
    rotate(one);
    expect(one).toEqual([[42]]);
    const two = [[1, 2], [3, 4]];
    rotate(two);
    expect(two).toEqual([[3, 1], [4, 2]]);
  });

  it('rejects a matrix that is not square', () => {
    expect(() => rotate([[1, 2, 3], [4, 5, 6]])).toThrow(RangeError);
    expect(() => rotate([[1, 2], [3]])).toThrow(RangeError);
  });

  it('four rotations give back the original; agrees with brute force on random matrices', () => {
    const rand = mulberry32(148);
    for (let trial = 0; trial < 30; trial++) {
      const n = 1 + Math.floor(rand() * 9);
      const m = randomMatrix(rand, n, n);
      const original = copy(m);
      rotate(m);
      expect(m).toEqual(bruteRotate(original));
      rotate(m);
      rotate(m);
      rotate(m);
      expect(m).toEqual(original);
    }
  });
});

describe('L2 · truly in place, any number of turns', () => {
  it('keeps the same outer array and the same row arrays (no new rows)', () => {
    const m = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
    const rows = [...m];
    rotate(m);
    expect(m.length).toBe(3);
    m.forEach((row, i) => expect(row).toBe(rows[i]));
    expect(m).toEqual([[7, 4, 1], [8, 5, 2], [9, 6, 3]]);
  });

  it('rotateTimes handles 0, 1, 2, 3, negative and large k', () => {
    const base = [[1, 2], [3, 4]];
    const cases: [number, number[][]][] = [
      [0, [[1, 2], [3, 4]]],
      [1, [[3, 1], [4, 2]]],
      [2, [[4, 3], [2, 1]]],
      [3, [[2, 4], [1, 3]]],
      [-1, [[2, 4], [1, 3]]],
      [-2, [[4, 3], [2, 1]]],
      [5, [[3, 1], [4, 2]]],
      [1_000_002, [[4, 3], [2, 1]]],
    ];
    for (const [k, expected] of cases) {
      const m = copy(base);
      rotateTimes(m, k);
      expect(m).toEqual(expected);
    }
    expect(() => rotateTimes(copy(base), 1.5)).toThrow(RangeError);
  });

  it('rotateTimes keeps row identity and matches repeated brute-force rotation', () => {
    const rand = mulberry32(3);
    for (let trial = 0; trial < 40; trial++) {
      const n = 1 + Math.floor(rand() * 7);
      const k = Math.floor(rand() * 21) - 10;
      const m = randomMatrix(rand, n, n);
      let expected = copy(m);
      for (let t = 0; t < ((k % 4) + 4) % 4; t++) expected = bruteRotate(expected);
      const rows = [...m];
      rotateTimes(m, k);
      expect(m).toEqual(expected);
      m.forEach((row, i) => expect(row).toBe(rows[i]));
    }
  });

  it('a 1500 x 1500 matrix rotates quickly', () => {
    const n = 1500;
    const m = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => r * n + c));
    const start = performance.now();
    rotate(m);
    rotateTimes(m, 2);
    expect(performance.now() - start).toBeLessThan(1500);
    // One turn then two more = three turns = 90 degrees counter-clockwise: m[r][c] = original[c][n-1-r].
    expect(m[0]![0]).toBe(n - 1);
    expect(m[n - 1]![0]).toBe(0);
    expect(m[10]![20]).toBe(20 * n + (n - 1 - 10));
  });

  it('works with non-number cells', () => {
    const m = [['a', 'b'], ['c', 'd']];
    rotate(m);
    expect(m).toEqual([['c', 'a'], ['d', 'b']]);
  });
});

describe('L3 · rectangular matrices', () => {
  it('rotates a 2 x 3 matrix into a 3 x 2 matrix', () => {
    expect(rotateRect([[1, 2, 3], [4, 5, 6]])).toEqual([[4, 1], [5, 2], [6, 3]]);
  });

  it('rotates a single row and a single column', () => {
    expect(rotateRect([[1, 2, 3]])).toEqual([[1], [2], [3]]);
    expect(rotateRect([[1], [2], [3]])).toEqual([[3, 2, 1]]);
    expect(rotateRect([])).toEqual([]);
  });

  it('does not modify the input', () => {
    const m = [[1, 2, 3], [4, 5, 6]];
    rotateRect(m);
    expect(m).toEqual([[1, 2, 3], [4, 5, 6]]);
  });

  it('rejects ragged rows', () => {
    expect(() => rotateRect([[1, 2], [3]])).toThrow(RangeError);
  });

  it('agrees with brute force on random shapes; four rotations restore the original', () => {
    const rand = mulberry32(55);
    for (let trial = 0; trial < 40; trial++) {
      const rows = 1 + Math.floor(rand() * 8);
      const cols = 1 + Math.floor(rand() * 8);
      const m = randomMatrix(rand, rows, cols);
      const once = rotateRect(m);
      expect(once).toEqual(bruteRotate(m));
      expect(rotateRect(rotateRect(rotateRect(once)))).toEqual(m);
    }
  });
});
