import { describe, it, expect } from 'vitest';
import { normalizeAnswer, exactMatch, f1Score, evaluate, type Example } from '../src/index';

/** Small seeded PRNG (mulberry32) so bootstrap results are reproducible. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('L1 · normalized exact match', () => {
  it('normalizes case, punctuation, articles and whitespace', () => {
    expect(normalizeAnswer('  The Eiffel   Tower! ')).toBe('eiffel tower');
    expect(normalizeAnswer('An apple, a day.')).toBe('apple day');
    expect(normalizeAnswer('$1,000')).toBe('1000');
    expect(normalizeAnswer('')).toBe('');
  });

  it('articles are only removed as whole words', () => {
    expect(normalizeAnswer('Theatre and anthem')).toBe('theatre and anthem');
  });

  it('exact match after normalization', () => {
    expect(exactMatch('the eiffel tower', 'Eiffel Tower.')).toBe(1);
    expect(exactMatch('Eiffel', 'Eiffel Tower')).toBe(0);
  });

  it('takes the best over several gold answers', () => {
    expect(exactMatch('NYC', ['New York City', 'NYC'])).toBe(1);
    expect(exactMatch('Boston', ['New York City', 'NYC'])).toBe(0);
  });

  it('rejects an empty gold list', () => {
    expect(() => exactMatch('x', [])).toThrow(RangeError);
  });
});

describe('L2 · token-level F1 (SQuAD style)', () => {
  it('partial overlap', () => {
    // pred: [eiffel], gold: [eiffel, tower] → P=1, R=0.5, F1=2/3
    expect(f1Score('Eiffel', 'the Eiffel Tower')).toBeCloseTo(2 / 3);
  });

  it('counts repeated tokens as a multiset, not a set', () => {
    // pred: [paris, paris, paris], gold: [paris] → common 1, P=1/3, R=1, F1=0.5
    expect(f1Score('Paris Paris Paris', 'Paris')).toBeCloseTo(0.5);
  });

  it('no overlap is 0, identical is 1', () => {
    expect(f1Score('London', 'Paris')).toBe(0);
    expect(f1Score('The Paris!', 'paris')).toBe(1);
  });

  it('empty after normalization: 1 only if both are empty', () => {
    expect(f1Score('the', 'a')).toBe(1);
    expect(f1Score('', 'Paris')).toBe(0);
    expect(f1Score('Paris', 'the')).toBe(0);
  });

  it('takes the max over gold answers', () => {
    expect(f1Score('New York', ['York', 'New York City'])).toBeCloseTo(0.8);
  });
});

describe('L3 · aggregate by category with bootstrap confidence intervals', () => {
  const EXAMPLES: Example[] = [
    { id: '1', category: 'geo', prediction: 'Paris', answers: ['Paris'] },
    { id: '2', category: 'geo', prediction: 'Lyon', answers: ['Paris'] },
    { id: '3', category: 'geo', prediction: 'Rome', answers: ['Rome'] },
    { id: '4', category: 'math', prediction: '42', answers: ['42'] },
    { id: '5', category: 'math', prediction: 'forty two', answers: ['42', 'forty-two'] },
    { id: '6', category: 'math', prediction: '7', answers: ['42'] },
  ];

  it('computes means overall and per category', () => {
    const r = evaluate(EXAMPLES, { rng: mulberry32(1), resamples: 200 });
    expect(r.overall.n).toBe(6);
    expect(r.overall.exactMatch).toBeCloseTo(3 / 6);
    expect(Object.keys(r.byCategory)).toEqual(['geo', 'math']);
    expect(r.byCategory.geo!.exactMatch).toBeCloseTo(2 / 3);
    // 'forty two' vs 'forty-two' → 'fortytwo' after removing punctuation: F1 0
    expect(r.byCategory.math!.f1).toBeCloseTo(1 / 3);
  });

  it('intervals are ordered, inside [0, 1], and contain the mean', () => {
    const r = evaluate(EXAMPLES, { rng: mulberry32(7), resamples: 1000 });
    const [lo, hi] = r.overall.f1CI;
    expect(lo).toBeLessThanOrEqual(r.overall.f1);
    expect(hi).toBeGreaterThanOrEqual(r.overall.f1);
    expect(lo).toBeGreaterThanOrEqual(0);
    expect(hi).toBeLessThanOrEqual(1);
    expect(hi - lo).toBeGreaterThan(0);
  });

  it('is deterministic for the same seed', () => {
    const a = evaluate(EXAMPLES, { rng: mulberry32(123), resamples: 300 });
    const b = evaluate(EXAMPLES, { rng: mulberry32(123), resamples: 300 });
    expect(a).toEqual(b);
  });

  it('a category with identical scores has a zero-width interval', () => {
    const allRight = EXAMPLES.filter((e) => e.id === '1' || e.id === '3');
    const r = evaluate(allRight, { rng: mulberry32(3), resamples: 100 });
    expect(r.overall.exactMatchCI).toEqual([1, 1]);
    expect(r.overall.f1CI).toEqual([1, 1]);
  });

  it('draws n random numbers per resample, for the overall set and again for each category', () => {
    let calls = 0;
    const base = mulberry32(9);
    const counting = () => { calls++; return base(); };
    evaluate(EXAMPLES, { rng: counting, resamples: 10 });
    expect(calls).toBe(6 * 10 + 3 * 10 + 3 * 10);
  });

  it('rejects empty input and bad options', () => {
    expect(() => evaluate([], { rng: mulberry32(1) })).toThrow(RangeError);
    expect(() => evaluate(EXAMPLES, { rng: mulberry32(1), resamples: 0 })).toThrow(RangeError);
    expect(() => evaluate(EXAMPLES, { rng: mulberry32(1), confidence: 1 })).toThrow(RangeError);
  });
});
