// Reference solution for 116 · Decode Ways.

function assertDigits(s: string, allowStar: boolean): void {
  const re = allowStar ? /^[0-9*]*$/ : /^[0-9]*$/;
  if (!re.test(s)) throw new TypeError(allowStar ? 's may contain only digits and *' : 's may contain only digits');
}

// ways(i) = ways(i-1) if s[i-1] is 1..9, plus ways(i-2) if s[i-2..i-1] is 10..26.
function decode(s: string, mod: number): number {
  if (s.length === 0) return 0;
  let prev2 = 1; // ways for the prefix ending two characters back (empty prefix = 1)
  let prev1 = s[0] === '0' ? 0 : 1;
  for (let i = 2; i <= s.length; i++) {
    const one = s.charCodeAt(i - 1) - 48;
    const two = (s.charCodeAt(i - 2) - 48) * 10 + one;
    let cur = 0;
    if (one >= 1) cur += prev1;
    if (two >= 10 && two <= 26) cur += prev2;
    if (mod > 0) cur %= mod;
    prev2 = prev1;
    prev1 = cur;
  }
  return prev1;
}

// L1
export function numDecodings(s: string): number {
  assertDigits(s, false);
  return decode(s, 0);
}

// L2
export function numDecodingsMod(s: string, mod = 1_000_000_007): number {
  assertDigits(s, false);
  if (!Number.isInteger(mod) || mod < 1) throw new RangeError('mod must be a positive integer');
  return decode(s, mod) % mod;
}

// L3: '*' stands for any digit 1..9.
function singleWays(c: string): number {
  if (c === '*') return 9;
  return c === '0' ? 0 : 1;
}

function pairWays(a: string, b: string): number {
  if (a === '*' && b === '*') return 15; // 11..19 and 21..26
  if (a === '*') return b <= '6' ? 2 : 1; // 1b always; 2b only if b <= 6
  if (b === '*') {
    if (a === '1') return 9; // 11..19
    if (a === '2') return 6; // 21..26
    return 0;
  }
  const v = Number(a + b);
  return v >= 10 && v <= 26 ? 1 : 0;
}

export function numDecodingsWildcard(s: string, mod = 1_000_000_007): number {
  assertDigits(s, true);
  if (!Number.isInteger(mod) || mod < 1) throw new RangeError('mod must be a positive integer');
  if (s.length === 0) return 0;
  let prev2 = 1;
  let prev1 = singleWays(s[0]!) % mod;
  for (let i = 1; i < s.length; i++) {
    // Values stay below 15 * mod + 9 * mod, which is far below 2^53.
    const cur = (singleWays(s[i]!) * prev1 + pairWays(s[i - 1]!, s[i]!) * prev2) % mod;
    prev2 = prev1;
    prev1 = cur;
  }
  return prev1;
}
