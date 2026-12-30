import { describe, it, expect, beforeEach } from 'vitest';
import { NGramModel, BOS, EOS } from '../src/index';

const corpus = [
  ['i', 'like', 'tea'],
  ['i', 'like', 'coffee'],
  ['you', 'like', 'tea'],
];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('L1 · bigram counts and probability', () => {
  let m: NGramModel;
  beforeEach(() => {
    m = new NGramModel(2);
    m.train(corpus);
  });

  it('counts bigrams, with <s> and </s> padding', () => {
    expect(m.count([BOS], 'i')).toBe(2);
    expect(m.count(['like'], 'tea')).toBe(2);
    expect(m.count(['tea'], EOS)).toBe(2);
    expect(m.count(['tea'], 'i')).toBe(0);
    expect(m.contextCount(['like'])).toBe(3);
  });

  it('maximum-likelihood probability is count / context count', () => {
    expect(m.prob(['like'], 'tea')).toBeCloseTo(2 / 3);
    expect(m.prob([BOS], 'you')).toBeCloseTo(1 / 3);
    expect(m.prob(['unseen'], 'tea')).toBe(0); // no 0/0 = NaN
  });

  it('training more data adds to existing counts', () => {
    m.train([['i', 'like', 'tea']]);
    expect(m.count(['like'], 'tea')).toBe(3);
    expect(m.prob(['like'], 'tea')).toBeCloseTo(3 / 4);
  });

  it('an empty sentence counts <s> → </s>', () => {
    const e = new NGramModel(2);
    e.train([[]]);
    expect(e.count([BOS], EOS)).toBe(1);
  });

  it('validates order and context length', () => {
    expect(() => new NGramModel(0)).toThrow(RangeError);
    expect(() => m.prob(['a', 'b'], 'c')).toThrow(RangeError);
    expect(() => m.count([], 'c')).toThrow(RangeError);
  });
});

describe('L2 · add-k smoothing and perplexity', () => {
  it('vocabSize counts words and </s> but not <s>', () => {
    const m = new NGramModel(2, { k: 1 });
    m.train(corpus);
    expect(m.vocabSize).toBe(6); // i, like, tea, coffee, you, </s>
  });

  it('add-k gives unseen words a small probability and still sums to 1', () => {
    const m = new NGramModel(2, { k: 0.5 });
    m.train(corpus);
    expect(m.prob(['like'], 'you')).toBeCloseTo(0.5 / (3 + 0.5 * 6));
    const words = ['i', 'like', 'tea', 'coffee', 'you', EOS];
    for (const ctx of [['like'], ['never-seen']]) {
      const sum = words.reduce((s, w) => s + m.prob(ctx, w), 0);
      expect(sum).toBeCloseTo(1);
    }
  });

  it('perplexity matches hand-computed values', () => {
    const mle = new NGramModel(2);
    mle.train([['a', 'b']]);
    expect(mle.perplexity([['a', 'b']])).toBeCloseTo(1);
    const smooth = new NGramModel(2, { k: 1 });
    smooth.train([['a', 'b']]);
    // V = 3 (a, b, </s>); every step has p = (1+1)/(1+3) = 0.5
    expect(smooth.perplexity([['a', 'b']])).toBeCloseTo(2);
  });

  it('perplexity is Infinity for an impossible sentence without smoothing, finite with it', () => {
    const mle = new NGramModel(2);
    mle.train(corpus);
    expect(mle.perplexity([['tea', 'like', 'i']])).toBe(Infinity);
    const smooth = new NGramModel(2, { k: 1 });
    smooth.train(corpus);
    const seen = smooth.perplexity([['i', 'like', 'tea']]);
    const odd = smooth.perplexity([['tea', 'like', 'i']]);
    expect(Number.isFinite(odd)).toBe(true);
    expect(seen).toBeLessThan(odd);
  });

  it('validates k and empty input', () => {
    expect(() => new NGramModel(2, { k: -1 })).toThrow(RangeError);
    const m = new NGramModel(2, { k: 1 });
    m.train(corpus);
    expect(() => m.perplexity([])).toThrow(RangeError);
  });
});

describe('L3 · generation with seeded sampling and backoff', () => {
  it('samples from sorted candidates using rng', () => {
    const m = new NGramModel(2);
    m.train([['i', 'like', 'tea'], ['i', 'like', 'coffee']]);
    expect(m.generate({ rng: () => 0 })).toEqual(['i', 'like', 'coffee']);
    expect(m.generate({ rng: () => 0.99 })).toEqual(['i', 'like', 'tea']);
  });

  it('is deterministic for the same seed and respects maxTokens', () => {
    const m = new NGramModel(2);
    m.train(corpus);
    const a = m.generate({ rng: mulberry32(7), maxTokens: 20 });
    const b = m.generate({ rng: mulberry32(7), maxTokens: 20 });
    expect(a).toEqual(b);
    expect(m.generate({ rng: () => 0, maxTokens: 1 })).toEqual(['i']);
    expect(m.generate({ rng: () => 0, maxTokens: 0 })).toEqual([]);
  });

  it('backs off to shorter contexts when the context was never seen', () => {
    const m = new NGramModel(3);
    m.train(corpus);
    expect(m.nextCounts(['i', 'like']).contextUsed).toEqual(['i', 'like']);
    const backed = m.nextCounts(['we', 'like']);
    expect(backed.contextUsed).toEqual(['like']);
    expect(backed.counts).toEqual(new Map([['tea', 2], ['coffee', 1]]));
    const uni = m.nextCounts(['zzz']);
    expect(uni.contextUsed).toEqual([]);
    expect(uni.counts.get('like')).toBe(3);
  });

  it('a short context is padded with <s>', () => {
    const m = new NGramModel(3);
    m.train(corpus);
    expect(m.nextCounts([]).contextUsed).toEqual([BOS, BOS]);
    expect(m.nextCounts(['you']).contextUsed).toEqual([BOS, 'you']);
  });

  it('continues a prefix, backing off for unseen words', () => {
    const m = new NGramModel(2);
    m.train(corpus);
    expect(m.generate({ rng: () => 0.99, prefix: ['we', 'like'] })).toEqual(['tea']);
    // unigram fallback: sorted keys start with '</s>', so rng 0 ends at once
    expect(m.generate({ rng: () => 0, prefix: ['zzz'] })).toEqual([]);
  });

  it('refuses to generate from an untrained model', () => {
    expect(() => new NGramModel(2).generate({ rng: () => 0 })).toThrow(/untrained/);
  });
});
