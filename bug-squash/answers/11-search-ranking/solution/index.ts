export type { Product, SearchFilters, SearchRequest, ScoredProduct, Page, SearchResponse } from './types';
export { normalize, tokenize, fieldTerms } from './text';
export { WEIGHTS, indexProduct, textScore, averageRating, ratingBoost, scoreProduct } from './scoring';
export { resolveFilters, matchesFilters } from './filters';
export { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, paginate } from './pagination';
export { ProductSearch, compareResults } from './search';
