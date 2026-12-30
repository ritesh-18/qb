import { describe, expect, it } from 'vitest';
import { aggregateDaily, ingest, mean, percentile, summarize, toCsv } from '../src/index';
import { bucket, ev } from './helpers';

describe('statistics', () => {
  it('computes the mean', () => {
    expect(mean([100, 200, 600])).toBe(300);
    expect(mean([])).toBeNull();
  });

  it('nearest-rank percentiles of 1..10', () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(percentile(values, 50)).toBe(5);
    expect(percentile(values, 90)).toBe(9);
    expect(percentile(values, 100)).toBe(10);
  });

  it('percentile of one value or no values', () => {
    expect(percentile([42], 95)).toBe(42);
    expect(percentile([], 50)).toBeNull();
  });
});

describe('daily buckets', () => {
  it('counts events and distinct users per day', () => {
    const events = [ev('u1', '2026-03-02 12:00'), ev('u1', '2026-03-02 13:00'), ev('u2', '2026-03-02 14:00'), ev('u3', '2026-03-03 15:00')];
    const [d1, d2] = aggregateDaily(events, { from: '2026-03-02', to: '2026-03-04' });
    expect(d1).toMatchObject({ day: '2026-03-02', events: 3, uniqueUsers: 2, userIds: ['u1', 'u2'] });
    expect(d2).toMatchObject({ day: '2026-03-03', events: 1, uniqueUsers: 1 });
  });

  it('has one bucket for every day in the range, including empty days', () => {
    const buckets = aggregateDaily([ev('u1', '2026-03-02 16:00')], { from: '2026-03-01', to: '2026-03-03' });
    expect(buckets.map((b) => [b.day, b.events])).toEqual([['2026-03-01', 0], ['2026-03-02', 1], ['2026-03-03', 0]]);
    expect(buckets[0]).toMatchObject({ uniqueUsers: 0, meanLatencyMs: null, p95LatencyMs: null });
  });

  it('puts a late-night order in the right IST day', () => {
    const events = [ev('u1', '2026-03-02 01:30'), ev('u2', '2026-03-01 23:59')];
    const buckets = aggregateDaily(events, { from: '2026-03-01', to: '2026-03-03' });
    expect(buckets.map((b) => b.events)).toEqual([1, 1, 0]);
  });

  it('computes latency stats per day', () => {
    const latencies = [5, 40, 300, 1200, 80];
    const events = latencies.map((ms, i) => ev(`u${i}`, `2026-03-02 1${i + 2}:00`, ms));
    const [day] = aggregateDaily(events, { from: '2026-03-02', to: '2026-03-04' });
    expect(day).toMatchObject({ meanLatencyMs: 325, p50LatencyMs: 80, p95LatencyMs: 1200 });
  });

  it('ignores events outside the range', () => {
    const events = [ev('u1', '2026-02-28 12:00'), ev('u2', '2026-03-02 12:00'), ev('u3', '2026-03-09 12:00')];
    const buckets = aggregateDaily(events, { from: '2026-03-01', to: '2026-03-04' });
    expect(buckets.reduce((n, b) => n + b.events, 0)).toBe(1);
  });
});

describe('ingestion', () => {
  it('drops duplicates, bots and malformed rows', () => {
    const result = ingest([
      { id: 'e1', name: 'view', user_id: 'u1', timestamp: '2026-03-02T10:00:00+05:30', latency_ms: 90 },
      { id: 'e1', name: 'view', user_id: 'u1', timestamp: '2026-03-02T10:00:00+05:30', latency_ms: 90 },
      { id: 'e2', name: 'view', anonymous_id: 'anon-7', timestamp: '2026-03-02T10:01:00+05:30', latency_ms: 70 },
      { id: 'e3', name: 'view', user_id: 'u9', timestamp: '2026-03-02T10:02:00+05:30', latency_ms: 50, user_agent: 'UptimeRobot/2.0' },
      { id: 'e4', name: 'view', user_id: 'u2', timestamp: 'yesterday', latency_ms: 10 },
    ]);
    expect(result.events.map((e) => e.userId)).toEqual(['u1', 'anon-7']);
    expect(result).toMatchObject({ duplicates: 1, rejected: 2 });
  });
});

describe('summary and export', () => {
  it('totals events and finds the busiest day', () => {
    const summary = summarize([bucket('2026-03-01', 4, ['a'], 100), bucket('2026-03-02', 9, ['b'], 100), bucket('2026-03-03', 0, [], null)]);
    expect(summary).toMatchObject({ days: 3, events: 13, busiestDay: '2026-03-02' });
  });

  it('mean latency of two equally busy days', () => {
    const summary = summarize([bucket('2026-03-01', 10, ['a'], 100), bucket('2026-03-02', 10, ['b'], 300)]);
    expect(summary.meanLatencyMs).toBe(200);
  });

  it('exports CSV with empty cells for days without data', () => {
    const csv = toCsv([bucket('2026-03-01', 2, ['a', 'b'], 120.4), bucket('2026-03-02', 0, [], null)]);
    expect(csv).toBe('day,events,unique_users,mean_ms,p50_ms,p95_ms\n2026-03-01,2,2,120,120,120\n2026-03-02,0,0,,,');
  });
});
