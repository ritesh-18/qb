import { describe, it, expect } from 'vitest';
import { shingles, jaccard, MinHasher, LSHIndex, findNearDuplicates, EMPTY_SLOT } from '../src/index';

describe('L1 · shingles and Jaccard', () => {
  it('makes character k-shingles after normalising case and whitespace', () => {
    expect([...shingles('Hello', 3)].sort()).toEqual(['ell', 'hel', 'llo']);
    expect(shingles('  A   b  ', 2)).toEqual(new Set(['a ', ' b']));
    expect(shingles('abab', 2)).toEqual(new Set(['ab', 'ba'])); // duplicates collapse in a set
  });

  it('handles empty and short text', () => {
    expect(shingles('', 3).size).toBe(0);
    expect(shingles('   ', 3).size).toBe(0);
    expect(shingles('hi', 5)).toEqual(new Set(['hi']));
  });

  it('counts emoji as one character', () => {
    expect(shingles('a👋b', 2)).toEqual(new Set(['a👋', '👋b']));
  });

  it('rejects a bad k', () => {
    expect(() => shingles('abc', 0)).toThrow(RangeError);
    expect(() => shingles('abc', 1.5)).toThrow(RangeError);
  });

  it('computes Jaccard similarity', () => {
    const a = new Set(['x', 'y', 'z']);
    const b = new Set(['y', 'z', 'w']);
    expect(jaccard(a, b)).toBeCloseTo(2 / 4);
    expect(jaccard(a, a)).toBe(1);
    expect(jaccard(a, new Set(['q']))).toBe(0);
    expect(jaccard(new Set(), new Set())).toBe(1);
    expect(jaccard(a, new Set())).toBe(0);
  });
});

describe('L2 · MinHash signatures', () => {
  const docA = 'the quick brown fox jumps over the lazy dog near the river bank';
  const docB = 'the quick brown fox jumped over the lazy dog near the river bank';
  const docC = 'completely different sentence about cooking rice and lentils';

  it('produces a signature of numHashes 32-bit values, deterministic for a seed', () => {
    const h1 = new MinHasher(64, 7);
    const h2 = new MinHasher(64, 7);
    const sig = h1.signature(shingles(docA));
    expect(sig).toHaveLength(64);
    expect(sig.every((v) => Number.isInteger(v) && v >= 0 && v <= 0xffffffff)).toBe(true);
    expect(h2.signature(shingles(docA))).toEqual(sig);
    expect(new MinHasher(64, 8).signature(shingles(docA))).not.toEqual(sig);
  });

  it('estimate is close to the true Jaccard', () => {
    const h = new MinHasher(256, 42);
    const sa = shingles(docA);
    const sb = shingles(docB);
    const truth = jaccard(sa, sb);
    const est = MinHasher.estimate(h.signature(sa), h.signature(sb));
    expect(Math.abs(est - truth)).toBeLessThan(0.1);
    expect(MinHasher.estimate(h.signature(sa), h.signature(shingles(docC)))).toBeLessThan(0.15);
  });

  it('identical sets give identical signatures; empty set gives all EMPTY_SLOT', () => {
    const h = new MinHasher(16);
    expect(MinHasher.estimate(h.signature(shingles(docA)), h.signature(shingles(docA.toUpperCase())))).toBe(1);
    expect(h.signature(new Set())).toEqual(new Array(16).fill(EMPTY_SLOT));
  });

  it('rejects bad sizes', () => {
    expect(() => new MinHasher(0)).toThrow(RangeError);
    expect(() => MinHasher.estimate([1, 2], [1])).toThrow(RangeError);
    expect(() => MinHasher.estimate([], [])).toThrow(RangeError);
  });
});

describe('L3 · LSH banding', () => {
  it('finds near-duplicates as candidates and skips unrelated docs', () => {
    const h = new MinHasher(64, 3);
    const idx = new LSHIndex({ bands: 16, rows: 4 });
    const a = h.signature(shingles('Refund policy: you can return items within 30 days of delivery.'));
    const b = h.signature(shingles('Refund policy: you can return items within 30 days of the delivery.'));
    const c = h.signature(shingles('Shipping is free on all orders above 500 rupees across India.'));
    idx.add('a', a);
    idx.add('c', c);
    expect(idx.candidates(b)).toEqual(['a']);
    expect(idx.candidates(a, 'a')).toEqual([]);
    expect(idx.size).toBe(2);
  });

  it('validates signature length and duplicate ids', () => {
    const idx = new LSHIndex({ bands: 4, rows: 2 });
    expect(() => idx.add('x', [1, 2, 3])).toThrow(RangeError);
    idx.add('x', [1, 2, 3, 4, 5, 6, 7, 8]);
    expect(() => idx.add('x', [1, 2, 3, 4, 5, 6, 7, 8])).toThrow(/duplicate/);
    expect(() => new LSHIndex({ bands: 0, rows: 2 })).toThrow(RangeError);
  });

  it('band index is part of the bucket key', () => {
    const idx = new LSHIndex({ bands: 2, rows: 2 });
    idx.add('p', [1, 1, 9, 9]);
    // same values but in band 1 instead of band 0: must not collide
    expect(idx.candidates([5, 5, 1, 1])).toEqual([]);
    expect(idx.candidates([1, 1, 0, 0])).toEqual(['p']);
  });

  it('threshold and probability follow the S-curve formulas', () => {
    expect(LSHIndex.threshold(20, 5)).toBeCloseTo(Math.pow(1 / 20, 1 / 5));
    expect(LSHIndex.probability(0.9, 20, 5)).toBeGreaterThan(0.99);
    expect(LSHIndex.probability(0.2, 20, 5)).toBeLessThan(0.01);
    expect(LSHIndex.probability(1, 4, 4)).toBe(1);
  });

  it('chooseBandsRows picks the divisor split closest to the target threshold', () => {
    expect(LSHIndex.chooseBandsRows(100, 0.8)).toEqual({ bands: 10, rows: 10 });
    expect(LSHIndex.chooseBandsRows(100, 0.5)).toEqual({ bands: 20, rows: 5 });
    expect(() => LSHIndex.chooseBandsRows(100, 1.2)).toThrow(RangeError);
  });

  it('findNearDuplicates returns verified pairs, each once, sorted', () => {
    const docs = {
      d3: 'Our office is closed on Sunday and on public holidays.',
      d1: 'Our office is closed on Sundays and on public holidays.',
      d2: 'Pay your electricity bill online using UPI or net banking.',
      d4: 'Our office is closed on Sunday and on all public holidays.',
    };
    const pairs = findNearDuplicates(docs, { numHashes: 64, bands: 16, rows: 4, minSimilarity: 0.6 });
    expect(pairs.map(([x, y]) => `${x}-${y}`)).toEqual(['d1-d3', 'd1-d4', 'd3-d4']);
    for (const [, , sim] of pairs) expect(sim).toBeGreaterThanOrEqual(0.6);
  });
});
