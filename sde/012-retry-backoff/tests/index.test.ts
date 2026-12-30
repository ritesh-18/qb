import { describe, it, expect, vi } from 'vitest';
import { retry, fullJitterDelay, RetryError, AbortError } from '../src/index';

/** fn that fails `failures` times, then resolves with 'ok'. */
function flaky(failures: number, makeError: (n: number) => unknown = (n) => new Error(`fail ${n}`)) {
  let calls = 0;
  return vi.fn(async (_attempt: number) => {
    calls++;
    if (calls <= failures) throw makeError(calls);
    return 'ok';
  });
}

describe('L1 · basic retry', () => {
  it('returns the value on the first try without retrying', async () => {
    const fn = flaky(0);
    await expect(retry(fn, { retries: 3 })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('retries until fn succeeds and passes 1-based attempt numbers', async () => {
    const fn = flaky(2);
    await expect(retry(fn, { retries: 3 })).resolves.toBe('ok');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  it('throws RetryError with every error after retries + 1 attempts', async () => {
    const fn = flaky(99);
    const err = await retry(fn, { retries: 2 }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RetryError);
    const r = err as RetryError;
    expect(r.attempts).toBe(3);
    expect(r.reason).toBe('exhausted');
    expect(r.errors.map((e) => (e as Error).message)).toEqual(['fail 1', 'fail 2', 'fail 3']);
    expect((r.cause as Error).message).toBe('fail 3');
  });

  it('retries: 0 means exactly one attempt', async () => {
    const fn = flaky(1);
    await expect(retry(fn, { retries: 0 })).rejects.toThrow(RetryError);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid retries with RangeError', async () => {
    await expect(retry(flaky(0), { retries: -1 })).rejects.toThrow(RangeError);
    await expect(retry(flaky(0), { retries: 1.5 })).rejects.toThrow(RangeError);
  });
});

describe('L2 · backoff with full jitter', () => {
  it('fullJitterDelay = floor(random * min(max, base * 2^i))', () => {
    expect(fullJitterDelay(0, 100, Infinity, () => 0.5)).toBe(50);
    expect(fullJitterDelay(3, 100, Infinity, () => 0.5)).toBe(400);
    expect(fullJitterDelay(10, 100, 1000, () => 0.5)).toBe(500);
    expect(fullJitterDelay(2, 100, Infinity, () => 0)).toBe(0);
  });

  it('sleeps between attempts with growing delays', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = flaky(3);
    await retry(fn, { retries: 5, baseDelayMs: 100, sleep, random: () => 0.5 });
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([50, 100, 200]);
  });

  it('caps each delay at maxDelayMs', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    await retry(flaky(4), { retries: 5, baseDelayMs: 100, maxDelayMs: 300, sleep, random: () => 0.999 });
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([99, 199, 299, 299]);
  });

  it('does not sleep after the final failed attempt', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    await expect(retry(flaky(99), { retries: 2, baseDelayMs: 10, sleep, random: () => 0.5 })).rejects.toThrow(
      RetryError,
    );
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('a non-retryable error is rethrown as-is, immediately', async () => {
    class NotFound extends Error {}
    const fn = flaky(5, () => new NotFound('missing'));
    const shouldRetry = vi.fn((e: unknown) => !(e instanceof NotFound));
    await expect(retry(fn, { retries: 5, shouldRetry })).rejects.toThrow(NotFound);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(expect.any(NotFound), 1);
  });
});

describe('L3 · abort, retry-after and time budget', () => {
  it('an already-aborted signal rejects with AbortError and never calls fn', async () => {
    const fn = flaky(0);
    const ac = new AbortController();
    ac.abort();
    await expect(retry(fn, { retries: 3, signal: ac.signal })).rejects.toThrow(AbortError);
    expect(fn).not.toHaveBeenCalled();
  });

  it('aborting during a backoff wait rejects right away', async () => {
    const ac = new AbortController();
    const sleep = () => new Promise<void>(() => {}); // never resolves on its own
    const fn = flaky(99);
    const p = retry(fn, { retries: 3, baseDelayMs: 1000, sleep, random: () => 0.5, signal: ac.signal });
    await Promise.resolve();
    await Promise.resolve();
    ac.abort();
    await expect(p).rejects.toThrow(AbortError);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('uses retryAfterMs from the error instead of the computed backoff', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = flaky(2, (n) => Object.assign(new Error('429'), n === 1 ? { retryAfterMs: 1500 } : {}));
    await retry(fn, { retries: 3, baseDelayMs: 100, sleep, random: () => 0.5 });
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([1500, 100]);
  });

  it('stops with reason "budget" when the next wait would exceed maxTotalTimeMs', async () => {
    let t = 0;
    const sleep = vi.fn(async (ms: number) => {
      t += ms;
    });
    const fn = flaky(99);
    const err = await retry(fn, {
      retries: 10,
      baseDelayMs: 100,
      sleep,
      random: () => 0.5,
      now: () => t,
      maxTotalTimeMs: 300,
    }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RetryError);
    expect((err as RetryError).reason).toBe('budget');
    expect((err as RetryError).attempts).toBe(3); // waits 50 + 100 fit, 200 more would not
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([50, 100]);
  });

  it('a retry-after hint larger than the budget stops immediately', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = flaky(1, () => Object.assign(new Error('503'), { retryAfterMs: 60_000 }));
    await expect(
      retry(fn, { retries: 3, sleep, now: () => 0, maxTotalTimeMs: 5000 }),
    ).rejects.toThrow(/budget/);
    expect(sleep).not.toHaveBeenCalled();
  });
});
