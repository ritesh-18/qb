import { describe, expect, it } from 'vitest';
import { aggregateDaily, percentile, sortNumbers, summarize } from '../src/index';
import { bucket, ev } from '../tests/helpers';

describe('checks: weekly summary', () => {
  it('a user active on several days is counted once', () => {
    const events = [ev('u1', '2026-03-02 13:00'), ev('u1', '2026-03-03 13:00'), ev('u1', '2026-03-04 13:00'), ev('u2', '2026-03-03 14:00')];
    const summary = summarize(aggregateDaily(events, { from: '2026-03-02', to: '2026-03-08' }));
    expect(summary.uniqueUsers).toBe(2);
  });

  it('mean latency is weighted by the number of events each day', () => {
    // Quiet day: 10 requests at 100 ms. Sale day: 90 requests at 500 ms.
    const summary = summarize([bucket('2026-11-07', 10, ['a'], 100), bucket('2026-11-08', 90, ['b'], 500)]);
    expect(summary.meanLatencyMs).toBe(460);
  });

  it('the summary mean equals the mean of all raw latencies', () => {
    const events = [ev('a', '2026-03-02 13:00', 100), ev('b', '2026-03-03 13:00', 200), ev('c', '2026-03-03 14:00', 600), ev('d', '2026-03-03 15:00', 700)];
    expect(summarize(aggregateDaily(events, { from: '2026-03-02', to: '2026-03-03' })).meanLatencyMs).toBe(400);
  });
});

describe('checks: edge cases for the visible fixes', () => {
  it('midnight IST (18:30 UTC) starts the next day', () => {
    const events = [{ name: 'x', userId: 'u', ts: Date.parse('2026-03-01T18:30:00Z'), latencyMs: 1 }, { name: 'x', userId: 'v', ts: Date.parse('2026-03-01T18:29:59.999Z'), latencyMs: 1 }];
    const buckets = aggregateDaily(events, { from: '2026-03-01', to: '2026-03-02' });
    expect(buckets.map((b) => b.events)).toEqual([1, 1]);
  });

  it('a single-day range has exactly one bucket', () => {
    expect(aggregateDaily([ev('u', '2026-03-05 12:00')], { from: '2026-03-05', to: '2026-03-05' })).toHaveLength(1);
  });

  it('sorts numbers numerically', () => {
    expect(sortNumbers([1000, 25, 3, 200])).toEqual([3, 25, 200, 1000]);
  });

  it('p95 of 20 values is the 19th', () => {
    const values = Array.from({ length: 20 }, (_, i) => (i + 1) * 10);
    expect(percentile(values, 95)).toBe(190);
  });
});
