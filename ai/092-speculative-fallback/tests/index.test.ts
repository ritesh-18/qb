import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { hedgedRequest, Hedger, type Attempt } from '../src/index';

/** A fake backend call that settles after `ms` fake milliseconds and records what happened to it. */
function fake<T>(ms: number, value: T, fail = false) {
  const state = { calls: 0, aborted: false };
  const fn: Attempt<T> = (signal) => {
    state.calls++;
    return new Promise<T>((resolve, reject) => {
      const t = setTimeout(() => (fail ? reject(new Error(`failed:${String(value)}`)) : resolve(value)), ms);
      signal.addEventListener('abort', () => {
        state.aborted = true;
        clearTimeout(t);
        reject(new Error('aborted'));
      });
    });
  };
  return { fn, state };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('L1 · race primary against a delayed fallback', () => {
  it('a fast primary wins and the fallback is never called', async () => {
    const p = fake(50, 'P');
    const f = fake(10, 'F');
    const out = hedgedRequest(p.fn, f.fn, 100);
    await vi.advanceTimersByTimeAsync(200);
    await expect(out).resolves.toBe('P');
    expect(f.state.calls).toBe(0);
  });

  it('a slow primary is hedged and the faster fallback wins', async () => {
    const p = fake(500, 'P');
    const f = fake(50, 'F');
    const out = hedgedRequest(p.fn, f.fn, 100);
    await vi.advanceTimersByTimeAsync(99);
    expect(f.state.calls).toBe(0); // not before the delay
    await vi.advanceTimersByTimeAsync(60);
    await expect(out).resolves.toBe('F');
  });

  it('the primary can still win after the fallback has started', async () => {
    const p = fake(150, 'P');
    const f = fake(200, 'F');
    const out = hedgedRequest(p.fn, f.fn, 100);
    await vi.advanceTimersByTimeAsync(160);
    await expect(out).resolves.toBe('P');
    expect(f.state.calls).toBe(1);
  });

  it('if the primary fails early, the fallback starts immediately', async () => {
    const p = fake(10, 'P', true);
    const f = fake(20, 'F');
    const out = hedgedRequest(p.fn, f.fn, 1000);
    await vi.advanceTimersByTimeAsync(10);
    expect(f.state.calls).toBe(1);
    await vi.advanceTimersByTimeAsync(20);
    await expect(out).resolves.toBe('F');
  });

  it('rejects with an AggregateError when both fail', async () => {
    const p = fake(10, 'P', true);
    const f = fake(10, 'F', true);
    const out = hedgedRequest(p.fn, f.fn, 50);
    const check = expect(out).rejects.toThrow(/both attempts failed/);
    await vi.advanceTimersByTimeAsync(100);
    await check;
    const err = await out.catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AggregateError);
    expect((err as AggregateError).errors.map((e: Error) => e.message)).toEqual(['failed:P', 'failed:F']);
  });

  it('rejects a negative or non-finite delay', () => {
    const p = fake(1, 'P');
    expect(() => hedgedRequest(p.fn, p.fn, -1)).toThrow(RangeError);
    expect(() => hedgedRequest(p.fn, p.fn, Number.NaN)).toThrow(RangeError);
  });
});

describe('L2 · cancel the loser and record the winner', () => {
  it('aborts the losing fallback when the primary wins', async () => {
    const h = new Hedger({ delayMs: 100 });
    const p = fake(150, 'P');
    const f = fake(500, 'F');
    const out = h.run(p.fn, f.fn);
    await vi.advanceTimersByTimeAsync(150);
    await expect(out).resolves.toEqual({ value: 'P', winner: 'primary', hedged: true, latencyMs: 150 });
    expect(f.state.aborted).toBe(true);
    expect(p.state.aborted).toBe(false);
  });

  it('aborts the losing primary when the fallback wins', async () => {
    const h = new Hedger({ delayMs: 100 });
    const p = fake(1000, 'P');
    const f = fake(30, 'F');
    const out = h.run(p.fn, f.fn);
    await vi.advanceTimersByTimeAsync(130);
    await expect(out).resolves.toEqual({ value: 'F', winner: 'fallback', hedged: true, latencyMs: 130 });
    expect(p.state.aborted).toBe(true);
  });

  it('reports hedged: false when the primary wins before the delay', async () => {
    const h = new Hedger({ delayMs: 100 });
    const out = h.run(fake(40, 'P').fn, fake(1, 'F').fn);
    await vi.advanceTimersByTimeAsync(40);
    expect(await out).toEqual({ value: 'P', winner: 'primary', hedged: false, latencyMs: 40 });
  });

  it('keeps stats of requests, hedges, winners and failures', async () => {
    const h = new Hedger({ delayMs: 100 });
    const runs = [
      h.run(fake(10, 'P').fn, fake(10, 'F').fn), // primary, no hedge
      h.run(fake(500, 'P').fn, fake(10, 'F').fn), // fallback wins
      h.run(fake(120, 'P').fn, fake(500, 'F').fn), // primary wins after hedge
      h.run(fake(500, 'P', true).fn, fake(10, 'F', true).fn), // both fail
    ];
    const settled = Promise.allSettled(runs);
    await vi.advanceTimersByTimeAsync(1000);
    await settled;
    expect(h.stats()).toEqual({ requests: 4, hedged: 3, primaryWins: 2, fallbackWins: 1, failures: 1 });
  });

  it('the stats object is a copy', () => {
    const h = new Hedger({ delayMs: 10 });
    h.stats().requests = 99;
    expect(h.stats().requests).toBe(0);
  });
});

describe('L3 · adaptive hedge delay from p95', () => {
  it('uses the fixed delay until there are enough samples', () => {
    const h = new Hedger({ delayMs: 200, adaptive: { minSamples: 5 } });
    for (let i = 0; i < 4; i++) h.recordLatency(10);
    expect(h.currentDelay()).toBe(200);
    h.recordLatency(10);
    expect(h.currentDelay()).toBe(10);
  });

  it('computes p95 with the nearest-rank method', () => {
    const h = new Hedger({ delayMs: 500, adaptive: { minSamples: 1 } });
    for (let ms = 1; ms <= 100; ms++) h.recordLatency(ms); // 1..100
    expect(h.currentDelay()).toBe(95);
    const h2 = new Hedger({ delayMs: 500, adaptive: { minSamples: 1, percentile: 50 } });
    [40, 10, 30, 20].forEach((ms) => h2.recordLatency(ms));
    expect(h2.currentDelay()).toBe(20);
  });

  it('only remembers the last `window` samples', () => {
    const h = new Hedger({ delayMs: 500, adaptive: { minSamples: 1, window: 3, percentile: 100 } });
    [1000, 5, 6, 7].forEach((ms) => h.recordLatency(ms));
    expect(h.currentDelay()).toBe(7);
  });

  it('clamps the delay between minDelayMs and maxDelayMs', () => {
    const low = new Hedger({ delayMs: 100, adaptive: { minSamples: 1, minDelayMs: 20 } });
    low.recordLatency(1);
    expect(low.currentDelay()).toBe(20);
    const high = new Hedger({ delayMs: 100, adaptive: { minSamples: 1, maxDelayMs: 300 } });
    high.recordLatency(10_000);
    expect(high.currentDelay()).toBe(300);
  });

  it('learns from completed runs and hedges sooner', async () => {
    const h = new Hedger({ delayMs: 1000, adaptive: { minSamples: 3 } });
    for (let i = 0; i < 3; i++) {
      const r = h.run(fake(50, 'P').fn, fake(1, 'F').fn);
      await vi.advanceTimersByTimeAsync(50);
      await r;
    }
    expect(h.currentDelay()).toBe(50);
    const f = fake(10, 'F');
    const slow = h.run(fake(5000, 'P').fn, f.fn);
    await vi.advanceTimersByTimeAsync(60);
    expect(f.state.calls).toBe(1);
    expect((await slow).winner).toBe('fallback');
  });

  it('rejects invalid adaptive options', () => {
    expect(() => new Hedger({ delayMs: 10, adaptive: { percentile: 0 } })).toThrow(RangeError);
    expect(() => new Hedger({ delayMs: -5 })).toThrow(RangeError);
  });
});
