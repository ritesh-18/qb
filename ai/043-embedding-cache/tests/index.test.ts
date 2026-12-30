import { describe, it, expect, vi } from 'vitest';
import { EmbeddingCache, type Vector } from '../src/index';

const fakeBatch = (texts: string[]): Promise<Vector[]> => Promise.resolve(texts.map((t) => [t.length, 1]));

describe('L1 · LRU cache text → vector', () => {
  it('stores and returns vectors', () => {
    const c = new EmbeddingCache(2);
    c.set('hello', [1, 2, 3]);
    expect(c.get('hello')).toEqual([1, 2, 3]);
    expect(c.get('missing')).toBeUndefined();
    expect(c.size).toBe(1);
  });

  it('evicts the least recently used entry', () => {
    const c = new EmbeddingCache(2);
    c.set('a', [1]);
    c.set('b', [2]);
    c.get('a'); // a is now most recent
    c.set('c', [3]);
    expect(c.has('b')).toBe(false);
    expect(c.has('a')).toBe(true);
    expect(c.has('c')).toBe(true);
  });

  it('has() does not change recency', () => {
    const c = new EmbeddingCache(2);
    c.set('a', [1]);
    c.set('b', [2]);
    c.has('a');
    c.set('c', [3]);
    expect(c.has('a')).toBe(false);
  });

  it('re-setting a key updates it without growing', () => {
    const c = new EmbeddingCache(2);
    c.set('a', [1]);
    c.set('a', [9]);
    expect(c.get('a')).toEqual([9]);
    expect(c.size).toBe(1);
  });

  it('stores a copy, so the caller mutating its array does not corrupt the cache', () => {
    const c = new EmbeddingCache(2);
    const v = [1, 2];
    c.set('a', v);
    v[0] = 99;
    expect(c.get('a')).toEqual([1, 2]);
  });

  it('rejects capacity below 1', () => {
    expect(() => new EmbeddingCache(0)).toThrow(RangeError);
  });
});

describe('L2 · content hash keys and model version', () => {
  it('keyFor is a stable 64-char hex SHA-256 that depends on text and model', () => {
    const k = EmbeddingCache.keyFor('hello', 'emb-v1');
    expect(k).toMatch(/^[0-9a-f]{64}$/);
    expect(EmbeddingCache.keyFor('hello', 'emb-v1')).toBe(k);
    expect(EmbeddingCache.keyFor('hello', 'emb-v2')).not.toBe(k);
    expect(EmbeddingCache.keyFor('hello!', 'emb-v1')).not.toBe(k);
  });

  it('model and text boundaries cannot collide', () => {
    expect(EmbeddingCache.keyFor('bc', 'a')).not.toBe(EmbeddingCache.keyFor('c', 'ab'));
  });

  it('switching model hides vectors from the old model', () => {
    const c = new EmbeddingCache(10, 'emb-v1');
    c.set('hello', [1]);
    c.useModel('emb-v2');
    expect(c.model).toBe('emb-v2');
    expect(c.get('hello')).toBeUndefined();
    c.useModel('emb-v1');
    expect(c.get('hello')).toEqual([1]);
  });

  it('purgeOtherModels removes only entries written by other models', () => {
    const c = new EmbeddingCache(10, 'emb-v1');
    c.set('a', [1]);
    c.set('b', [2]);
    c.useModel('emb-v2');
    c.set('a', [3]);
    expect(c.purgeOtherModels()).toBe(2);
    expect(c.size).toBe(1);
    expect(c.get('a')).toEqual([3]);
  });
});

describe('L3 · batch get, batch embed, persistence', () => {
  it('getMany returns found vectors and a deduplicated missing list in input order', () => {
    const c = new EmbeddingCache(10);
    c.set('a', [1]);
    const r = c.getMany(['x', 'a', 'y', 'x', 'a']);
    expect([...r.found]).toEqual([['a', [1]]]);
    expect(r.missing).toEqual(['x', 'y']);
  });

  it('embedMany calls the embedder once, only for missing texts, and returns vectors in input order', async () => {
    const c = new EmbeddingCache(10);
    c.set('cached', [42]);
    const embed = vi.fn(fakeBatch);
    const out = await c.embedMany(['ab', 'cached', 'abc', 'ab'], embed);
    expect(embed).toHaveBeenCalledTimes(1);
    expect(embed).toHaveBeenCalledWith(['ab', 'abc']);
    expect(out).toEqual([[2, 1], [42], [3, 1], [2, 1]]);
    expect(c.get('abc')).toEqual([3, 1]);
  });

  it('embedMany skips the embedder when everything is cached', async () => {
    const c = new EmbeddingCache(10);
    c.set('a', [1]);
    const embed = vi.fn(fakeBatch);
    expect(await c.embedMany(['a', 'a'], embed)).toEqual([[1], [1]]);
    expect(embed).not.toHaveBeenCalled();
  });

  it('embedMany rejects when the embedder returns the wrong number of vectors', async () => {
    const c = new EmbeddingCache(10);
    await expect(c.embedMany(['a', 'b'], async () => [[1]])).rejects.toThrow(/length/);
  });

  it('round-trips through JSON, keeping model, entries and LRU order', () => {
    const c = new EmbeddingCache(3, 'emb-v1');
    c.set('a', [1]);
    c.set('b', [2]);
    c.set('c', [3]);
    c.get('a'); // order now b, c, a
    const json = JSON.parse(JSON.stringify(c.toJSON()));
    expect(json.version).toBe(1);
    const restored = EmbeddingCache.fromJSON(json, 3);
    expect(restored.model).toBe('emb-v1');
    restored.set('d', [4]); // evicts b, the least recent
    expect(restored.has('b')).toBe(false);
    expect(restored.get('a')).toEqual([1]);
  });

  it('fromJSON with a smaller capacity keeps the most recent entries', () => {
    const c = new EmbeddingCache(3);
    c.set('a', [1]);
    c.set('b', [2]);
    c.set('c', [3]);
    const small = EmbeddingCache.fromJSON(c.toJSON(), 2);
    expect(small.size).toBe(2);
    expect(small.has('a')).toBe(false);
  });

  it('fromJSON rejects an unknown version', () => {
    const bad = { version: 2, model: 'm', entries: [] } as unknown as Parameters<typeof EmbeddingCache.fromJSON>[0];
    expect(() => EmbeddingCache.fromJSON(bad, 2)).toThrow(/version/);
  });
});
