import { describe, it, expect } from 'vitest';
import { Registry, SlidingWindowSummary } from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

describe('L1 · counters and gauges with labels', () => {
  it('counters increment and default to 0', () => {
    const reg = new Registry();
    const c = reg.counter('http_requests_total', 'Total requests.');
    expect(c.get()).toBe(0);
    c.inc();
    c.inc(4);
    expect(c.get()).toBe(5);
  });

  it('labels create separate series, and label order does not matter', () => {
    const reg = new Registry();
    const c = reg.counter('http_requests_total', 'Total requests.');
    c.inc(1, { method: 'GET', code: '200' });
    c.inc(2, { code: '200', method: 'GET' });
    c.inc(1, { method: 'POST', code: '500' });
    expect(c.get({ method: 'GET', code: '200' })).toBe(3);
    expect(c.get({ method: 'POST', code: '500' })).toBe(1);
    expect(c.get()).toBe(0);
  });

  it('counters reject negative and non-finite increments', () => {
    const c = new Registry().counter('jobs_total', 'Jobs.');
    expect(() => c.inc(-1)).toThrow(RangeError);
    expect(() => c.inc(NaN)).toThrow(RangeError);
  });

  it('gauges go up and down', () => {
    const g = new Registry().gauge('queue_depth', 'Jobs waiting.');
    g.set(10);
    g.inc();
    g.dec(4);
    expect(g.get()).toBe(7);
    g.set(-2, { queue: 'emails' });
    expect(g.get({ queue: 'emails' })).toBe(-2);
  });

  it('validates names and returns the same metric when re-registered', () => {
    const reg = new Registry();
    const a = reg.counter('x_total', 'X.');
    expect(reg.counter('x_total', 'X again.')).toBe(a);
    expect(() => reg.gauge('x_total', 'X.')).toThrow(/already registered/);
    expect(() => reg.counter('1bad', 'Bad.')).toThrow(/name/);
    expect(() => reg.counter('has-dash', 'Bad.')).toThrow(/name/);
    expect(() => a.inc(1, { 'bad-label': 'x' })).toThrow(/label/);
  });
});

describe('L2 · histograms and percentile estimates', () => {
  it('counts observations into cumulative buckets with inclusive upper bounds', () => {
    const h = new Registry().histogram('latency_seconds', 'Latency.', [0.1, 0.5, 1]);
    for (const v of [0.05, 0.1, 0.3, 0.5, 0.7, 2]) h.observe(v);
    const data = h.get();
    expect(data.buckets).toEqual([
      { le: 0.1, count: 2 },
      { le: 0.5, count: 4 },
      { le: 1, count: 5 },
      { le: Infinity, count: 6 },
    ]);
    expect(data.count).toBe(6);
    expect(data.sum).toBeCloseTo(3.65, 9);
  });

  it('an unobserved label set reports zeros', () => {
    const h = new Registry().histogram('size_bytes', 'Size.', [10, 100]);
    h.observe(5, { route: '/a' });
    expect(h.get({ route: '/b' })).toEqual({
      buckets: [
        { le: 10, count: 0 },
        { le: 100, count: 0 },
        { le: Infinity, count: 0 },
      ],
      sum: 0,
      count: 0,
    });
  });

  it('estimates quantiles by linear interpolation inside a bucket', () => {
    const h = new Registry().histogram('latency_seconds', 'Latency.', [0.1, 0.5, 1]);
    for (const v of [0.05, 0.05, 0.3, 0.3, 0.3, 0.3, 0.3, 0.7, 0.7, 2]) h.observe(v);
    expect(h.quantile(0.1)).toBeCloseTo(0.05, 9); // rank 1 of 2 in [0, 0.1]
    expect(h.quantile(0.5)).toBeCloseTo(0.34, 9); // 0.1 + 0.4 * 3/5
    expect(h.quantile(0.9)).toBeCloseTo(1, 9);
    expect(h.quantile(0.95)).toBe(1); // in the +Inf bucket: highest finite bound
  });

  it('quantile edge cases', () => {
    const h = new Registry().histogram('x', 'X.', [1, 2]);
    expect(h.quantile(0.5)).toBeNaN();
    expect(() => h.quantile(1.5)).toThrow(RangeError);
    expect(() => h.quantile(-0.1)).toThrow(RangeError);
  });

  it('rejects bad bucket definitions', () => {
    const reg = new Registry();
    expect(() => reg.histogram('a', 'A.', [])).toThrow(RangeError);
    expect(() => reg.histogram('b', 'B.', [1, 1, 2])).toThrow(RangeError);
    expect(() => reg.histogram('c', 'C.', [2, 1])).toThrow(RangeError);
    expect(() => reg.histogram('d', 'D.', [1, Infinity])).toThrow(RangeError);
  });
});

describe('L3 · sliding window percentiles and Prometheus exposition', () => {
  it('computes exact nearest-rank p50/p95/p99 within the window', () => {
    const clock = fakeClock();
    const s = new SlidingWindowSummary({ windowMs: 1000, now: clock.now });
    for (let v = 100; v >= 1; v--) s.observe(v); // order must not matter
    expect(s.snapshot()).toEqual({ count: 100, p50: 50, p95: 95, p99: 99 });
    expect(s.quantile(0)).toBe(1);
    expect(s.quantile(1)).toBe(100);
  });

  it('old samples fall out of the window', () => {
    const clock = fakeClock();
    const s = new SlidingWindowSummary({ windowMs: 1000, now: clock.now });
    for (let v = 1; v <= 10; v++) s.observe(v);
    clock.advance(600);
    for (let v = 100; v < 110; v++) s.observe(v);
    expect(s.count()).toBe(20);
    clock.advance(400); // t = 1000: samples from t = 0 are now exactly windowMs old, so gone
    expect(s.count()).toBe(10);
    expect(s.quantile(0.5)).toBe(104);
    clock.advance(600);
    expect(s.count()).toBe(0);
    expect(s.quantile(0.99)).toBeNaN();
  });

  it('handles 100k observations quickly', () => {
    const clock = fakeClock();
    const s = new SlidingWindowSummary({ windowMs: 1000, now: clock.now });
    const start = performance.now();
    for (let i = 0; i < 100_000; i++) {
      s.observe(i % 1000);
      clock.advance(1);
    }
    expect(s.count()).toBe(999);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('exposes metrics in Prometheus text format', () => {
    const reg = new Registry();
    const c = reg.counter('http_requests_total', 'Total requests.');
    c.inc(1, { method: 'GET', code: '200' });
    c.inc(2, { code: '200', method: 'GET' });
    c.inc(1, { method: 'POST', code: '500' });
    reg.gauge('queue_depth', 'Jobs waiting.').set(7);
    const h = reg.histogram('latency_seconds', 'Request latency.', [0.1, 0.5]);
    for (const v of [0.25, 0.5, 2]) h.observe(v);
    expect(reg.expose()).toBe(
      [
        '# HELP http_requests_total Total requests.',
        '# TYPE http_requests_total counter',
        'http_requests_total{code="200",method="GET"} 3',
        'http_requests_total{code="500",method="POST"} 1',
        '# HELP queue_depth Jobs waiting.',
        '# TYPE queue_depth gauge',
        'queue_depth 7',
        '# HELP latency_seconds Request latency.',
        '# TYPE latency_seconds histogram',
        'latency_seconds_bucket{le="0.1"} 0',
        'latency_seconds_bucket{le="0.5"} 2',
        'latency_seconds_bucket{le="+Inf"} 3',
        'latency_seconds_sum 2.75',
        'latency_seconds_count 3',
        '',
      ].join('\n'),
    );
  });

  it('escapes label values and puts le last on labelled histograms', () => {
    const reg = new Registry();
    reg.counter('errors_total', 'Errors.').inc(1, { msg: 'say "hi"\\now\nbye' });
    reg.histogram('db_seconds', 'DB.', [1]).observe(0.5, { table: 'users' });
    const text = reg.expose();
    expect(text).toContain('errors_total{msg="say \\"hi\\"\\\\now\\nbye"} 1\n');
    expect(text).toContain('db_seconds_bucket{table="users",le="1"} 1\n');
    expect(text).toContain('db_seconds_sum{table="users"} 0.5\n');
    expect(new Registry().expose()).toBe('');
  });
});
