import { describe, it, expect } from 'vitest';
import { kMeans, nearest, l2sq, IVFIndex, bruteForce, evaluate, type LabeledVector } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function vectors(n: number, dim: number, seed: number, offset = 0): number[][] {
  const rnd = mulberry32(seed);
  return Array.from({ length: n }, () => Array.from({ length: dim }, () => rnd() + offset));
}
const label = (vs: number[][], prefix: string): LabeledVector[] => vs.map((vector, i) => ({ id: `${prefix}${i}`, vector }));

describe('L1 · seeded k-means', () => {
  it('separates two obvious clusters', () => {
    const data = [[0], [0.1], [0.2], [10], [10.1], [10.2]];
    const r = kMeans(data, 2, { rng: mulberry32(1) });
    const [a, , , b] = r.assignments;
    expect(r.assignments).toEqual([a, a, a, b, b, b]);
    expect(a).not.toBe(b);
    expect(r.centroids[a!]![0]).toBeCloseTo(0.1);
    expect(r.centroids[b!]![0]).toBeCloseTo(10.1);
  });

  it('every vector ends up assigned to its nearest centroid', () => {
    const data = vectors(300, 4, 2);
    const r = kMeans(data, 8, { rng: mulberry32(3) });
    data.forEach((v, i) => expect(r.assignments[i]).toBe(nearest(v, r.centroids)));
    expect(r.iterations).toBeGreaterThan(0);
    expect(r.iterations).toBeLessThanOrEqual(50);
  });

  it('is deterministic for a seed, and more iterations never increase inertia', () => {
    const data = vectors(300, 4, 4);
    expect(kMeans(data, 6, { rng: mulberry32(5) })).toEqual(kMeans(data, 6, { rng: mulberry32(5) }));
    const one = kMeans(data, 6, { rng: mulberry32(5), maxIter: 1 });
    const many = kMeans(data, 6, { rng: mulberry32(5), maxIter: 50 });
    expect(one.iterations).toBe(1);
    expect(many.inertia).toBeLessThanOrEqual(one.inertia);
  });

  it('k = n gives zero inertia', () => {
    const data = [[1, 1], [2, 2], [3, 3]];
    expect(kMeans(data, 3, { rng: mulberry32(6) }).inertia).toBe(0);
  });

  it('repairs empty clusters instead of producing NaN', () => {
    const data = [[0], [0], [0], [5]];
    const r = kMeans(data, 3, { rng: () => 0 }); // picks three identical starting points
    for (const c of r.centroids) expect(Number.isFinite(c[0])).toBe(true);
    expect(r.assignments[3]).not.toBe(r.assignments[0]);
  });

  it('validates k and dimensions', () => {
    expect(() => kMeans([[1], [2]], 3, { rng: mulberry32(1) })).toThrow(RangeError);
    expect(() => kMeans([[1], [2]], 0, { rng: mulberry32(1) })).toThrow(RangeError);
    expect(() => kMeans([], 1, { rng: mulberry32(1) })).toThrow(RangeError);
    expect(() => kMeans([[1], [2, 3]], 1, { rng: mulberry32(1) })).toThrow(RangeError);
  });
});

describe('L2 · IVF search with nprobe', () => {
  const build = (nlist = 16) => {
    const data = label(vectors(1000, 8, 7), 'v');
    const idx = new IVFIndex({ nlist, rng: mulberry32(8) });
    idx.train(data.map((d) => d.vector));
    data.forEach((d) => idx.add(d.id, d.vector));
    return { idx, data };
  };

  it('must be trained before add or search', () => {
    const idx = new IVFIndex({ nlist: 2, rng: mulberry32(1) });
    expect(idx.trained).toBe(false);
    expect(() => idx.add('a', [1, 2])).toThrow(/train/);
    expect(() => idx.search([1, 2], 1)).toThrow(/train/);
    expect(() => idx.train([[1, 2]])).toThrow(RangeError); // fewer vectors than nlist
  });

  it('every vector lands in exactly one list', () => {
    const { idx } = build();
    expect(idx.size).toBe(1000);
    expect(idx.listSizes()).toHaveLength(16);
    expect(idx.listSizes().reduce((a, b) => a + b, 0)).toBe(1000);
  });

  it('probing every list gives the exact answer', () => {
    const { idx, data } = build();
    const q = vectors(1, 8, 9)[0]!;
    expect(idx.search(q, 10, 16)).toEqual(bruteForce(data, q, 10));
    expect(idx.search(q, 10, 99)).toEqual(bruteForce(data, q, 10)); // nprobe is capped at nlist
  });

  it('nprobe = 1 scans only a fraction of the vectors', () => {
    const { idx } = build();
    idx.resetStats();
    const res = idx.search(vectors(1, 8, 10)[0]!, 5, 1);
    expect(res).toHaveLength(5);
    expect(idx.stats().scanned).toBeLessThan(400);
    expect(idx.stats().scanned).toBeGreaterThan(0);
  });

  it('rejects duplicates, wrong dimensions and bad nprobe', () => {
    const { idx } = build(4);
    expect(() => idx.add('v0', vectors(1, 8, 1)[0]!)).toThrow(/exists/);
    expect(() => idx.add('new', [1, 2])).toThrow(RangeError);
    expect(() => idx.search([1, 2], 1)).toThrow(RangeError);
    expect(() => idx.search(vectors(1, 8, 1)[0]!, 1, 0)).toThrow(RangeError);
  });
});

describe('L3 · recall vs cost, and rebuild on drift', () => {
  it('evaluate: more probes, more recall and more scanning', () => {
    const data = label(vectors(1000, 8, 11), 'v');
    const idx = new IVFIndex({ nlist: 16, rng: mulberry32(12) });
    idx.train(data.map((d) => d.vector));
    data.forEach((d) => idx.add(d.id, d.vector));
    const rows = evaluate(idx, data, vectors(20, 8, 13), 10, [16, 1, 4]);
    expect(rows.map((r) => r.nprobe)).toEqual([1, 4, 16]);
    expect(rows[0]!.recall).toBeLessThan(rows[1]!.recall);
    expect(rows[1]!.recall).toBeLessThanOrEqual(rows[2]!.recall);
    expect(rows[2]!.recall).toBe(1);
    expect(rows[2]!.avgScanned).toBe(1000);
    expect(rows[0]!.avgScanned).toBeLessThan(rows[1]!.avgScanned);
  });

  it('driftRatio stays near 1 when new data looks like the training data', () => {
    const idx = new IVFIndex({ nlist: 8, rng: mulberry32(14) });
    idx.train(vectors(500, 8, 15));
    expect(idx.driftRatio()).toBe(1); // nothing added yet
    vectors(500, 8, 16).forEach((v, i) => idx.add(`v${i}`, v));
    expect(idx.driftRatio()).toBeLessThan(1.5);
    expect(idx.needsRebuild()).toBe(false);
  });

  it('detects drift and rebuild makes search cheap again', () => {
    const base = label(vectors(800, 8, 17), 'b');
    const shifted = label(vectors(800, 8, 18, 5), 's'); // a new region of the space
    const idx = new IVFIndex({ nlist: 16, rng: mulberry32(19) });
    idx.train(base.map((d) => d.vector));
    [...base, ...shifted].forEach((d) => idx.add(d.id, d.vector));
    expect(idx.needsRebuild()).toBe(true);
    expect(idx.driftRatio()).toBeGreaterThan(1.5);

    const all = [...base, ...shifted];
    const queries = vectors(10, 8, 20, 5);
    const before = evaluate(idx, all, queries, 10, [1])[0]!;
    idx.rebuild();
    expect(idx.driftRatio()).toBe(1);
    expect(idx.needsRebuild()).toBe(false);
    expect(idx.size).toBe(1600);
    const after = evaluate(idx, all, queries, 10, [1])[0]!;
    expect(after.avgScanned).toBeLessThan(before.avgScanned / 2);
  });

  it('l2sq and nearest helpers', () => {
    expect(l2sq([1, 2], [4, 6])).toBe(25);
    expect(nearest([1], [[0], [2]])).toBe(0); // tie → lower index
  });
});
