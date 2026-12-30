import { describe, it, expect } from 'vitest';
import { hashToUnit, assignVariant, ExperimentLayer, chiSquarePValue, srmCheck, type Experiment } from '../src/index';

const users = (n: number) => Array.from({ length: n }, (_, i) => `user-${i}`);

const fiftyFifty = (id: string): Experiment => ({
  id,
  variants: [
    { name: 'control', weight: 50 },
    { name: 'treatment', weight: 50 },
  ],
});

describe('L1 · deterministic weighted assignment', () => {
  it('hashToUnit is deterministic and in [0, 1)', () => {
    for (const u of users(500)) {
      const h = hashToUnit(u);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(1);
      expect(hashToUnit(u)).toBe(h);
    }
    expect(hashToUnit('a')).not.toBe(hashToUnit('b'));
  });

  it('the same user always gets the same variant', () => {
    const exp = fiftyFifty('checkout-button');
    for (const u of users(200)) {
      expect(assignVariant(exp, u)).toBe(assignVariant(exp, u));
    }
  });

  it('splits traffic roughly by weight (10% / 30% / 60%)', () => {
    const exp: Experiment = {
      id: 'pricing',
      variants: [
        { name: 'a', weight: 1 },
        { name: 'b', weight: 3 },
        { name: 'c', weight: 6 },
      ],
    };
    const counts: Record<string, number> = { a: 0, b: 0, c: 0 };
    const all = users(20_000);
    for (const u of all) counts[assignVariant(exp, u)]!++;
    expect(counts.a! / all.length).toBeCloseTo(0.1, 1);
    expect(counts.b! / all.length).toBeCloseTo(0.3, 1);
    expect(counts.c! / all.length).toBeCloseTo(0.6, 1);
  });

  it('a variant with weight 0 is never assigned', () => {
    const exp: Experiment = { id: 'x', variants: [{ name: 'off', weight: 0 }, { name: 'on', weight: 1 }] };
    for (const u of users(1000)) expect(assignVariant(exp, u)).toBe('on');
  });

  it('different experiments are independent of each other', () => {
    const e1 = fiftyFifty('exp-1');
    const e2 = fiftyFifty('exp-2');
    let both = 0;
    const all = users(10_000);
    for (const u of all) {
      if (assignVariant(e1, u) === 'treatment' && assignVariant(e2, u) === 'treatment') both++;
    }
    // Independent 50/50 splits overlap about 25% of the time, not 50% or 0%.
    expect(both / all.length).toBeGreaterThan(0.22);
    expect(both / all.length).toBeLessThan(0.28);
  });

  it('changing the salt reshuffles users', () => {
    const a = fiftyFifty('exp');
    const b = { ...fiftyFifty('exp'), salt: 'exp-v2' };
    const changed = users(2000).filter((u) => assignVariant(a, u) !== assignVariant(b, u)).length;
    expect(changed).toBeGreaterThan(800);
    expect(changed).toBeLessThan(1200);
  });

  it('rejects invalid experiments', () => {
    expect(() => assignVariant({ id: 'e', variants: [] }, 'u')).toThrow(RangeError);
    expect(() => assignVariant({ id: 'e', variants: [{ name: 'a', weight: 0 }] }, 'u')).toThrow(RangeError);
    expect(() => assignVariant({ id: 'e', variants: [{ name: 'a', weight: -1 }, { name: 'b', weight: 2 }] }, 'u')).toThrow(
      RangeError,
    );
    expect(() => assignVariant({ id: 'e', variants: [{ name: 'a', weight: 1 }, { name: 'a', weight: 1 }] }, 'u')).toThrow(
      RangeError,
    );
  });
});

describe('L2 · mutually exclusive layers', () => {
  it('allocates contiguous bucket ranges in order', () => {
    const layer = new ExperimentLayer('ui', 100);
    expect(layer.addExperiment(fiftyFifty('a'), 30)).toEqual({ experimentId: 'a', start: 0, end: 30 });
    expect(layer.addExperiment(fiftyFifty('b'), 50)).toEqual({ experimentId: 'b', start: 30, end: 80 });
    expect(layer.ranges()).toEqual([
      { experimentId: 'a', start: 0, end: 30 },
      { experimentId: 'b', start: 30, end: 80 },
    ]);
  });

  it('a user lands in the experiment that owns their bucket, or in none', () => {
    const layer = new ExperimentLayer('ui', 100);
    layer.addExperiment(fiftyFifty('a'), 30);
    layer.addExperiment(fiftyFifty('b'), 50);
    let inA = 0;
    let none = 0;
    for (const u of users(5000)) {
      const bucket = layer.bucketOf(u);
      expect(bucket).toBeGreaterThanOrEqual(0);
      expect(bucket).toBeLessThan(100);
      const result = layer.assign(u);
      if (bucket < 30) {
        expect(result?.experimentId).toBe('a');
        inA++;
      } else if (bucket < 80) {
        expect(result?.experimentId).toBe('b');
      } else {
        expect(result).toBeNull();
        none++;
      }
      if (result) expect(result.variant).toBe(assignVariant(result.experimentId === 'a' ? fiftyFifty('a') : fiftyFifty('b'), u));
    }
    expect(inA / 5000).toBeCloseTo(0.3, 1);
    expect(none / 5000).toBeCloseTo(0.2, 1);
  });

  it('throws when the layer is full or the id is duplicated', () => {
    const layer = new ExperimentLayer('ui', 100);
    layer.addExperiment(fiftyFifty('a'), 70);
    expect(() => layer.addExperiment(fiftyFifty('b'), 31)).toThrow(/space/);
    expect(() => layer.addExperiment(fiftyFifty('a'), 10)).toThrow(/exists/);
    expect(() => layer.addExperiment(fiftyFifty('c'), 0)).toThrow(RangeError);
    expect(layer.addExperiment(fiftyFifty('b'), 30)).toEqual({ experimentId: 'b', start: 70, end: 100 });
  });

  it('removing an experiment frees its buckets for first-fit reuse', () => {
    const layer = new ExperimentLayer('ui', 100);
    layer.addExperiment(fiftyFifty('a'), 30);
    layer.addExperiment(fiftyFifty('b'), 30);
    expect(layer.removeExperiment('a')).toBe(true);
    expect(layer.removeExperiment('a')).toBe(false);
    expect(layer.addExperiment(fiftyFifty('c'), 20)).toEqual({ experimentId: 'c', start: 0, end: 20 });
    // 10 free buckets at 20..30 are too small, so this one goes after b.
    expect(layer.addExperiment(fiftyFifty('d'), 15)).toEqual({ experimentId: 'd', start: 60, end: 75 });
  });

  it('two layers are independent: being in one says nothing about the other', () => {
    const ui = new ExperimentLayer('ui', 100);
    const ranking = new ExperimentLayer('ranking', 100);
    ui.addExperiment(fiftyFifty('ui-exp'), 50);
    ranking.addExperiment(fiftyFifty('rank-exp'), 50);
    let both = 0;
    for (const u of users(10_000)) if (ui.assign(u) && ranking.assign(u)) both++;
    expect(both / 10_000).toBeGreaterThan(0.22);
    expect(both / 10_000).toBeLessThan(0.28);
  });

  it('rejects an invalid bucket total', () => {
    expect(() => new ExperimentLayer('x', 0)).toThrow(RangeError);
  });
});

describe('L3 · sample ratio mismatch', () => {
  it('chiSquarePValue matches known values', () => {
    expect(chiSquarePValue(3.841458820694124, 1)).toBeCloseTo(0.05, 4);
    expect(chiSquarePValue(5.991464547107979, 2)).toBeCloseTo(0.05, 4);
    expect(chiSquarePValue(4, 2)).toBeCloseTo(Math.exp(-2), 6); // df=2 has a closed form
    expect(chiSquarePValue(0, 3)).toBe(1);
    expect(chiSquarePValue(30, 4)).toBeLessThan(1e-5);
  });

  it('a perfect split has chi-square 0 and p-value 1', () => {
    const r = srmCheck({ control: 5000, treatment: 5000 }, { control: 50, treatment: 50 });
    expect(r.chiSquare).toBe(0);
    expect(r.degreesOfFreedom).toBe(1);
    expect(r.pValue).toBeCloseTo(1, 6);
    expect(r.mismatch).toBe(false);
  });

  it('computes chi-square and flags a real mismatch', () => {
    const small = srmCheck({ control: 5100, treatment: 4900 }, { control: 1, treatment: 1 });
    expect(small.chiSquare).toBeCloseTo(4, 6);
    expect(small.pValue).toBeCloseTo(0.0455, 3);
    expect(small.mismatch).toBe(false); // default alpha is 0.001
    expect(srmCheck({ control: 5100, treatment: 4900 }, { control: 1, treatment: 1 }, 0.05).mismatch).toBe(true);

    const big = srmCheck({ control: 50_500, treatment: 49_500 }, { control: 1, treatment: 1 });
    expect(big.chiSquare).toBeCloseTo(10, 6);
    expect(big.pValue).toBeLessThan(0.002);
  });

  it('uses unequal expected weights', () => {
    // 10/90 split, observed exactly as planned.
    const ok = srmCheck({ a: 1000, b: 9000 }, { a: 10, b: 90 });
    expect(ok.chiSquare).toBeCloseTo(0, 9);
    // Observed as if it were 50/50: hugely wrong.
    const bad = srmCheck({ a: 5000, b: 5000 }, { a: 10, b: 90 });
    expect(bad.mismatch).toBe(true);
    const three = srmCheck({ a: 100, b: 100, c: 100 }, { a: 1, b: 1, c: 1 });
    expect(three.degreesOfFreedom).toBe(2);
  });

  it('end to end: assignments from assignVariant pass the SRM check', () => {
    const exp: Experiment = { id: 'e2e', variants: [{ name: 'a', weight: 20 }, { name: 'b', weight: 80 }] };
    const counts: Record<string, number> = { a: 0, b: 0 };
    for (const u of users(10_000)) counts[assignVariant(exp, u)]!++;
    expect(srmCheck(counts, { a: 20, b: 80 }).mismatch).toBe(false);
  });

  it('rejects invalid input', () => {
    expect(() => srmCheck({ a: 1 }, { a: 1 })).toThrow(RangeError);
    expect(() => srmCheck({ a: 0, b: 0 }, { a: 1, b: 1 })).toThrow(/observations/);
    expect(() => srmCheck({ a: 1, c: 1 }, { a: 1, b: 1 })).toThrow(/match/);
    expect(() => srmCheck({ a: 1, b: 1 }, { a: 0, b: 1 })).toThrow(RangeError);
  });
});
