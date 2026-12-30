import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { HealthAggregator } from '../src/index';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('L1 · run checks, overall status', () => {
  it('all passing checks give status up', async () => {
    const h = new HealthAggregator();
    h.register('db', async () => {});
    h.register('cache', () => 'PONG');
    const report = await h.run();
    expect(report.status).toBe('up');
    expect(report.checks.db).toMatchObject({ status: 'up', rawStatus: 'up', critical: true });
    expect(report.checks.cache?.status).toBe('up');
    expect(report.checks.db?.error).toBeUndefined();
  });

  it('a rejecting or throwing check is down with its error message', async () => {
    const h = new HealthAggregator();
    h.register('db', async () => {
      throw new Error('connection refused');
    });
    h.register('sync', () => {
      throw new Error('sync boom');
    });
    const report = await h.run();
    expect(report.status).toBe('down');
    expect(report.checks.db).toMatchObject({ status: 'down', error: 'connection refused' });
    expect(report.checks.sync).toMatchObject({ status: 'down', error: 'sync boom' });
  });

  it('runs checks in parallel and measures duration', async () => {
    const h = new HealthAggregator();
    h.register('slow', () => sleep(300));
    h.register('fast', () => sleep(100));
    const p = h.run();
    await vi.advanceTimersByTimeAsync(300); // sequential would need 400 ms
    const report = await p;
    expect(report.checks.slow?.durationMs).toBe(300);
    expect(report.checks.fast?.durationMs).toBe(100);
    expect(report.timestamp).toBe(300);
  });

  it('no checks means up; duplicate names are rejected; unregister works', async () => {
    const h = new HealthAggregator();
    expect((await h.run()).status).toBe('up');
    h.register('a', () => {});
    expect(() => h.register('a', () => {})).toThrow(/already registered/);
    expect(h.unregister('a')).toBe(true);
    expect(h.unregister('a')).toBe(false);
    expect(Object.keys((await h.run()).checks)).toEqual([]);
  });
});

describe('L2 · timeouts, critical vs non-critical', () => {
  it('a check that takes too long is down with a timeout error', async () => {
    const h = new HealthAggregator();
    h.register('hang', () => new Promise(() => {}), { timeoutMs: 1000 });
    const p = h.run();
    await vi.advanceTimersByTimeAsync(1000);
    const report = await p;
    expect(report.checks.hang).toMatchObject({ status: 'down', error: 'timeout after 1000ms', durationMs: 1000 });
  });

  it('uses defaultTimeoutMs when a check has no timeout', async () => {
    const h = new HealthAggregator({ defaultTimeoutMs: 200 });
    h.register('hang', () => new Promise(() => {}));
    const p = h.run();
    await vi.advanceTimersByTimeAsync(200);
    expect((await p).checks.hang?.error).toMatch(/timeout/);
  });

  it('a failing non-critical check makes the service degraded, not down', async () => {
    const h = new HealthAggregator();
    h.register('db', () => {});
    h.register('recommendations', () => Promise.reject(new Error('503')), { critical: false });
    expect((await h.run()).status).toBe('degraded');
    h.register('payments', () => Promise.reject(new Error('down')));
    expect((await h.run()).status).toBe('down');
  });

  it('clears the timeout timer when a check finishes in time', async () => {
    const h = new HealthAggregator();
    h.register('quick', () => Promise.resolve(), { timeoutMs: 10_000 });
    await h.run();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects invalid timeouts', () => {
    const h = new HealthAggregator();
    expect(() => h.register('x', () => {}, { timeoutMs: 0 })).toThrow(RangeError);
  });
});

describe('L3 · caching and flapping hysteresis', () => {
  it('returns the cached report while it is fresh', async () => {
    const check = vi.fn(async () => {});
    const h = new HealthAggregator({ cacheTtlMs: 5000 });
    h.register('db', check);
    const first = await h.run();
    vi.advanceTimersByTime(4999);
    expect(await h.run()).toBe(first);
    expect(check).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    await h.run();
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('concurrent runs share one in-flight execution', async () => {
    const check = vi.fn(() => sleep(50));
    const h = new HealthAggregator();
    h.register('db', check);
    const a = h.run();
    const b = h.run();
    await vi.advanceTimersByTimeAsync(50);
    expect(await a).toBe(await b);
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('needs failureThreshold consecutive failures before reporting down', async () => {
    let healthy = true;
    const h = new HealthAggregator({ failureThreshold: 3, successThreshold: 2 });
    h.register('db', () => {
      if (!healthy) throw new Error('flaky');
    });
    expect((await h.run()).checks.db?.status).toBe('up');
    healthy = false;
    const r1 = await h.run();
    expect(r1.checks.db).toMatchObject({ status: 'up', rawStatus: 'down', error: 'flaky' });
    expect((await h.run()).checks.db?.status).toBe('up');
    expect((await h.run()).checks.db?.status).toBe('down'); // third failure in a row
  });

  it('a single success in between resets the failure count', async () => {
    const outcomes = [true, false, false, true, false, false, false];
    let i = 0;
    const h = new HealthAggregator({ failureThreshold: 3 });
    h.register('db', () => {
      if (!outcomes[i++]) throw new Error('x');
    });
    const statuses: string[] = [];
    for (let k = 0; k < outcomes.length; k++) statuses.push((await h.run()).status);
    expect(statuses).toEqual(['up', 'up', 'up', 'up', 'up', 'up', 'down']);
  });

  it('needs successThreshold consecutive successes to recover', async () => {
    let healthy = false;
    const h = new HealthAggregator({ successThreshold: 2 });
    h.register('db', () => {
      if (!healthy) throw new Error('down');
    });
    expect((await h.run()).status).toBe('down'); // first result taken as-is
    healthy = true;
    expect((await h.run()).status).toBe('down');
    expect((await h.run()).status).toBe('up');
  });
});
