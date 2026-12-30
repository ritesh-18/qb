import { describe, it, expect } from 'vitest';
import { TokenBucketLimiter } from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

describe('L1 · a single token bucket per key', () => {
  it('allows a burst up to capacity, then rejects', () => {
    const clock = fakeClock();
    const rl = new TokenBucketLimiter({ capacity: 3, refillPerSec: 1, now: clock.now });
    expect([rl.allow('u'), rl.allow('u'), rl.allow('u'), rl.allow('u')]).toEqual([true, true, true, false]);
  });

  it('refills continuously at refillPerSec', () => {
    const clock = fakeClock();
    const rl = new TokenBucketLimiter({ capacity: 10, refillPerSec: 10, now: clock.now });
    for (let i = 0; i < 10; i++) rl.allow('u');
    expect(rl.allow('u')).toBe(false);
    clock.advance(50); // half a token
    expect(rl.allow('u')).toBe(false);
    clock.advance(50); // one full token
    expect(rl.allow('u')).toBe(true);
    expect(rl.allow('u')).toBe(false);
  });

  it('never refills above capacity', () => {
    const clock = fakeClock();
    const rl = new TokenBucketLimiter({ capacity: 2, refillPerSec: 100, now: clock.now });
    rl.allow('u');
    clock.advance(60_000);
    expect(rl.tokens('u')).toBe(2);
    expect([rl.allow('u'), rl.allow('u'), rl.allow('u')]).toEqual([true, true, false]);
  });

  it('keeps separate buckets per key, and unknown keys are full', () => {
    const clock = fakeClock();
    const rl = new TokenBucketLimiter({ capacity: 1, refillPerSec: 1, now: clock.now });
    expect(rl.allow('a')).toBe(true);
    expect(rl.allow('a')).toBe(false);
    expect(rl.allow('b')).toBe(true);
    expect(rl.tokens('never-seen')).toBe(1);
  });

  it('rejects invalid configuration', () => {
    expect(() => new TokenBucketLimiter({ capacity: 0, refillPerSec: 1 })).toThrow(RangeError);
    expect(() => new TokenBucketLimiter({ capacity: 5, refillPerSec: -1 })).toThrow(RangeError);
  });
});

describe('L2 · request cost and idle bucket cleanup', () => {
  it('charges the cost of each request', () => {
    const clock = fakeClock();
    const rl = new TokenBucketLimiter({ capacity: 10, refillPerSec: 1, now: clock.now });
    expect(rl.allow('u', 7)).toBe(true);
    expect(rl.allow('u', 4)).toBe(false); // only 3 left
    expect(rl.tokens('u')).toBe(3);
    expect(rl.allow('u', 3)).toBe(true);
  });

  it('a rejected request does not consume tokens', () => {
    const clock = fakeClock();
    const rl = new TokenBucketLimiter({ capacity: 5, refillPerSec: 1, now: clock.now });
    rl.allow('u', 4);
    expect(rl.allow('u', 2)).toBe(false);
    expect(rl.allow('u', 1)).toBe(true);
  });

  it('rejects a non-positive cost', () => {
    const rl = new TokenBucketLimiter({ capacity: 5, refillPerSec: 1, now: () => 0 });
    expect(() => rl.allow('u', 0)).toThrow(RangeError);
    expect(() => rl.allow('u', -2)).toThrow(RangeError);
  });

  it('cleanup removes buckets that have refilled completely', () => {
    const clock = fakeClock();
    const rl = new TokenBucketLimiter({ capacity: 10, refillPerSec: 10, now: clock.now });
    rl.allow('idle', 10);
    rl.allow('busy', 10);
    expect(rl.bucketCount).toBe(2);
    clock.advance(1000); // idle is full again
    rl.allow('busy', 10);
    expect(rl.cleanup()).toBe(1);
    expect(rl.bucketCount).toBe(1);
  });

  it('a cleaned-up key behaves exactly like before', () => {
    const clock = fakeClock();
    const rl = new TokenBucketLimiter({ capacity: 2, refillPerSec: 1, now: clock.now });
    rl.allow('u', 2);
    clock.advance(2000);
    rl.cleanup();
    expect(rl.bucketCount).toBe(0);
    expect([rl.allow('u'), rl.allow('u'), rl.allow('u')]).toEqual([true, true, false]);
  });
});

describe('L3 · retryAfterMs and tiers', () => {
  it('reports remaining tokens and retryAfterMs', () => {
    const clock = fakeClock();
    const rl = new TokenBucketLimiter({ capacity: 10, refillPerSec: 10, now: clock.now });
    expect(rl.check('u', { cost: 8 })).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.check('u', { cost: 5 })).toEqual({ allowed: false, remaining: 2, retryAfterMs: 300 });
    clock.advance(300);
    expect(rl.check('u', { cost: 5 }).allowed).toBe(true);
  });

  it('retryAfterMs rounds up to whole milliseconds', () => {
    const clock = fakeClock();
    const rl = new TokenBucketLimiter({ capacity: 1, refillPerSec: 3, now: clock.now });
    rl.check('u');
    const r = rl.check('u');
    expect(r.allowed).toBe(false);
    expect(r.retryAfterMs).toBe(334); // 1/3 of a second, rounded up
  });

  it('a cost larger than capacity can never succeed', () => {
    const rl = new TokenBucketLimiter({ capacity: 5, refillPerSec: 1, now: () => 0 });
    expect(rl.check('u', { cost: 6 })).toEqual({ allowed: false, remaining: 5, retryAfterMs: Infinity });
  });

  it('tiers have their own burst and sustained rate', () => {
    const clock = fakeClock();
    const rl = new TokenBucketLimiter({
      capacity: 1,
      refillPerSec: 1,
      now: clock.now,
      tiers: { free: { capacity: 2, refillPerSec: 1 }, pro: { capacity: 20, refillPerSec: 10 } },
    });
    let free = 0;
    let pro = 0;
    for (let i = 0; i < 25; i++) {
      if (rl.check('acme', { tier: 'free' }).allowed) free++;
      if (rl.check('acme', { tier: 'pro' }).allowed) pro++;
    }
    expect(free).toBe(2);
    expect(pro).toBe(20);
    clock.advance(1000);
    expect(rl.tokens('acme', 'free')).toBe(1);
    expect(rl.tokens('acme', 'pro')).toBe(10);
  });

  it('rejects unknown tiers and invalid tier configs', () => {
    const rl = new TokenBucketLimiter({ capacity: 1, refillPerSec: 1, tiers: { free: { capacity: 2, refillPerSec: 1 } } });
    expect(() => rl.check('u', { tier: 'gold' })).toThrow(/unknown tier/);
    expect(
      () => new TokenBucketLimiter({ capacity: 1, refillPerSec: 1, tiers: { bad: { capacity: 0, refillPerSec: 1 } } }),
    ).toThrow(RangeError);
  });
});
