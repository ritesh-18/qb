import { describe, it, expect } from 'vitest';
import { numDecodings, numDecodingsMod, numDecodingsWildcard } from '../src/index';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomFrom(r: () => number, n: number, alphabet: string): string {
  let s = '';
  for (let i = 0; i < n; i++) s += alphabet[Math.floor(r() * alphabet.length)];
  return s;
}

// Brute force: plain recursion over "take one digit" or "take two digits".
function bruteDecode(s: string): number {
  if (s.length === 0) return 1;
  let ways = 0;
  if (s[0] !== '0') ways += bruteDecode(s.slice(1));
  if (s.length >= 2) {
    const v = Number(s.slice(0, 2));
    if (s[0] !== '0' && v <= 26) ways += bruteDecode(s.slice(2));
  }
  return ways;
}
const bruteTop = (s: string) => (s.length === 0 ? 0 : bruteDecode(s));

// Brute force for '*': replace each star with 1..9 and add up.
function bruteWildcard(s: string): number {
  const i = s.indexOf('*');
  if (i < 0) return bruteTop(s);
  let total = 0;
  for (let d = 1; d <= 9; d++) total += bruteWildcard(s.slice(0, i) + d + s.slice(i + 1));
  return total;
}

describe('L1 · count the decodings', () => {
  it('solves the examples', () => {
    expect(numDecodings('12')).toBe(2);
    expect(numDecodings('226')).toBe(3);
    expect(numDecodings('11106')).toBe(2);
  });

  it('handles zeros correctly', () => {
    expect(numDecodings('0')).toBe(0);
    expect(numDecodings('06')).toBe(0);
    expect(numDecodings('10')).toBe(1);
    expect(numDecodings('100')).toBe(0);
    expect(numDecodings('30')).toBe(0);
    expect(numDecodings('2101')).toBe(1);
  });

  it('handles empty, single digits and the 26/27 boundary', () => {
    expect(numDecodings('')).toBe(0);
    expect(numDecodings('7')).toBe(1);
    expect(numDecodings('26')).toBe(2);
    expect(numDecodings('27')).toBe(1);
  });

  it('rejects characters that are not digits', () => {
    expect(() => numDecodings('12a')).toThrow(TypeError);
    expect(() => numDecodings('1*')).toThrow(TypeError);
  });

  it('matches brute force on random digit strings', () => {
    const r = rng(116);
    for (let i = 0; i < 300; i++) {
      const s = randomFrom(r, Math.floor(r() * 20), i % 2 ? '0123456789' : '0122611');
      expect(numDecodings(s)).toBe(bruteTop(s));
    }
  });
});

describe('L2 · a million digits, modulo a prime', () => {
  it('agrees with L1 when the answer is small', () => {
    expect(numDecodingsMod('226')).toBe(3);
    expect(numDecodingsMod('11106')).toBe(2);
    expect(numDecodingsMod('1'.repeat(40))).toBe(numDecodings('1'.repeat(40)));
  });

  it('uses the given modulus', () => {
    expect(numDecodingsMod('1111111111', 7)).toBe(89 % 7);
    expect(numDecodingsMod('12', 1)).toBe(0);
  });

  it('a million 1s give a Fibonacci number, quickly', () => {
    const n = 1_000_000;
    const p = 1_000_000_007;
    let a = 1;
    let b = 1;
    for (let i = 2; i <= n; i++) [a, b] = [b, (a + b) % p];
    const s = '1'.repeat(n);
    const start = performance.now();
    expect(numDecodingsMod(s)).toBe(b);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('long strings with forced pairs and dead ends', () => {
    expect(numDecodingsMod('10'.repeat(200_000))).toBe(1);
    expect(numDecodingsMod('1'.repeat(200_000) + '00')).toBe(0);
  });
});

describe('L3 · "*" means any digit from 1 to 9', () => {
  it('solves the examples', () => {
    expect(numDecodingsWildcard('*')).toBe(9);
    expect(numDecodingsWildcard('1*')).toBe(18);
    expect(numDecodingsWildcard('2*')).toBe(15);
    expect(numDecodingsWildcard('**')).toBe(96);
  });

  it('handles stars next to zeros', () => {
    expect(numDecodingsWildcard('*0')).toBe(2); // only 10 and 20
    expect(numDecodingsWildcard('*1')).toBe(11);
    expect(numDecodingsWildcard('3*')).toBe(9);
    expect(numDecodingsWildcard('0*')).toBe(0);
  });

  it('matches brute force on random strings with stars', () => {
    const r = rng(61);
    for (let i = 0; i < 200; i++) {
      const s = randomFrom(r, Math.floor(r() * 8), '012*6*7');
      if ((s.match(/\*/g) ?? []).length > 4) continue;
      expect(numDecodingsWildcard(s)).toBe(bruteWildcard(s));
    }
  });

  it('works without stars, and for long inputs modulo the prime', () => {
    expect(numDecodingsWildcard('226')).toBe(3);
    expect(numDecodingsWildcard('')).toBe(0);
    const start = performance.now();
    const v = numDecodingsWildcard('*'.repeat(500_000));
    expect(performance.now() - start).toBeLessThan(1500);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThan(1_000_000_007);
    expect(numDecodingsWildcard('**', 7)).toBe(96 % 7);
  });

  it('rejects other characters', () => {
    expect(() => numDecodingsWildcard('1#')).toThrow(TypeError);
  });
});
