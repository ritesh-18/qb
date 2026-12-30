import { describe, it, expect } from 'vitest';
import { Matrix, ShapeError, erf, gelu, layerNorm } from '../src/index';

const M = (a: number[][]) => Matrix.from(a);

describe('L1 · matrix basics: from, get/set, matmul, transpose, add', () => {
  it('stores data row-major and round-trips through toArray', () => {
    const m = M([[1, 2, 3], [4, 5, 6]]);
    expect(m.shape).toEqual([2, 3]);
    expect(Array.from(m.data)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(m.get(1, 0)).toBe(4);
    m.set(1, 0, 40);
    expect(m.toArray()).toEqual([[1, 2, 3], [40, 5, 6]]);
  });

  it('get and set reject out-of-range indices', () => {
    const m = Matrix.zeros(2, 2);
    expect(() => m.get(2, 0)).toThrow(RangeError);
    expect(() => m.set(0, -1, 1)).toThrow(RangeError);
  });

  it('matmul and transpose', () => {
    expect(M([[1, 2], [3, 4]]).matmul(M([[5, 6], [7, 8]])).toArray()).toEqual([[19, 22], [43, 50]]);
    expect(M([[1, 2, 3]]).matmul(M([[1], [2], [3]])).toArray()).toEqual([[14]]);
    expect(M([[1, 2, 3], [4, 5, 6]]).transpose().toArray()).toEqual([[1, 4], [2, 5], [3, 6]]);
  });

  it('add of same-shaped matrices is element-wise and returns a new matrix', () => {
    const a = M([[1, 2], [3, 4]]);
    const b = a.add(M([[10, 20], [30, 40]]));
    expect(b.toArray()).toEqual([[11, 22], [33, 44]]);
    expect(a.toArray()).toEqual([[1, 2], [3, 4]]);
  });

  it('rejects empty, ragged and wrong-length input with ShapeError', () => {
    expect(() => Matrix.from([])).toThrow(ShapeError);
    expect(() => Matrix.from([[1, 2], [3]])).toThrow(ShapeError);
    expect(() => new Matrix(2, 2, [1, 2, 3])).toThrow(ShapeError);
  });
});

describe('L2 · broadcasting and shape errors', () => {
  it('a scalar broadcasts to every element', () => {
    expect(M([[1, 2], [3, 4]]).mul(10).toArray()).toEqual([[10, 20], [30, 40]]);
    expect(M([[2, 4]]).div(2).toArray()).toEqual([[1, 2]]);
  });

  it('a row vector (1 x c) broadcasts down the rows', () => {
    expect(M([[1, 2, 3], [4, 5, 6]]).add(M([[10, 20, 30]])).toArray()).toEqual([[11, 22, 33], [14, 25, 36]]);
  });

  it('a column vector (r x 1) broadcasts across the columns, in either operand', () => {
    expect(M([[1, 2], [3, 4]]).sub(M([[1], [3]])).toArray()).toEqual([[0, 1], [0, 1]]);
    // (2x1) op (1x3) → (2x3): both sides stretch
    expect(M([[1], [2]]).mul(M([[1, 10, 100]])).toArray()).toEqual([[1, 10, 100], [2, 20, 200]]);
  });

  it('incompatible shapes throw ShapeError that names both shapes', () => {
    expect(() => M([[1, 2, 3]]).add(M([[1, 2]]))).toThrow(ShapeError);
    expect(() => M([[1, 2], [3, 4], [5, 6]]).add(M([[1], [2]]))).toThrow(/3x2.*2x1/);
    expect(() => M([[1, 2]]).matmul(M([[1, 2]]))).toThrow(ShapeError);
    try {
      M([[1, 2, 3]]).add(M([[1, 2]]));
    } catch (e) {
      expect(e).toBeInstanceOf(Error);
      expect((e as Error).name).toBe('ShapeError');
    }
  });

  it('sum and mean along an axis keep two dimensions', () => {
    const m = M([[1, 2, 3], [4, 5, 6]]);
    expect(m.sum()).toBe(21);
    expect(m.sum(0).toArray()).toEqual([[5, 7, 9]]);
    expect(m.sum(1).toArray()).toEqual([[6], [15]]);
    expect(m.mean(1).toArray()).toEqual([[2], [5]]);
    // keepdims lets you broadcast straight back: centre each row
    expect(m.sub(m.mean(1)).toArray()).toEqual([[-1, 0, 1], [-1, 0, 1]]);
  });
});

describe('L3 · layer norm and GELU numerics', () => {
  it('erf matches known values to 1e-6', () => {
    expect(erf(0)).toBeCloseTo(0, 6);
    expect(erf(0.5)).toBeCloseTo(0.5204998778, 6);
    expect(erf(1)).toBeCloseTo(0.8427007929, 6);
    expect(erf(-1)).toBeCloseTo(-0.8427007929, 6);
    expect(erf(3)).toBeCloseTo(0.9999779095, 6);
  });

  it('exact GELU and the tanh approximation', () => {
    const x = M([[-1, 0, 1, 2]]);
    const exact = gelu(x).toArray()[0]!;
    expect(exact[0]).toBeCloseTo(-0.1586552539, 6);
    expect(exact[1]).toBeCloseTo(0, 10);
    expect(exact[2]).toBeCloseTo(0.8413447461, 6);
    expect(exact[3]).toBeCloseTo(1.9544997361, 6);
    const approx = gelu(x, 'tanh').toArray()[0]!;
    expect(approx[2]).toBeCloseTo(0.8411919906, 6);
    expect(approx[3]).toBeCloseTo(1.9545976941, 6);
  });

  it('GELU stays finite for very large inputs', () => {
    for (const mode of ['none', 'tanh'] as const) {
      const [big, small] = gelu(M([[1000, -1000]]), mode).toArray()[0]!;
      expect(big).toBe(1000);
      expect(small).toBeCloseTo(0, 10);
    }
  });

  it('layerNorm gives each row mean 0 and variance about 1, then applies gamma and beta', () => {
    const x = M([[1, 2, 3, 4], [10, 10, 10, 30]]);
    const y = layerNorm(x, [1, 1, 1, 1], [0, 0, 0, 0]);
    for (const row of y.toArray()) {
      const mean = row.reduce((s, v) => s + v, 0) / row.length;
      const variance = row.reduce((s, v) => s + (v - mean) ** 2, 0) / row.length;
      expect(mean).toBeCloseTo(0, 10);
      expect(variance).toBeCloseTo(1, 4);
    }
    const z = layerNorm(M([[1, 3]]), [2, 3], [10, 20]).toArray()[0]!;
    // normalised row ≈ [-1, 1]
    expect(z[0]).toBeCloseTo(-2 + 10, 4);
    expect(z[1]).toBeCloseTo(3 + 20, 4);
  });

  it('a constant row becomes beta (eps prevents division by zero)', () => {
    const y = layerNorm(M([[5, 5, 5]]), [1, 1, 1], [0.5, 0.5, 0.5]);
    expect(y.toArray()).toEqual([[0.5, 0.5, 0.5]]);
  });

  it('layerNorm is accurate for large values (no E[x²] − E[x]² cancellation)', () => {
    const y = layerNorm(M([[1e8 + 1, 1e8 + 2, 1e8 + 3]]), [1, 1, 1], [0, 0, 0], 0).toArray()[0]!;
    const s = Math.sqrt(1.5); // (x - mean) / sqrt(2/3)
    expect(y[0]).toBeCloseTo(-s, 6);
    expect(y[1]).toBeCloseTo(0, 6);
    expect(y[2]).toBeCloseTo(s, 6);
  });

  it('layerNorm rejects gamma or beta of the wrong length', () => {
    expect(() => layerNorm(M([[1, 2, 3]]), [1, 1], [0, 0, 0])).toThrow(ShapeError);
  });
});
