import { describe, it, expect } from 'vitest';
import { ProductSearch, matchesFilters, compareResults } from '../src/index';
import { catalog, ids } from '../tests/fixtures';

describe('checks: price filter bounds', () => {
  it('"up to ₹499" includes a product priced exactly ₹499', () => {
    const bottle = catalog()[2]!; // ₹499
    expect(matchesFilters(bottle, { maxPricePaise: 49900 })).toBe(true);
  });

  it('"from ₹499" includes a product priced exactly ₹499', () => {
    const bottle = catalog()[2]!;
    expect(matchesFilters(bottle, { minPricePaise: 49900 })).toBe(true);
  });
});

describe('checks: tie-breaking', () => {
  it('browsing a category with no query shows the most popular first', () => {
    const search = new ProductSearch(catalog());
    const res = search.search({ query: '', filters: { category: 'footwear' } });
    expect(ids(res.items)).toEqual(['p06', 'p05', 'p11']);
  });

  it('equal scores are ordered by popularity, then id', () => {
    const [a, b] = catalog();
    const lowPop = { product: { ...a!, popularity: 10 }, score: 3 };
    const highPop = { product: { ...b!, popularity: 500 }, score: 3 };
    expect([lowPop, highPop].sort(compareResults).map((r) => r.product.popularity)).toEqual([500, 10]);
    const sameA = { product: { ...a!, id: 'x2', popularity: 5 }, score: 1 };
    const sameB = { product: { ...a!, id: 'x1', popularity: 5 }, score: 1 };
    expect([sameA, sameB].sort(compareResults).map((r) => r.product.id)).toEqual(['x1', 'x2']);
  });
});

describe('checks: earlier fixes hold up', () => {
  it('pages do not overlap and cover every result', () => {
    const search = new ProductSearch(catalog());
    const seen: string[] = [];
    for (let page = 1; page <= 3; page++) {
      seen.push(...ids(search.search({ query: 'kitchen', page, pageSize: 2 }).items));
    }
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen.sort()).toEqual(['p01', 'p02', 'p03', 'p04', 'p09', 'p10']);
  });

  it('turning off inStockOnly for one search does not leak into the next', () => {
    const search = new ProductSearch(catalog());
    expect(ids(search.search({ query: 'leather', filters: { inStockOnly: false } }).items)).toEqual(['p07']);
    expect(search.search({ query: 'leather' }).items).toEqual([]);
  });

  it('a product with no ratings still has a finite score', () => {
    const search = new ProductSearch(catalog());
    const res = search.search({ query: 'glass kettle' });
    expect(res.items[0]!.product.id).toBe('p04');
    expect(Number.isFinite(res.items[0]!.score)).toBe(true);
  });
});
