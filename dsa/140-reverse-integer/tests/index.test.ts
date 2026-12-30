import { describe, it, expect } from 'vitest';
import { reverseInteger, reverseInteger64, isPalindromeNumber } from '../src/index';

const INT_MIN = -(2 ** 31);
const INT_MAX = 2 ** 31 - 1;
const LONG_MIN = -(2n ** 63n);
const LONG_MAX = 2n ** 63n - 1n;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute-force references using strings, which is fine inside a test.
function bruteReverse32(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const r = sign * Number(String(Math.abs(x)).split('').reverse().join(''));
  return r < INT_MIN || r > INT_MAX || r === 0 ? 0 : r;
}

function bruteReverse64(x: bigint): bigint {
  const neg = x < 0n;
  const digits = (neg ? -x : x).toString().split('').reverse().join('');
  const r = neg ? -BigInt(digits) : BigInt(digits);
  return r < LONG_MIN || r > LONG_MAX ? 0n : r;
}

function brutePalindrome(x: number): boolean {
  const s = String(x);
  return s === s.split('').reverse().join('');
}

function randomInt32(rand: () => number): number {
  // Mix of small numbers, numbers with trailing zeros, and full-range numbers.
  const r = rand();
  if (r < 0.3) return Math.floor(rand() * 2001) - 1000;
  if (r < 0.5) return (Math.floor(rand() * 200_001) - 100_000) * 100;
  return Math.floor(rand() * 2 ** 32) - 2 ** 31;
}

function randomInt64(rand: () => number): bigint {
  const hi = BigInt(Math.floor(rand() * 2 ** 31));
  const lo = BigInt(Math.floor(rand() * 2 ** 32));
  const mag = (hi << 32n) | lo; // 0 .. 2^63 - 1
  const shift = BigInt(Math.floor(rand() * 60)); // vary the digit count
  const v = mag >> shift;
  return rand() < 0.5 ? -v : v;
}

describe('L1 · reverse a 32-bit integer', () => {
  it('reverses positive and negative numbers', () => {
    expect(reverseInteger(123)).toBe(321);
    expect(reverseInteger(-123)).toBe(-321);
  });

  it('drops leading zeros of the result and never returns -0', () => {
    expect(reverseInteger(120)).toBe(21);
    expect(reverseInteger(-1000)).toBe(-1);
    expect(Object.is(reverseInteger(0), 0)).toBe(true);
  });

  it('returns 0 when the result does not fit in 32 bits', () => {
    expect(reverseInteger(1534236469)).toBe(0);
    expect(reverseInteger(INT_MAX)).toBe(0); // 7463847412
    expect(reverseInteger(INT_MIN)).toBe(0); // -8463847412
  });

  it('keeps results right at the edge of the range', () => {
    expect(reverseInteger(1463847412)).toBe(2147483641);
    expect(reverseInteger(-1463847412)).toBe(-2147483641);
    expect(reverseInteger(7)).toBe(7);
  });

  it('throws a RangeError for inputs outside 32 bits or not integers', () => {
    expect(() => reverseInteger(INT_MAX + 1)).toThrow(RangeError);
    expect(() => reverseInteger(INT_MIN - 1)).toThrow(RangeError);
    expect(() => reverseInteger(1.5)).toThrow(RangeError);
  });

  it('matches a string-based reference on 2,000 random inputs', () => {
    const rand = mulberry32(140);
    for (let t = 0; t < 2000; t++) {
      const x = randomInt32(rand);
      expect(reverseInteger(x)).toBe(bruteReverse32(x));
    }
  });
});

describe('L2 · 64-bit', () => {
  it('reverses ordinary values', () => {
    expect(reverseInteger64(123n)).toBe(321n);
    expect(reverseInteger64(-4500n)).toBe(-54n);
    expect(reverseInteger64(0n)).toBe(0n);
  });

  it('returns 0n when the result does not fit in 64 bits', () => {
    expect(reverseInteger64(1234567890123456789n)).toBe(0n);
    expect(reverseInteger64(1000000000000000039n)).toBe(0n); // 9300000000000000001 > 2^63 - 1
    expect(reverseInteger64(-1000000000000000039n)).toBe(0n);
  });

  it('handles -2^63, whose absolute value does not fit but whose reversal does', () => {
    expect(reverseInteger64(LONG_MIN)).toBe(-8085774586302733229n);
    expect(reverseInteger64(1000000000000000000n)).toBe(1n);
  });

  it('throws a RangeError outside the signed 64-bit range', () => {
    expect(() => reverseInteger64(LONG_MAX + 1n)).toThrow(RangeError);
    expect(() => reverseInteger64(LONG_MIN - 1n)).toThrow(RangeError);
  });

  it('matches a string-based reference on 2,000 random inputs', () => {
    const rand = mulberry32(2140);
    for (let t = 0; t < 2000; t++) {
      const x = randomInt64(rand);
      expect(reverseInteger64(x)).toBe(bruteReverse64(x));
    }
  });

  it('gets results right at the 64-bit edge', () => {
    // LONG_MAX reversed is 7085774586302733229, which fits.
    expect(reverseInteger64(LONG_MAX)).toBe(7085774586302733229n);
    // Reversals that land exactly on the limits, and one just past.
    expect(reverseInteger64(7085774586302733229n)).toBe(9223372036854775807n);
    expect(reverseInteger64(-8085774586302733229n)).toBe(-9223372036854775808n);
    expect(reverseInteger64(9085774586302733229n)).toBe(0n); // 9223372036854775809 > LONG_MAX
  });
});

describe('L3 · palindrome number', () => {
  it('accepts palindromes', () => {
    expect(isPalindromeNumber(121)).toBe(true);
    expect(isPalindromeNumber(1221)).toBe(true);
    expect(isPalindromeNumber(0)).toBe(true);
    expect(isPalindromeNumber(7)).toBe(true);
  });

  it('rejects negatives, trailing zeros and non-palindromes', () => {
    expect(isPalindromeNumber(-121)).toBe(false);
    expect(isPalindromeNumber(10)).toBe(false);
    expect(isPalindromeNumber(1000021)).toBe(false);
    expect(isPalindromeNumber(123)).toBe(false);
  });

  it('handles the largest values without overflow', () => {
    expect(isPalindromeNumber(2147447412)).toBe(true);
    expect(isPalindromeNumber(INT_MAX)).toBe(false);
    expect(isPalindromeNumber(INT_MIN)).toBe(false);
  });

  it('throws a RangeError for inputs outside 32 bits', () => {
    expect(() => isPalindromeNumber(2 ** 31)).toThrow(RangeError);
    expect(() => isPalindromeNumber(0.5)).toThrow(RangeError);
  });

  it('matches a string-based reference on 3,000 inputs', () => {
    const rand = mulberry32(3140);
    for (let t = 0; t < 2000; t++) {
      const x = randomInt32(rand);
      expect(isPalindromeNumber(x)).toBe(brutePalindrome(x));
    }
    // Real palindromes are rare at random, so add 1,000 built ones.
    for (let t = 0; t < 1000; t++) {
      const half = String(1 + Math.floor(rand() * 99_999));
      const odd = rand() < 0.5;
      const x = Number(half + (odd ? half.slice(0, -1) : half).split('').reverse().join(''));
      if (x > INT_MAX) continue;
      expect(isPalindromeNumber(x)).toBe(true);
      expect(isPalindromeNumber(x + 1)).toBe(brutePalindrome(x + 1));
    }
  });
});
