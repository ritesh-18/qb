import { describe, it, expect, vi } from 'vitest';
import { WriteBehindCache, type PersistItem } from '../src/index';

function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

/** A persist mock that records every batch it was given. */
function recorder() {
  const batches: PersistItem<string, number>[][] = [];
  const persist = vi.fn(async (batch: PersistItem<string, number>[]) => { batches.push(batch); });
  return { batches, persist };
}

describe('L1 · dirty tracking and manual flush', () => {
  it('reads see writes immediately, before anything is persisted', () => {
    const { persist } = recorder();
    const c = new WriteBehindCache<string, number>({ persist });
    c.set('a', 1);
    expect(c.get('a')).toBe(1);
    expect(c.isDirty('a')).toBe(true);
    expect(c.dirtyCount).toBe(1);
    expect(persist).not.toHaveBeenCalled();
  });

  it('flush persists all dirty entries in one batch, in the order they became dirty', async () => {
    const { batches, persist } = recorder();
    const c = new WriteBehindCache<string, number>({ persist });
    c.set('b', 2);
    c.set('a', 1);
    await c.flush();
    expect(batches).toEqual([[{ key: 'b', value: 2 }, { key: 'a', value: 1 }]]);
    expect(c.isDirty('a')).toBe(false);
    expect(c.dirtyCount).toBe(0);
  });

  it('flush with nothing dirty does not call persist', async () => {
    const { persist } = recorder();
    const c = new WriteBehindCache<string, number>({ persist });
    await c.flush();
    expect(persist).not.toHaveBeenCalled();
  });

  it('a failed persist rejects flush and leaves entries dirty', async () => {
    const persist = vi.fn(async () => { throw new Error('db down'); });
    const c = new WriteBehindCache<string, number>({ persist });
    c.set('a', 1);
    await expect(c.flush()).rejects.toThrow(/db down/);
    expect(c.isDirty('a')).toBe(true);
    expect(c.get('a')).toBe(1);
  });

  it('get returns undefined for unknown keys', () => {
    const c = new WriteBehindCache<string, number>({ persist: async () => {} });
    expect(c.get('x')).toBeUndefined();
    expect(c.isDirty('x')).toBe(false);
  });
});

describe('L2 · batching and coalescing', () => {
  it('repeated writes to one key are persisted once, with the latest value', async () => {
    const { batches, persist } = recorder();
    const c = new WriteBehindCache<string, number>({ persist });
    c.set('a', 1);
    c.set('b', 1);
    c.set('a', 2);
    c.set('a', 3);
    await c.flush();
    expect(batches).toEqual([[{ key: 'a', value: 3 }, { key: 'b', value: 1 }]]);
  });

  it('flushes automatically once batchSize keys are dirty', async () => {
    const { batches, persist } = recorder();
    const c = new WriteBehindCache<string, number>({ persist, batchSize: 2 });
    c.set('a', 1);
    expect(persist).not.toHaveBeenCalled();
    c.set('b', 2);
    expect(persist).toHaveBeenCalledTimes(1);
    await c.flush();
    expect(batches[0]).toEqual([{ key: 'a', value: 1 }, { key: 'b', value: 2 }]);
    expect(c.dirtyCount).toBe(0);
  });

  it('splits a large flush into batches of at most batchSize', async () => {
    const d = deferred();
    const batches: PersistItem<string, number>[][] = [];
    let n = 0;
    const persist = vi.fn((batch: PersistItem<string, number>[]) => {
      batches.push(batch);
      return n++ === 0 ? d.promise : Promise.resolve();
    });
    const c = new WriteBehindCache<string, number>({ persist, batchSize: 2 });
    c.set('a', 1);
    c.set('b', 2); // auto flush starts, and is slow
    c.set('c', 3);
    c.set('d', 4);
    c.set('e', 5); // these pile up while the first batch is in flight
    d.resolve();
    await c.flush();
    expect(batches.map((b) => b.map((i) => i.key))).toEqual([['a', 'b'], ['c', 'd'], ['e']]);
    expect(c.dirtyCount).toBe(0);
  });

  it('a write during an in-flight persist stays dirty with the new value', async () => {
    const d = deferred();
    const batches: PersistItem<string, number>[][] = [];
    const persist = vi.fn((batch: PersistItem<string, number>[]) => { batches.push(batch); return d.promise; });
    const c = new WriteBehindCache<string, number>({ persist });
    c.set('a', 1);
    const p = c.flush();
    c.set('a', 2); // arrives while a=1 is being written
    d.resolve();
    await p;
    expect(c.isDirty('a')).toBe(true);
    expect(c.get('a')).toBe(2);
  });

  it('automatic flush errors go to onError, not to an unhandled rejection', async () => {
    const onError = vi.fn();
    const c = new WriteBehindCache<string, number>({
      persist: async () => { throw new Error('disk full'); },
      batchSize: 1,
      onError,
    });
    c.set('a', 1);
    await new Promise((r) => setTimeout(r, 0));
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: 'disk full' }));
    expect(c.isDirty('a')).toBe(true);
  });

  it('rejects an invalid batchSize', () => {
    expect(() => new WriteBehindCache({ persist: async () => {}, batchSize: 0 })).toThrow(RangeError);
  });
});

describe('L3 · retries, ordering and stats', () => {
  it('retries a failed batch with exponential backoff, then succeeds', async () => {
    let calls = 0;
    const persist = vi.fn(async () => { if (++calls < 3) throw new Error('timeout'); });
    const sleep = vi.fn(async (_ms: number) => {});
    const c = new WriteBehindCache<string, number>({ persist, maxRetries: 3, baseDelayMs: 100, sleep });
    c.set('a', 1);
    await c.flush();
    expect(persist).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls.map((args) => args[0])).toEqual([100, 200]);
    expect(c.isDirty('a')).toBe(false);
    expect(c.stats()).toEqual({ pending: 0, persisted: 1, failedAttempts: 2 });
  });

  it('gives up after maxRetries and keeps the data dirty', async () => {
    const persist = vi.fn(async () => { throw new Error('still down'); });
    const c = new WriteBehindCache<string, number>({ persist, maxRetries: 2, sleep: async () => {} });
    c.set('a', 1);
    await expect(c.flush()).rejects.toThrow(/still down/);
    expect(persist).toHaveBeenCalledTimes(3);
    expect(c.stats()).toEqual({ pending: 1, persisted: 0, failedAttempts: 3 });
  });

  it('keeps writes to the same key in order across overlapping flushes', async () => {
    const gates = [deferred(), deferred()];
    const seen: number[] = [];
    let n = 0;
    const persist = vi.fn((batch: PersistItem<string, number>[]) => {
      for (const item of batch) seen.push(item.value);
      return gates[n++]!.promise;
    });
    const c = new WriteBehindCache<string, number>({ persist });
    c.set('a', 1);
    const first = c.flush();
    c.set('a', 2);
    const second = c.flush(); // must wait for the first one
    expect(persist).toHaveBeenCalledTimes(1);
    gates[0]!.resolve();
    await first;
    await Promise.resolve();
    gates[1]!.resolve();
    await second;
    expect(seen).toEqual([1, 2]);
    expect(c.isDirty('a')).toBe(false);
  });

  it('flush calls made while one is running share a single queued flush', async () => {
    const d = deferred();
    const persist = vi.fn().mockReturnValueOnce(d.promise).mockResolvedValue(undefined);
    const c = new WriteBehindCache<string, number>({ persist });
    c.set('a', 1);
    const first = c.flush();
    c.set('b', 2);
    const q1 = c.flush();
    c.set('c', 3);
    const q2 = c.flush();
    expect(q1).toBe(q2);
    d.resolve();
    await Promise.all([first, q1]);
    expect(persist).toHaveBeenCalledTimes(2);
    expect(persist.mock.calls[1]![0]).toEqual([{ key: 'b', value: 2 }, { key: 'c', value: 3 }]);
  });

  it('stats().pending counts dirty keys, including those being written', async () => {
    const d = deferred();
    const c = new WriteBehindCache<string, number>({ persist: () => d.promise });
    c.set('a', 1);
    c.set('b', 2);
    const p = c.flush();
    expect(c.stats().pending).toBe(2);
    d.resolve();
    await p;
    expect(c.stats()).toEqual({ pending: 0, persisted: 2, failedAttempts: 0 });
  });
});
