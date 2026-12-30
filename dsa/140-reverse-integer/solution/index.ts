const INT_MIN = -(2 ** 31);
const INT_MAX = 2 ** 31 - 1;

function assertInt32(x: number): void {
  if (!Number.isInteger(x) || x < INT_MIN || x > INT_MAX) {
    throw new RangeError('x must be a 32-bit signed integer');
  }
}

// L1: pop the last digit, push it onto the result, and check *before* pushing
// that result * 10 + digit stays inside the range.
export function reverseInteger(x: number): number {
  assertInt32(x);
  let result = 0;
  while (x !== 0) {
    const digit = x % 10; // keeps the sign of x in JavaScript (e.g. -123 % 10 === -3)
    x = Math.trunc(x / 10);
    if (result > Math.trunc(INT_MAX / 10) || (result === Math.trunc(INT_MAX / 10) && digit > INT_MAX % 10)) return 0;
    if (result < Math.trunc(INT_MIN / 10) || (result === Math.trunc(INT_MIN / 10) && digit < INT_MIN % 10)) return 0;
    result = result * 10 + digit;
  }
  return result === 0 ? 0 : result; // avoid -0
}

const LONG_MIN = -(2n ** 63n);
const LONG_MAX = 2n ** 63n - 1n;

// L2: the same pop/push loop on bigint. Working with the signed value (not its
// absolute value) means -2^63 never needs to be negated.
// BigInt division and remainder truncate toward zero, like Java's long.
export function reverseInteger64(x: bigint): bigint {
  if (x < LONG_MIN || x > LONG_MAX) throw new RangeError('x must be a signed 64-bit integer');
  const maxDiv = LONG_MAX / 10n; // 922337203685477580n
  const maxLast = LONG_MAX % 10n; // 7n
  const minDiv = LONG_MIN / 10n; // -922337203685477580n
  const minLast = LONG_MIN % 10n; // -8n
  let result = 0n;
  while (x !== 0n) {
    const digit = x % 10n;
    x /= 10n;
    if (result > maxDiv || (result === maxDiv && digit > maxLast)) return 0n;
    if (result < minDiv || (result === minDiv && digit < minLast)) return 0n;
    result = result * 10n + digit;
  }
  return result;
}

// L3: reverse the lower half of the digits and compare it with the upper half.
// The reversed half is never larger than the original, so it can't overflow.
export function isPalindromeNumber(x: number): boolean {
  assertInt32(x);
  if (x < 0) return false;
  if (x !== 0 && x % 10 === 0) return false; // a trailing zero would need a leading zero
  let half = 0;
  while (x > half) {
    half = half * 10 + (x % 10);
    x = Math.trunc(x / 10);
  }
  // Even digit count: x === half. Odd: the middle digit sits in half's last place.
  return x === half || x === Math.trunc(half / 10);
}
