import { describe, it, expect, vi } from 'vitest';
import { FewShotSelector, cosine, formatExample, type Example } from '../src/index';

// A fake embedder: a lookup table of hand-made 2D vectors, so similarities are easy to reason about.
const table: Record<string, number[]> = {
  q: [1, 0],
  a: [1, 0], // identical to the query
  b: [0.9, 0.1],
  c: [0.89, 0.11], // nearly a duplicate of b
  d: [0.5, 0.5],
  e: [0, 1], // orthogonal to the query
  z: [0, 0], // zero vector
};
const embed = (t: string) => {
  const v = table[t];
  if (!v) throw new Error(`no vector for ${t}`);
  return v;
};
const ex = (id: string, label?: string, output = 'out'): Example => ({ id, input: id, output, label });
const ids = (xs: Example[]) => xs.map((x) => x.id);
// 1 token per character keeps budgets readable. formatExample('x') = "Input: x\nOutput: out" = 20 chars.
const chars = (s: string) => s.length;

describe('L1 · top-k by similarity', () => {
  it('cosine handles parallel, orthogonal and zero vectors', () => {
    expect(cosine([1, 0], [2, 0])).toBeCloseTo(1);
    expect(cosine([1, 0], [0, 3])).toBeCloseTo(0);
    expect(cosine([0, 0], [1, 1])).toBe(0);
    expect(() => cosine([1], [1, 2])).toThrow(RangeError);
  });

  it('returns the k most similar examples, best first', () => {
    const s = new FewShotSelector([ex('e'), ex('d'), ex('a'), ex('b')], embed);
    expect(ids(s.select('q', 2))).toEqual(['a', 'b']);
    expect(ids(s.select('q', 4))).toEqual(['a', 'b', 'd', 'e']);
  });

  it('k larger than the pool returns everything; k = 0 returns nothing', () => {
    const s = new FewShotSelector([ex('a'), ex('e')], embed);
    expect(ids(s.select('q', 10))).toEqual(['a', 'e']);
    expect(s.select('q', 0)).toEqual([]);
    expect(new FewShotSelector([], embed).select('q', 3)).toEqual([]);
  });

  it('ties keep insertion order', () => {
    const s = new FewShotSelector([{ id: 'x1', input: 'a', output: '1' }, { id: 'x2', input: 'a', output: '2' }], embed);
    expect(ids(s.select('q', 2))).toEqual(['x1', 'x2']);
  });

  it('embeds each example once, not on every query', () => {
    const spy = vi.fn(embed);
    const s = new FewShotSelector([ex('a'), ex('b'), ex('c')], spy);
    s.select('q', 1);
    s.select('q', 2);
    expect(spy).toHaveBeenCalledTimes(3 + 2); // 3 examples + 2 queries
    expect(s.size).toBe(3);
  });

  it('rejects bad k and duplicate ids', () => {
    const s = new FewShotSelector([ex('a')], embed);
    expect(() => s.select('q', -1)).toThrow(RangeError);
    expect(() => s.select('q', 1.5)).toThrow(RangeError);
    expect(() => new FewShotSelector([ex('a'), ex('a')], embed)).toThrow(/duplicate/);
  });
});

describe('L2 · token budget', () => {
  it('formatExample uses the Input/Output template', () => {
    expect(formatExample({ id: '1', input: 'hi', output: 'there' })).toBe('Input: hi\nOutput: there');
  });

  it('stops adding when the budget is used up', () => {
    const s = new FewShotSelector([ex('a'), ex('b'), ex('d')], embed);
    expect(ids(s.selectWithinBudget('q', { k: 3, maxTokens: 40, countTokens: chars }))).toEqual(['a', 'b']);
    expect(ids(s.selectWithinBudget('q', { k: 3, maxTokens: 39, countTokens: chars }))).toEqual(['a']);
  });

  it('skips an example that does not fit and tries the next one', () => {
    const long = ex('b', undefined, 'a very long output that blows the budget');
    const s = new FewShotSelector([ex('a'), long, ex('d')], embed);
    expect(ids(s.selectWithinBudget('q', { k: 2, maxTokens: 45, countTokens: chars }))).toEqual(['a', 'd']);
  });

  it('respects k even when budget remains', () => {
    const s = new FewShotSelector([ex('a'), ex('b'), ex('d')], embed);
    expect(ids(s.selectWithinBudget('q', { k: 1, maxTokens: 1000, countTokens: chars }))).toEqual(['a']);
  });

  it('a zero budget selects nothing; a negative budget is an error', () => {
    const s = new FewShotSelector([ex('a')], embed);
    expect(s.selectWithinBudget('q', { k: 1, maxTokens: 0, countTokens: chars })).toEqual([]);
    expect(() => s.selectWithinBudget('q', { k: 1, maxTokens: -1, countTokens: chars })).toThrow(RangeError);
  });
});

describe('L3 · diversity and label balance', () => {
  it('lambda = 1 is plain top-k', () => {
    const s = new FewShotSelector([ex('a'), ex('b'), ex('c'), ex('d')], embed);
    expect(ids(s.selectDiverse('q', { k: 3, lambda: 1 }))).toEqual(['a', 'b', 'c']);
  });

  it('lower lambda skips near-duplicates in favour of something different', () => {
    const s = new FewShotSelector([ex('a'), ex('b'), ex('c'), ex('d')], embed);
    // b and c are almost identical to a; d is less relevant but adds new information.
    expect(ids(s.selectDiverse('q', { k: 2, lambda: 0.3 }))).toEqual(['a', 'd']);
  });

  it('caps how many examples share one label', () => {
    const s = new FewShotSelector([ex('a', 'pos'), ex('b', 'pos'), ex('c', 'pos'), ex('d', 'neg'), ex('e', 'neg')], embed);
    expect(ids(s.selectDiverse('q', { k: 4, lambda: 1, maxPerLabel: 2 }))).toEqual(['a', 'b', 'd', 'e']);
  });

  it('returns fewer than k when the label caps run out', () => {
    const s = new FewShotSelector([ex('a', 'pos'), ex('b', 'pos'), ex('d', 'neg')], embed);
    expect(ids(s.selectDiverse('q', { k: 3, lambda: 1, maxPerLabel: 1 }))).toEqual(['a', 'd']);
  });

  it('also respects a token budget', () => {
    const s = new FewShotSelector([ex('a', 'x'), ex('d', 'y'), ex('e', 'z')], embed);
    expect(ids(s.selectDiverse('q', { k: 3, lambda: 1, maxTokens: 40, countTokens: chars }))).toEqual(['a', 'd']);
    expect(() => s.selectDiverse('q', { k: 1, maxTokens: 10 })).toThrow(/countTokens/);
  });

  it('rejects lambda outside [0, 1]', () => {
    const s = new FewShotSelector([ex('a')], embed);
    expect(() => s.selectDiverse('q', { k: 1, lambda: 1.5 })).toThrow(RangeError);
    expect(() => s.selectDiverse('q', { k: 1, lambda: -0.1 })).toThrow(RangeError);
  });
});
