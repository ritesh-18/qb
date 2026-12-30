export function searchRotated(nums: number[], target: number): number {
  let lo = 0;
  let hi = nums.length - 1;
  while (lo <= hi) {
    const mid = lo + ((hi - lo) >> 1);
    const m = nums[mid]!;
    if (m === target) return mid;
    if (nums[lo]! <= m) {
      // Left half [lo, mid] is sorted.
      if (nums[lo]! <= target && target < m) hi = mid - 1;
      else lo = mid + 1;
    } else {
      // Right half [mid, hi] is sorted.
      if (m < target && target <= nums[hi]!) lo = mid + 1;
      else hi = mid - 1;
    }
  }
  return -1;
}

export function searchRotatedWithDuplicates(nums: number[], target: number): boolean {
  let lo = 0;
  let hi = nums.length - 1;
  while (lo <= hi) {
    const mid = lo + ((hi - lo) >> 1);
    const m = nums[mid]!;
    if (m === target) return true;
    const l = nums[lo]!;
    if (l === m && m === nums[hi]!) {
      // Ends and middle look the same: we can't tell which half is sorted.
      // Neither end is the target (m isn't), so shrink both.
      lo++;
      hi--;
    } else if (l <= m) {
      if (l <= target && target < m) hi = mid - 1;
      else lo = mid + 1;
    } else {
      if (m < target && target <= nums[hi]!) lo = mid + 1;
      else hi = mid - 1;
    }
  }
  return false;
}
