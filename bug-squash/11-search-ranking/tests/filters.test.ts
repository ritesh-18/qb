import { describe, it, expect } from 'vitest';
import { ProductSearch, matchesFilters } from '../src/index';
import { catalog, ids } from './fixtures';

describe('filters', () => {
  it('filters by category', () => {
    const [kettle, , , , shoes] = catalog();
    expect(matchesFilters(kettle!, { category: 'kitchen' })).toBe(true);
    expect(matchesFilters(shoes!, { category: 'kitchen' })).toBe(false);
  });

  it('brand filter ignores case', () => {
    const [kettle] = catalog();
    expect(matchesFilters(kettle!, { brands: ['PRESTIGE', 'pigeon'] })).toBe(true);
    expect(matchesFilters(kettle!, { brands: ['Bajaj'] })).toBe(false);
  });

  it('applies a minimum price', () => {
    const [kettle] = catalog(); // ₹1,499
    expect(matchesFilters(kettle!, { minPricePaise: 100000 })).toBe(true);
    expect(matchesFilters(kettle!, { minPricePaise: 150000 })).toBe(false);
  });
});

describe('a shopper refining a search', () => {
  it('narrows by brand, then clears the brand filter', () => {
    const search = new ProductSearch(catalog());
    const bataOnly = search.search({ query: 'shoes', filters: { brands: ['Bata'] } });
    expect(ids(bataOnly.items)).toEqual(['p05']);

    const all = search.search({ query: 'shoes' });
    expect(ids(all.items)).toEqual(['p05', 'p06', 'p11']);
  });
});
