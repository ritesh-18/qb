import { describe, it, expect, vi } from 'vitest';
import { softmax, argmax, mulberry32, filterLogits, sample, applyPenalties } from '../src/index';

// A tiny LCG used only by the tests, so distribution checks don't depend on your mulberry32.
function testRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const fixed = (r: number) => () => r;

describe('L1 · stable softmax and argmax', () => {
  it('softmax sums to 1 and preserves order', () => {
    const p = softmax([1, 2, 3]);
    expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(p[2]!).toBeGreaterThan(p[1]!);
    expect(p[0]).toBeCloseTo(Math.exp(1) / (Math.exp(1) + Math.exp(2) + Math.exp(3)), 12);
  });

  it('is numerically stable for huge logits', () => {
    const p = softmax([1000, 1000, 999]);
    expect(p.every(Number.isFinite)).toBe(true);
    expect(p[0]).toBeCloseTo(p[1]!, 12);
    expect(softmax([-1000, -1000])).toEqual([0.5, 0.5]);
  });

  it('-Infinity logits get probability 0; all -Infinity throws', () => {
    expect(softmax([0, -Infinity])).toEqual([1, 0]);
    expect(() => softmax([-Infinity, -Infinity])).toThrow(RangeError);
  });

  it('argmax returns the first index of the maximum', () => {
    expect(argmax([1, 5, 5, 2])).toBe(1);
    expect(argmax([-3])).toBe(0);
  });

  it('empty input throws', () => {
    expect(() => softmax([])).toThrow(RangeError);
    expect(() => argmax([])).toThrow(RangeError);
  });
});

describe('L2 · temperature, top-k, top-p sampling', () => {
  it('mulberry32 is deterministic per seed and returns values in [0, 1)', () => {
    const a = mulberry32(42), b = mulberry32(42), c = mulberry32(7);
    const xs = Array.from({ length: 100 }, a);
    expect(Array.from({ length: 100 }, b)).toEqual(xs);
    expect(Array.from({ length: 100 }, c)).not.toEqual(xs);
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
  });

  it('temperature 0 is greedy and never calls the rng', () => {
    const rng = vi.fn(() => 0.5);
    expect(sample([1, 3, 2], { temperature: 0 }, rng)).toBe(1);
    expect(rng).not.toHaveBeenCalled();
  });

  it('inverse-CDF sampling walks tokens in index order', () => {
    const logits = [Math.log(0.2), Math.log(0.5), Math.log(0.3)];
    expect(sample(logits, {}, fixed(0))).toBe(0);
    expect(sample(logits, {}, fixed(0.19))).toBe(0);
    expect(sample(logits, {}, fixed(0.21))).toBe(1);
    expect(sample(logits, {}, fixed(0.71))).toBe(2);
    expect(sample(logits, {}, fixed(0.999999))).toBe(2);
  });

  it('temperature divides logits: low sharpens, high flattens', () => {
    expect(filterLogits([2, 4], { temperature: 2 })).toEqual([1, 2]);
    const cold = softmax(filterLogits([1, 2], { temperature: 0.1 }));
    const hot = softmax(filterLogits([1, 2], { temperature: 10 }));
    expect(cold[1]!).toBeGreaterThan(0.99);
    expect(hot[1]!).toBeLessThan(0.53);
  });

  it('top-k keeps the k largest logits (ties go to the lower index)', () => {
    expect(filterLogits([1, 3, 3, 0], { topK: 2 })).toEqual([-Infinity, 3, 3, -Infinity]);
    expect(filterLogits([5, 1, 5, 5], { topK: 2 })).toEqual([5, -Infinity, 5, -Infinity]);
    expect(filterLogits([1, 2], { topK: 10 })).toEqual([1, 2]);
  });

  it('top-p keeps the smallest prefix reaching topP, including the token that crosses it', () => {
    const logits = [Math.log(0.1), Math.log(0.5), Math.log(0.3), Math.log(0.1)];
    expect(filterLogits(logits, { topP: 0.8 }).map(Number.isFinite)).toEqual([false, true, true, false]);
    expect(filterLogits(logits, { topP: 0.6 }).map(Number.isFinite)).toEqual([false, true, true, false]);
    expect(filterLogits(logits, { topP: 0.4 }).map(Number.isFinite)).toEqual([false, true, false, false]);
    expect(filterLogits(logits, { topP: 1 }).map(Number.isFinite)).toEqual([true, true, true, true]);
  });

  it('sampled frequencies match the probabilities', () => {
    const logits = [Math.log(0.7), Math.log(0.2), Math.log(0.1)];
    const rng = testRng(123);
    const counts = [0, 0, 0];
    for (let i = 0; i < 20000; i++) counts[sample(logits, {}, rng)]!++;
    expect(counts[0]! / 20000).toBeCloseTo(0.7, 1);
    expect(counts[1]! / 20000).toBeCloseTo(0.2, 1);
    expect(counts[2]! / 20000).toBeCloseTo(0.1, 1);
  });

  it('filtered tokens are never sampled', () => {
    const rng = testRng(9);
    for (let i = 0; i < 500; i++) {
      expect([0, 1]).toContain(sample([5, 4, 1, 0], { topK: 2 }, rng));
    }
  });

  it('rejects bad options', () => {
    expect(() => filterLogits([1], { temperature: -1 })).toThrow(RangeError);
    expect(() => filterLogits([1], { topK: 0 })).toThrow(RangeError);
    expect(() => filterLogits([1], { topP: 0 })).toThrow(RangeError);
    expect(() => filterLogits([1], { topP: 1.5 })).toThrow(RangeError);
  });
});

describe('L3 · repetition penalty and logit bias', () => {
  it('repetition penalty divides positive logits and multiplies negative ones', () => {
    const out = applyPenalties([4, -2, 1], { generated: [0, 1], repetitionPenalty: 2 });
    expect(out).toEqual([2, -4, 1]);
  });

  it('applies the repetition penalty once per distinct token, not per occurrence', () => {
    const out = applyPenalties([8, 0], { generated: [0, 0, 0], repetitionPenalty: 2 });
    expect(out).toEqual([4, 0]);
  });

  it('presence penalty applies once, frequency penalty per occurrence', () => {
    const out = applyPenalties([10, 10, 10], { generated: [0, 0, 0, 1], presencePenalty: 1, frequencyPenalty: 0.5 });
    expect(out).toEqual([10 - 1 - 1.5, 10 - 1 - 0.5, 10]);
  });

  it('logit bias adds to logits, and -100 bans a token completely', () => {
    const out = applyPenalties([1, 2, 3], { generated: [], logitBias: { 0: 5, 2: -100 } });
    expect(out).toEqual([6, 2, -Infinity]);
    const rng = testRng(1);
    for (let i = 0; i < 200; i++) expect(sample(out, {}, rng)).not.toBe(2);
  });

  it('does not mutate the input logits', () => {
    const logits = [1, 2];
    applyPenalties(logits, { generated: [0], repetitionPenalty: 3, logitBias: { 1: 1 } });
    expect(logits).toEqual([1, 2]);
  });

  it('a strong penalty changes the greedy choice', () => {
    const logits = [3, 2.5, 0];
    expect(sample(logits, { temperature: 0 }, fixed(0))).toBe(0);
    const penalised = applyPenalties(logits, { generated: [0], repetitionPenalty: 1.5 });
    expect(sample(penalised, { temperature: 0 }, fixed(0))).toBe(1);
  });

  it('rejects out-of-range token ids and a non-positive penalty', () => {
    expect(() => applyPenalties([1, 2], { generated: [5] })).toThrow(RangeError);
    expect(() => applyPenalties([1, 2], { generated: [], logitBias: { 9: 1 } })).toThrow(RangeError);
    expect(() => applyPenalties([1, 2], { generated: [], repetitionPenalty: 0 })).toThrow(RangeError);
  });
});
