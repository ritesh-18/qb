import { describe, it, expect, beforeEach } from 'vitest';
import { SearchIndex, tokenize } from '../src/index';

describe('L1 · index and AND query', () => {
  it('tokenize lowercases and splits on anything that is not a letter or digit', () => {
    expect(tokenize('Hello, World-2!  ok')).toEqual(['hello', 'world', '2', 'ok']);
    expect(tokenize('  ...  ')).toEqual([]);
  });

  it('returns docs that contain every query word, in the order they were added', () => {
    const idx = new SearchIndex();
    idx.add('d1', 'the quick brown fox');
    idx.add('d2', 'the lazy dog');
    idx.add('d3', 'quick dog, QUICK fox');
    expect(idx.search('quick')).toEqual(['d1', 'd3']);
    expect(idx.search('Quick FOX')).toEqual(['d1', 'd3']);
    expect(idx.search('quick dog')).toEqual(['d3']);
    expect(idx.size).toBe(3);
  });

  it('returns [] for an empty query or an unknown word', () => {
    const idx = new SearchIndex();
    idx.add('d1', 'hello world');
    expect(idx.search('')).toEqual([]);
    expect(idx.search('   ')).toEqual([]);
    expect(idx.search('hello missing')).toEqual([]);
  });

  it('re-adding an id replaces the old text and moves it to the end', () => {
    const idx = new SearchIndex();
    idx.add('a', 'apple banana');
    idx.add('b', 'banana');
    idx.add('a', 'cherry banana');
    expect(idx.search('apple')).toEqual([]);
    expect(idx.search('cherry')).toEqual(['a']);
    expect(idx.search('banana')).toEqual(['b', 'a']);
    expect(idx.size).toBe(2);
  });

  it('remove deletes a doc from every posting list', () => {
    const idx = new SearchIndex();
    idx.add('a', 'red green');
    idx.add('b', 'green');
    expect(idx.remove('a')).toBe(true);
    expect(idx.remove('a')).toBe(false);
    expect(idx.search('red')).toEqual([]);
    expect(idx.search('green')).toEqual(['b']);
  });
});

describe('L2 · OR, NOT and phrases', () => {
  let idx: SearchIndex;
  beforeEach(() => {
    idx = new SearchIndex();
    idx.add('d1', 'the quick brown fox jumps');
    idx.add('d2', 'a brown quick dog');
    idx.add('d3', 'lazy cat sleeps');
    idx.add('d4', 'quick quick brown cat');
  });

  it('OR unions groups; AND binds tighter than OR', () => {
    expect(idx.search('fox OR cat')).toEqual(['d1', 'd3', 'd4']);
    expect(idx.search('quick dog OR lazy')).toEqual(['d2', 'd3']);
  });

  it('NOT and -term exclude docs', () => {
    expect(idx.search('quick NOT dog')).toEqual(['d1', 'd4']);
    expect(idx.search('quick -dog -fox')).toEqual(['d4']);
  });

  it('a group with only negative clauses means "everything except"', () => {
    expect(idx.search('-quick')).toEqual(['d3']);
  });

  it('a quoted phrase needs the words next to each other, in order', () => {
    expect(idx.search('"quick brown"')).toEqual(['d1', 'd4']);
    expect(idx.search('"brown quick"')).toEqual(['d2']);
    expect(idx.search('"quick fox"')).toEqual([]);
  });

  it('phrases work with repeated words and can be negated', () => {
    expect(idx.search('"quick quick brown"')).toEqual(['d4']);
    expect(idx.search('brown -"quick brown"')).toEqual(['d2']);
  });

  it('a one-word phrase behaves like a plain term', () => {
    expect(idx.search('"cat"')).toEqual(['d3', 'd4']);
  });
});

describe('L3 · TF-IDF ranking and pagination', () => {
  it('a rarer term contributes more than a common one', () => {
    const idx = new SearchIndex();
    idx.add('common', 'apple pie');
    idx.add('rare', 'apple tart');
    idx.add('x', 'pie crust');
    idx.add('y', 'pie dish');
    // "apple OR ..." : both match "apple"; "tart" (df=1) beats "pie" (df=3)
    const ids = idx.rank('apple pie OR apple tart').results.map((r) => r.id);
    expect(ids).toEqual(['rare', 'common']);
  });

  it('computes score = sum of tf * ln(1 + N/df)', () => {
    const idx = new SearchIndex();
    idx.add('a', 'cat cat dog');
    idx.add('b', 'dog');
    const page = idx.rank('cat');
    expect(page.results).toHaveLength(1);
    expect(page.results[0]!.id).toBe('a');
    expect(page.results[0]!.score).toBeCloseTo((2 / 3) * Math.log(1 + 2 / 1), 10);
  });

  it('higher term frequency ranks higher; equal scores keep insertion order', () => {
    const idx = new SearchIndex();
    idx.add('once', 'go now wait');
    idx.add('twice', 'go go wait');
    idx.add('once-again', 'go now wait');
    expect(idx.rank('go').results.map((r) => r.id)).toEqual(['twice', 'once', 'once-again']);
  });

  it('negated terms filter but do not score', () => {
    const idx = new SearchIndex();
    idx.add('a', 'red apple');
    idx.add('b', 'red red cherry');
    expect(idx.rank('red -cherry').results.map((r) => r.id)).toEqual(['a']);
  });

  it('paginates with 1-based pages', () => {
    const idx = new SearchIndex();
    for (let i = 0; i < 25; i++) idx.add(`d${i}`, `item ${'x '.repeat(i)}`);
    const p1 = idx.rank('item', { pageSize: 10 });
    expect(p1).toMatchObject({ total: 25, page: 1, pageSize: 10, totalPages: 3 });
    expect(p1.results).toHaveLength(10);
    const p3 = idx.rank('item', { page: 3, pageSize: 10 });
    expect(p3.results).toHaveLength(5);
    expect(idx.rank('item', { page: 4, pageSize: 10 }).results).toEqual([]);
    expect(idx.rank('nothing').totalPages).toBe(0);
  });

  it('rejects invalid page and pageSize', () => {
    const idx = new SearchIndex();
    idx.add('a', 'x');
    expect(() => idx.rank('x', { page: 0 })).toThrow(RangeError);
    expect(() => idx.rank('x', { pageSize: 0 })).toThrow(RangeError);
    expect(() => idx.rank('x', { page: 1.5 })).toThrow(RangeError);
  });
});
