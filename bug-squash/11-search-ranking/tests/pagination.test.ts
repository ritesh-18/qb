import { describe, it, expect } from 'vitest';
import { paginate } from '../src/index';

const numbers = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('pagination', () => {
  it('reports totals', () => {
    const page = paginate(numbers(25), 1, 10);
    expect(page.total).toBe(25);
    expect(page.totalPages).toBe(3);
    expect(page.pageSize).toBe(10);
  });

  it('the last page holds the remainder', () => {
    expect(paginate(numbers(25), 3, 10).items).toEqual([21, 22, 23, 24, 25]);
  });

  it('clamps page numbers that are too large', () => {
    const page = paginate(numbers(5), 99, 10);
    expect(page.page).toBe(1);
  });

  it('an empty list still has one (empty) page', () => {
    const page = paginate([], 1, 10);
    expect(page).toMatchObject({ items: [], total: 0, totalPages: 1, page: 1 });
  });
});
