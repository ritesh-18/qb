import { describe, it, expect, vi } from 'vitest';
import { IdempotencyStore, IdempotencyConflictError, HttpError, fingerprint } from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

describe('L1 · replay the result for a repeated key', () => {
  it('runs fn once and returns the stored result for the same key', async () => {
    const store = new IdempotencyStore<{ chargeId: string }>();
    const fn = vi.fn(async () => ({ chargeId: 'ch_1' }));
    expect(await store.execute('key-1', fn)).toEqual({ chargeId: 'ch_1' });
    expect(await store.execute('key-1', fn)).toEqual({ chargeId: 'ch_1' });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('different keys run separately', async () => {
    const store = new IdempotencyStore<number>();
    let n = 0;
    const fn = async () => ++n;
    expect(await store.execute('a', fn)).toBe(1);
    expect(await store.execute('b', fn)).toBe(2);
    expect(store.size).toBe(2);
  });

  it('an ordinary error is not stored: the next call runs again', async () => {
    const store = new IdempotencyStore<string>();
    await expect(store.execute('k', async () => { throw new Error('network blip'); })).rejects.toThrow(/network blip/);
    expect(store.size).toBe(0);
    expect(await store.execute('k', async () => 'ok')).toBe('ok');
  });

  it('a synchronous throw inside fn becomes a rejection', async () => {
    const store = new IdempotencyStore<string>();
    const fn = (() => { throw new Error('sync'); }) as unknown as () => Promise<string>;
    await expect(store.execute('k', fn)).rejects.toThrow(/sync/);
  });

  it('fingerprint ignores object key order', () => {
    expect(fingerprint({ amount: 100, currency: 'INR' })).toBe(fingerprint({ currency: 'INR', amount: 100 }));
    expect(fingerprint({ amount: 100 })).not.toBe(fingerprint({ amount: 101 }));
    expect(fingerprint({ a: [1, { y: 2, x: 1 }] })).toBe(fingerprint({ a: [1, { x: 1, y: 2 }] }));
    expect(fingerprint(undefined)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('L2 · concurrent duplicates and mismatched requests', () => {
  it('a duplicate that arrives while the first is running waits for it', async () => {
    const store = new IdempotencyStore<string>();
    const d = deferred<string>();
    const fn = vi.fn(() => d.promise);
    const first = store.execute('pay-1', fn, { amount: 500 });
    const second = store.execute('pay-1', fn, { amount: 500 });
    expect(fn).toHaveBeenCalledTimes(1);
    d.resolve('ch_9');
    expect(await Promise.all([first, second])).toEqual(['ch_9', 'ch_9']);
  });

  it('the same key with a different request is rejected', async () => {
    const store = new IdempotencyStore<string>();
    await store.execute('pay-1', async () => 'ch_1', { amount: 500 });
    await expect(store.execute('pay-1', async () => 'ch_2', { amount: 900 })).rejects.toThrow(IdempotencyConflictError);
  });

  it('a mismatched request is rejected even while the first is still running', async () => {
    const store = new IdempotencyStore<string>();
    const d = deferred<string>();
    const first = store.execute('pay-1', () => d.promise, { amount: 500 });
    const fn2 = vi.fn(async () => 'other');
    await expect(store.execute('pay-1', fn2, { amount: 1 })).rejects.toThrow(IdempotencyConflictError);
    expect(fn2).not.toHaveBeenCalled();
    d.resolve('ch_1');
    expect(await first).toBe('ch_1');
  });

  it('the same request with keys in a different order is not a conflict', async () => {
    const store = new IdempotencyStore<string>();
    await store.execute('k', async () => 'r', { amount: 5, to: 'acc_1' });
    expect(await store.execute('k', async () => 'other', { to: 'acc_1', amount: 5 })).toBe('r');
  });

  it('a failed first attempt releases the key for a waiting duplicate to retry later', async () => {
    const store = new IdempotencyStore<string>();
    const d = deferred<string>();
    const first = store.execute('k', () => d.promise);
    const dup = store.execute('k', () => d.promise);
    d.reject(new Error('timeout'));
    await expect(first).rejects.toThrow(/timeout/);
    await expect(dup).rejects.toThrow(/timeout/);
    expect(await store.execute('k', async () => 'second try')).toBe('second try');
  });
});

describe('L3 · TTL cleanup and error caching policy', () => {
  it('completed records expire after ttlMs', async () => {
    const clock = fakeClock();
    const store = new IdempotencyStore<number>({ ttlMs: 1000, now: clock.now });
    let n = 0;
    await store.execute('k', async () => ++n);
    clock.advance(999);
    expect(await store.execute('k', async () => ++n)).toBe(1);
    clock.advance(1);
    expect(await store.execute('k', async () => ++n)).toBe(2);
  });

  it('cleanup removes expired completed records but never pending ones', async () => {
    const clock = fakeClock();
    const store = new IdempotencyStore<string>({ ttlMs: 100, now: clock.now });
    await store.execute('done', async () => 'x');
    const d = deferred<string>();
    const pending = store.execute('pending', () => d.promise);
    clock.advance(500);
    expect(store.size).toBe(2);
    expect(store.cleanup()).toBe(1);
    expect(store.size).toBe(1);
    d.resolve('y');
    expect(await pending).toBe('y');
    clock.advance(100);
    expect(store.cleanup()).toBe(1);
    expect(store.size).toBe(0);
  });

  it('4xx-like errors are cached and replayed without running fn again', async () => {
    const store = new IdempotencyStore<string>();
    const err = new HttpError(422, 'card declined');
    const fn = vi.fn(async () => { throw err; });
    await expect(store.execute('k', fn)).rejects.toThrow(/card declined/);
    await expect(store.execute('k', fn)).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(store.size).toBe(1);
  });

  it('5xx-like errors are not cached', async () => {
    const store = new IdempotencyStore<string>();
    await expect(store.execute('k', async () => { throw new HttpError(503, 'upstream down'); })).rejects.toThrow(
      /upstream down/,
    );
    expect(await store.execute('k', async () => 'recovered')).toBe('recovered');
  });

  it('a custom shouldCacheError policy is respected', async () => {
    const store = new IdempotencyStore<string>({ shouldCacheError: () => true });
    const fn = vi.fn(async () => { throw new Error('anything'); });
    await expect(store.execute('k', fn)).rejects.toThrow(/anything/);
    await expect(store.execute('k', fn)).rejects.toThrow(/anything/);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('a cached error also expires after ttlMs', async () => {
    const clock = fakeClock();
    const store = new IdempotencyStore<string>({ ttlMs: 50, now: clock.now });
    await expect(store.execute('k', async () => { throw new HttpError(400, 'bad'); })).rejects.toThrow(/bad/);
    clock.advance(50);
    expect(await store.execute('k', async () => 'fresh')).toBe('fresh');
    expect(() => new IdempotencyStore({ ttlMs: 0 })).toThrow(RangeError);
  });
});
