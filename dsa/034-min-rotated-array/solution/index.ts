export function findRotationCount(nums: number[]): number {
  if (nums.length === 0) throw new RangeError('nums must not be empty');
  let lo = 0;
  let hi = nums.length - 1;
  // Invariant: the minimum is somewhere in [lo, hi].
  while (lo < hi) {
    const mid = lo + ((hi - lo) >> 1);
    if (nums[mid]! > nums[hi]!) {
      lo = mid + 1; // mid is in the left (larger) part, so the drop is to the right of mid
    } else {
      hi = mid; // mid is in the right (smaller) part, so the minimum is mid or to its left
    }
  }
  return lo;
}

export function findMin(nums: number[]): number {
  return nums[findRotationCount(nums)]!;
}

export function findMinWithDuplicates(nums: number[]): number {
  if (nums.length === 0) throw new RangeError('nums must not be empty');
  let lo = 0;
  let hi = nums.length - 1;
  while (lo < hi) {
    const mid = lo + ((hi - lo) >> 1);
    const m = nums[mid]!;
    const h = nums[hi]!;
    if (m > h) lo = mid + 1;
    else if (m < h) hi = mid;
    else hi--; // equal: can't tell which side; nums[hi] has a copy at mid, so dropping it is safe
  }
  return nums[lo]!;
}
