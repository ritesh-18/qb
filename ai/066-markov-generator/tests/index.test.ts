import { describe, it, expect } from 'vitest';
import { MarkovChain } from '../src/index';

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

describe('L1 · build a chain of order n', () => {
  it('order 1 counts next words', () => {
    const m = new MarkovChain(1);
    m.train('the cat sat on the mat');
    expect(m.transitions(['the'])).toEqual(new Map([['cat', 1], ['mat', 1]]));
    expect(m.transitions(['mat'])).toEqual(new Map());
  });

  it('order 2 uses two-word states and counts repeats', () => {
    const m = new MarkovChain(2);
    m.train('the cat sat');
    m.train('the cat sat');
    m.train('the cat ran');
    expect(m.transitions(['the', 'cat'])).toEqual(new Map([['sat', 2], ['ran', 1]]));
  });

  it('records start states and ignores texts too short to have a transition', () => {
    const m = new MarkovChain(2);
    m.train('  hello   world  again ');
    m.train('too short');
    expect(m.startStates).toEqual([['hello', 'world']]);
  });

  it('returns copies, not internal state', () => {
    const m = new MarkovChain(1);
    m.train('a b');
    m.transitions(['a']).set('zzz', 99);
    m.startStates[0]!.push('zzz');
    expect(m.transitions(['a'])).toEqual(new Map([['b', 1]]));
    expect(m.startStates).toEqual([['a']]);
  });

  it('validates order and state length', () => {
    expect(() => new MarkovChain(0)).toThrow(RangeError);
    const m = new MarkovChain(2);
    expect(() => m.transitions(['a'])).toThrow(RangeError);
  });
});

describe('L2 · generate with seed and stop tokens', () => {
  it('follows the rng through candidates in first-seen order', () => {
    const m = new MarkovChain(1);
    m.train('a b c');
    m.train('a b d');
    expect(m.generate({ rng: () => 0 })).toEqual({ text: 'a b c', words: ['a', 'b', 'c'], stoppedBy: 'dead-end' });
    expect(m.generate({ rng: () => 0.99 }).text).toBe('a b d');
  });

  it('stops at maxWords, counting the start words', () => {
    const m = new MarkovChain(1);
    m.train('x x x x x x');
    const r = m.generate({ rng: () => 0, maxWords: 3 });
    expect(r.words).toEqual(['x', 'x', 'x']);
    expect(r.stoppedBy).toBe('max');
  });

  it('stops after a word that ends with a stop token, keeping that word', () => {
    const m = new MarkovChain(1);
    m.train('hello there. how are you? I am fine');
    expect(m.generate({ rng: () => 0, stopTokens: ['.', '?'] })).toMatchObject({ text: 'hello there.', stoppedBy: 'stop' });
    expect(m.generate({ rng: () => 0, start: ['how'], stopTokens: ['?'] }).text).toBe('how are you?');
  });

  it('is deterministic for a seed', () => {
    const m = new MarkovChain(1);
    for (const t of ['the cat sat on the mat', 'the dog sat on the rug', 'a cat ate the fish']) m.train(t);
    const a = m.generate({ rng: mulberry32(3), maxWords: 12 });
    const b = m.generate({ rng: mulberry32(3), maxWords: 12 });
    expect(a).toEqual(b);
  });

  it('validates input', () => {
    expect(() => new MarkovChain(1).generate({ rng: () => 0 })).toThrow(/untrained/);
    const m = new MarkovChain(2);
    m.train('a b c d');
    expect(() => m.generate({ rng: () => 0, start: ['a'] })).toThrow(RangeError);
    expect(() => m.generate({ rng: () => 0, maxWords: 0 })).toThrow(RangeError);
  });
});

describe('L3 · temperature and avoiding long copied spans', () => {
  const skewed = () => {
    const m = new MarkovChain(1);
    for (let i = 0; i < 9; i++) m.train('x a');
    m.train('x b');
    return m;
  };
  const shareOfA = (m: MarkovChain, temperature: number) => {
    const rng = mulberry32(42);
    let a = 0;
    for (let i = 0; i < 2000; i++) if (m.generate({ rng, start: ['x'], temperature }).words[1] === 'a') a++;
    return a / 2000;
  };

  it('temperature 1 samples in proportion to counts', () => {
    expect(shareOfA(skewed(), 1)).toBeGreaterThan(0.86);
    expect(shareOfA(skewed(), 1)).toBeLessThan(0.94);
  });

  it('low temperature is near-greedy, high temperature is near-uniform', () => {
    expect(shareOfA(skewed(), 0.05)).toBe(1);
    const hot = shareOfA(skewed(), 100);
    expect(hot).toBeGreaterThan(0.45);
    expect(hot).toBeLessThan(0.56);
  });

  it('rejects temperature <= 0 and maxOverlap <= order', () => {
    const m = skewed();
    expect(() => m.generate({ rng: () => 0, temperature: 0 })).toThrow(RangeError);
    expect(() => m.generate({ rng: () => 0, maxOverlap: 1 })).toThrow(RangeError);
  });

  it('stops with "overlap" when every next word would copy a long span', () => {
    const m = new MarkovChain(1);
    m.train('a b c d');
    expect(m.generate({ rng: () => 0, maxOverlap: 2 })).toEqual({ text: 'a b', words: ['a', 'b'], stoppedBy: 'overlap' });
  });

  it('never outputs a run of more than maxOverlap words copied from training', () => {
    const texts = [
      'the cat sat on the mat and the dog sat on the rug',
      'the dog ate the food and the cat ate the fish',
      'a cat sat on a chair and a dog sat on the floor',
    ];
    const m = new MarkovChain(1);
    for (const t of texts) m.train(t);
    const grams = new Set<string>();
    for (const t of texts) {
      const w = t.split(' ');
      for (let i = 0; i + 4 <= w.length; i++) grams.add(w.slice(i, i + 4).join(' '));
    }
    const rng = mulberry32(9);
    let longest = 0;
    for (let run = 0; run < 200; run++) {
      const { words } = m.generate({ rng, maxWords: 15, maxOverlap: 3 });
      longest = Math.max(longest, words.length);
      for (let i = 0; i + 4 <= words.length; i++) expect(grams.has(words.slice(i, i + 4).join(' '))).toBe(false);
    }
    expect(longest).toBeGreaterThan(6); // it still produces real sentences
  });
});
