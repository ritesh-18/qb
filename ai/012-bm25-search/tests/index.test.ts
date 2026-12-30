import { describe, it, expect } from 'vitest';
import { BM25Index, tokenize, simpleStem } from '../src/index';

const ids = (hits: { id: string }[]) => hits.map((h) => h.id);

describe('L1 · tokenize and BM25 scoring', () => {
  it('tokenize lowercases and splits on anything that is not a letter or digit', () => {
    expect(tokenize('Hello, World! 42 times')).toEqual(['hello', 'world', '42', 'times']);
    expect(tokenize('  ...  ')).toEqual([]);
    expect(tokenize('नमस्ते दुनिया')).toHaveLength(2);
  });

  it('scores a single matching term with the exact BM25 formula', () => {
    const idx = new BM25Index();
    idx.add({ id: 'a', text: 'cat' });
    idx.add({ id: 'b', text: 'dog' });
    // N=2, df=1 -> idf = ln(1 + 1.5/1.5) = ln 2; tf=1 and dl=avgdl -> tf part = 1
    const hits = idx.search('cat');
    expect(ids(hits)).toEqual(['a']);
    expect(hits[0]!.score).toBeCloseTo(Math.log(2), 10);
  });

  it('a rare query term counts more than a common one', () => {
    const idx = new BM25Index();
    idx.add({ id: 'a', text: 'apple banana' });
    idx.add({ id: 'b', text: 'apple cherry' });
    idx.add({ id: 'c', text: 'apple date' });
    expect(ids(idx.search('apple cherry'))[0]).toBe('b');
  });

  it('shorter documents win when term frequency is equal (length normalisation)', () => {
    const idx = new BM25Index();
    idx.add({ id: 'long', text: 'cat dog bird fish' });
    idx.add({ id: 'short', text: 'cat' });
    expect(ids(idx.search('cat'))).toEqual(['short', 'long']);
  });

  it('term frequency saturates instead of growing without limit', () => {
    const idx = new BM25Index();
    idx.add({ id: 'one', text: 'cat x x x x x x x x x' });
    idx.add({ id: 'ten', text: 'cat cat cat cat cat cat cat cat cat cat' });
    idx.add({ id: 'none', text: 'dog' });
    const [ten, one] = idx.search('cat');
    expect(ten!.id).toBe('ten');
    expect(ten!.score / one!.score).toBeLessThan(3); // ten times the tf, far less than ten times the score
  });

  it('handles empty queries, no matches, k and ties by id', () => {
    const idx = new BM25Index();
    expect(idx.search('anything')).toEqual([]);
    idx.add({ id: 'b', text: 'same words' });
    idx.add({ id: 'a', text: 'same words' });
    expect(idx.search('')).toEqual([]);
    expect(idx.search('zebra')).toEqual([]);
    expect(ids(idx.search('same'))).toEqual(['a', 'b']);
    expect(ids(idx.search('same', 1))).toEqual(['a']);
  });

  it('rejects duplicate ids and a bad k', () => {
    const idx = new BM25Index();
    idx.add({ id: 'a', text: 'x' });
    expect(() => idx.add({ id: 'a', text: 'y' })).toThrow(/duplicate/);
    expect(() => idx.search('x', 0)).toThrow(RangeError);
  });
});

describe('L2 · field weights and phrase boost', () => {
  const docs = [
    { id: 'a', title: 'pricing', text: 'other stuff here' },
    { id: 'b', title: 'misc', text: 'pricing details here' },
  ];

  it('a heavier title weight lifts title matches', () => {
    const idx = new BM25Index({ fieldWeights: { title: 3, text: 1 } });
    docs.forEach((d) => idx.add(d));
    const hits = idx.search('pricing');
    expect(ids(hits)).toEqual(['a', 'b']);
    expect(hits[0]!.score).toBeCloseTo(3 * hits[1]!.score, 10);
  });

  it('a lighter title weight lets body matches win', () => {
    const idx = new BM25Index({ fieldWeights: { title: 0.5, text: 1 } });
    docs.forEach((d) => idx.add(d));
    expect(ids(idx.search('pricing'))).toEqual(['b', 'a']);
  });

  it('a quoted phrase adds phraseBoost to docs containing the exact sequence', () => {
    const plain = new BM25Index();
    const boosted = new BM25Index({ phraseBoost: 2 });
    for (const idx of [plain, boosted]) {
      idx.add({ id: 'a', text: 'york is new' });
      idx.add({ id: 'b', text: 'i love new york city and its many great parks' });
    }
    expect(ids(plain.search('"new york"'))).toEqual(['a', 'b']); // a is shorter
    const p = plain.search('"new york"');
    const q = boosted.search('"new york"');
    expect(ids(q)).toEqual(['b', 'a']);
    expect(q.find((h) => h.id === 'b')!.score).toBeCloseTo(p.find((h) => h.id === 'b')!.score + 2, 10);
    expect(q.find((h) => h.id === 'a')!.score).toBeCloseTo(p.find((h) => h.id === 'a')!.score, 10);
  });

  it('phrases can match in the title too', () => {
    const idx = new BM25Index({ phraseBoost: 5 });
    idx.add({ id: 'a', title: 'machine learning', text: 'intro' });
    idx.add({ id: 'b', title: 'learning', text: 'a machine for washing' });
    expect(ids(idx.search('"machine learning"'))[0]).toBe('a');
  });

  it('rejects negative weights', () => {
    expect(() => new BM25Index({ fieldWeights: { title: -1 } })).toThrow(RangeError);
  });
});

describe('L3 · incremental updates, stopwords, stemming', () => {
  it('remove updates N and df so scores match a fresh index', () => {
    const idx = new BM25Index();
    idx.add({ id: 'a', text: 'cat' });
    idx.add({ id: 'b', text: 'dog' });
    idx.add({ id: 'c', text: 'cat' });
    expect(idx.remove('c')).toBe(true);
    expect(idx.remove('zzz')).toBe(false);
    expect(idx.size).toBe(2);
    const hits = idx.search('cat');
    expect(ids(hits)).toEqual(['a']);
    expect(hits[0]!.score).toBeCloseTo(Math.log(2), 10);
  });

  it('update replaces a document (upsert)', () => {
    const idx = new BM25Index();
    idx.add({ id: 'a', text: 'cat' });
    idx.update({ id: 'a', text: 'dog' });
    idx.update({ id: 'new', text: 'cat' });
    expect(ids(idx.search('dog'))).toEqual(['a']);
    expect(ids(idx.search('cat'))).toEqual(['new']);
  });

  it('a sequence of adds, removes and updates gives the same scores as rebuilding', () => {
    const live = new BM25Index();
    live.add({ id: '1', text: 'red apple pie' });
    live.add({ id: '2', text: 'green apple' });
    live.add({ id: '3', text: 'banana bread' });
    live.remove('2');
    live.update({ id: '3', text: 'apple banana bread' });
    live.add({ id: '4', text: 'apple apple tart' });

    const fresh = new BM25Index();
    fresh.add({ id: '1', text: 'red apple pie' });
    fresh.add({ id: '3', text: 'apple banana bread' });
    fresh.add({ id: '4', text: 'apple apple tart' });

    const a = live.search('apple bread');
    const b = fresh.search('apple bread');
    expect(ids(a)).toEqual(ids(b));
    a.forEach((h, i) => expect(h.score).toBeCloseTo(b[i]!.score, 10));
  });

  it('stopwords are dropped from documents and queries', () => {
    const idx = new BM25Index({ stopwords: ['the', 'IS'] });
    idx.add({ id: 'a', text: 'the cat is here' });
    idx.add({ id: 'b', text: 'dog' });
    expect(idx.search('the is')).toEqual([]);
    expect(tokenize('The cat IS', { stopwords: new Set(['the', 'is']) })).toEqual(['cat']);
  });

  it('simpleStem applies the first matching rule only', () => {
    expect(simpleStem('stories')).toBe('story');
    expect(simpleStem('searching')).toBe('search');
    expect(simpleStem('indexed')).toBe('index');
    expect(simpleStem('cats')).toBe('cat');
    expect(simpleStem('class')).toBe('class');
    expect(simpleStem('is')).toBe('is');
    expect(simpleStem('used')).toBe('used');
  });

  it('with stem: true, word forms match each other', () => {
    const idx = new BM25Index({ stem: true });
    idx.add({ id: 'a', text: 'Searching documents' });
    idx.add({ id: 'b', text: 'cooking recipes' });
    expect(ids(idx.search('search document'))).toEqual(['a']);
  });
});
