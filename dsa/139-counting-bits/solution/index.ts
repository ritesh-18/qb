// L1: i >> 1 drops the last bit, and we already know its popcount.
export function countBits(n: number): number[] {
  if (!Number.isInteger(n) || n < 0 || n > 10_000_000) {
    throw new RangeError('n must be an integer from 0 to 10^7');
  }
  const ans = new Array<number>(n + 1);
  ans[0] = 0;
  for (let i = 1; i <= n; i++) ans[i] = ans[i >> 1]! + (i & 1);
  return ans;
}

const MAX_TOTAL_N = 2 ** 40;

// L2: count, bit by bit, how many numbers in 0..n have that bit set.
// Bit b repeats a pattern of 2^b zeros then 2^b ones, every 2^(b+1) numbers.
export function totalSetBits(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > MAX_TOTAL_N) {
    throw new RangeError('n must be an integer from 0 to 2^40');
  }
  const count = n + 1; // how many numbers are in 0..n
  let total = 0;
  for (let half = 1; half <= n; half *= 2) {
    const cycle = half * 2;
    const fullCycles = Math.floor(count / cycle);
    const rest = count % cycle;
    total += fullCycles * half + Math.max(0, rest - half);
  }
  return total;
}

// L3: for each bit, if k numbers have it set, it contributes k * (n - k) differing pairs.
export function totalHammingDistance(nums: number[]): number {
  const n = nums.length;
  let total = 0;
  for (let bit = 0; bit < 30; bit++) { // 10^9 < 2^30
    let ones = 0;
    for (let i = 0; i < n; i++) ones += (nums[i]! >> bit) & 1;
    total += ones * (n - ones);
  }
  return total;
}
