/** First index i with nums[i] >= target (nums.length if none). */
function lowerBound(nums: number[], target: number): number {
  let lo = 0;
  let hi = nums.length;
  while (lo < hi) {
    const mid = lo + ((hi - lo) >> 1);
    if (nums[mid]! < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** First index i with nums[i] > target (nums.length if none). */
function upperBound(nums: number[], target: number): number {
  let lo = 0;
  let hi = nums.length;
  while (lo < hi) {
    const mid = lo + ((hi - lo) >> 1);
    if (nums[mid]! <= target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function searchRange(nums: number[], target: number): [number, number] {
  const first = lowerBound(nums, target);
  if (first === nums.length || nums[first] !== target) return [-1, -1];
  return [first, upperBound(nums, target) - 1];
}

export function countInRange(nums: number[], lo: number, hi: number): number {
  if (lo > hi) throw new RangeError('lo must be <= hi');
  return upperBound(nums, hi) - lowerBound(nums, lo);
}
