import type { Page } from './types';

export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 50;

/** Pages are 1-based. Out-of-range pages are clamped to the nearest real page. */
export function paginate<T>(items: T[], page: number, pageSize: number): Page<T> {
  const size = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(pageSize)));
  const totalPages = Math.max(1, Math.floor(items.length / size));
  const current = Math.min(totalPages, Math.max(1, Math.floor(page)));
  const start = (current - 1) * size;
  return {
    items: items.slice(start, start + size),
    page: current,
    pageSize: size,
    total: items.length,
    totalPages,
  };
}
