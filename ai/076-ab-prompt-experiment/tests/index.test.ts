import { describe, it, expect } from 'vitest';
import { Experiment, fnv1a, normalCdf, twoProportionZTest } from '../src/index';

const fifty = () => [
  { name: 'control', weight: 1 },
  { name: 'new-prompt', weight: 1 },
];

describe('L1 · deterministic assignment', () => {
  it('fnv1a matches the reference 32-bit FNV-1a values', () => {
    expect(fnv1a('')).toBe(0x811c9dc5);
    expect(fnv1a('hello')).toBe(0x4f9f2cab);
    expect(fnv1a('a')).toBeGreaterThanOrEqual(0); // unsigned
  });

  it('the same user always gets the same variant, even in a new instance', () => {
    const a = new Experiment('summary-prompt-v2', fifty());
    const b = new Experiment('summary-prompt-v2', fifty());
    for (let i = 0; i < 200; i++) {
      const u = `user-${i}`;
      expect(a.assign(u)).toBe(a.assign(u));
      expect(b.assign(u)).toBe(a.assign(u));
    }
  });

  it('splits traffic close to the weights', () => {
    const e = new Experiment('w', [
      { name: 'A', weight: 9 },
      { name: 'B', weight: 1 },
    ]);
    let b = 0;
    for (let i = 0; i < 10_000; i++) if (e.assign(`user-${i}`) === 'B') b++;
    expect(b).toBeGreaterThan(850);
    expect(b).toBeLessThan(1150);
  });

  it('different experiments assign independently', () => {
    const e1 = new Experiment('exp', fifty());
    const e2 = new Experiment('exp2', fifty());
    let same = 0;
    for (let i = 0; i < 10_000; i++) if (e1.assign(`u${i}`) === e2.assign(`u${i}`)) same++;
    expect(same / 10_000).toBeGreaterThan(0.45);
    expect(same / 10_000).toBeLessThan(0.55);
  });

  it('validates the variants', () => {
    expect(() => new Experiment('x', [{ name: 'only', weight: 1 }])).toThrow(RangeError);
    expect(() => new Experiment('x', [{ name: 'a', weight: 1 }, { name: 'b', weight: 0 }])).toThrow(RangeError);
    expect(() => new Experiment('x', [{ name: 'a', weight: 1 }, { name: 'a', weight: 1 }])).toThrow(/duplicate/);
  });
});

describe('L2 · exposures, outcomes and rates', () => {
  it('counts each user once per variant and computes rates', () => {
    const e = new Experiment('exp', fifty());
    const users = Array.from({ length: 40 }, (_, i) => `u${i}`);
    for (const u of users) e.recordExposure(u);
    for (const u of users) e.recordExposure(u); // repeat visits
    const res = e.results();
    expect(res.map((r) => r.variant)).toEqual(['control', 'new-prompt']);
    expect(res[0]!.exposures + res[1]!.exposures).toBe(40);
    expect(res.every((r) => r.conversions === 0 && r.rate === 0)).toBe(true);
  });

  it('recordExposure returns the assigned variant', () => {
    const e = new Experiment('exp', fifty());
    expect(e.recordExposure('alice')).toBe(e.assign('alice'));
  });

  it('a user converts at most once; failures do not undo a success', () => {
    const e = new Experiment('exp', fifty());
    const v = e.recordExposure('alice');
    e.recordOutcome('alice', true);
    e.recordOutcome('alice', true);
    e.recordOutcome('alice', false);
    const r = e.results().find((x) => x.variant === v)!;
    expect(r).toEqual({ variant: v, exposures: 1, conversions: 1, rate: 1 });
  });

  it('outcomes from unexposed users are rejected', () => {
    const e = new Experiment('exp', fifty());
    expect(() => e.recordOutcome('ghost', true)).toThrow(/not exposed/);
  });

  it('variants with no traffic show zeros', () => {
    const e = new Experiment('exp', fifty());
    expect(e.results()).toEqual([
      { variant: 'control', exposures: 0, conversions: 0, rate: 0 },
      { variant: 'new-prompt', exposures: 0, conversions: 0, rate: 0 },
    ]);
  });
});

describe('L3 · two-proportion z-test', () => {
  it('normalCdf is accurate', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 4);
    expect(normalCdf(-1.96)).toBeCloseTo(0.025, 4);
  });

  it('10% vs 13% on 1000 users each is significant at 5%', () => {
    const r = twoProportionZTest(100, 1000, 130, 1000);
    expect(r.z).toBeCloseTo(2.1027, 3);
    expect(r.pValue).toBeCloseTo(0.0355, 3);
    expect(r.significant).toBe(true);
    expect(r.lift).toBeCloseTo(0.3, 10);
  });

  it('10% vs 11% on 1000 users each is not significant', () => {
    const r = twoProportionZTest(100, 1000, 110, 1000);
    expect(r.pValue).toBeGreaterThan(0.4);
    expect(r.significant).toBe(false);
    expect(twoProportionZTest(100, 1000, 130, 1000, 0.01).significant).toBe(false); // stricter alpha
  });

  it('handles zero variance and invalid input', () => {
    expect(twoProportionZTest(0, 50, 0, 50)).toEqual({ z: 0, pValue: 1, significant: false, lift: 0 });
    expect(() => twoProportionZTest(1, 0, 1, 10)).toThrow(RangeError);
    expect(() => twoProportionZTest(11, 10, 1, 10)).toThrow(RangeError);
  });

  it('analyze compares every treatment to the control', () => {
    const e = new Experiment('checkout-copy', [
      { name: 'control', weight: 1 },
      { name: 'friendly', weight: 1 },
      { name: 'short', weight: 1 },
    ]);
    // Simulated truth: control 10%, friendly 20%, short 10%. Deterministic by user index.
    for (let i = 0; i < 6000; i++) {
      const u = `user-${i}`;
      const v = e.recordExposure(u);
      const rate = v === 'friendly' ? 0.2 : 0.1;
      if ((fnv1a(`outcome:${u}`) % 1000) / 1000 < rate) e.recordOutcome(u, true);
    }
    const out = e.analyze('control');
    expect(out.map((o) => o.variant)).toEqual(['friendly', 'short']);
    expect(out[0]!.significant).toBe(true);
    expect(out[0]!.lift).toBeGreaterThan(0.5);
    expect(out[1]!.significant).toBe(false);
    expect(() => e.analyze('missing')).toThrow(/unknown variant/);
  });
});
