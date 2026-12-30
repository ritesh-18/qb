import type { Product, SearchFilters } from './types';

const DEFAULT_FILTERS: SearchFilters = {
  inStockOnly: true,
};

/** The caller's filters on top of the defaults. */
export function resolveFilters(overrides?: SearchFilters): SearchFilters {
  return Object.assign(DEFAULT_FILTERS, overrides);
}

export function matchesFilters(product: Product, filters: SearchFilters): boolean {
  if (filters.inStockOnly && !product.inStock) return false;
  if (filters.category !== undefined && product.category !== filters.category) return false;
  if (filters.brands && filters.brands.length > 0) {
    const brand = product.brand.toLowerCase();
    if (!filters.brands.some((b) => b.toLowerCase() === brand)) return false;
  }
  if (filters.minPricePaise !== undefined && product.pricePaise < filters.minPricePaise) return false;
  if (filters.maxPricePaise !== undefined && product.pricePaise >= filters.maxPricePaise) return false;
  return true;
}
