import { describe, it, expect } from 'vitest';
import { numDistinct, numDistinctMod, SubsequenceCounter, countDistinctSubsequences, MOD } from '../src/index';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomString(rand: () => number, len: number, alphabet: string): string {
  let s = '';
  for (let i = 0; i < len; i++) s += alphabet[Math.floor(rand() * alphabet.length)];
  return s;
}

// Brute force: try every set of positions in s (|s| <= 14).
function bruteCount(s: string, t: string): number {
  let count = 0;
  for (let mask = 0; mask < 1 << s.length; mask++) {
    let sub = '';
    for (let i = 0; i < s.length; i++) if (mask & (1 << i)) sub += s[i];
    if (sub === t) count++;
  }
  return count;
}

// Brute force: collect every distinct non-empty subsequence.
function bruteDistinct(s: string): number {
  const seen = new Set<string>();
  for (let mask = 1; mask < 1 << s.length; mask++) {
    let sub = '';
    for (let i = 0; i < s.length; i++) if (mask & (1 << i)) sub += s[i];
    seen.add(sub);
  }
  return seen.size;
}

function binomMod(n: number, k: number): number {
  const p = BigInt(MOD);
  let num = 1n;
  let den = 1n;
  for (let i = 0; i < k; i++) {
    num = (num * BigInt(n - i)) % p;
    den = (den * BigInt(i + 1)) % p;
  }
  let inv = 1n;
  let base = den;
  let e = p - 2n;
  while (e > 0n) {
    if (e & 1n) inv = (inv * base) % p;
    base = (base * base) % p;
    e >>= 1n;
  }
  return Number((num * inv) % p);
}

describe('L1 · count the ways t appears in s', () => {
  it('solves the classic examples', () => {
    expect(numDistinct('rabbbit', 'rabbit')).toBe(3);
    expect(numDistinct('babgbag', 'bag')).toBe(5);
  });

  it('empty t appears exactly once; empty s contains nothing else', () => {
    expect(numDistinct('abc', '')).toBe(1);
    expect(numDistinct('', '')).toBe(1);
    expect(numDistinct('', 'a')).toBe(0);
  });

  it('t longer than s, or with a missing letter, gives 0', () => {
    expect(numDistinct('ab', 'abc')).toBe(0);
    expect(numDistinct('aaaa', 'ab')).toBe(0);
  });

  it('all-equal strings give a binomial coefficient', () => {
    expect(numDistinct('aaaaa', 'aa')).toBe(10);
    expect(numDistinct('a'.repeat(40), 'a'.repeat(20))).toBe(137846528820); // C(40, 20)
  });

  it('matches brute force on random inputs', () => {
    const rand = rng(128);
    for (let i = 0; i < 150; i++) {
      const s = randomString(rand, Math.floor(rand() * 13), 'ab');
      const t = randomString(rand, Math.floor(rand() * 5), 'ab');
      expect(numDistinct(s, t)).toBe(bruteCount(s, t));
    }
  });
});

describe('L2 · modulo, long strings', () => {
  it('agrees with L1 when the answer is small', () => {
    const rand = rng(2);
    for (let i = 0; i < 80; i++) {
      const s = randomString(rand, Math.floor(rand() * 30), 'abc');
      const t = randomString(rand, Math.floor(rand() * 4), 'abc');
      expect(numDistinctMod(s, t)).toBe(numDistinct(s, t));
    }
  });

  it('handles empty inputs', () => {
    expect(numDistinctMod('', '')).toBe(1);
    expect(numDistinctMod('abc', '')).toBe(1);
    expect(numDistinctMod('', 'abc')).toBe(0);
  });

  it('20,000 a-s choose 1,000 a-s equals C(20000, 1000) mod p, quickly', () => {
    const start = performance.now();
    const got = numDistinctMod('a'.repeat(20_000), 'a'.repeat(1000));
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toBe(binomMod(20_000, 1000));
  });

  it('random 12,000 x 1,000 run in well under 1.5 s', () => {
    const rand = rng(6);
    const s = randomString(rand, 12_000, 'ab');
    const t = randomString(rand, 1000, 'ab');
    const start = performance.now();
    const got = numDistinctMod(s, t);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toBeGreaterThanOrEqual(0);
    expect(got).toBeLessThan(MOD);
  });
});

describe('L3 · streaming, and distinct subsequences of one string', () => {
  it('the counter gives the same answer however s is chunked', () => {
    const c = new SubsequenceCounter('bag');
    expect(c.count()).toBe(0);
    c.push('bab');
    c.push('');
    c.push('g');
    expect(c.count()).toBe(1);
    c.push('bag');
    expect(c.count()).toBe(numDistinct('babgbag', 'bag'));
  });

  it('counter with an empty t always reports 1', () => {
    const c = new SubsequenceCounter('');
    c.push('anything');
    expect(c.count()).toBe(1);
  });

  it('counter matches the batch answer on random chunked streams', () => {
    const rand = rng(44);
    for (let i = 0; i < 60; i++) {
      const t = randomString(rand, 1 + Math.floor(rand() * 4), 'abc');
      const c = new SubsequenceCounter(t);
      let s = '';
      for (let k = 0; k < 5; k++) {
        const chunk = randomString(rand, Math.floor(rand() * 8), 'abcd');
        s += chunk;
        c.push(chunk);
        expect(c.count()).toBe(numDistinctMod(s, t));
      }
    }
  });

  it('counter handles a 1,000,000-character stream quickly', () => {
    const t = 'abcdefghijklmnopqrstuvwxyz';
    const c = new SubsequenceCounter(t);
    const start = performance.now();
    for (let k = 0; k < 1000; k++) c.push(t.repeat(38) + '0123456789!?');
    expect(performance.now() - start).toBeLessThan(1500);
    expect(c.count()).toBeGreaterThan(0);
  });

  it('countDistinctSubsequences matches brute force', () => {
    expect(countDistinctSubsequences('abc')).toBe(7);
    expect(countDistinctSubsequences('aba')).toBe(6);
    expect(countDistinctSubsequences('aaa')).toBe(3);
    expect(countDistinctSubsequences('')).toBe(0);
    const rand = rng(9);
    for (let i = 0; i < 100; i++) {
      const s = randomString(rand, Math.floor(rand() * 12), 'abc');
      expect(countDistinctSubsequences(s)).toBe(bruteDistinct(s));
    }
  });

  it('countDistinctSubsequences reduces modulo p on long input', () => {
    // All letters different: every one of the 2^n - 1 non-empty subsets is a different string.
    const s = Array.from({ length: 60 }, (_, i) => String.fromCharCode(0x100 + i)).join('');
    let expected = 1;
    for (let i = 0; i < 60; i++) expected = (expected * 2) % MOD;
    expect(countDistinctSubsequences(s)).toBe((expected - 1 + MOD) % MOD);
    expect(countDistinctSubsequences('ab'.repeat(50_000))).toBeLessThan(MOD);
  });
});
