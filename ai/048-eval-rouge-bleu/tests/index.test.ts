import { describe, it, expect } from 'vitest';
import { tokenize, lcsLength, rougeL, bleu, corpusBleu } from '../src/index';

describe('L1 · LCS-based ROUGE-L', () => {
  it('tokenize lowercases and keeps letters and digits', () => {
    expect(tokenize('The cat, sat on 2 mats!')).toEqual(['the', 'cat', 'sat', 'on', '2', 'mats']);
    expect(tokenize('  ...  ')).toEqual([]);
  });

  it('lcsLength finds the longest common subsequence (not substring)', () => {
    expect(lcsLength(['a', 'b', 'c', 'd'], ['a', 'c', 'd'])).toBe(3);
    expect(lcsLength(['a', 'x', 'b', 'y', 'c'], ['a', 'b', 'c'])).toBe(3);
    expect(lcsLength(['a'], [])).toBe(0);
    expect(lcsLength(['a', 'b'], ['b', 'a'])).toBe(1);
  });

  it('rougeL precision, recall and F1', () => {
    // cand 4 tokens, ref 6 tokens, LCS = "the cat on mat" = 4
    const s = rougeL('the cat on mat', 'the cat sat on the mat');
    expect(s.precision).toBeCloseTo(1);
    expect(s.recall).toBeCloseTo(4 / 6);
    expect(s.f1).toBeCloseTo(0.8);
  });

  it('identical texts score 1, unrelated or empty score 0', () => {
    expect(rougeL('Hello world', 'hello, WORLD').f1).toBeCloseTo(1);
    expect(rougeL('foo bar', 'baz qux')).toEqual({ precision: 0, recall: 0, f1: 0 });
    expect(rougeL('', 'something')).toEqual({ precision: 0, recall: 0, f1: 0 });
  });

  it('word order matters for ROUGE-L', () => {
    // same six words, reversed: the LCS is only 3 (for example 'the on the'), so F1 = 0.5
    expect(rougeL('mat the on sat cat the', 'the cat sat on the mat').f1).toBeCloseTo(0.5);
  });
});

describe('L2 · BLEU with clipped n-gram precision and brevity penalty', () => {
  it('a perfect match scores 1', () => {
    expect(bleu('the cat sat on the mat', ['the cat sat on the mat'])).toBeCloseTo(1);
  });

  it('clips repeated words by their count in the reference', () => {
    // unigram matches: 'the' appears 2× in the reference → 2/7; candidate longer → BP = 1
    expect(bleu('the the the the the the the', ['the cat is on the mat'], { maxN: 1 })).toBeCloseTo(2 / 7);
  });

  it('applies the brevity penalty to short candidates', () => {
    // all 1- and 2-grams match, c = 2, r = 6 → BP = exp(1 - 6/2)
    expect(bleu('the cat', ['the cat sat on the mat'], { maxN: 2 })).toBeCloseTo(Math.exp(-2));
  });

  it('uses the reference length closest to the candidate (ties → shorter)', () => {
    // c = 3; refs of length 3 and 6 → r = 3 → no penalty
    expect(bleu('the cat sat', ['the cat sat on the mat', 'the cat sat'], { maxN: 1 })).toBeCloseTo(1);
    // c = 2; refs of length 1 and 3 are equally close → r = 1 → c > r → BP = 1
    expect(bleu('a b', ['a', 'a b c'], { maxN: 1 })).toBeCloseTo(1);
  });

  it('clips by the best single reference, not the sum of references', () => {
    // 'the' appears once in each reference → clip at 1, not 2
    expect(bleu('the the', ['the cat', 'the dog'], { maxN: 1 })).toBeCloseTo(0.5);
  });

  it('scores 0 when any n-gram order has no match, or the candidate is empty', () => {
    expect(bleu('the cat sat', ['the cat ran'], { maxN: 3 })).toBe(0);
    expect(bleu('', ['the cat'])).toBe(0);
  });

  it('rejects missing references and bad maxN', () => {
    expect(() => bleu('a', [])).toThrow(RangeError);
    expect(() => bleu('a', ['a'], { maxN: 0 })).toThrow(RangeError);
  });
});

describe('L3 · corpus-level vs sentence-level, smoothing', () => {
  it('add1 smoothing gives a short partial match a non-zero score', () => {
    // p1 = 2/3, p2 = (1+1)/(2+1), p3 = (0+1)/(1+1), BP = 1
    const expected = Math.cbrt((2 / 3) * (2 / 3) * (1 / 2));
    expect(bleu('the cat sat', ['the cat ran'], { maxN: 3, smoothing: 'add1' })).toBeCloseTo(expected);
  });

  it('add1 does not rescue a candidate with no unigram matches', () => {
    expect(bleu('dogs bark', ['the cat'], { maxN: 2, smoothing: 'add1' })).toBe(0);
  });

  it('corpus BLEU sums counts before dividing', () => {
    const pairs = [
      { candidate: 'the cat sat', references: ['the cat ran'] },
      { candidate: 'the cat sat on the mat', references: ['the cat sat on the mat'] },
    ];
    // n=1: 8/9, n=2: 6/7, n=3: 4/5; c = r = 9
    expect(corpusBleu(pairs, { maxN: 3 })).toBeCloseTo(Math.cbrt((8 / 9) * (6 / 7) * (4 / 5)));
  });

  it('corpus BLEU is not the average of sentence BLEU', () => {
    const pairs = [
      { candidate: 'the cat sat', references: ['the cat ran'] },
      { candidate: 'the cat sat on the mat', references: ['the cat sat on the mat'] },
    ];
    const avg = pairs.reduce((s, p) => s + bleu(p.candidate, p.references, { maxN: 3 }), 0) / pairs.length;
    expect(avg).toBeCloseTo(0.5);
    expect(corpusBleu(pairs, { maxN: 3 })).toBeGreaterThan(0.8);
  });

  it('corpus brevity penalty uses total lengths', () => {
    const pairs = [
      { candidate: 'the cat', references: ['the cat sat'] },
      { candidate: 'a dog', references: ['a dog ran'] },
    ];
    // all unigrams match; c = 4, r = 6 → BP = exp(1 - 6/4)
    expect(corpusBleu(pairs, { maxN: 1 })).toBeCloseTo(Math.exp(1 - 6 / 4));
  });

  it('rejects an empty corpus', () => {
    expect(() => corpusBleu([])).toThrow(RangeError);
  });
});
