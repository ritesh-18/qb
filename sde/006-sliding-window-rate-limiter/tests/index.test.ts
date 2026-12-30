import { describe, it, expect } from 'vitest';
import { SlidingLogLimiter, SlidingWindowCounterLimiter, MultiLimiter } from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; }, set: (ms: number) => { t = ms; } };
}

function times(n: number, fn: () => boolean): number {
  let ok = 0;
  for (let i = 0; i < n; i++) if (fn()) ok++;
  return ok;
}

describe('L1 · sliding log', () => {
  it('allows at most limit requests in any window', () => {
    const clock = fakeClock();
    const rl = new SlidingLogLimiter({ limit: 3, windowMs: 1000, now: clock.now });
    expect(times(5, () => rl.allow('u'))).toBe(3);
    expect(rl.count('u')).toBe(3);
  });

  it('a request leaves the window exactly windowMs later', () => {
    const clock = fakeClock();
    const rl = new SlidingLogLimiter({ limit: 2, windowMs: 1000, now: clock.now });
    rl.allow('u'); // t=0
    clock.set(400);
    rl.allow('u'); // t=400
    clock.set(999);
    expect(rl.allow('u')).toBe(false);
    clock.set(1000); // the t=0 request has left
    expect(rl.allow('u')).toBe(true);
    expect(rl.allow('u')).toBe(false);
  });

  it('has no boundary burst, unlike a fixed window', () => {
    const clock = fakeClock();
    const rl = new SlidingLogLimiter({ limit: 10, windowMs: 1000, now: clock.now });
    clock.set(990);
    expect(times(10, () => rl.allow('u'))).toBe(10);
    clock.set(1010); // a fixed window would have reset here
    expect(times(10, () => rl.allow('u'))).toBe(0);
  });

  it('rejected requests are not recorded, and keys are independent', () => {
    const clock = fakeClock();
    const rl = new SlidingLogLimiter({ limit: 1, windowMs: 100, now: clock.now });
    rl.allow('a');
    clock.advance(50);
    expect(rl.allow('a')).toBe(false); // must not extend the window
    clock.advance(50);
    expect(rl.allow('a')).toBe(true);
    expect(rl.allow('b')).toBe(true);
    expect(rl.count('nobody')).toBe(0);
  });

  it('rejects invalid configuration', () => {
    expect(() => new SlidingLogLimiter({ limit: 0, windowMs: 1000 })).toThrow(RangeError);
    expect(() => new SlidingLogLimiter({ limit: 5, windowMs: 0 })).toThrow(RangeError);
  });
});

describe('L2 · sliding window counter', () => {
  it('behaves like a fixed window inside the first window', () => {
    const clock = fakeClock();
    const rl = new SlidingWindowCounterLimiter({ limit: 10, windowMs: 1000, now: clock.now });
    expect(times(12, () => rl.allow('u'))).toBe(10);
  });

  it('weights the previous window by how much of it still overlaps', () => {
    const clock = fakeClock();
    const rl = new SlidingWindowCounterLimiter({ limit: 10, windowMs: 1000, now: clock.now });
    times(10, () => rl.allow('u')); // 10 in [0, 1000)
    clock.set(1000);
    expect(rl.estimate('u')).toBe(10); // the whole previous window still counts
    expect(rl.allow('u')).toBe(false);
    clock.set(1500);
    expect(rl.estimate('u')).toBe(5);
    expect(times(10, () => rl.allow('u'))).toBe(5);
  });

  it('carries the current window into the next one', () => {
    const clock = fakeClock();
    const rl = new SlidingWindowCounterLimiter({ limit: 10, windowMs: 1000, now: clock.now });
    clock.set(1500);
    times(4, () => rl.allow('u')); // 4 in [1000, 2000)
    clock.set(2750); // previous = 4, weight 0.25
    expect(rl.estimate('u')).toBe(1);
    expect(times(20, () => rl.allow('u'))).toBe(9);
  });

  it('forgets everything after a gap longer than one window', () => {
    const clock = fakeClock();
    const rl = new SlidingWindowCounterLimiter({ limit: 5, windowMs: 1000, now: clock.now });
    times(5, () => rl.allow('u'));
    clock.set(2100); // two windows later
    expect(rl.estimate('u')).toBe(0);
    expect(times(5, () => rl.allow('u'))).toBe(5);
  });

  it('keeps per-key state small: 10k keys and 100k requests finish quickly', () => {
    const clock = fakeClock();
    const rl = new SlidingWindowCounterLimiter({ limit: 100, windowMs: 1000, now: clock.now });
    const start = performance.now();
    for (let i = 0; i < 100_000; i++) {
      clock.advance(1);
      rl.allow(`k${i % 10_000}`);
    }
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · several limits at once', () => {
  it('a request must pass every limit', () => {
    const clock = fakeClock();
    const rl = new MultiLimiter({
      limits: [
        { name: 'per-second', limit: 2, windowMs: 1000 },
        { name: 'per-minute', limit: 3, windowMs: 60_000 },
      ],
      now: clock.now,
    });
    expect(rl.check('u').allowed).toBe(true);
    expect(rl.check('u').allowed).toBe(true);
    expect(rl.check('u')).toEqual({ allowed: false, failed: ['per-second'], retryAfterMs: 1000 });
    clock.advance(1000);
    expect(rl.check('u').allowed).toBe(true);
    clock.advance(1000);
    expect(rl.check('u')).toEqual({ allowed: false, failed: ['per-minute'], retryAfterMs: 58_000 });
  });

  it('reports every failing limit, in config order, with the longest wait', () => {
    const clock = fakeClock();
    const rl = new MultiLimiter({
      limits: [
        { name: 'burst', limit: 1, windowMs: 100 },
        { name: 'hourly', limit: 1, windowMs: 3_600_000 },
      ],
      now: clock.now,
    });
    rl.check('u');
    const r = rl.check('u');
    expect(r.allowed).toBe(false);
    expect(r.failed).toEqual(['burst', 'hourly']);
    expect(r.retryAfterMs).toBe(3_600_000);
  });

  it('a rejected request does not use up the limits that passed', () => {
    const clock = fakeClock();
    const rl = new MultiLimiter({
      limits: [
        { name: 'small', limit: 1, windowMs: 1000 },
        { name: 'big', limit: 3, windowMs: 10_000 },
      ],
      now: clock.now,
    });
    rl.check('u'); // big: 1 used
    rl.check('u'); // rejected by small; must NOT count against big
    rl.check('u'); // rejected by small
    clock.advance(1000);
    expect(rl.check('u').allowed).toBe(true); // big: 2 used
    clock.advance(1000);
    expect(rl.check('u').allowed).toBe(true); // big: 3 used
  });

  it('keys are independent', () => {
    const rl = new MultiLimiter({ limits: [{ name: 'l', limit: 1, windowMs: 1000 }], now: () => 0 });
    expect(rl.check('a').allowed).toBe(true);
    expect(rl.check('b').allowed).toBe(true);
    expect(rl.check('a').failed).toEqual(['l']);
  });

  it('rejects empty or duplicate limit configs', () => {
    expect(() => new MultiLimiter({ limits: [] })).toThrow(RangeError);
    expect(
      () => new MultiLimiter({ limits: [{ name: 'x', limit: 1, windowMs: 1 }, { name: 'x', limit: 2, windowMs: 2 }] }),
    ).toThrow(/duplicate/);
  });
});
