import { describe, it, expect } from 'vitest';
import {
  commonPrefixLength,
  commonPrefix,
  cacheableLength,
  orderSections,
  buildPrompt,
  findCacheBusters,
  lintSections,
  estimateSavings,
  type Section,
  type SavingsOptions,
} from '../src/index';

describe('L1 · stable prefix', () => {
  it('commonPrefixLength compares character by character', () => {
    expect(commonPrefixLength('abcdef', 'abcxyz')).toBe(3);
    expect(commonPrefixLength('abc', 'abc')).toBe(3);
    expect(commonPrefixLength('', 'abc')).toBe(0);
    expect(commonPrefixLength('abc', 'ab')).toBe(2);
  });

  it('commonPrefix of many prompts', () => {
    expect(commonPrefix(['You are a bot. Q: hi', 'You are a bot. Q: bye', 'You are a bot. Q: help'])).toBe('You are a bot. Q: ');
    expect(commonPrefix(['only one'])).toBe('only one');
    expect(commonPrefix([])).toBe('');
    expect(commonPrefix(['abc', 'xyz'])).toBe('');
  });

  it('cacheableLength: nothing below the minimum, then whole increments', () => {
    const rules = { minTokens: 1024, increment: 128 };
    expect(cacheableLength(1023, rules)).toBe(0);
    expect(cacheableLength(1024, rules)).toBe(1024);
    expect(cacheableLength(1151, rules)).toBe(1024);
    expect(cacheableLength(1152, rules)).toBe(1152);
    expect(cacheableLength(5000, rules)).toBe(4992);
  });

  it('cacheableLength rejects invalid rules', () => {
    expect(() => cacheableLength(100, { minTokens: 0, increment: 1 })).toThrow(RangeError);
    expect(() => cacheableLength(100, { minTokens: 1, increment: 0 })).toThrow(RangeError);
  });
});

const SECTIONS: Section[] = [
  { name: 'question', text: 'Q: how do refunds work?', volatility: 'request' },
  { name: 'system', text: 'You are a support bot.', volatility: 'static' },
  { name: 'user-profile', text: 'User: Asha, plan: pro', volatility: 'session' },
  { name: 'tools', text: 'Tools: search, refund', volatility: 'static' },
  { name: 'today', text: 'Today is 2026-12-23.', volatility: 'daily' },
];

describe('L2 · order sections static → dynamic', () => {
  it('orders by volatility and keeps the original order within a group', () => {
    expect(orderSections(SECTIONS).map((s) => s.name)).toEqual(['system', 'tools', 'today', 'user-profile', 'question']);
  });

  it('does not mutate the input', () => {
    const copy = [...SECTIONS];
    orderSections(SECTIONS);
    expect(SECTIONS).toEqual(copy);
  });

  it('buildPrompt joins ordered sections with a separator', () => {
    const two: Section[] = [
      { name: 'q', text: 'Q', volatility: 'request' },
      { name: 's', text: 'S', volatility: 'static' },
    ];
    expect(buildPrompt(two)).toBe('S\n\nQ');
    expect(buildPrompt(two, '|')).toBe('S|Q');
    expect(buildPrompt([])).toBe('');
  });

  it('findCacheBusters finds dates, timestamps and UUIDs in order', () => {
    const text = 'Now: 2026-12-23T10:15:00Z. Request 3f2b8c1e-9a4d-4b7e-8f00-123456789abc. Day 2026-12-24.';
    expect(findCacheBusters(text)).toEqual([
      '2026-12-23T10:15:00Z',
      '3f2b8c1e-9a4d-4b7e-8f00-123456789abc',
      '2026-12-24',
    ]);
    expect(findCacheBusters('You are a helpful assistant.')).toEqual([]);
  });

  it('lintSections only warns about busters in static sections', () => {
    const sections: Section[] = [
      { name: 'system', text: 'You are a bot. Current time: 2026-12-23 10:15', volatility: 'static' },
      { name: 'today', text: 'Today is 2026-12-23.', volatility: 'daily' },
    ];
    expect(lintSections(sections)).toEqual([{ section: 'system', match: '2026-12-23 10:15' }]);
  });
});

describe('L3 · estimate savings', () => {
  const opts: SavingsOptions = {
    countTokens: (s) => s.length, // 1 character = 1 token keeps the maths visible
    minTokens: 10,
    increment: 5,
    inputPerMillion: 1_000_000, // $1 per token
    cachedPerMillion: 100_000, // $0.10 per cached token
  };
  const S = 'S'.repeat(30);

  it('the first request is never cached', () => {
    const r = estimateSavings([S + 'q1'], opts);
    expect(r).toMatchObject({ requests: 1, totalTokens: 32, cachedTokens: 0, savings: 0, savingsPct: 0 });
  });

  it('later requests reuse the longest prefix seen before, rounded down to the cache rules', () => {
    const r = estimateSavings([S + 'q1', S + 'q2', S + 'q1'], opts);
    // request 2: shared prefix 31 → 30 cached; request 3: identical 32 → 30 cached
    expect(r.totalTokens).toBe(96);
    expect(r.cachedTokens).toBe(60);
    expect(r.costWithoutCache).toBeCloseTo(96);
    expect(r.costWithCache).toBeCloseTo(36 + 6);
    expect(r.savings).toBeCloseTo(54);
    expect(r.savingsPct).toBeCloseTo(56.25);
  });

  it('static-first ordering saves more than dynamic-first', () => {
    const make = (q: string): Section[] => [
      { name: 'q', text: q, volatility: 'request' },
      { name: 'sys', text: S, volatility: 'static' },
    ];
    const good = estimateSavings(['q1', 'q2', 'q3'].map((q) => buildPrompt(make(q), '')), opts);
    const bad = estimateSavings(['q1', 'q2', 'q3'].map((q) => make(q).map((s) => s.text).join('')), opts);
    expect(good.cachedTokens).toBe(60);
    expect(bad.cachedTokens).toBe(0);
  });

  it('short shared prefixes below the minimum save nothing', () => {
    const r = estimateSavings(['abcdefghi1', 'abcdefghi2'], opts); // shared 9 < 10
    expect(r.cachedTokens).toBe(0);
  });

  it('an empty list costs nothing', () => {
    expect(estimateSavings([], opts)).toEqual({
      requests: 0, totalTokens: 0, cachedTokens: 0, costWithoutCache: 0, costWithCache: 0, savings: 0, savingsPct: 0,
    });
  });
});
