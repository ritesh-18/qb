import { describe, it, expect } from 'vitest';
import { NSW, HNSW, l2sq, bruteForce, recallAt, sweepEf, tuneEf, type LabeledVector } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function dataset(n: number, dim: number, seed: number): LabeledVector[] {
  const rnd = mulberry32(seed);
  return Array.from({ length: n }, (_, i) => ({ id: `v${i}`, vector: Array.from({ length: dim }, () => rnd()) }));
}
const queriesOf = (n: number, dim: number, seed: number) => dataset(n, dim, seed).map((d) => d.vector);

describe('L1 · single-layer navigable small world', () => {
  it('l2sq is the squared Euclidean distance', () => {
    expect(l2sq([0, 0], [3, 4])).toBe(25);
  });

  it('empty index returns nothing; one point is always the answer', () => {
    const g = new NSW();
    expect(g.search([1, 2], 3)).toEqual([]);
    expect(g.greedySearch([1, 2])).toBeUndefined();
    g.add('only', [0, 0]);
    expect(g.search([5, 5], 3)).toEqual([{ id: 'only', distance: 50 }]);
    expect(g.greedySearch([5, 5])).toEqual({ id: 'only', distance: 50 });
  });

  it('finds exact neighbours on a small line of points', () => {
    const g = new NSW({ M: 2, efConstruction: 4 });
    for (let i = 0; i < 20; i++) g.add(`p${i}`, [i, 0]);
    expect(g.search([7.2, 0], 3).map((n) => n.id)).toEqual(['p7', 'p8', 'p6']);
    expect(g.greedySearch([13.9, 0])!.id).toBe('p14');
  });

  it('beam search has high recall on random data', () => {
    const data = dataset(400, 8, 1);
    const g = new NSW({ M: 8, efConstruction: 32 });
    data.forEach((d) => g.add(d.id, d.vector));
    expect(recallAt(g, data, queriesOf(20, 8, 2), 5, 40)).toBeGreaterThanOrEqual(0.9);
  });

  it('keeps every node degree at or below 2M, and links both ways', () => {
    const data = dataset(200, 4, 3);
    const g = new NSW({ M: 4 });
    data.forEach((d) => g.add(d.id, d.vector));
    for (const d of data) expect(g.neighbors(d.id).length).toBeLessThanOrEqual(8);
    const two = new NSW({ M: 4 });
    two.add('x', [0, 0]);
    two.add('y', [1, 1]);
    expect([two.neighbors('x'), two.neighbors('y')]).toEqual([['y'], ['x']]);
    expect(() => two.neighbors('nope')).toThrow(/unknown/);
  });

  it('rejects duplicate ids, wrong dimensions and bad M', () => {
    const g = new NSW();
    g.add('a', [1, 2]);
    expect(() => g.add('a', [3, 4])).toThrow(/exists/);
    expect(() => g.add('b', [1, 2, 3])).toThrow(RangeError);
    expect(() => g.search([1], 1)).toThrow(RangeError);
    expect(() => new NSW({ M: 1 })).toThrow(RangeError);
  });
});

describe('L2 · multi-layer HNSW', () => {
  it('levels come from the injected rng', () => {
    const high = new HNSW({ M: 4, rng: () => 0.99 }); // floor(-ln(0.01) / ln 4) = 3
    high.add('a', [0, 0]);
    expect(high.levelOf('a')).toBe(3);
    expect(high.maxLevel).toBe(3);
    const flat = new HNSW({ M: 4, rng: () => 0 });
    flat.add('a', [0, 0]);
    flat.add('b', [1, 1]);
    expect([flat.levelOf('a'), flat.levelOf('b'), flat.maxLevel]).toEqual([0, 0, 0]);
  });

  it('the same seed builds the same index', () => {
    const data = dataset(300, 8, 4);
    const build = () => {
      const h = new HNSW({ M: 6, rng: mulberry32(42) });
      data.forEach((d) => h.add(d.id, d.vector));
      return h;
    };
    const a = build();
    const b = build();
    expect(data.map((d) => a.levelOf(d.id))).toEqual(data.map((d) => b.levelOf(d.id)));
    const q = queriesOf(1, 8, 5)[0]!;
    expect(a.search(q, 10, 50)).toEqual(b.search(q, 10, 50));
    expect(a.maxLevel).toBeGreaterThan(0);
  });

  it('reaches recall@10 >= 0.95 with a reasonable efSearch', () => {
    const data = dataset(1000, 16, 6);
    const h = new HNSW({ M: 8, efConstruction: 64, rng: mulberry32(7) });
    data.forEach((d) => h.add(d.id, d.vector));
    expect(recallAt(h, data, queriesOf(25, 16, 8), 10, 64)).toBeGreaterThanOrEqual(0.95);
  });

  it('upper layers have at most M links, layer 0 at most 2M', () => {
    const data = dataset(300, 4, 9);
    const h = new HNSW({ M: 4, rng: mulberry32(10) });
    data.forEach((d) => h.add(d.id, d.vector));
    for (const d of data) {
      expect(h.neighbors(d.id, 0).length).toBeLessThanOrEqual(8);
      for (let l = 1; l <= h.levelOf(d.id); l++) expect(h.neighbors(d.id, l).length).toBeLessThanOrEqual(4);
    }
  });

  it('a search computes far fewer distances than brute force', () => {
    const data = dataset(2000, 8, 11);
    const h = new HNSW({ M: 8, efConstruction: 48, rng: mulberry32(12) });
    data.forEach((d) => h.add(d.id, d.vector));
    h.resetStats();
    h.search(queriesOf(1, 8, 13)[0]!, 10, 32);
    expect(h.stats().distanceComputations).toBeGreaterThan(0);
    expect(h.stats().distanceComputations).toBeLessThan(1000);
  });
});

describe('L3 · measure recall and tune ef', () => {
  const data = dataset(800, 12, 14);
  const queries = queriesOf(20, 12, 15);
  const build = () => {
    const h = new HNSW({ M: 4, efConstruction: 16, rng: mulberry32(16) }); // small on purpose: ef matters
    data.forEach((d) => h.add(d.id, d.vector));
    return h;
  };

  it('bruteForce returns the true nearest neighbours in order', () => {
    const pts = [{ id: 'a', vector: [0, 0] }, { id: 'b', vector: [5, 5] }, { id: 'c', vector: [1, 1] }];
    expect(bruteForce(pts, [0.2, 0.2], 2)).toEqual([
      { id: 'a', distance: l2sq([0.2, 0.2], [0, 0]) },
      { id: 'c', distance: l2sq([0.2, 0.2], [1, 1]) },
    ]);
  });

  it('sweepEf: more ef means more work and at least as much recall', () => {
    const rows = sweepEf(build(), data, queries, 10, [100, 10, 30]);
    expect(rows.map((r) => r.ef)).toEqual([10, 30, 100]);
    expect(rows[2]!.recall).toBeGreaterThanOrEqual(rows[0]!.recall);
    expect(rows[2]!.recall).toBeGreaterThanOrEqual(0.9);
    expect(rows[0]!.avgDistanceComputations).toBeLessThan(rows[2]!.avgDistanceComputations);
  });

  it('tuneEf returns the smallest ef that reaches the target', () => {
    const h = build();
    const rows = sweepEf(h, data, queries, 10, [10, 20, 40, 80, 160]);
    const best = tuneEf(h, data, queries, 10, 0.9, [160, 80, 40, 20, 10]);
    expect(best).not.toBeNull();
    expect(best!.ef).toBe(rows.find((r) => r.recall >= 0.9)!.ef);
  });

  it('tuneEf returns null when the target is impossible', () => {
    expect(tuneEf(build(), data, queries, 10, 1.01, [10, 20])).toBeNull();
  });
});
