import { describe, it, expect } from 'vitest';
import { ProductSearch, tokenize, normalize } from '../src/index';
import { catalog, ids } from './fixtures';

describe('text', () => {
  it('normalizes accents and case', () => {
    expect(normalize('  Café CROCKERY ')).toBe('cafe crockery');
  });

  it('drops stop words and punctuation', () => {
    expect(tokenize('kettle for the kitchen, 1.5l')).toEqual(['kettle', 'kitchen', '1', '5l']);
  });
});

describe('ranking', () => {
  it('ranks title matches above tag-only matches', () => {
    const search = new ProductSearch(catalog());
    const res = search.search({ query: 'running shoes' });
    expect(ids(res.items)).toEqual(['p05', 'p06', 'p11']);
  });

  it('uses rating as a small boost between title matches', () => {
    const search = new ProductSearch(catalog());
    const res = search.search({ query: 'prestige' });
    // both have "prestige" in the title; the cooker is rated 4.7, the kettle 4.5
    expect(ids(res.items)).toEqual(['p10', 'p01']);
    expect(res.items[0]!.score).toBeCloseTo(3.47);
  });

  it('returns every kettle, best match first', () => {
    const search = new ProductSearch(catalog());
    const res = search.search({ query: 'kettle' });
    expect(ids(res.items)).toEqual(['p01', 'p02', 'p04']);
    expect(res.total).toBe(3);
  });

  it('matches the query regardless of how the user typed it', () => {
    const search = new ProductSearch(catalog());
    const res = search.search({ query: 'Steam IRON' });
    expect(ids(res.items)).toEqual(['p08']);
  });

  it('hides out-of-stock products by default', () => {
    const search = new ProductSearch(catalog());
    const res = search.search({ query: 'leather' });
    expect(res.items).toEqual([]);
    expect(res.total).toBe(0);
  });

  it('counts brands across all matches, not just the current page', () => {
    const search = new ProductSearch(catalog());
    const res = search.search({ query: 'shoes', pageSize: 1 });
    expect(res.brandFacets).toEqual({ Bata: 1, Campus: 1, Sparx: 1 });
  });
});

describe('paging through results', () => {
  it('page 1 starts with the best match', () => {
    const search = new ProductSearch(catalog());
    const res = search.search({ query: 'shoes', page: 1, pageSize: 2 });
    expect(ids(res.items)).toEqual(['p05', 'p06']);
    expect(res.totalPages).toBe(2);
  });
});
