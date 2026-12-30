import { describe, it, expect, beforeEach } from 'vitest';
import { MetricsAggregator, percentile, type CallEvent } from '../src/index';

const call = (model: string, latency: number, extra: Partial<CallEvent> = {}): CallEvent => ({
  model,
  startMs: 0,
  endMs: latency,
  ...extra,
});

describe('L1 · latency percentiles per model', () => {
  let m: MetricsAggregator;
  beforeEach(() => {
    m = new MetricsAggregator();
  });

  it('percentile uses the nearest-rank method', () => {
    const v = Array.from({ length: 100 }, (_, i) => 100 - i); // 100..1, unsorted
    expect(percentile(v, 50)).toBe(50);
    expect(percentile(v, 95)).toBe(95);
    expect(percentile(v, 99)).toBe(99);
    expect(percentile(v, 100)).toBe(100);
    expect(percentile(v, 0)).toBe(1);
    expect(percentile([7], 99)).toBe(7);
    expect(v[0]).toBe(100); // input not mutated
  });

  it('percentile rejects bad input', () => {
    expect(() => percentile([1, 2], 101)).toThrow(RangeError);
    expect(() => percentile([], 50)).toThrow(RangeError);
  });

  it('summarises each model separately', () => {
    for (let i = 1; i <= 100; i++) m.record(call('fast', i * 10));
    m.record(call('slow', 5000));
    expect(m.summary('fast')).toEqual({ count: 100, p50: 500, p95: 950, p99: 990 });
    expect(m.summary('slow')).toEqual({ count: 1, p50: 5000, p95: 5000, p99: 5000 });
    expect(m.models()).toEqual(['fast', 'slow']);
  });

  it('failed calls are not part of latency stats', () => {
    m.record(call('a', 100));
    m.record(call('a', 30_000, { error: true })); // a timeout
    expect(m.latencyPercentile('a', 99)).toBe(100);
    expect(m.summary('a')!.count).toBe(1);
  });

  it('unknown models give undefined; invalid events are rejected', () => {
    expect(m.summary('nope')).toBeUndefined();
    expect(m.latencyPercentile('nope', 50)).toBeUndefined();
    expect(() => m.record({ model: 'a', startMs: 10, endMs: 5 })).toThrow(RangeError);
  });
});

describe('L2 · time to first token and tokens per second', () => {
  let m: MetricsAggregator;
  beforeEach(() => {
    m = new MetricsAggregator();
  });

  it('TTFT is firstTokenMs - startMs', () => {
    m.record({ model: 'x', startMs: 1000, firstTokenMs: 1300, endMs: 3000 });
    m.record({ model: 'x', startMs: 2000, firstTokenMs: 2100, endMs: 2500 });
    m.record({ model: 'x', startMs: 0, endMs: 50 }); // non-streaming: no TTFT
    expect(m.ttftPercentile('x', 50)).toBe(100);
    expect(m.ttftPercentile('x', 100)).toBe(300);
  });

  it('tokens/sec is total tokens over total decode time, not an average of rates', () => {
    // 100 tokens in 1s (100 t/s) and 10 tokens in 1s (10 t/s) -> 110 / 2s = 55
    m.record({ model: 'x', startMs: 0, firstTokenMs: 200, endMs: 1200, outputTokens: 100 });
    m.record({ model: 'x', startMs: 0, firstTokenMs: 500, endMs: 1500, outputTokens: 10 });
    // a 1-token answer in 1ms would make an average of rates jump to ~333
    m.record({ model: 'x', startMs: 0, firstTokenMs: 100, endMs: 101, outputTokens: 1 });
    expect(m.tokensPerSecond('x')).toBeCloseTo(111 / 2.001, 6);
  });

  it('errors and calls without the needed fields are skipped', () => {
    m.record({ model: 'x', startMs: 0, firstTokenMs: 10, endMs: 20, outputTokens: 5, error: true });
    m.record({ model: 'x', startMs: 0, endMs: 20, outputTokens: 5 });
    expect(m.tokensPerSecond('x')).toBeUndefined();
    expect(m.ttftPercentile('x', 50)).toBeUndefined();
  });

  it('rejects inconsistent streaming fields', () => {
    expect(() => m.record({ model: 'x', startMs: 100, firstTokenMs: 50, endMs: 200 })).toThrow(RangeError);
    expect(() => m.record({ model: 'x', startMs: 0, firstTokenMs: 300, endMs: 200 })).toThrow(RangeError);
    expect(() => m.record({ model: 'x', startMs: 0, endMs: 1, outputTokens: -3 })).toThrow(RangeError);
  });
});

describe('L3 · error rate, burn rate and SLO alerts', () => {
  const MIN = 60_000;
  let m: MetricsAggregator;
  /** One call every 10 s between fromMin and toMin (minutes); isError decides each one. */
  const traffic = (fromMin: number, toMin: number, isError: (i: number) => boolean) => {
    for (let t = fromMin * MIN, i = 0; t < toMin * MIN; t += 10_000, i++) {
      m.record({ model: 'chat', startMs: t, endMs: t + 1, error: isError(i) });
    }
  };
  const cfg = { slo: 0.99, longWindowMs: 60 * MIN, shortWindowMs: 5 * MIN, burnThreshold: 14.4 };

  beforeEach(() => {
    m = new MetricsAggregator();
  });

  it('errorRate counts calls that ended inside (now - window, now]', () => {
    m.record({ model: 'chat', startMs: 0, endMs: 100, error: true });
    m.record({ model: 'chat', startMs: 0, endMs: 200 });
    m.record({ model: 'chat', startMs: 0, endMs: 300, error: true });
    expect(m.errorRate('chat', 200, 300)).toBe(0.5); // 200 and 300 only
    expect(m.errorRate('chat', 1000, 300)).toBeCloseTo(2 / 3, 10);
    expect(m.errorRate('chat', 1000, 50)).toBe(0); // no calls yet
  });

  it('burnRate divides the error rate by the error budget', () => {
    traffic(0, 10, (i) => i % 20 === 0); // 5% errors
    expect(m.burnRate('chat', 10 * MIN, 10 * MIN, 0.99)).toBeCloseTo(5, 6);
    expect(() => m.burnRate('chat', MIN, MIN, 1)).toThrow(RangeError);
  });

  it('fires when both windows burn fast', () => {
    traffic(0, 60, (i) => i % 5 === 0); // 20% errors for an hour -> burn 20
    const r = m.checkAlert('chat', 60 * MIN, cfg);
    expect(r.longBurn).toBeCloseTo(20, 6);
    expect(r.firing).toBe(true);
  });

  it('a short spike alone does not fire', () => {
    traffic(0, 57, () => false);
    traffic(57, 60, () => true); // 3 minutes of total failure
    const r = m.checkAlert('chat', 60 * MIN, cfg);
    expect(r.shortBurn).toBeGreaterThan(14.4);
    expect(r.longBurn).toBeLessThan(14.4);
    expect(r.firing).toBe(false);
  });

  it('stops firing soon after recovery', () => {
    traffic(0, 50, () => true); // outage
    traffic(50, 60, () => false); // fixed 10 minutes ago
    const r = m.checkAlert('chat', 60 * MIN, cfg);
    expect(r.longBurn).toBeGreaterThan(14.4);
    expect(r.shortBurn).toBe(0);
    expect(r.firing).toBe(false);
  });
});
