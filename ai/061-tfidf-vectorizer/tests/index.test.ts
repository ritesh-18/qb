import { describe, it, expect } from 'vitest';
import { tokenize, termFrequencies, TfidfVectorizer, cosineSimilarity } from '../src/index';

const corpus = ['The cat sat', 'the dog sat', 'The cat ran'];
// df: the 3, cat 2, sat 2, dog 1, ran 1. Sorted vocabulary: cat, dog, ran, sat, the

describe('L1 · term frequencies and vocabulary', () => {
  it('tokenize lowercases and keeps letters, marks and digits', () => {
    expect(tokenize("GPT-4o isn't cheap!")).toEqual(['gpt', '4o', 'isn', 't', 'cheap']);
    expect(tokenize('हिंदी text')).toEqual(['हिंदी', 'text']);
  });

  it('termFrequencies counts raw occurrences', () => {
    const tf = termFrequencies('to be or not to be');
    expect(Object.fromEntries(tf)).toEqual({ to: 2, be: 2, or: 1, not: 1 });
    expect(termFrequencies('').size).toBe(0);
  });

  it('fit builds a sorted vocabulary with stable indices', () => {
    const v = new TfidfVectorizer().fit(corpus);
    expect(v.vocabulary).toEqual(['cat', 'dog', 'ran', 'sat', 'the']);
    expect(v.indexOf('sat')).toBe(3);
    expect(v.indexOf('zebra')).toBe(-1);
  });

  it('transformCounts returns sorted sparse counts and ignores unknown terms', () => {
    const v = new TfidfVectorizer().fit(corpus);
    expect(v.transformCounts('the zebra and the cat')).toEqual({ indices: [0, 4], values: [1, 2] });
    expect(v.transformCounts('nothing known')).toEqual({ indices: [], values: [] });
  });

  it('rejects an empty corpus and use before fit', () => {
    expect(() => new TfidfVectorizer().fit([])).toThrow(RangeError);
    expect(() => new TfidfVectorizer().transformCounts('x')).toThrow(/fitted/);
  });
});

describe('L2 · smooth idf, l2 normalisation and cosine similarity', () => {
  it('idf = ln((1 + n) / (1 + df)) + 1', () => {
    const v = new TfidfVectorizer().fit(corpus);
    expect(v.idf('the')).toBeCloseTo(1, 12);
    expect(v.idf('cat')).toBeCloseTo(Math.log(4 / 3) + 1, 12);
    expect(v.idf('dog')).toBeCloseTo(Math.log(4 / 2) + 1, 12);
    expect(() => v.idf('zebra')).toThrow(RangeError);
  });

  it("norm: 'none' gives raw tf × idf", () => {
    const v = new TfidfVectorizer({ norm: 'none' }).fit(corpus);
    const x = v.transform('the cat cat');
    expect(x.indices).toEqual([0, 4]);
    expect(x.values[0]).toBeCloseTo(2 * (Math.log(4 / 3) + 1), 12);
    expect(x.values[1]).toBeCloseTo(1, 12);
  });

  it('l2 normalisation (the default) gives unit-length vectors; empty stays empty', () => {
    const v = new TfidfVectorizer().fit(corpus);
    const x = v.transform('the cat cat sat');
    expect(Math.hypot(...x.values)).toBeCloseTo(1, 12);
    expect(v.transform('')).toEqual({ indices: [], values: [] });
  });

  it('sublinearTf uses 1 + ln(tf)', () => {
    const v = new TfidfVectorizer({ norm: 'none', sublinearTf: true }).fit(corpus);
    const x = v.transform('the the the the');
    expect(x.values[0]).toBeCloseTo((1 + Math.log(4)) * 1, 12);
  });

  it('cosine similarity ranks related documents higher; rare words weigh more', () => {
    const v = new TfidfVectorizer();
    const [a, b, c] = v.fitTransform(corpus);
    expect(cosineSimilarity(a!, a!)).toBeCloseTo(1, 12);
    expect(cosineSimilarity(a!, b!)).toBeGreaterThan(0);
    const q = v.transform('dog');
    expect(cosineSimilarity(q, b!)).toBeGreaterThan(cosineSimilarity(q, c!));
    expect(cosineSimilarity(q, c!)).toBe(0);
    expect(cosineSimilarity({ indices: [], values: [] }, a!)).toBe(0);
  });
});

describe('L3 · n-grams and min_df / max_df filtering', () => {
  it('ngramRange [1, 2] adds bigrams joined by a space', () => {
    const v = new TfidfVectorizer({ ngramRange: [1, 2] }).fit(['new york city', 'new car']);
    expect(v.vocabulary).toEqual(['car', 'city', 'new', 'new car', 'new york', 'york', 'york city']);
    expect(v.transformCounts('in new york')).toEqual({ indices: [2, 4, 5], values: [1, 1, 1] });
  });

  it('ngramRange [2, 2] uses bigrams only; a one-word doc has none', () => {
    const v = new TfidfVectorizer({ ngramRange: [2, 2] }).fit(['a b c', 'b c d']);
    expect(v.vocabulary).toEqual(['a b', 'b c', 'c d']);
    expect(v.transformCounts('b')).toEqual({ indices: [], values: [] });
  });

  it('minDf drops rare terms and maxDf drops terms in too many documents', () => {
    expect(new TfidfVectorizer({ minDf: 2 }).fit(corpus).vocabulary).toEqual(['cat', 'sat', 'the']);
    // maxDf 0.7 of 3 docs = 2.1, so "the" (df 3) is removed
    expect(new TfidfVectorizer({ maxDf: 0.7 }).fit(corpus).vocabulary).toEqual(['cat', 'dog', 'ran', 'sat']);
    expect(new TfidfVectorizer({ minDf: 2, maxDf: 0.7 }).fit(corpus).vocabulary).toEqual(['cat', 'sat']);
  });

  it('maxFeatures keeps the most frequent terms across the corpus (ties alphabetical)', () => {
    const v = new TfidfVectorizer({ maxFeatures: 2 }).fit(['b b a', 'c a', 'c d']);
    // totals: a 2, b 2, c 2, d 1 → a and b win the tie alphabetically
    expect(v.vocabulary).toEqual(['a', 'b']);
  });

  it('idf is computed after filtering, using the full document count', () => {
    const v = new TfidfVectorizer({ minDf: 2 }).fit(corpus);
    expect(v.idf('cat')).toBeCloseTo(Math.log(4 / 3) + 1, 12);
    expect(() => v.idf('dog')).toThrow(RangeError);
  });

  it('rejects invalid options and a vocabulary filtered down to nothing', () => {
    expect(() => new TfidfVectorizer({ ngramRange: [2, 1] })).toThrow(RangeError);
    expect(() => new TfidfVectorizer({ minDf: 0 })).toThrow(RangeError);
    expect(() => new TfidfVectorizer({ maxDf: 1.5 })).toThrow(RangeError);
    expect(() => new TfidfVectorizer({ minDf: 5 }).fit(corpus)).toThrow(/no terms/);
  });
});
