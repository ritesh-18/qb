function assertNonEmpty(nums: number[]): void {
  if (nums.length === 0) throw new RangeError('nums must contain at least one element');
}

// L1: Kadane. `cur` is the best sum of a subarray that ends exactly at index i.
export function maxSubarray(nums: number[]): number {
  assertNonEmpty(nums);
  let cur = nums[0]!;
  let best = cur;
  for (let i = 1; i < nums.length; i++) {
    const x = nums[i]!;
    cur = Math.max(x, cur + x);
    if (cur > best) best = cur;
  }
  return best;
}

// L2: Kadane that also tracks where the current run started.
export function maxSubarrayRange(nums: number[]): { sum: number; start: number; end: number } {
  assertNonEmpty(nums);
  let cur = nums[0]!;
  let curStart = 0;
  let best = cur;
  let bestStart = 0;
  let bestEnd = 0;
  for (let i = 1; i < nums.length; i++) {
    const x = nums[i]!;
    // Extend when the running sum is >= 0: keeping an earlier start is never worse,
    // and it is what the "smallest start" tie-break wants.
    if (cur >= 0) {
      cur += x;
    } else {
      cur = x;
      curStart = i;
    }
    // Only a strictly better sum replaces the answer. Run starts never move left,
    // so the first time we reach the best sum we have the smallest start and end.
    if (cur > best) {
      best = cur;
      bestStart = curStart;
      bestEnd = i;
    }
  }
  return { sum: best, start: bestStart, end: bestEnd };
}

// L3: the best circular answer is either a normal subarray,
// or the total minus the smallest (non-wrapping) subarray.
export function maxCircularSubarray(nums: number[]): number {
  assertNonEmpty(nums);
  let total = 0;
  let curMax = 0;
  let bestMax = -Infinity;
  let curMin = 0;
  let bestMin = Infinity;
  for (const x of nums) {
    total += x;
    curMax = Math.max(x, curMax + x);
    bestMax = Math.max(bestMax, curMax);
    curMin = Math.min(x, curMin + x);
    bestMin = Math.min(bestMin, curMin);
  }
  // If everything is negative, total - bestMin would describe the empty subarray.
  if (bestMax < 0) return bestMax;
  return Math.max(bestMax, total - bestMin);
}
