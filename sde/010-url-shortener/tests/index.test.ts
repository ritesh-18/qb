import { describe, it, expect } from 'vitest';
import {
  UrlShortener,
  encodeBase62,
  decodeBase62,
  InvalidUrlError,
  InvalidAliasError,
  AliasTakenError,
  RateLimitError,
} from '../src/index';

function fakeClock(start = Date.UTC(2026, 0, 15, 10, 0, 0)) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

const HOUR = 3_600_000;

describe('L1 · base62 codes from a counter', () => {
  it('encodes and decodes base62', () => {
    expect(encodeBase62(0)).toBe('0');
    expect(encodeBase62(61)).toBe('z');
    expect(encodeBase62(62)).toBe('10');
    expect(encodeBase62(3843)).toBe('zz');
    for (const n of [1, 999, 123_456_789, Number.MAX_SAFE_INTEGER]) expect(decodeBase62(encodeBase62(n))).toBe(n);
    expect(() => decodeBase62('ab!')).toThrow(RangeError);
    expect(() => encodeBase62(-1)).toThrow(RangeError);
  });

  it('issues codes from the counter, starting at startCounter', () => {
    const s = new UrlShortener({ startCounter: 62 });
    expect(s.shorten('https://example.com/a')).toBe('10');
    expect(s.shorten('https://example.com/b')).toBe('11');
  });

  it('resolves codes back to the url', () => {
    const s = new UrlShortener();
    const a = s.shorten('https://example.com/a');
    const b = s.shorten('https://example.com/b?x=1');
    expect(a).toBe('1');
    expect(s.resolve(a)).toBe('https://example.com/a');
    expect(s.resolve(b)).toBe('https://example.com/b?x=1');
  });

  it('unknown codes resolve to undefined', () => {
    const s = new UrlShortener();
    expect(s.resolve('nope')).toBeUndefined();
  });

  it('codes stay short: one million links need at most 4 characters', () => {
    const s = new UrlShortener({ startCounter: 1_000_000 });
    expect(s.shorten('https://example.com/x').length).toBeLessThanOrEqual(4);
  });
});

describe('L2 · validation, aliases, collisions, idempotency', () => {
  it('rejects invalid and non-http urls', () => {
    const s = new UrlShortener();
    expect(() => s.shorten('not a url')).toThrow(InvalidUrlError);
    expect(() => s.shorten('javascript:alert(1)')).toThrow(InvalidUrlError);
    expect(() => s.shorten('ftp://files.example.com/x')).toThrow(InvalidUrlError);
  });

  it('the same url returns the same code', () => {
    const s = new UrlShortener();
    const a = s.shorten('https://Example.com/page');
    const b = s.shorten('https://example.com/page'); // same url once normalised
    expect(b).toBe(a);
    expect(s.shorten('https://example.com/other')).not.toBe(a);
  });

  it('supports custom aliases, and the same alias + url is idempotent', () => {
    const s = new UrlShortener();
    expect(s.shorten('https://example.com/sale', { alias: 'diwali-sale' })).toBe('diwali-sale');
    expect(s.shorten('https://example.com/sale', { alias: 'diwali-sale' })).toBe('diwali-sale');
    expect(s.resolve('diwali-sale')).toBe('https://example.com/sale');
  });

  it('an alias already used for another url is rejected', () => {
    const s = new UrlShortener();
    s.shorten('https://example.com/a', { alias: 'promo' });
    expect(() => s.shorten('https://example.com/b', { alias: 'promo' })).toThrow(AliasTakenError);
  });

  it('validates alias format', () => {
    const s = new UrlShortener();
    expect(() => s.shorten('https://example.com/a', { alias: 'ab' })).toThrow(InvalidAliasError);
    expect(() => s.shorten('https://example.com/a', { alias: 'has space' })).toThrow(InvalidAliasError);
    expect(() => s.shorten('https://example.com/a', { alias: 'x'.repeat(31) })).toThrow(InvalidAliasError);
  });

  it('generated codes skip values already taken by an alias', () => {
    const s = new UrlShortener({ startCounter: decodeBase62('abc') });
    s.shorten('https://example.com/custom', { alias: 'abc' });
    const code = s.shorten('https://example.com/generated');
    expect(code).toBe('abd');
    expect(s.resolve('abc')).toBe('https://example.com/custom');
  });

  it('an alias cannot take over a generated code', () => {
    const s = new UrlShortener({ startCounter: decodeBase62('xyz') });
    s.shorten('https://example.com/first');
    expect(() => s.shorten('https://example.com/second', { alias: 'xyz' })).toThrow(AliasTakenError);
  });
});

describe('L3 · expiry, click analytics, rate limits', () => {
  it('links expire after ttlMs', () => {
    const clock = fakeClock();
    const s = new UrlShortener({ now: clock.now });
    const code = s.shorten('https://example.com/flash', { ttlMs: HOUR });
    clock.advance(HOUR - 1);
    expect(s.resolve(code)).toBe('https://example.com/flash');
    clock.advance(1);
    expect(s.resolve(code)).toBeUndefined();
  });

  it('shortening an expired url again gives a new code', () => {
    const clock = fakeClock();
    const s = new UrlShortener({ now: clock.now });
    const first = s.shorten('https://example.com/flash', { ttlMs: 1000 });
    clock.advance(1000);
    const second = s.shorten('https://example.com/flash');
    expect(second).not.toBe(first);
    expect(s.resolve(second)).toBe('https://example.com/flash');
  });

  it('counts clicks per UTC day', () => {
    const clock = fakeClock(Date.UTC(2026, 0, 15, 23, 0, 0));
    const s = new UrlShortener({ now: clock.now });
    const code = s.shorten('https://example.com/a');
    s.resolve(code);
    s.resolve(code);
    clock.advance(2 * HOUR); // now 01:00 on the 16th
    s.resolve(code);
    s.resolve('unknown');
    expect(s.clicks(code)).toEqual({ '2026-01-15': 2, '2026-01-16': 1 });
    expect(s.clicks('unknown')).toEqual({});
  });

  it('clicks() returns a copy', () => {
    const s = new UrlShortener({ now: fakeClock().now });
    const code = s.shorten('https://example.com/a');
    s.resolve(code);
    const c = s.clicks(code);
    c['2026-01-15'] = 999;
    expect(s.clicks(code)['2026-01-15']).toBe(1);
  });

  it('limits shorten calls per user, with retryAfterMs', () => {
    const clock = fakeClock();
    const s = new UrlShortener({ now: clock.now, rateLimit: { max: 2, windowMs: 60_000 } });
    s.shorten('https://example.com/1', { userId: 'u1' });
    clock.advance(10_000);
    s.shorten('https://example.com/2', { userId: 'u1' });
    let err: unknown;
    try {
      s.shorten('https://example.com/3', { userId: 'u1' });
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(RateLimitError);
    expect((err as RateLimitError).retryAfterMs).toBe(50_000);
    expect(s.shorten('https://example.com/3', { userId: 'u2' })).toBeTypeOf('string'); // other users unaffected
    clock.advance(50_000);
    expect(s.shorten('https://example.com/3', { userId: 'u1' })).toBeTypeOf('string');
  });

  it('calls without a userId are not rate limited', () => {
    const s = new UrlShortener({ now: fakeClock().now, rateLimit: { max: 1, windowMs: 60_000 } });
    s.shorten('https://example.com/1');
    expect(() => s.shorten('https://example.com/2')).not.toThrow();
  });
});
