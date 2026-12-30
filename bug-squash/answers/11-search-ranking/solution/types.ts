export interface Product {
  id: string;
  title: string;
  brand: string;
  category: string;
  tags: string[];
  /** Price in paise (integer). ₹499 is 49900. */
  pricePaise: number;
  /** Sum of all star ratings received (1 to 5 each). */
  ratingSum: number;
  /** Number of ratings received. New products have 0. */
  ratingCount: number;
  /** Orders in the last 30 days. Used as a tie-breaker. */
  popularity: number;
  inStock: boolean;
}

export interface SearchFilters {
  category?: string;
  brands?: string[];
  /** Inclusive lower bound, in paise. */
  minPricePaise?: number;
  /** Inclusive upper bound, in paise. "Up to ₹500" means 50000 is allowed. */
  maxPricePaise?: number;
  inStockOnly?: boolean;
}

export interface SearchRequest {
  query: string;
  filters?: SearchFilters;
  /** 1-based page number. */
  page?: number;
  pageSize?: number;
}

export interface ScoredProduct {
  product: Product;
  score: number;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface SearchResponse extends Page<ScoredProduct> {
  /** Count of matching products per brand, across all pages. */
  brandFacets: Record<string, number>;
}
