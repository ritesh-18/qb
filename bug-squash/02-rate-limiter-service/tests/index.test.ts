import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SlidingWindowLimiter, KeyDirectory, RateLimitService, rateLimitHeaders } from '../src/index';

const T0 = Date.UTC(2026, 5, 1, 6, 0, 0);

describe('sliding window', () => {
  it('allows up to the limit, then denies', () => {
    const lim = new SlidingWindowLimiter(3, 1000);
    expect([1, 2, 3, 4].map(() => lim.hit('k', T0).allowed)).toEqual([true, true, true, false]);
  });

  it('counts remaining requests down', () => {
    const lim = new SlidingWindowLimiter(3, 1000);
    expect(lim.hit('k', T0).remaining).toBe(2);
    expect(lim.hit('k', T0 + 10).remaining).toBe(1);
    expect(lim.remaining('k', T0 + 20)).toBe(1);
  });

  it('frees a slot once the oldest request is a full window old', () => {
    const lim = new SlidingWindowLimiter(3, 1000);
    lim.hit('k', T0);
    lim.hit('k', T0);
    lim.hit('k', T0);
    expect(lim.hit('k', T0 + 999).allowed).toBe(false);
    expect(lim.hit('k', T0 + 1000).allowed).toBe(true);
  });

  it('keeps keys independent', () => {
    const lim = new SlidingWindowLimiter(1, 1000);
    expect(lim.hit('a', T0).allowed).toBe(true);
    expect(lim.hit('b', T0).allowed).toBe(true);
    expect(lim.hit('a', T0).allowed).toBe(false);
  });

  it('rejects a bad configuration', () => {
    expect(() => new SlidingWindowLimiter(0, 1000)).toThrow(RangeError);
    expect(() => new SlidingWindowLimiter(5, 0)).toThrow(RangeError);
  });
});

describe('headers', () => {
  it('an allowed response has limit, remaining and reset, but no Retry-After', () => {
    const h = rateLimitHeaders({ allowed: true, limit: 10, remaining: 7, retryAfterMs: 0, resetAt: T0 + 60_000 });
    expect(h).toEqual({
      'X-RateLimit-Limit': '10',
      'X-RateLimit-Remaining': '7',
      'X-RateLimit-Reset': String((T0 + 60_000) / 1000),
    });
  });
});

describe('middleware', () => {
  let dir: KeyDirectory;
  let svc: RateLimitService;

  beforeEach(() => {
    vi.useFakeTimers({ now: T0 });
    dir = new KeyDirectory();
    dir.register('rk_free_zomato_intern', 'free');
    dir.register('rk_pro_swiggy', 'pro');
    dir.register('rk_ent_irctc', 'enterprise');
    svc = new RateLimitService(dir);
  });

  afterEach(() => {
    svc.stop();
    vi.useRealTimers();
  });

  it('returns 401 for a missing or unknown key', () => {
    expect(svc.handle({ headers: {} }).status).toBe(401);
    expect(svc.handle({ headers: { 'x-api-key': 'rk_nope' } }).status).toBe(401);
  });

  it('limits a free key to 10 requests a minute', () => {
    const statuses = Array.from({ length: 11 }, () => svc.handle({ headers: { 'x-api-key': 'rk_free_zomato_intern' } }).status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(10);
    expect(statuses[10]).toBe(429);
  });

  it('a 429 tells the client how many seconds to wait', () => {
    dir.register('rk_free_2', 'free');
    for (let i = 0; i < 10; i++) svc.handle({ headers: { 'x-api-key': 'rk_free_2' } });
    vi.advanceTimersByTime(59_600);
    const res = svc.handle({ headers: { 'x-api-key': 'rk_free_2' } });
    expect(res.status).toBe(429);
    expect(res.headers['Retry-After']).toBe('1');
  });

  it('a pro key gets the pro limit, even after free keys have been used', () => {
    for (let i = 0; i < 3; i++) svc.check('rk_free_zomato_intern');
    const results = Array.from({ length: 50 }, () => svc.check('rk_pro_swiggy'));
    expect(results.every((r) => r.allowed)).toBe(true);
    expect(results.at(-1)!.remaining).toBe(50);
    expect(results.at(-1)!.tier).toBe('pro');
  });

  it('an enterprise key has a one-second window', () => {
    for (let i = 0; i < 50; i++) svc.check('rk_ent_irctc');
    expect(svc.check('rk_ent_irctc').allowed).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(svc.check('rk_ent_irctc').allowed).toBe(true);
  });
});

describe('background sweep', () => {
  let dir: KeyDirectory;
  let svc: RateLimitService;

  beforeEach(() => {
    vi.useFakeTimers({ now: T0 });
    dir = new KeyDirectory();
    dir.register('rk_a', 'free');
    dir.register('rk_b', 'free');
    svc = new RateLimitService(dir, { sweepIntervalMs: 10_000 });
    svc.start();
  });

  afterEach(() => {
    svc.stop();
    vi.useRealTimers();
  });

  it('forgets keys that have been idle for a whole window', () => {
    svc.check('rk_a');
    svc.check('rk_b');
    expect(svc.trackedKeys).toBe(2);
    vi.advanceTimersByTime(70_000);
    expect(svc.trackedKeys).toBe(0);
  });

  it('does not give a fresh quota to a key that is still busy', () => {
    svc.check('rk_a'); // t = 0
    vi.advanceTimersByTime(50_000);
    for (let i = 0; i < 9; i++) svc.check('rk_a'); // t = 50s, quota now used up
    vi.advanceTimersByTime(21_000); // t = 71s: the t = 0 request has left the window, the other 9 have not
    expect(svc.check('rk_a').remaining).toBe(0);
    expect(svc.check('rk_a').allowed).toBe(false);
  });
});
