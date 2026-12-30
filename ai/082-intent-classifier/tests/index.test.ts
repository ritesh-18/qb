import { describe, it, expect, vi, beforeEach } from 'vitest';
import { IntentClassifier, cosine, UNKNOWN } from '../src/index';

// A deterministic "embedder": counts of a few keywords. Good enough to reason about by hand.
const VOCAB = ['refund', 'money', 'back', 'track', 'where', 'package', 'hello', 'hi', 'thanks'];
const embed = (text: string) => {
  const words = text.toLowerCase().split(/\W+/);
  return VOCAB.map((w) => words.filter((x) => x === w).length);
};

function trained(threshold?: number) {
  const c = new IntentClassifier({ embed, threshold });
  c.addExample('refund', 'I want a refund');
  c.addExample('refund', 'give my money back');
  c.addExample('tracking', 'where is my package');
  c.addExample('tracking', 'track my package');
  c.addExample('greeting', 'hello');
  c.addExample('greeting', 'hi there');
  return c;
}

describe('L1 · nearest centroid by cosine', () => {
  it('cosine handles identical, orthogonal, opposite and zero vectors', () => {
    expect(cosine([1, 2], [2, 4])).toBeCloseTo(1);
    expect(cosine([1, 0], [0, 1])).toBe(0);
    expect(cosine([1, 0], [-1, 0])).toBeCloseTo(-1);
    expect(cosine([0, 0], [1, 1])).toBe(0);
  });

  it('cosine rejects vectors of different length', () => {
    expect(() => cosine([1], [1, 2])).toThrow(RangeError);
  });

  it('classifies to the nearest intent', () => {
    const c = trained();
    expect(c.classify('I want my money back').intent).toBe('refund');
    expect(c.classify('where is it').intent).toBe('tracking');
    expect(c.classify('hi').intent).toBe('greeting');
  });

  it('the centroid is the mean of the example vectors', () => {
    const map: Record<string, number[]> = { a: [2, 0], b: [0, 4], q: [1, 1] };
    const c = new IntentClassifier({ embed: (t) => map[t]! });
    c.addExample('x', 'a');
    c.addExample('x', 'b');
    expect(c.centroid('x')).toEqual([1, 2]);
    expect(c.centroid('missing')).toBeUndefined();
    expect(c.intents()).toEqual(['x']);
  });

  it('classify with no intents throws', () => {
    const c = new IntentClassifier({ embed });
    expect(() => c.classify('hello')).toThrow(/no intents/);
  });

  it('rejects an empty intent name', () => {
    const c = new IntentClassifier({ embed });
    expect(() => c.addExample('  ', 'hello')).toThrow(/intent/);
  });

  it('embeds the query exactly once per classify', () => {
    const spy = vi.fn(embed);
    const c = new IntentClassifier({ embed: spy });
    c.addExample('greeting', 'hello');
    c.addExample('refund', 'refund');
    spy.mockClear();
    c.classify('hello');
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe('L2 · unknown intent threshold', () => {
  it('scores are sorted by score, ties broken by intent name', () => {
    const c = trained();
    const s = c.scores('thanks'); // orthogonal to everything: all zero
    expect(s.map((p) => p.intent)).toEqual(['greeting', 'refund', 'tracking']);
    expect(s.every((p) => p.score === 0)).toBe(true);
  });

  it('returns UNKNOWN when the best score is below the threshold', () => {
    const c = trained(0.5);
    expect(c.classify('thanks')).toEqual({ intent: UNKNOWN, score: 0 });
    expect(c.classify('refund please').intent).toBe('refund');
  });

  it('a score exactly at the threshold is accepted', () => {
    const map: Record<string, number[]> = { a: [1, 0], q: [1, 1] };
    const t = cosine([1, 0], [1, 1]);
    const c = new IntentClassifier({ embed: (x) => map[x]!, threshold: t });
    c.addExample('x', 'a');
    expect(c.classify('q').intent).toBe('x');
  });

  it('"unknown" is a reserved intent name', () => {
    const c = new IntentClassifier({ embed });
    expect(() => c.addExample(UNKNOWN, 'hello')).toThrow(/reserved/);
  });

  it('rejects an example with a different dimension', () => {
    const map: Record<string, number[]> = { a: [1, 0], b: [1, 0, 0] };
    const c = new IntentClassifier({ embed: (x) => map[x]! });
    c.addExample('x', 'a');
    expect(() => c.addExample('y', 'b')).toThrow(RangeError);
  });
});

describe('L3 · active learning', () => {
  let c: IntentClassifier;
  beforeEach(() => { c = trained(); });

  it('margin is top score minus second score', () => {
    const s = c.scores('refund where');
    expect(c.margin('refund where')).toBeCloseTo(s[0]!.score - s[1]!.score);
    expect(c.margin('thanks')).toBe(0);
  });

  it('picks the most uncertain texts first', () => {
    const picked = c.pickUncertain(['refund refund', 'thanks', 'refund where'], 2);
    expect(picked).toEqual(['thanks', 'refund where']);
  });

  it('skips already labeled texts and duplicates', () => {
    expect(c.pickUncertain(['hello', 'thanks', 'thanks', 'hi there'], 5)).toEqual(['thanks']);
  });

  it('handles k = 0 and k larger than the pool', () => {
    expect(c.pickUncertain(['thanks', 'refund'], 0)).toEqual([]);
    expect(c.pickUncertain(['refund', 'thanks'], 10)).toEqual(['thanks', 'refund']);
  });

  it('rejects a negative k', () => {
    expect(() => c.pickUncertain(['x'], -1)).toThrow(RangeError);
  });

  it('needs at least two intents', () => {
    const one = new IntentClassifier({ embed });
    one.addExample('greeting', 'hello');
    expect(() => one.margin('hi')).toThrow(/two intents/);
    expect(() => one.pickUncertain(['hi'], 1)).toThrow(/two intents/);
  });
});
