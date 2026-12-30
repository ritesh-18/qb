import { describe, it, expect } from 'vitest';
import { estimateTokens, countWords, TokenBudget, type ModelInfo } from '../src/index';

const MODELS: Record<string, ModelInfo> = {
  small: { contextWindow: 100, inputPer1M: 1, outputPer1M: 4, cachedInputPer1M: 0.25 },
  big: { contextWindow: 1000, maxOutputTokens: 200, inputPer1M: 3, outputPer1M: 15 },
  cheapbig: { contextWindow: 1000, inputPer1M: 2, outputPer1M: 8, cachedInputPer1M: 0.5 },
};

describe('L1 · heuristic token estimates', () => {
  it('empty and whitespace-only text is 0 tokens', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('', 'chars')).toBe(0);
    expect(estimateTokens('   \n', 'words')).toBe(0);
    expect(countWords('  ')).toBe(0);
  });

  it('chars method: ASCII is 4 characters per token, rounded up', () => {
    expect(estimateTokens('a'.repeat(400), 'chars')).toBe(100);
    expect(estimateTokens('hello world', 'chars')).toBe(3); // 11 / 4 = 2.75
    expect(estimateTokens('abcde', 'chars')).toBe(2);
  });

  it('words method: 1.3 tokens per word, rounded up', () => {
    expect(countWords('one two\tthree\nfour')).toBe(4);
    expect(estimateTokens('one two three four five six seven eight nine ten', 'words')).toBe(13);
  });

  it('max (the default) takes the larger of the two estimates', () => {
    const shortWords = 'one two three four five six seven eight nine ten'; // chars 48/4 = 12, words 13
    expect(estimateTokens(shortWords)).toBe(13);
    expect(estimateTokens('a'.repeat(400))).toBe(100); // chars wins
  });

  it('is language aware: CJK and emoji 1 each, other non-ASCII 0.5 each', () => {
    expect(estimateTokens('你好世界', 'chars')).toBe(4);
    expect(estimateTokens('👋👋', 'chars')).toBe(2); // code points, not UTF-16 units
    expect(estimateTokens('नमस्ते', 'chars')).toBe(3); // 6 code points
    expect(estimateTokens('café', 'chars')).toBe(2); // 0.75 + 0.5 = 1.25
  });
});

describe('L2 · context window check', () => {
  it('reports fit and remaining room', () => {
    const b = new TokenBudget(MODELS, { estimate: () => 60 });
    expect(b.check('small', 'anything', 40)).toEqual({
      fits: true, reason: 'ok', promptTokens: 60, outputTokens: 40, total: 100, remaining: 0,
    });
    const r = b.check('small', 'anything', 41);
    expect(r.fits).toBe(false);
    expect(r.reason).toBe('context');
    expect(r.remaining).toBe(-1);
  });

  it('uses the injected estimator and applies the safety margin (rounded up)', () => {
    const b = new TokenBudget(MODELS, { estimate: (t) => t.length, safetyMargin: 0.1 });
    expect(b.check('small', 'x'.repeat(50), 0).promptTokens).toBe(55);
    expect(b.check('small', 'x'.repeat(51), 0).promptTokens).toBe(57); // 56.1 -> 57
  });

  it('respects a model output limit even when the context has room', () => {
    const b = new TokenBudget(MODELS, { estimate: () => 10 });
    const r = b.check('big', 'p', 201);
    expect(r).toMatchObject({ fits: false, reason: 'output-limit' });
    expect(b.check('big', 'p', 200).fits).toBe(true);
  });

  it('maxPromptTokens leaves room for the reply', () => {
    const b = new TokenBudget(MODELS);
    expect(b.maxPromptTokens('small', 30)).toBe(70);
    expect(b.maxPromptTokens('small', 500)).toBe(0);
  });

  it('rejects unknown models, bad output sizes and bad margins', () => {
    const b = new TokenBudget(MODELS);
    expect(() => b.check('nope', 'hi', 10)).toThrow(/unknown model/);
    expect(() => b.check('small', 'hi', -1)).toThrow(RangeError);
    expect(() => b.check('small', 'hi', 1.5)).toThrow(RangeError);
    expect(() => new TokenBudget(MODELS, { safetyMargin: 1 })).toThrow(RangeError);
  });

  it('defaults to estimateTokens when no estimator is given', () => {
    const b = new TokenBudget(MODELS);
    expect(b.check('small', 'a'.repeat(400), 0).promptTokens).toBe(100);
  });
});

describe('L3 · cost estimates', () => {
  it('prices input and output per million tokens', () => {
    const b = new TokenBudget(MODELS);
    const c = b.cost('big', { inputTokens: 1_000_000, outputTokens: 100_000 });
    expect(c.input).toBeCloseTo(3);
    expect(c.output).toBeCloseTo(1.5);
    expect(c.cachedInput).toBe(0);
    expect(c.total).toBeCloseTo(4.5);
  });

  it('cached tokens are part of input and billed at the cached rate', () => {
    const b = new TokenBudget(MODELS);
    const c = b.cost('small', { inputTokens: 1_000_000, cachedInputTokens: 800_000, outputTokens: 0 });
    expect(c.input).toBeCloseTo(0.2); // 200k uncached * $1
    expect(c.cachedInput).toBeCloseTo(0.2); // 800k * $0.25
    expect(c.total).toBeCloseTo(0.4);
  });

  it('without a cached price, cached tokens cost the full input price', () => {
    const b = new TokenBudget(MODELS);
    const c = b.cost('big', { inputTokens: 1_000_000, cachedInputTokens: 1_000_000, outputTokens: 0 });
    expect(c.total).toBeCloseTo(3);
  });

  it('rejects impossible usage', () => {
    const b = new TokenBudget(MODELS);
    expect(() => b.cost('small', { inputTokens: 10, cachedInputTokens: 11, outputTokens: 0 })).toThrow(RangeError);
    expect(() => b.cost('small', { inputTokens: -1, outputTokens: 0 })).toThrow(RangeError);
  });

  it('worstCaseCost assumes the full output budget is used', () => {
    const b = new TokenBudget(MODELS, { estimate: () => 500 });
    expect(b.worstCaseCost('cheapbig', 'p', 100)).toBeCloseTo((500 * 2 + 100 * 8) / 1e6);
  });

  it('cheapestFitting picks the cheapest model that fits, or null', () => {
    const b = new TokenBudget(MODELS, { estimate: (t) => t.length });
    expect(b.cheapestFitting('x'.repeat(50), 10)).toBe('small');
    expect(b.cheapestFitting('x'.repeat(500), 100)).toBe('cheapbig');
    expect(b.cheapestFitting('x'.repeat(5000), 10)).toBeNull();
  });
});
