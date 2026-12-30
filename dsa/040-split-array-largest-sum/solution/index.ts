function validate(nums: number[], k: number): void {
  if (!Number.isInteger(k) || k < 1 || k > nums.length) {
    throw new RangeError(`k must be an integer in 1..${nums.length}`);
  }
}

/** Fewest contiguous parts with every part sum <= cap (greedy). Assumes cap >= max(nums). */
function partsNeeded(nums: number[], cap: number): number {
  let parts = 1;
  let sum = 0;
  for (const x of nums) {
    if (sum + x > cap) {
      parts++;
      sum = 0;
    }
    sum += x;
  }
  return parts;
}

export function splitArray(nums: number[], k: number): number {
  validate(nums, k);
  let lo = 0; // the largest element: no part can be lighter than it
  let hi = 0; // the total: one part holding everything
  for (const x of nums) {
    if (x > lo) lo = x;
    hi += x;
  }
  // Smallest cap that needs at most k parts. If fewer than k are needed,
  // parts can always be split further (n >= k) without raising the max.
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (partsNeeded(nums, mid) <= k) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

export function splitArrayParts(nums: number[], k: number): number[][] {
  const cap = splitArray(nums, k);
  const n = nums.length;
  const parts: number[][] = [];
  let current: number[] = [];
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const x = nums[i]!;
    // Parts still needed after the current one, if we keep adding to it.
    const stillNeeded = k - parts.length - 1;
    // Close the current part if x doesn't fit, or if the remaining elements
    // (i .. n-1) are only just enough to give every remaining part one element.
    if (current.length > 0 && (sum + x > cap || n - i <= stillNeeded)) {
      parts.push(current);
      current = [];
      sum = 0;
    }
    current.push(x);
    sum += x;
  }
  parts.push(current);
  return parts;
}
