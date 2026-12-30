import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SlidingWindowLimiter, KeyDirectory, RateLimitService, type Tier, type TierName } from '../src/index';

const T0 = Date.UTC(2026, 5, 1, 6, 0, 0);

describe('clients that keep retrying', () => {
  it('denied requests do not use up quota', () => {
    const lim = new SlidingWindowLimiter(3, 1000);
    for (let i = 0; i < 3; i++) lim.hit('k', T0);
    for (let t = 100; t < 1000; t += 100) expect(lim.hit('k', T0 + t).allowed).toBe(false);
    const d = lim.hit('k', T0 + 1000);
    expect(d.allowed).toBe(true);
    expect(d.remaining).toBe(2);
  });

  it('a client hammering in a tight loop gets back in after one window', () => {
    const lim = new SlidingWindowLimiter(5, 60_000);
    for (let i = 0; i < 5; i++) lim.hit('k', T0);
    for (let t = 1; t < 60_000; t += 250) lim.hit('k', T0 + t);
    expect(lim.hit('k', T0 + 60_000).allowed).toBe(true);
  });
});

describe('retry-after accuracy', () => {
  it('waits only until the oldest request leaves the window', () => {
    const lim = new SlidingWindowLimiter(3, 1000);
    lim.hit('k', T0);
    lim.hit('k', T0 + 300);
    lim.hit('k', T0 + 600);
    const denied = lim.hit('k', T0 + 700);
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterMs).toBe(300);
    expect(denied.resetAt).toBe(T0 + 1000);
    expect(lim.hit('k', T0 + 700 + denied.retryAfterMs).allowed).toBe(true);
  });

  it('Retry-After header matches the real wait, rounded up to seconds', () => {
    vi.useFakeTimers({ now: T0 });
    const dir = new KeyDirectory();
    dir.register('rk', 'free');
    const svc = new RateLimitService(dir);
    svc.check('rk');
    vi.advanceTimersByTime(30_000);
    for (let i = 0; i < 9; i++) svc.check('rk');
    vi.advanceTimersByTime(27_600); // t = 57.6s; the first request leaves at 60s, 2.4s from now
    const res = svc.handle({ headers: { 'x-api-key': 'rk' } });
    expect(res.status).toBe(429);
    expect(res.headers['Retry-After']).toBe('3');
    vi.useRealTimers();
  });
});

describe('extra edge cases', () => {
  afterEach(() => vi.useRealTimers());

  it('tiers with the same window but different limits stay separate', () => {
    const tiers: Record<TierName, Tier> = {
      free: { name: 'free', limit: 2, windowMs: 1000 },
      pro: { name: 'pro', limit: 5, windowMs: 1000 },
      enterprise: { name: 'enterprise', limit: 9, windowMs: 1000 },
    };
    const dir = new KeyDirectory(tiers);
    dir.register('p', 'pro');
    dir.register('f', 'free');
    let clock = T0;
    const svc = new RateLimitService(dir, { now: () => clock });
    expect(svc.check('p').remaining).toBe(4);
    expect(svc.check('f').remaining).toBe(1);
    clock += 1;
    expect(svc.check('p').remaining).toBe(3);
  });

  it('the sweep keeps a key whose newest request is still inside the window', () => {
    const lim = new SlidingWindowLimiter(2, 1000);
    lim.hit('k', T0);
    lim.hit('k', T0 + 900);
    expect(lim.cleanup(T0 + 1500)).toBe(0);
    expect(lim.hit('k', T0 + 1500).remaining).toBe(0);
  });

  it('boundary: a request 1 ms short of a full window still counts', () => {
    const lim = new SlidingWindowLimiter(1, 1000);
    lim.hit('k', T0);
    expect(lim.hit('k', T0 + 999).allowed).toBe(false);
    expect(lim.hit('k', T0 + 1000).allowed).toBe(true);
  });
});
