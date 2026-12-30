import type { Product, ScoredProduct, SearchRequest, SearchResponse } from './types';
import { normalize, tokenize } from './text';
import { indexProduct, scoreProduct } from './scoring';
import { matchesFilters, resolveFilters } from './filters';
import { DEFAULT_PAGE_SIZE, paginate } from './pagination';

/**
 * Ranking order: score (high first), then popularity (high first),
 * then id (A to Z) so the order is fully deterministic.
 */
export function compareResults(a: ScoredProduct, b: ScoredProduct): number {
  if (a.score !== b.score) return b.score - a.score;
  if (a.product.popularity !== b.product.popularity) {
    return b.product.popularity - a.product.popularity;
  }
  return a.product.id < b.product.id ? -1 : a.product.id > b.product.id ? 1 : 0;
}

function countBrands(results: ScoredProduct[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of results) counts[r.product.brand] = (counts[r.product.brand] ?? 0) + 1;
  return counts;
}

export class ProductSearch {
  private readonly entries: Array<{ product: Product; index: ReturnType<typeof indexProduct> }>;

  constructor(catalog: Product[]) {
    this.entries = catalog.map((product) => ({ product, index: indexProduct(product) }));
  }

  search(request: SearchRequest): SearchResponse {
    const terms = tokenize(normalize(request.query));
    const filters = resolveFilters(request.filters);

    const scored: ScoredProduct[] = [];
    for (const { product, index } of this.entries) {
      if (!matchesFilters(product, filters)) continue;
      scored.push({ product, score: scoreProduct(product, index, terms) });
    }

    // An empty query means "browse": everything that passes the filters.
    const matched = terms.length === 0 ? scored : scored.filter((r) => r.score > 0);
    matched.sort(compareResults);

    const page = paginate(matched, request.page ?? 1, request.pageSize ?? DEFAULT_PAGE_SIZE);
    return { ...page, brandFacets: countBrands(matched) };
  }
}
