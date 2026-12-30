/**
 * sum(i..j) = prefix[j+1] - prefix[i]. It equals k exactly when prefix[i] = prefix[j+1] - k.
 * So for each new prefix, count how many earlier prefixes equal (prefix - k).
 */
export function subarraySum(nums: number[], k: number): number {
  const seen = new Map<number, number>([[0, 1]]); // the empty prefix
  let prefix = 0;
  let count = 0;
  for (const x of nums) {
    prefix += x;
    count += seen.get(prefix - k) ?? 0;
    seen.set(prefix, (seen.get(prefix) ?? 0) + 1);
  }
  return count;
}

/** For the longest subarray, remember the FIRST index where each prefix value appears. */
export function longestSubarrayWithSum(nums: number[], k: number): [number, number] | null {
  const firstAt = new Map<number, number>([[0, -1]]); // prefix 0 "ends" before index 0
  let prefix = 0;
  let best: [number, number] | null = null;
  for (let j = 0; j < nums.length; j++) {
    prefix += nums[j]!;
    const i = firstAt.get(prefix - k);
    if (i !== undefined) {
      const start = i + 1;
      // scanning j upwards, an equal length found later always has a larger start, so use '>' only
      if (!best || j - start > best[1] - best[0]) best = [start, j];
    }
    if (!firstAt.has(prefix)) firstAt.set(prefix, j);
  }
  return best;
}

export function countSubarraysDivisibleBy(nums: number[], k: number): number {
  if (!Number.isInteger(k) || k < 1) throw new RangeError(`k must be a positive integer, got ${k}`);
  const seen = new Map<number, number>([[0, 1]]);
  let rem = 0;
  let count = 0;
  for (const x of nums) {
    rem = (((rem + x) % k) + k) % k; // JavaScript's % keeps the sign; force it into 0..k-1
    count += seen.get(rem) ?? 0;
    seen.set(rem, (seen.get(rem) ?? 0) + 1);
  }
  return count;
}
