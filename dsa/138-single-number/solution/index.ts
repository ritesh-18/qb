// L1: x ^ x = 0 and x ^ 0 = x, so every pair cancels and the single number is left.
export function singleNumber(nums: number[]): number {
  if (nums.length === 0) throw new RangeError('nums must not be empty');
  let acc = 0;
  for (const x of nums) acc ^= x;
  return acc;
}

// L2: count each bit modulo 3 using two bit masks.
// For every bit position, (twos, ones) holds that bit's count mod 3 as a 2-bit number:
// 00 → 01 → 10 → 00. Bits that appear three times return to 00.
export function singleNumberII(nums: number[]): number {
  if (nums.length === 0) throw new RangeError('nums must not be empty');
  let ones = 0;
  let twos = 0;
  for (const x of nums) {
    ones = (ones ^ x) & ~twos;
    twos = (twos ^ x) & ~ones;
  }
  return ones | 0; // JavaScript bitwise results are already signed 32-bit; | 0 makes it explicit
}

// L3: XOR everything to get a ^ b. Any set bit of a ^ b is a bit where a and b differ.
// Split all numbers by that bit: a and b land in different groups, and pairs stay together.
export function singleNumberIII(nums: number[]): [number, number] {
  if (nums.length < 2) throw new RangeError('nums must contain at least two numbers');
  let both = 0;
  for (const x of nums) both ^= x;
  const lowBit = both & -both; // lowest set bit (works for -2^31 too in 32-bit arithmetic)
  let a = 0;
  let b = 0;
  for (const x of nums) {
    if (x & lowBit) a ^= x;
    else b ^= x;
  }
  return a < b ? [a, b] : [b, a];
}
