import { describe, it, expect, vi } from 'vitest';
import { DataLoader } from '../src/index';

// A batch function that records every call and returns key * 10.
function timesTen() {
  return vi.fn(async (keys: readonly number[]) => keys.map((k) => k * 10));
}

describe('L1 · batching within one tick', () => {
  it('collects loads from the same tick into one batch call', async () => {
    const batchFn = timesTen();
    const loader = new DataLoader<number, number>(batchFn);
    const results = await Promise.all([loader.load(1), loader.load(2), loader.load(3)]);
    expect(results).toEqual([10, 20, 30]);
    expect(batchFn).toHaveBeenCalledTimes(1);
    expect(batchFn).toHaveBeenCalledWith([1, 2, 3]);
  });

  it('loads in later ticks go into a new batch', async () => {
    const batchFn = timesTen();
    const loader = new DataLoader<number, number>(batchFn);
    expect(await loader.load(1)).toBe(10);
    expect(await loader.load(2)).toBe(20);
    expect(batchFn).toHaveBeenCalledTimes(2);
    expect(batchFn.mock.calls.map((c) => c[0])).toEqual([[1], [2]]);
  });

  it('matches results to keys by position', async () => {
    const loader = new DataLoader<string, { id: string }>(async (keys) => {
      await new Promise((r) => setTimeout(r, 1));
      return keys.map((id) => ({ id }));
    });
    const [b, a] = await Promise.all([loader.load('b'), loader.load('a')]);
    expect(b).toEqual({ id: 'b' });
    expect(a).toEqual({ id: 'a' });
  });

  it('rejects every load in the batch when batchFn rejects', async () => {
    const loader = new DataLoader<number, number>(async () => {
      throw new Error('db down');
    });
    const p1 = loader.load(1);
    const p2 = loader.load(2);
    await expect(p1).rejects.toThrow(/db down/);
    await expect(p2).rejects.toThrow(/db down/);
  });

  it('rejects with TypeError when batchFn returns the wrong number of results', async () => {
    const loader = new DataLoader<number, number>(async () => [1]);
    const p1 = loader.load(1);
    const p2 = loader.load(2);
    await expect(p1).rejects.toThrow(TypeError);
    await expect(p2).rejects.toThrow(TypeError);
  });

  it('rejects null and undefined keys with TypeError', async () => {
    const loader = new DataLoader<number | null | undefined, number>(async (keys) => keys.map(() => 1));
    await expect(loader.load(null)).rejects.toThrow(TypeError);
    await expect(loader.load(undefined)).rejects.toThrow(TypeError);
  });
});

describe('L2 · caching, de-duplication and maxBatchSize', () => {
  it('de-duplicates keys within a batch and returns the same promise', async () => {
    const batchFn = timesTen();
    const loader = new DataLoader<number, number>(batchFn);
    const a = loader.load(7);
    const b = loader.load(7);
    expect(a).toBe(b);
    expect(await Promise.all([a, b, loader.load(8)])).toEqual([70, 70, 80]);
    expect(batchFn).toHaveBeenCalledWith([7, 8]);
  });

  it('serves repeated loads from the cache across ticks', async () => {
    const batchFn = timesTen();
    const loader = new DataLoader<number, number>(batchFn);
    await loader.load(1);
    expect(await loader.load(1)).toBe(10);
    expect(batchFn).toHaveBeenCalledTimes(1);
  });

  it('cache: false sends duplicates and refetches every time', async () => {
    const batchFn = timesTen();
    const loader = new DataLoader<number, number>(batchFn, { cache: false });
    await Promise.all([loader.load(1), loader.load(1)]);
    expect(batchFn).toHaveBeenLastCalledWith([1, 1]);
    await loader.load(1);
    expect(batchFn).toHaveBeenCalledTimes(2);
  });

  it('splits a tick into several batches of at most maxBatchSize', async () => {
    const batchFn = timesTen();
    const loader = new DataLoader<number, number>(batchFn, { maxBatchSize: 2 });
    const results = await Promise.all([1, 2, 3, 4, 5].map((k) => loader.load(k)));
    expect(results).toEqual([10, 20, 30, 40, 50]);
    expect(batchFn.mock.calls.map((c) => c[0])).toEqual([[1, 2], [3, 4], [5]]);
  });

  it('rejects an invalid maxBatchSize', () => {
    expect(() => new DataLoader(timesTen(), { maxBatchSize: 0 })).toThrow(RangeError);
  });
});

describe('L3 · per-key errors, prime/clear, cacheKeyFn', () => {
  it('rejects only the keys whose result is an Error', async () => {
    const loader = new DataLoader<number, number>(async (keys) =>
      keys.map((k) => (k === 2 ? new Error(`user ${k} not found`) : k)),
    );
    const [p1, p2, p3] = [loader.load(1), loader.load(2), loader.load(3)];
    await expect(p2).rejects.toThrow(/user 2 not found/);
    expect(await p1).toBe(1);
    expect(await p3).toBe(3);
  });

  it('does not cache failures, so the next load retries', async () => {
    let fail = true;
    const batchFn = vi.fn(async (keys: readonly number[]) =>
      keys.map((k) => (fail ? new Error('flaky') : k)),
    );
    const loader = new DataLoader<number, number>(batchFn);
    await expect(loader.load(1)).rejects.toThrow(/flaky/);
    fail = false;
    expect(await loader.load(1)).toBe(1);
    expect(batchFn).toHaveBeenCalledTimes(2);
  });

  it('loadMany returns values and Error objects instead of rejecting', async () => {
    const loader = new DataLoader<number, number>(async (keys) =>
      keys.map((k) => (k < 0 ? new Error('negative') : k)),
    );
    const out = await loader.loadMany([1, -1, 2]);
    expect(out[0]).toBe(1);
    expect(out[1]).toBeInstanceOf(Error);
    expect(out[2]).toBe(2);
  });

  it('prime fills the cache but never overwrites an existing entry', async () => {
    const batchFn = timesTen();
    const loader = new DataLoader<number, number>(batchFn);
    expect(loader.prime(1, 111)).toBe(loader);
    expect(await loader.load(1)).toBe(111);
    expect(batchFn).not.toHaveBeenCalled();
    loader.prime(1, 999);
    expect(await loader.load(1)).toBe(111);
  });

  it('clear and clearAll force a refetch', async () => {
    const batchFn = timesTen();
    const loader = new DataLoader<number, number>(batchFn);
    await Promise.all([loader.load(1), loader.load(2)]);
    loader.clear(1);
    await Promise.all([loader.load(1), loader.load(2)]);
    expect(batchFn).toHaveBeenLastCalledWith([1]);
    loader.clearAll();
    await Promise.all([loader.load(1), loader.load(2)]);
    expect(batchFn).toHaveBeenLastCalledWith([1, 2]);
    expect(batchFn).toHaveBeenCalledTimes(3);
  });

  it('uses cacheKeyFn to de-duplicate object keys', async () => {
    const batchFn = vi.fn(async (keys: readonly { id: number }[]) => keys.map((k) => `user-${k.id}`));
    const loader = new DataLoader<{ id: number }, string, number>(batchFn, { cacheKeyFn: (k) => k.id });
    const [a, b] = await Promise.all([loader.load({ id: 1 }), loader.load({ id: 1 })]);
    expect(a).toBe('user-1');
    expect(b).toBe('user-1');
    expect(batchFn).toHaveBeenCalledTimes(1);
    expect(batchFn.mock.calls[0]![0]).toHaveLength(1);
    loader.clear({ id: 1 });
    await loader.load({ id: 1 });
    expect(batchFn).toHaveBeenCalledTimes(2);
  });
});
