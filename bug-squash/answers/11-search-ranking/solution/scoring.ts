import type { Product } from './types';
import { fieldTerms } from './text';

export const WEIGHTS = {
  title: 3,
  tag: 2,
  brand: 2,
  category: 1,
  /** A perfect 5-star average adds this much to the text score. */
  rating: 0.5,
} as const;

interface ProductIndex {
  title: Set<string>;
  tags: Set<string>;
  brand: Set<string>;
  category: Set<string>;
}

export function indexProduct(product: Product): ProductIndex {
  const tags = new Set<string>();
  for (const tag of product.tags) {
    for (const term of fieldTerms(tag)) tags.add(term);
  }
  return {
    title: fieldTerms(product.title),
    tags,
    brand: fieldTerms(product.brand),
    category: fieldTerms(product.category),
  };
}

/** Each query term scores once, using the best field it appears in. */
export function textScore(index: ProductIndex, terms: string[]): number {
  let score = 0;
  for (const term of terms) {
    if (index.title.has(term)) score += WEIGHTS.title;
    else if (index.tags.has(term)) score += WEIGHTS.tag;
    else if (index.brand.has(term)) score += WEIGHTS.brand;
    else if (index.category.has(term)) score += WEIGHTS.category;
  }
  return score;
}

export function averageRating(product: Product): number {
  if (product.ratingCount === 0) return 0;
  return product.ratingSum / product.ratingCount;
}

/** Between 0 and WEIGHTS.rating. Unrated products get no boost. */
export function ratingBoost(product: Product): number {
  return (averageRating(product) / 5) * WEIGHTS.rating;
}

/** 0 means "does not match the query at all". */
export function scoreProduct(product: Product, index: ProductIndex, terms: string[]): number {
  const text = textScore(index, terms);
  if (text === 0) return 0;
  return Math.round((text + ratingBoost(product)) * 1000) / 1000;
}
