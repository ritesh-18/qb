import { describe, it, expect } from 'vitest';
import { kmeans, initRandom, initPlusPlus, silhouetteScore, elbowCurve, chooseElbow, type Point } from '../src/index';

/** Returns the given values in order, then repeats them. */
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length]!;
};
function lcg(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

const line: Point[] = [[0], [1], [10], [11], [20], [21]];
const blobs: Point[] = [
  [0, 0], [0.5, 0.2], [0.2, 0.6],
  [10, 10], [10.4, 9.8], [9.7, 10.3],
  [0, 10], [0.3, 10.2], [-0.2, 9.9],
];

/** True if points in the same blob share a label and different blobs have different labels. */
function recoversBlobs(labels: number[]): boolean {
  const groups = [labels.slice(0, 3), labels.slice(3, 6), labels.slice(6, 9)];
  return groups.every((g) => new Set(g).size === 1) && new Set(groups.map((g) => g[0])).size === 3;
}

describe('L1 · k-means with seeded random init', () => {
  it('initRandom draws floor(rng() * n) and re-draws duplicates', () => {
    expect(initRandom(line, 3, seq(0, 0.05, 0.5, 0.9))).toEqual([0, 3, 5]);
  });

  it('finds the clusters and reports centroids, labels and inertia', () => {
    const r = kmeans(line, 3, { rng: seq(0, 0.34, 0.67) }); // picks indices 0, 2, 4
    expect(r.labels).toEqual([0, 0, 1, 1, 2, 2]);
    expect(r.centroids).toEqual([[0.5], [10.5], [20.5]]);
    expect(r.inertia).toBeCloseTo(1.5, 12);
    expect(r.converged).toBe(true);
  });

  it('a bad start can get stuck in a local optimum (and that is expected)', () => {
    const r = kmeans(line, 3, { rng: seq(0, 0.17, 0.34) }); // indices 0, 1, 2
    expect(r.inertia).toBeCloseTo(101, 12);
  });

  it('an empty cluster keeps its centroid instead of becoming NaN', () => {
    const pts: Point[] = [[0], [0], [10]];
    const r = kmeans(pts, 2, { rng: seq(0, 0.4) }); // both start at 0, so cluster 1 is empty at first
    expect(r.centroids.flat().every(Number.isFinite)).toBe(true);
    expect(r.centroids).toEqual([[10], [0]]);
    expect(r.labels).toEqual([1, 1, 0]);
    expect(r.iterations).toBe(3);
  });

  it('maxIter caps the work', () => {
    const r = kmeans(line, 3, { rng: seq(0, 0.17, 0.34), maxIter: 1 });
    expect(r.iterations).toBe(1);
    expect(r.converged).toBe(false);
  });

  it('rejects bad k and bad points', () => {
    expect(() => kmeans(line, 0, { rng: seq(0) })).toThrow(RangeError);
    expect(() => kmeans(line, 7, { rng: seq(0) })).toThrow(RangeError);
    expect(() => kmeans([[1, 2], [3]], 1, { rng: seq(0) })).toThrow(RangeError);
  });
});

describe('L2 · k-means++ and convergence', () => {
  it('initPlusPlus picks points with probability proportional to D²', () => {
    // first: index 0. D² = [0,1,100,121,400,441], total 1063, r = 531.5 → index 4.
    // then D² = [0,1,100,81,0,1], total 183, r = 91.5 → index 2.
    expect(initPlusPlus(line, 3, seq(0, 0.5, 0.5))).toEqual([0, 4, 2]);
  });

  it('never picks a point that is already a centre (D² = 0)', () => {
    const pts: Point[] = [[0], [0], [0], [5]];
    expect(initPlusPlus(pts, 2, seq(0, 0))).toEqual([0, 3]);
    expect(() => initPlusPlus(pts, 3, seq(0, 0, 0))).toThrow(/distinct/);
  });

  it('k-means++ recovers well-separated blobs for many seeds', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = kmeans(blobs, 3, { rng: lcg(seed), init: 'kmeans++' });
      expect(recoversBlobs(r.labels)).toBe(true);
    }
  });

  it('nInit keeps the run with the lowest inertia', () => {
    const rng = seq(0, 0.17, 0.34, 0, 0.34, 0.67); // run 1 is the bad start, run 2 the good one
    const r = kmeans(line, 3, { rng, nInit: 2 });
    expect(r.inertia).toBeCloseTo(1.5, 12);
  });

  it('tol stops as soon as centroids move less than tol', () => {
    const exact = kmeans(blobs, 3, { rng: lcg(3), init: 'kmeans++' });
    const loose = kmeans(blobs, 3, { rng: lcg(3), init: 'kmeans++', tol: 1e9 });
    expect(loose.iterations).toBe(1);
    expect(loose.converged).toBe(true);
    expect(exact.iterations).toBeGreaterThanOrEqual(loose.iterations);
  });
});

describe('L3 · silhouette score and elbow choice', () => {
  it('silhouette by hand', () => {
    const s = silhouetteScore([[0], [1], [10], [11]], [0, 0, 1, 1]);
    expect(s).toBeCloseTo((9.5 / 10.5 + 8.5 / 9.5) / 2, 12);
  });

  it('singletons score 0; a wrong clustering scores lower than the right one', () => {
    const s = silhouetteScore([[0], [1], [5]], [0, 0, 1]);
    const p0 = (5 - 1) / 5, p1 = (4 - 1) / 4; // point 2 is alone → 0
    expect(s).toBeCloseTo((p0 + p1 + 0) / 3, 12);
    const good = silhouetteScore(line, [0, 0, 1, 1, 2, 2]);
    const bad = silhouetteScore(line, [0, 1, 2, 0, 1, 2]);
    expect(good).toBeGreaterThan(0.8);
    expect(bad).toBeLessThan(0);
  });

  it('silhouette needs between 2 and n − 1 clusters', () => {
    expect(() => silhouetteScore(line, [0, 0, 0, 0, 0, 0])).toThrow(RangeError);
    expect(() => silhouetteScore(line, [0, 1, 2, 3, 4, 5])).toThrow(RangeError);
  });

  it('chooseElbow picks the point farthest from the first-to-last chord', () => {
    const curve = [100, 80, 60, 15, 12, 10].map((inertia, i) => ({ k: i + 1, inertia }));
    expect(chooseElbow(curve)).toBe(4);
    expect(() => chooseElbow(curve.slice(0, 2))).toThrow(RangeError);
  });

  it('elbowCurve + chooseElbow find k = 3 for three blobs', () => {
    const curve = elbowCurve(blobs, [1, 2, 3, 4, 5, 6], { rng: lcg(7), init: 'kmeans++', nInit: 3 });
    expect(curve.map((p) => p.k)).toEqual([1, 2, 3, 4, 5, 6]);
    for (let i = 1; i < curve.length; i++) expect(curve[i]!.inertia).toBeLessThanOrEqual(curve[i - 1]!.inertia + 1e-9);
    expect(chooseElbow(curve)).toBe(3);
  });
});
