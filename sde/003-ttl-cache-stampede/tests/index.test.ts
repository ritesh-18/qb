import { describe, it, expect, vi } from 'vitest';
import { LoadingCache } from '../src/index';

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

/** Lets pending promise callbacks run. */
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

describe('L1 · cache-aside getOrLoad', () => {
  it('loads on a miss and serves from cache on a hit', async () => {
    const clock = fakeClock();
    const c = new LoadingCache<string>({ ttlMs: 100, now: clock.now });
    const loader = vi.fn(async () => 'v1');
    expect(await c.getOrLoad('k', loader)).toBe('v1');
    expect(await c.getOrLoad('k', loader)).toBe('v1');
    expect(loader).toHaveBeenCalledTimes(1);
    expect(c.get('k')).toBe('v1');
  });

  it('reloads after the ttl', async () => {
    const clock = fakeClock();
    const c = new LoadingCache<number>({ ttlMs: 100, now: clock.now });
    let n = 0;
    const loader = async () => ++n;
    await c.getOrLoad('k', loader);
    clock.advance(99);
    expect(await c.getOrLoad('k', loader)).toBe(1);
    clock.advance(1);
    expect(c.get('k')).toBeUndefined();
    expect(await c.getOrLoad('k', loader)).toBe(2);
  });

  it('keeps keys separate', async () => {
    const c = new LoadingCache<string>({ ttlMs: 100, now: () => 0 });
    expect(await c.getOrLoad('a', async () => 'A')).toBe('A');
    expect(await c.getOrLoad('b', async () => 'B')).toBe('B');
    expect(c.get('a')).toBe('A');
  });

  it('invalidate forces the next call to load again', async () => {
    const c = new LoadingCache<number>({ ttlMs: 100, now: () => 0 });
    let n = 0;
    await c.getOrLoad('k', async () => ++n);
    expect(c.invalidate('k')).toBe(true);
    expect(c.invalidate('k')).toBe(false);
    expect(await c.getOrLoad('k', async () => ++n)).toBe(2);
  });

  it('rejects a non-positive ttl', () => {
    expect(() => new LoadingCache({ ttlMs: 0 })).toThrow(RangeError);
  });
});

describe('L2 · stampede protection (request coalescing)', () => {
  it('concurrent callers for the same key share one load', async () => {
    const c = new LoadingCache<string>({ ttlMs: 100, now: () => 0 });
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const calls = Array.from({ length: 50 }, () => c.getOrLoad('hot', loader));
    expect(loader).toHaveBeenCalledTimes(1);
    expect(c.inFlightCount).toBe(1);
    d.resolve('value');
    expect(await Promise.all(calls)).toEqual(Array(50).fill('value'));
    expect(c.inFlightCount).toBe(0);
    expect(c.stats()).toMatchObject({ misses: 50, loads: 1 });
  });

  it('different keys load in parallel', async () => {
    const c = new LoadingCache<string>({ ttlMs: 100, now: () => 0 });
    const loader = vi.fn(() => new Promise<string>(() => {}));
    void c.getOrLoad('a', loader);
    void c.getOrLoad('b', loader);
    expect(loader).toHaveBeenCalledTimes(2);
    expect(c.inFlightCount).toBe(2);
  });

  it('a failed load rejects every waiter and is not cached', async () => {
    const c = new LoadingCache<string>({ ttlMs: 100, now: () => 0 });
    const d = deferred<string>();
    const p1 = c.getOrLoad('k', () => d.promise);
    const p2 = c.getOrLoad('k', () => d.promise);
    d.reject(new Error('db down'));
    await expect(p1).rejects.toThrow(/db down/);
    await expect(p2).rejects.toThrow(/db down/);
    expect(c.get('k')).toBeUndefined();
    expect(c.inFlightCount).toBe(0);
    expect(await c.getOrLoad('k', async () => 'ok')).toBe('ok');
  });

  it('a loader that throws synchronously does not leave a stuck in-flight entry', async () => {
    const c = new LoadingCache<string>({ ttlMs: 100, now: () => 0 });
    await expect(c.getOrLoad('k', () => { throw new Error('boom'); })).rejects.toThrow(/boom/);
    expect(c.inFlightCount).toBe(0);
  });

  it('invalidate during a load stops the old result from being cached', async () => {
    const c = new LoadingCache<string>({ ttlMs: 100, now: () => 0 });
    const d = deferred<string>();
    const p = c.getOrLoad('k', () => d.promise);
    c.invalidate('k'); // e.g. the row was updated while we were reading it
    d.resolve('old');
    expect(await p).toBe('old'); // the caller still gets an answer
    expect(c.get('k')).toBeUndefined();
  });

  it('counts hits separately from misses', async () => {
    const c = new LoadingCache<string>({ ttlMs: 100, now: () => 0 });
    await c.getOrLoad('k', async () => 'v');
    await c.getOrLoad('k', async () => 'v');
    await c.getOrLoad('k', async () => 'v');
    expect(c.stats()).toEqual({ hits: 2, misses: 1, loads: 1, staleHits: 0 });
  });
});

describe('L3 · stale-while-revalidate and jittered TTL', () => {
  it('serves the stale value inside the grace window and refreshes once in the background', async () => {
    const clock = fakeClock();
    const c = new LoadingCache<string>({ ttlMs: 100, staleWhileRevalidateMs: 50, now: clock.now });
    await c.getOrLoad('k', async () => 'v1');
    clock.advance(120); // expired 20ms ago, inside the 50ms grace window
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    expect(await c.getOrLoad('k', loader)).toBe('v1');
    expect(await c.getOrLoad('k', loader)).toBe('v1');
    expect(loader).toHaveBeenCalledTimes(1);
    d.resolve('v2');
    await flush();
    expect(c.get('k')).toBe('v2');
    expect(c.stats().staleHits).toBe(2);
  });

  it('past the grace window it waits for a fresh load', async () => {
    const clock = fakeClock();
    const c = new LoadingCache<string>({ ttlMs: 100, staleWhileRevalidateMs: 50, now: clock.now });
    await c.getOrLoad('k', async () => 'v1');
    clock.advance(150);
    expect(await c.getOrLoad('k', async () => 'v2')).toBe('v2');
  });

  it('a failed background refresh keeps the stale value and reports the error', async () => {
    const clock = fakeClock();
    const onRefreshError = vi.fn();
    const c = new LoadingCache<string>({ ttlMs: 100, staleWhileRevalidateMs: 50, now: clock.now, onRefreshError });
    await c.getOrLoad('k', async () => 'v1');
    clock.advance(110);
    expect(await c.getOrLoad('k', async () => { throw new Error('refresh failed'); })).toBe('v1');
    await flush();
    expect(onRefreshError).toHaveBeenCalledWith('k', expect.objectContaining({ message: 'refresh failed' }));
    expect(await c.getOrLoad('k', async () => 'v2')).toBe('v1'); // still stale, triggers another refresh
    await flush();
    expect(c.get('k')).toBe('v2');
  });

  it('jitter shortens the ttl using the injected random', async () => {
    const clock = fakeClock();
    const c = new LoadingCache<string>({ ttlMs: 1000, jitter: 0.2, random: () => 0.5, now: clock.now });
    await c.getOrLoad('k', async () => 'v');
    clock.advance(899);
    expect(c.get('k')).toBe('v');
    clock.advance(1); // ttl = floor(1000 * (1 - 0.2 * 0.5)) = 900
    expect(c.get('k')).toBeUndefined();
  });

  it('jitter never makes the ttl longer than configured', async () => {
    const clock = fakeClock();
    const c = new LoadingCache<string>({ ttlMs: 1000, jitter: 0.5, random: () => 0, now: clock.now });
    await c.getOrLoad('k', async () => 'v');
    clock.advance(1000);
    expect(c.get('k')).toBeUndefined();
    expect(() => new LoadingCache({ ttlMs: 10, jitter: 1 })).toThrow(RangeError);
  });
});
