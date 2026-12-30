import { describe, it, expect, beforeEach } from 'vitest';
import { VectorStore, matchesFilter, type VectorRecord } from '../src/index';

const docs: VectorRecord[] = [
  { id: 'a', vector: [1, 0, 0], metadata: { lang: 'en', year: 2021, source: 'blog' } },
  { id: 'b', vector: [0.9, 0.1, 0], metadata: { lang: 'hi', year: 2023, source: 'docs' } },
  { id: 'c', vector: [0, 1, 0], metadata: { lang: 'en', year: 2024, source: 'docs' } },
  { id: 'd', vector: [0.7, 0.7, 0], metadata: { lang: 'en', year: 2022 } },
];

describe('L1 · add and brute-force top-k', () => {
  let store: VectorStore;
  beforeEach(() => {
    store = new VectorStore({ dim: 3 });
    docs.forEach((d) => store.add(d));
  });

  it('returns the k nearest by cosine, best first, with metadata', () => {
    const res = store.search([1, 0, 0], 2);
    expect(res.map((r) => r.id)).toEqual(['a', 'b']);
    expect(res[0]!.score).toBeCloseTo(1);
    expect(res[0]!.metadata).toEqual({ lang: 'en', year: 2021, source: 'blog' });
  });

  it('k larger than the store returns everything; k = 0 returns nothing', () => {
    expect(store.search([1, 0, 0], 10)).toHaveLength(4);
    expect(store.search([1, 0, 0], 0)).toEqual([]);
    expect(store.count()).toBe(4);
  });

  it('equal scores are ordered by id', () => {
    const s = new VectorStore({ dim: 2 });
    s.add({ id: 'z', vector: [1, 0] });
    s.add({ id: 'm', vector: [2, 0] });
    expect(s.search([1, 0], 2).map((r) => r.id)).toEqual(['m', 'z']);
  });

  it('rejects duplicate ids, wrong dimensions and NaN', () => {
    expect(() => store.add({ id: 'a', vector: [0, 0, 1] })).toThrow(/exists/);
    expect(() => store.add({ id: 'x', vector: [1, 0] })).toThrow(RangeError);
    expect(() => store.add({ id: 'x', vector: [1, NaN, 0] })).toThrow(RangeError);
    expect(() => store.search([1, 0], 1)).toThrow(RangeError);
  });

  it('copies inputs and outputs so callers cannot corrupt the store', () => {
    const v = [0, 0, 1];
    const meta = { lang: 'fr' };
    store.add({ id: 'e', vector: v, metadata: meta });
    v[0] = 100;
    meta.lang = 'xx';
    const hit = store.search([0, 0, 1], 1)[0]!;
    expect(hit.id).toBe('e');
    expect(hit.metadata).toEqual({ lang: 'fr' });
    hit.metadata.lang = 'changed';
    expect(store.search([0, 0, 1], 1)[0]!.metadata.lang).toBe('fr');
  });
});

describe('L2 · metadata filters', () => {
  let store: VectorStore;
  beforeEach(() => {
    store = new VectorStore({ dim: 3 });
    docs.forEach((d) => store.add(d));
  });

  it('equality, shorthand and $eq', () => {
    expect(store.search([1, 0, 0], 10, { filter: { lang: 'hi' } }).map((r) => r.id)).toEqual(['b']);
    expect(store.search([1, 0, 0], 10, { filter: { lang: { $eq: 'en' } } }).map((r) => r.id)).toEqual(['a', 'd', 'c']);
  });

  it('$in and range operators, combined with AND', () => {
    const ids = (f: object) => store.search([1, 0, 0], 10, { filter: f as never }).map((r) => r.id).sort();
    expect(ids({ source: { $in: ['blog', 'docs'] } })).toEqual(['a', 'b', 'c']);
    expect(ids({ year: { $gte: 2022, $lt: 2024 } })).toEqual(['b', 'd']);
    expect(ids({ lang: 'en', year: { $gt: 2021 } })).toEqual(['c', 'd']);
  });

  it('a missing field never matches, except for $ne', () => {
    expect(matchesFilter({ lang: 'en' }, { source: 'docs' })).toBe(false);
    expect(matchesFilter({ lang: 'en' }, { source: { $in: ['docs'] } })).toBe(false);
    expect(matchesFilter({ lang: 'en' }, { source: { $ne: 'docs' } })).toBe(true);
    expect(matchesFilter({ year: 2021 }, { year: { $gt: '2000' } })).toBe(false); // type mismatch
  });

  it('filtering happens before top-k, so k results still come back', () => {
    const res = store.search([1, 0, 0], 1, { filter: { source: 'docs' } });
    expect(res.map((r) => r.id)).toEqual(['b']);
  });

  it('minScore drops weak matches', () => {
    expect(store.search([1, 0, 0], 10, { minScore: 0.5 }).map((r) => r.id)).toEqual(['a', 'b', 'd']);
  });

  it('unknown operators fail loudly', () => {
    expect(() => store.search([1, 0, 0], 1, { filter: { year: { $regex: '20' } as never } })).toThrow(/operator/);
  });
});

describe('L3 · update, delete, persistence and namespaces', () => {
  let store: VectorStore;
  beforeEach(() => {
    store = new VectorStore({ dim: 3 });
    docs.forEach((d) => store.add(d));
  });

  it('upsert replaces the vector and metadata; get returns a copy', () => {
    store.upsert({ id: 'c', vector: [1, 0, 0], metadata: { lang: 'en', year: 2025 } });
    expect(store.search([1, 0, 0], 1, { filter: { year: 2025 } })[0]!.id).toBe('c');
    expect(store.get('c')).toEqual({ id: 'c', vector: [1, 0, 0], metadata: { lang: 'en', year: 2025 }, namespace: 'default' });
    expect(store.count()).toBe(4);
    store.upsert({ id: 'new', vector: [0, 0, 1] });
    expect(store.count()).toBe(5);
  });

  it('delete removes a record and reports whether it existed', () => {
    expect(store.delete('a')).toBe(true);
    expect(store.delete('a')).toBe(false);
    expect(store.get('a')).toBeUndefined();
    expect(store.search([1, 0, 0], 1)[0]!.id).toBe('b');
  });

  it('namespaces isolate tenants', () => {
    store.add({ id: 'a', vector: [1, 0, 0], metadata: { tenant: 'acme' }, namespace: 'acme' });
    expect(store.search([1, 0, 0], 10, { namespace: 'acme' }).map((r) => r.id)).toEqual(['a']);
    expect(store.search([1, 0, 0], 10, { namespace: 'acme' })[0]!.metadata).toEqual({ tenant: 'acme' });
    expect(store.search([1, 0, 0], 10, { namespace: 'nobody' })).toEqual([]);
    expect(store.namespaces()).toEqual(['acme', 'default']);
    expect(store.delete('a', 'acme')).toBe(true);
    expect(store.namespaces()).toEqual(['default']);
    expect(store.count('default')).toBe(4);
  });

  it('toJSON / fromJSON round-trip gives identical search results', () => {
    store.add({ id: 'x', vector: [0.3, 0.3, 0.9], metadata: { tenant: 't1' }, namespace: 't1' });
    const copy = VectorStore.fromJSON(store.toJSON());
    expect(copy.dim).toBe(3);
    expect(copy.search([0.5, 0.5, 0.1], 4)).toEqual(store.search([0.5, 0.5, 0.1], 4));
    expect(copy.search([0, 0, 1], 1, { namespace: 't1' })[0]!.id).toBe('x');
  });

  it('fromJSON rejects an unknown format version', () => {
    const json = JSON.stringify({ version: 99, dim: 3, records: [] });
    expect(() => VectorStore.fromJSON(json)).toThrow(/version/);
  });
});
