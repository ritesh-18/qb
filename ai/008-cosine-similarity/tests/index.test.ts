import { describe, it, expect } from 'vitest';
import {
  dot, norm, cosine, normalize, VectorMatrix, quantizeInt8, dequantize, Int8Matrix, recallAtK,
} from '../src/index';

// Seeded random numbers, so every run sees the same vectors.
function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const randomVectors = (n: number, dim: number, seed: number) => {
  const rnd = mulberry32(seed);
  return Array.from({ length: n }, () => Array.from({ length: dim }, () => rnd() * 2 - 1));
};

describe('L1 · dot, norm, cosine, normalize', () => {
  it('dot and norm', () => {
    expect(dot([1, 2, 3], [4, 5, 6])).toBe(32);
    expect(norm([3, 4])).toBe(5);
    expect(dot([], [])).toBe(0);
    expect(dot(new Float32Array([1, 2]), [3, 4])).toBe(11); // typed arrays work too
  });

  it('cosine is 1 for same direction, 0 for orthogonal, -1 for opposite', () => {
    expect(cosine([1, 0], [5, 0])).toBeCloseTo(1);
    expect(cosine([1, 0], [0, 3])).toBeCloseTo(0);
    expect(cosine([1, 2], [-2, -4])).toBeCloseTo(-1);
  });

  it('cosine with a zero vector is 0, not NaN', () => {
    expect(cosine([0, 0], [1, 1])).toBe(0);
  });

  it('normalize gives unit length and keeps zero vectors as zeros', () => {
    const n = normalize([3, 4]);
    expect(n[0]).toBeCloseTo(0.6);
    expect(n[1]).toBeCloseTo(0.8);
    expect(norm(n)).toBeCloseTo(1);
    expect(normalize([0, 0])).toEqual([0, 0]);
  });

  it('rejects vectors of different lengths', () => {
    expect(() => dot([1], [1, 2])).toThrow(RangeError);
    expect(() => cosine([1, 2, 3], [1, 2])).toThrow(RangeError);
  });
});

describe('L2 · batch top-k over a typed-array matrix', () => {
  it('returns the k most similar rows, best first', () => {
    const m = new VectorMatrix(2);
    m.add([1, 0]); m.add([0, 1]); m.add([1, 1]); m.add([-1, 0]);
    const hits = m.topK([1, 0.1], 2);
    expect(hits.map((h) => h.index)).toEqual([0, 2]);
    expect(hits[0]!.score).toBeCloseTo(cosine([1, 0], [1, 0.1]), 5);
  });

  it('matches a brute-force cosine ranking on random data', () => {
    const data = randomVectors(500, 16, 1);
    const m = new VectorMatrix(16, 4); // small capacity forces the storage to grow
    data.forEach((v) => m.add(v));
    expect(m.size).toBe(500);
    const q = randomVectors(1, 16, 2)[0]!;
    const expected = data
      .map((v, index) => ({ index, score: cosine(v, q) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 10)
      .map((h) => h.index);
    expect(m.topK(q, 10).map((h) => h.index)).toEqual(expected);
  });

  it('ties go to the lower index; k larger than size or zero is handled', () => {
    const m = new VectorMatrix(2);
    m.add([2, 0]); m.add([1, 0]); m.add([0, 1]);
    expect(m.topK([1, 0], 2).map((h) => h.index)).toEqual([0, 1]);
    expect(m.topK([1, 0], 10)).toHaveLength(3);
    expect(m.topK([1, 0], 0)).toEqual([]);
  });

  it('stores rows normalized as Float32 and checks dimensions', () => {
    const m = new VectorMatrix(2);
    m.add([3, 4]);
    expect(Array.from(m.row(0))).toEqual([Math.fround(0.6), Math.fround(0.8)]);
    expect(m.bytes()).toBe(8);
    expect(() => m.add([1, 2, 3])).toThrow(RangeError);
    expect(() => m.topK([1], 1)).toThrow(RangeError);
    expect(() => m.row(5)).toThrow(RangeError);
  });

  it('topKBatch answers many queries', () => {
    const m = new VectorMatrix(2);
    m.add([1, 0]); m.add([0, 1]);
    expect(m.topKBatch([[1, 0], [0, 1]], 1).map((r) => r[0]!.index)).toEqual([0, 1]);
  });

  it('is fast enough: 20k x 64 rows, 5 queries', () => {
    const data = randomVectors(20_000, 64, 3);
    const m = new VectorMatrix(64);
    data.forEach((v) => m.add(v));
    const t0 = performance.now();
    m.topKBatch(randomVectors(5, 64, 4), 10);
    expect(performance.now() - t0).toBeLessThan(1500);
  });
});

describe('L3 · int8 quantization', () => {
  it('quantizeInt8 maps the largest magnitude to ±127', () => {
    const q = quantizeInt8([0.5, -1, 0.25, 0]);
    expect(Array.from(q.data)).toEqual([64, -127, 32, 0]); // 63.5 rounds to 64
    expect(q.scale).toBeCloseTo(1 / 127);
  });

  it('dequantize error is at most half a step', () => {
    const v = randomVectors(1, 100, 5)[0]!;
    const q = quantizeInt8(v);
    const back = dequantize(q);
    for (let i = 0; i < v.length; i++) expect(Math.abs(back[i]! - v[i]!)).toBeLessThanOrEqual(q.scale / 2 + 1e-6);
  });

  it('an all-zero vector quantizes to zeros without NaN', () => {
    const q = quantizeInt8([0, 0, 0]);
    expect(Array.from(q.data)).toEqual([0, 0, 0]);
    expect(Array.from(dequantize(q))).toEqual([0, 0, 0]);
  });

  it('recallAtK measures overlap with the exact results', () => {
    expect(recallAtK([[1, 2, 3, 4]], [[4, 3, 9, 8]])).toBe(0.5);
    expect(recallAtK([[1], [2]], [[1], [3]])).toBe(0.5);
    expect(() => recallAtK([[1]], [])).toThrow(RangeError);
  });

  it('int8 search keeps high recall@10 and uses about 4x less memory', () => {
    const data = randomVectors(2000, 64, 7);
    const exact = new VectorMatrix(64);
    const small = new Int8Matrix(64);
    data.forEach((v) => { exact.add(v); small.add(v); });
    const queries = randomVectors(30, 64, 8);
    const truth = queries.map((q) => exact.topK(q, 10).map((h) => h.index));
    const approx = queries.map((q) => small.topK(q, 10).map((h) => h.index));
    expect(recallAtK(truth, approx)).toBeGreaterThanOrEqual(0.9);
    expect(small.bytes() / exact.bytes()).toBeLessThan(0.3);
  });

  it('int8 scores are close to the float cosine', () => {
    const m = new Int8Matrix(3);
    m.add([1, 2, 3]);
    expect(m.topK([3, 2, 1], 1)[0]!.score).toBeCloseTo(cosine([1, 2, 3], [3, 2, 1]), 2);
    expect(() => m.add([1])).toThrow(RangeError);
  });
});
